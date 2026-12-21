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

# Gráficos (Remotion). Plantillas disponibles y cuáles se renderizan con transparencia (el resto es plano completo).
ESTILO = RAIZ / "estilo"
PLANTILLAS = {"titulo", "tablero", "cita", "tercio", "cifra", "barras", "linea", "dona",
              "pasos", "arbol", "ciclo", "tiempo", "captura", "plano",
              "clave", "frase", "cifra-mini", "lista-viva", "proceso", "etapas", "comparativa", "embudo",
              "definicion", "balanza"}
PLANTILLAS_ALFA = {"tercio", "clave", "frase", "cifra-mini", "lista-viva"}
# Recuadro de cara en el plano de gráfico, como fracción del cuadro (igual que en la galería).
CARA = {"x": 1667 / 1920, "y": 0.3546, "w": 230 / 1920, "h": 310 / 1080}
CARA_CENTRO = float(os.environ.get("VA_CARA_X", 0.43))  # dónde está tu cara en la toma: 0 izquierda, 1 derecha
NAVEGADOR = os.environ.get("VA_NAVEGADOR") or next(
    (r for r in ("/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome") if Path(r).exists()), "")

X264 = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18"]
VERTICAL = "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1"


class ErrorPipeline(Exception):
    """Fallo esperable, con un mensaje para quien opera el pipeline."""


def marca_hyperframes() -> dict:
    """Paleta y fuentes de estilo/marca.json en el formato de estilo/hyperframes/render.mjs."""
    import json, re
    marca = json.loads((ESTILO / "marca.json").read_text())
    tipos = (ESTILO / "src" / "tipos.ts").read_text()
    pal = next(m for m in re.finditer(r'id: "(\w+)", nombre: "[^"]*", fondo: "(#\w+)", tarjeta: "(#\w+)", texto: "(#\w+)", suave: "(#\w+)", acento: "(#\w+)"', tipos) if m.group(1) == marca["paleta"])
    par = next(m for m in re.finditer(r'id: "(\w+)", nombre: "[^"]*", titulo: "(\w+)", cuerpo: "(\w+)"', tipos) if m.group(1) == marca["fuentes"])
    sep = lambda n: re.sub(r"(?<!^)(?=[A-Z])", "+", n)  # DMSans -> DM+Sans (nombre de Google Fonts)
    return {"fondo": pal.group(2), "tarjeta": pal.group(3), "texto": pal.group(4), "suave": pal.group(5), "acento": pal.group(6),
            "titulo": sep(par.group(2)), "cuerpo": sep(par.group(3))}
