"""Ejecuta en Modal. Es el único módulo del proyecto que conoce Modal."""
import shutil
import tempfile
from pathlib import Path

import json
import subprocess

import modal

from .. import config, media, progreso
from ..config import ErrorPipeline

NOMBRE = "modal"
DATOS = Path("/datos")
GPU = ["T4", "L4", "A10"]  # la primera con capacidad libre
volumen = modal.Volume.from_name("video-automations", create_if_missing=True)

_libs = "/usr/local/lib/python3.12/site-packages/nvidia"
imagen = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("ffmpeg")
    .pip_install("faster-whisper", "av<17", "nvidia-cublas-cu12", "nvidia-cudnn-cu12==9.*")
    .env({"LD_LIBRARY_PATH": f"{_libs}/cublas/lib:{_libs}/cudnn/lib"})
    .add_local_python_source("ejecucion")
)
# Gráficos: Node + Chromium del sistema + el proyecto estilo/ (sin node_modules, se instala dentro de la imagen).
imagen_graficos = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("nodejs", "npm", "chromium", "fonts-liberation")
    .add_local_dir(config.ESTILO, "/estilo", copy=True,
                   ignore=["node_modules", "out", "dist", "marca.json"])
    .run_commands("cd /estilo && npm ci --no-audit --no-fund")
    .add_local_python_source("ejecucion")
)
# HyperFrames (herk-edit-kit, MIT): Node 22 + Chromium + FFmpeg; solo existe en Modal.
imagen_hyperframes = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("curl", "ca-certificates", "gnupg", "ffmpeg", "chromium", "fonts-liberation")
    .run_commands(
        "curl -fsSL https://deb.nodesource.com/setup_22.x | bash -",
        "apt-get install -y nodejs",
    )
    .add_local_dir(config.ESTILO / "hyperframes", "/hf", copy=True, ignore=["node_modules"])
    .run_commands("cd /hf && npm install --no-audit --no-fund")
    .add_local_python_source("ejecucion")
)
app = modal.App("video-automations", image=imagen)


# --- Funciones remotas ---

@app.function(gpu=GPU, cpu=2, memory=8192, timeout=3600, volumes={DATOS: volumen})
def gpu_transcribir(audio: bytes, modelo: str, idioma: str):
    from faster_whisper import WhisperModel

    ruta = Path("/tmp/audio.ogg")
    ruta.write_bytes(audio)
    m = WhisperModel(modelo, device="cuda", compute_type="float16",
                     download_root=str(DATOS / "modelos"))
    datos = media.segmentos_a_datos(
        m.transcribe(str(ruta), language=idioma, word_timestamps=True, vad_filter=True)[0])
    volumen.commit()
    return datos


# Sin GPU: los contenedores de Modal no traen libnvidia-encode (NVENC), así que x264 con más núcleos.
@app.function(cpu=8, memory=16384, timeout=3600, volumes={DATOS: volumen})
def cpu_renderizar(entrada: str, trabajos: list, filtro: str | None = None):
    """trabajos: [(ruta_de_salida_en_el_volumen, tramos)]."""
    volumen.reload()
    for salida, tramos in trabajos:
        local = Path("/tmp/salida.mp4")
        media.unir(DATOS / entrada, tramos, local, Path("/tmp/partes"), filtro)
        (DATOS / salida).parent.mkdir(parents=True, exist_ok=True)
        shutil.move(local, DATOS / salida)
    volumen.commit()


@app.function(image=imagen_graficos, cpu=8, memory=16384, timeout=1800)
def cpu_graficos(lote: list):
    """Renderiza el lote con Remotion y devuelve {nombre: bytes}. Los videos son de pocos segundos."""
    Path("/tmp/lote.json").write_text(json.dumps(lote))
    r = subprocess.run(["node", "render_lote.mjs", "/tmp/lote.json", "/tmp/graf", "/usr/bin/chromium"],
                       cwd="/estilo", text=True, capture_output=True,
                       env={**__import__("os").environ, "VA_CONCURRENCIA": "6"})
    if r.returncode != 0:
        raise RuntimeError((r.stdout + r.stderr)[-2000:])
    return {g["salida"]: (Path("/tmp/graf") / g["salida"]).read_bytes() for g in lote}


@app.function(image=imagen_hyperframes, cpu=8, memory=16384, timeout=1800)
def cpu_hyperframes(lote: dict):
    """Renderiza tarjetas HyperFrames y devuelve {nombre: bytes} (más resultado.json con los fallos)."""
    import os
    Path("/tmp/hf_lote.json").write_text(json.dumps(lote))
    r = subprocess.run(["node", "render.mjs", "/tmp/hf_lote.json", "/tmp/hf_out"], cwd="/hf", text=True,
                       capture_output=True, env={**os.environ, "CHROME_PATH": "/usr/bin/chromium"})
    sal = Path("/tmp/hf_out")
    if r.returncode != 0 and not (sal / "resultado.json").exists():
        raise RuntimeError((r.stdout + r.stderr)[-3000:])
    archivos = {t["salida"]: (sal / t["salida"]).read_bytes() for t in lote["tarjetas"] if (sal / t["salida"]).exists()}
    archivos["resultado.json"] = (sal / "resultado.json").read_bytes() if (sal / "resultado.json").exists() else b"{}"
    archivos["log.txt"] = (r.stdout + r.stderr)[-6000:].encode()
    return archivos


