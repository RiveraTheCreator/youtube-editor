"""Ejecuta en Modal. Es el único módulo del proyecto que conoce Modal."""
import shutil
import tempfile
from pathlib import Path

import modal

from .. import media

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


# --- Lado local ---

def transcribir(original, modelo, idioma):
    with tempfile.TemporaryDirectory() as tmp:
        audio = Path(tmp) / "audio.ogg"
        media.extraer_audio(original, audio)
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
        with volumen.batch_upload(force=True) as lote:
            lote.put_file(original, remoto)
    return remoto


def renderizar(slug, original, trabajos, filtro=None):
    with modal.enable_output(), app.run():
        entrada = _subir(slug, original)
        remotos = [(f"{slug}/salida/{salida.name}", tramos) for salida, tramos in trabajos]
        cpu_renderizar.remote(entrada, remotos, filtro)
        for (salida, _), (remoto, _) in zip(trabajos, remotos):
            parcial = salida.with_name(salida.name + ".parcial")
            with parcial.open("wb") as f:
                for bloque in volumen.read_file(remoto):
                    f.write(bloque)
            parcial.replace(salida)


def limpiar(slug):
    """Borra del volumen los archivos de un video. Devuelve False si no había nada."""
    if not any(Path(e.path).name == slug for e in _listar("/")):
        return False
    volumen.remove_file(slug, recursive=True)
    return True
