"""Funciones que corren en Modal. Las llaman transcribir.py, renderizar.py y clips.py."""
import shutil
from pathlib import Path

import modal

import comun

DATOS = Path("/datos")
GPU = ["T4", "L4", "A10"]  # la primera con capacidad libre
volumen = modal.Volume.from_name("video-automations", create_if_missing=True)

_libs = "/usr/local/lib/python3.12/site-packages/nvidia"
imagen = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("ffmpeg")
    .pip_install("faster-whisper", "av<17", "nvidia-cublas-cu12", "nvidia-cudnn-cu12==9.*")
    .env({"LD_LIBRARY_PATH": f"{_libs}/cublas/lib:{_libs}/cudnn/lib"})
    .add_local_python_source("comun", "modal_app")
)
app = modal.App("video-automations", image=imagen)


@app.function(gpu=GPU, cpu=2, memory=8192, timeout=3600, volumes={DATOS: volumen})
def transcribir(audio: bytes, modelo: str, idioma: str):
    from faster_whisper import WhisperModel

    ruta = Path("/tmp/audio.ogg")
    ruta.write_bytes(audio)
    m = WhisperModel(modelo, device="cuda", compute_type="float16",
                     download_root=str(DATOS / "modelos"))
    datos = comun.segmentos_a_datos(
        m.transcribe(str(ruta), language=idioma, word_timestamps=True, vad_filter=True)[0])
    volumen.commit()
    return datos


# Sin GPU: los contenedores de Modal no traen libnvidia-encode (NVENC), así que x264 con más núcleos.
@app.function(cpu=8, memory=16384, timeout=3600, volumes={DATOS: volumen})
def renderizar(entrada: str, trabajos: list, filtro: str | None = None):
    """trabajos: [(ruta_salida_en_volumen, tramos)]."""
    volumen.reload()
    for salida, tramos in trabajos:
        local = Path("/tmp/salida.mp4")
        comun.unir(DATOS / entrada, tramos, local, Path("/tmp/partes"), filtro)
        (DATOS / salida).parent.mkdir(parents=True, exist_ok=True)
        shutil.move(local, DATOS / salida)
    volumen.commit()
