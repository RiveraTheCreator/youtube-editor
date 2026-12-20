from .. import config, contratos, media
from ..trabajo import Trabajo

AYUDA = "combina silencios y descartes en cortes.json"


def argumentos(p):
    p.add_argument("--margen", type=float, default=config.MARGEN)
    p.add_argument("--minimo-tramo", type=float, default=config.TRAMO_MINIMO)
    p.add_argument("--sin-silencios", action="store_true")


def ejecutar(a):
    t = Trabajo(a.slug)
    total = t.duracion
    quitar = [(x["inicio"], x["fin"]) for x in contratos.cargar(t, "descartes.json")]
    if not a.sin_silencios:
        quitar += media.recortar_silencios(t.leer("silencios.json"), a.margen)
    tramos = [(i, f) for i, f in media.restar([(0.0, total)], quitar) if f - i >= a.minimo_tramo]
    final = sum(f - i for i, f in tramos)
    t.guardar("cortes.json", [{"inicio": round(i, 3), "fin": round(f, 3)} for i, f in tramos])
    print(f"{len(tramos)} tramos. Original {total:.1f} s -> final {final:.1f} s "
          f"(se quita {100 * (1 - final / total):.0f} %)")
    return t, "local"
