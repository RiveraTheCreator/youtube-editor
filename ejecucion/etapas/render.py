from .. import contratos, ejecutores, media
from ..trabajo import Trabajo

AYUDA = "genera final.mp4 (en Modal; --local aquí)"


def argumentos(p):
    p.add_argument("--local", action="store_true", help="no usar Modal")


def ejecutar(a):
    t = Trabajo(a.slug)
    tramos = [(x["inicio"], x["fin"]) for x in t.leer("cortes.json")]
    if t.ruta("graficos.json").exists():
        contratos.cargar(t, "graficos.json")  # falla ahora, no después, si está mal
        print("Hay graficos.json: al terminar corre la etapa 'graficos' para ponerlos.")
    salida = t.ruta("final.mp4")
    ejecutor = ejecutores.elegir(a.local)
    ejecutor.renderizar(a.slug, t.original, [(salida, tramos)])
    print(f"{salida} ({media.duracion(salida):.1f} s, {ejecutor.NOMBRE})")
    return t, ejecutor.NOMBRE
