from .. import config, contratos, ejecutores, media, shorts
from ..trabajo import Trabajo

AYUDA = "genera los clips verticales de clips.json (en Modal; --local aquí)"


def argumentos(p):
    p.add_argument("--margen", type=float, default=config.MARGEN)
    p.add_argument("--local", action="store_true", help="no usar Modal")
    p.add_argument("--todos", action="store_true", help="renderizar también los no aprobados (por defecto solo los aprobados en el portal)")


def ejecutar(a):
    t = Trabajo(a.slug)
    clips = contratos.cargar(t, "clips.json")
    if not a.todos:
        clips = shorts.aprobados(t, clips)
        if not clips:
            raise config.ErrorPipeline("Ningún clip tiene banderazo. Apruébalos en la pestaña Shorts del portal (o usa --todos).")
    trans = t.leer("transcripcion.json") if t.ruta("transcripcion.json").exists() else []
    quitar = []
    if t.ruta("descartes.json").exists():
        quitar += [(x["inicio"], x["fin"]) for x in contratos.cargar(t, "descartes.json")]
    if t.ruta("silencios.json").exists():
        quitar += media.recortar_silencios(t.leer("silencios.json"), a.margen)

    t.ruta("clips").mkdir(exist_ok=True)
    trabajos = []
    for c in clips:
        tramos = [(i, f) for i, f in media.restar([(c["inicio"], c["fin"])], quitar)
                  if f - i >= config.TRAMO_MINIMO]
        for aviso in shorts.revisar(c, trans, tramos):
            print(f"AVISO {c['nombre']}: {aviso}")
        trabajos.append((t.ruta("clips") / f"{c['nombre']}.mp4", tramos))

    ejecutor = ejecutores.elegir(a.local)
    ejecutor.renderizar(a.slug, t.original, trabajos, config.VERTICAL)
    for salida, _ in trabajos:
        seg = media.duracion(salida)
        print(f"{salida} ({seg:.1f} s)" + ("  AVISO: supera 60 s" if seg > 60 else ""))
    return t, ejecutor.NOMBRE
