"""Ejecuta en esta máquina."""
import json
import shutil
import subprocess
import tempfile
from pathlib import Path

from .. import config, media, progreso
from ..config import ErrorPipeline

NOMBRE = "local"


def transcribir(original, modelo, idioma):
    from faster_whisper import WhisperModel  # import tardío: no se carga si no se usa

    m = WhisperModel(modelo or "small", device="cpu", compute_type="int8")
    segmentos, _ = m.transcribe(str(original), language=idioma,
                                word_timestamps=True, vad_filter=True)
    return media.segmentos_a_datos(segmentos)


def renderizar(slug, original, trabajos, filtro=None):
    progreso.fase("Renderizando en esta máquina", 0.0)
    for salida, tramos in trabajos:
        with tempfile.TemporaryDirectory(dir=salida.parent, prefix=".tmp-") as tmp:
            media.unir(original, tramos, salida, Path(tmp) / "partes", filtro)


def graficos(lote, carpeta):
    """Renderiza los gráficos con Remotion (Node + Chromium de esta máquina) en `carpeta`."""
    if not shutil.which("node") or not (config.ESTILO / "node_modules").exists():
        raise ErrorPipeline("Falta Node o 'npm install' en estilo/.")
    with tempfile.TemporaryDirectory() as tmp:
        archivo = f"{tmp}/lote.json"
        open(archivo, "w", encoding="utf-8").write(json.dumps(lote))
        r = subprocess.run(["node", "render_lote.mjs", archivo, str(carpeta), config.NAVEGADOR],
                           cwd=config.ESTILO, text=True, capture_output=True)
    if r.returncode != 0:
        raise ErrorPipeline("Remotion falló:\n" + (r.stdout + r.stderr)[-2000:])


def componer(slug, base, items, salida):
    """Pone los gráficos sobre `base` con ffmpeg en esta máquina."""
    media.superponer_graficos(base, items, salida)


def hyperframes(lote, carpeta):
    raise ErrorPipeline("HyperFrames solo se renderiza en Modal (Node 22 no se instala en tu máquina).")
