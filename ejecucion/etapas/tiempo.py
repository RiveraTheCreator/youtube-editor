from .. import media
from ..trabajo import Trabajo

AYUDA = "convierte segundos del original a tiempo del video final (para capítulos)"


def argumentos(p):
    p.add_argument("segundos", nargs="+", type=float)


def ejecutar(a):
    t = Trabajo(a.slug)
    tramos = [(x["inicio"], x["fin"]) for x in t.leer("cortes.json")]
    for s in a.segundos:
        final = media.a_tiempo_final(s, tramos)
        minutos, resto = divmod(int(final), 60)
        print(f"{s:.2f} s original -> {minutos:02d}:{resto:02d} ({final:.2f} s)")
    return None, "local"
