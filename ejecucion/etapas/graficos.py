import json

from .. import config, contratos, ejecutores, media, progreso
from ..config import ErrorPipeline
from ..trabajo import Trabajo

AYUDA = "renderiza los gráficos de graficos.json y los pone sobre final.mp4 (en Modal; --local aquí)"
MINIMO = 1.5  # segundos finales; un gráfico más corto no se alcanza a leer


def argumentos(p):
    p.add_argument("--local", action="store_true", help="no usar Modal")


def _tramos_finales(t):
    return [(x["inicio"], x["fin"]) for x in t.leer("cortes.json")]


def planear(t, graficos, tramos):
    """Pasa cada gráfico de segundos del original a segundos del video cortado."""
    plan = []
    for i, g in enumerate(graficos):
        t0, t1 = media.a_tiempo_final(g["inicio"], tramos), media.a_tiempo_final(g["fin"], tramos)
        if t1 - t0 < MINIMO:
            print(f"AVISO: se omite {g['plantilla']} ({g['inicio']}-{g['fin']} s): casi todo cae en un corte.")
            continue
        datos = dict(g["datos"])
        if g.get("cues"):  # momentos en que dices cada ítem, en segundos desde que empieza el gráfico (video cortado)
            datos["cues"] = [round(max(0.0, media.a_tiempo_final(c, tramos) - t0), 2) for c in g["cues"]]
        plan.append({"n": i, "plantilla": g["plantilla"], "datos": datos, "t0": t0, "t1": t1})
    return plan


def ejecutar(a):
    t = Trabajo(a.slug)
    marca_ruta = config.ESTILO / "marca.json"
    if not marca_ruta.exists():
        raise ErrorPipeline("Falta estilo/marca.json: elige tu estilo en la galería (cd estilo && npx vite).")
    base = t.ruta("final.mp4")
    if not base.exists():
        raise ErrorPipeline("Falta final.mp4: corre la etapa render antes.")
    graficos = contratos.cargar(t, "graficos.json")
    plan = planear(t, graficos, _tramos_finales(t))
    if not plan:
        raise ErrorPipeline("No hay gráficos que renderizar.")

    marca = json.loads(marca_ruta.read_text(encoding="utf-8"))
    carpeta = t.ruta("graficos")
    carpeta.mkdir(exist_ok=True)
    lote = []
    for p in plan:
        alfa = p["plantilla"] in config.PLANTILLAS_ALFA
        p["archivo"] = carpeta / f"{p['n']:02d}-{p['plantilla']}.{'mov' if alfa else 'mp4'}"
        p["alfa"] = alfa
        lote.append({"id": p["plantilla"], "salida": p["archivo"].name, "alfa": alfa,
                     "duracion": round(p["t1"] - p["t0"], 3), "props": {"marca": marca, "datos": p["datos"]}})

    ejecutor = ejecutores.elegir(a.local)
    progreso.fase(f"Renderizando {len(lote)} gráficos con Remotion ({ejecutor.NOMBRE})")
    ejecutor.graficos(lote, carpeta)

    salida = t.ruta("final_graficos.mp4")
    ejecutor.componer(a.slug, base, [(p["archivo"], p["t0"], p["t1"], p["alfa"]) for p in plan], salida)
    print(f"{salida} ({media.duracion(salida):.1f} s, {len(plan)} gráficos, {ejecutor.NOMBRE})")
    return t, ejecutor.NOMBRE