@app.function(cpu=8, memory=16384, timeout=3600, volumes={DATOS: volumen})
def cpu_componer(base: str, clips: dict, items: list, salida: str, cara_centro: float):
    """Superpone los gráficos (clips: {nombre: bytes}) sobre `base`, que ya está en el volumen."""
    volumen.reload()
    carpeta = Path("/tmp/clips")
    carpeta.mkdir(exist_ok=True)
    for nombre, datos in clips.items():
        (carpeta / nombre).write_bytes(datos)
    local = Path("/tmp/compuesto.mp4")
    media.superponer_graficos(DATOS / base, [(carpeta / n, t0, t1, alfa) for n, t0, t1, alfa in items], local, cara_centro)
    (DATOS / salida).parent.mkdir(parents=True, exist_ok=True)
    shutil.move(local, DATOS / salida)
    volumen.commit()


# --- Lado local ---

def transcribir(original, modelo, idioma):
    with tempfile.TemporaryDirectory() as tmp:
        audio = Path(tmp) / "audio.ogg"
        media.extraer_audio(original, audio)
        progreso.fase("Transcribiendo en GPU (Modal)")
        with modal.enable_output(), app.run():
            return gpu_transcribir.remote(audio.read_bytes(), modelo or "large-v3", idioma)


def _listar(carpeta):
    try:
        return volumen.listdir(carpeta)
    except (FileNotFoundError, modal.exception.NotFoundError):
        return []


def _subir(slug, original):
    """Sube el original una sola vez; el nombre cambia si el archivo cambia."""
    info = original.stat()
    nombre = f"{info.st_size}-{int(info.st_mtime)}{original.suffix.lower()}"
    remoto = f"{slug}/entrada/{nombre}"
    existentes = {Path(e.path).name: e.size for e in _listar(f"{slug}/entrada")}
    if existentes.get(nombre) != info.st_size:
        print(f"Subiendo {info.st_size / 1e6:.0f} MB a Modal...", flush=True)
        progreso.fase(f"Subiendo {info.st_size / 1e6:.0f} MB a Modal (solo la primera vez)")
        with volumen.batch_upload(force=True) as lote:
            lote.put_file(original, remoto)
    return remoto


def _descargar(remoto, salida, total):
    progreso.fase(f"Descargando {salida.name}", 0.0)
    parcial = salida.with_name(salida.name + ".parcial")
    total, hecho = total or 1, 0
    with parcial.open("wb") as f:
        for bloque in volumen.read_file(remoto):
            f.write(bloque)
            hecho += len(bloque)
            progreso.avance(hecho / total)
    parcial.replace(salida)


def componer(slug, base, items, salida):
    """Compone en Modal. Reutiliza el final.mp4 que dejó el render si sigue en el volumen."""
    with modal.enable_output(), app.run():
        remoto_base = f"{slug}/salida/{base.name}"
        if {Path(e.path).name: e.size for e in _listar(f"{slug}/salida")}.get(base.name) != base.stat().st_size:
            progreso.fase(f"Subiendo {base.name} ({base.stat().st_size / 1e6:.0f} MB) a Modal")
            with volumen.batch_upload(force=True) as lote:
                lote.put_file(base, remoto_base)
        clips = {Path(a).name: Path(a).read_bytes() for a, *_ in items}
        remoto_salida = f"{slug}/salida/{salida.name}"
        progreso.fase("Componiendo en Modal (8 núcleos)")
        cpu_componer.remote(remoto_base, clips, [(Path(a).name, t0, t1, alfa) for a, t0, t1, alfa in items],
                            remoto_salida, config.CARA_CENTRO)
        tam = {Path(e.path).name: e.size for e in _listar(f"{slug}/salida")}.get(salida.name)
        _descargar(remoto_salida, salida, tam)


def renderizar(slug, original, trabajos, filtro=None):
    with modal.enable_output(), app.run():
        entrada = _subir(slug, original)
        remotos = [(f"{slug}/salida/{salida.name}", tramos) for salida, tramos in trabajos]
        progreso.fase("Renderizando en Modal (8 núcleos)")
        cpu_renderizar.remote(entrada, remotos, filtro)
        tamanos = {Path(e.path).name: e.size for e in _listar(f"{slug}/salida")}
        for (salida, _), (remoto, _) in zip(trabajos, remotos):
            _descargar(remoto, salida, tamanos.get(salida.name))


def graficos(lote, carpeta):
    with modal.enable_output(), app.run():
        try:
            archivos = cpu_graficos.remote(lote)
        except Exception as e:
            raise ErrorPipeline(f"Remotion falló en Modal (prueba con --local): {str(e)[-1500:]}")
    for nombre, datos in archivos.items():
        (carpeta / nombre).write_bytes(datos)


def hyperframes(lote, carpeta):
    """Tarjetas HyperFrames: solo existen en Modal. Devuelve los fallos [{archivo, error}] (no bloquea)."""
    with modal.enable_output(), app.run():
        try:
            archivos = cpu_hyperframes.remote(lote)
        except Exception as e:
            raise ErrorPipeline(f"HyperFrames falló en Modal: {str(e)[-1500:]}")
    carpeta.mkdir(parents=True, exist_ok=True)
    log = archivos.pop("log.txt", b"").decode(errors="replace")
    resultado = json.loads(archivos.pop("resultado.json", b"{}") or b"{}")
    for nombre, datos in archivos.items():
        (carpeta / nombre).write_bytes(datos)
    (carpeta / "hyperframes.log").write_text(log)
    return resultado.get("fallos", [])


def limpiar(slug):
    """Borra del volumen los archivos de un video. Devuelve False si no había nada."""
    if not any(Path(e.path).name == slug for e in _listar("/")):
        return False
    volumen.remove_file(slug, recursive=True)
    return True
