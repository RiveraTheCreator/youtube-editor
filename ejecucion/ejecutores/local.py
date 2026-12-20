"""Ejecuta en esta máquina."""
import tempfile
from pathlib import Path

from .. import media

NOMBRE = "local"


def transcribir(original, modelo, idioma):
    from faster_whisper import WhisperModel  # import tardío: no se carga si no se usa

    m = WhisperModel(modelo or "small", device="cpu", compute_type="int8")
    segmentos, _ = m.transcribe(str(original), language=idioma,
                                word_timestamps=True, vad_filter=True)
    return media.segmentos_a_datos(segmentos)


def renderizar(slug, original, trabajos, filtro=None):
    for salida, tramos in trabajos:
        with tempfile.TemporaryDirectory(dir=salida.parent, prefix=".tmp-") as tmp:
            media.unir(original, tramos, salida, Path(tmp) / "partes", filtro)
