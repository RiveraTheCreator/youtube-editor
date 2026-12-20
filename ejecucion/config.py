"""Rutas y parámetros. Es el único lugar donde se leen variables de entorno."""
import os
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
TRABAJO = Path(os.environ.get("VA_TRABAJO", RAIZ / "trabajo"))
SIEMPRE_LOCAL = os.environ.get("VA_LOCAL") == "1"

RUIDO_DB = -35.0
SILENCIO_MINIMO = 0.8
MARGEN = 0.15
TRAMO_MINIMO = 0.3
IDIOMA = "es"

X264 = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18"]
VERTICAL = "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1"


class ErrorPipeline(Exception):
    """Fallo esperable, con un mensaje para quien opera el pipeline."""
