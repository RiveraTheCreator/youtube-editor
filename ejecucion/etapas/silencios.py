import re

from .. import config, media
from ..trabajo import Trabajo

AYUDA = "detecta silencios"


def argumentos(p):
    p.add_argument("--ruido", type=float, default=config.RUIDO_DB, help="umbral en dB")
    p.add_argument("--minimo", type=float, default=config.SILENCIO_MINIMO, help="segundos")


def ejecutar(a):
    t = Trabajo(a.slug)
    log = media.ffmpeg("-i", t.original, "-vn", "-af",
                       f"silencedetect=noise={a.ruido}dB:d={a.minimo}", "-f", "null", "-")
    inicios = [max(0.0, float(x)) for x in re.findall(r"silence_start: (-?[\d.]+)", log)]
    fines = [float(x) for x in re.findall(r"silence_end: (-?[\d.]+)", log)]
    if len(fines) < len(inicios):  # silencio que llega hasta el final
        fines.append(t.duracion)
    datos = [{"inicio": i, "fin": f} for i, f in zip(inicios, fines)]
    t.guardar("silencios.json", datos)
    print(f"{len(datos)} silencios, {sum(s['fin'] - s['inicio'] for s in datos):.1f} s en total")
    return t, "local"
