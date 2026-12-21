import json
import shutil
import subprocess

from .. import config, contratos, ejecutores, media, progreso, shorts
from .. import short as sh
from ..config import ErrorPipeline
from ..trabajo import Trabajo

AYUDA = "arma un Short vertical aprobado (tarjetas HyperFrames en Modal, subtítulos por palabra, música)"


def argumentos(p):
    p.add_argument("nombre", help="nombre del clip en clips.json (con banderazo)")
    p.add_argument("--sin-tarjetas", action="store_true", help="no renderizar tarjetas HyperFrames")
    p.add_argument("--sin-musica", action="store_true")
    p.add_argument("--reusar", action="store_true", help="reutiliza las tarjetas ya renderizadas (no vuelve a llamar a Modal)")


def medir(ruta):
    """LUFS integrados y true peak del archivo final."""
    r = subprocess.run([media.ffmpeg_bin(), "-hide_banner", "-nostats", "-i", str(ruta), "-af", "ebur128=peak=true", "-f", "null", "-"],
                       capture_output=True, text=True, errors="replace").stderr
    resumen = r[r.rfind("Summary:"):]
    import re
    i = re.search(r"I:\s+(-?[\d.]+) LUFS", resumen)
    p = re.search(r"Peak:\s+(-?[\d.]+) dBFS", resumen)
    return float(i.group(1)), float(p.group(1))


def ejecutar(a):
    t = Trabajo(a.slug)
    clips = contratos.cargar(t, "clips.json")
    clip = next((c for c in clips if c["nombre"] == a.nombre), None)
    if clip is None:
        raise ErrorPipeline(f"No existe el clip {a.nombre} en clips.json")
    if not shorts.aprobados(t, [clip]):
        raise ErrorPipeline(f"{a.nombre} no tiene banderazo (apruébalo en la pestaña Shorts).")
    plan_ruta = t.ruta("shorts") / f"{a.nombre}.json"
    if not plan_ruta.exists():
        raise ErrorPipeline(f"Falta el plan {plan_ruta}")
    plan = json.loads(plan_ruta.read_text())
    trans = t.leer("transcripcion.json")
    marca = config.marca_hyperframes()

    quitar = []
    if t.ruta("descartes.json").exists():
        quitar += [(x["inicio"], x["fin"]) for x in contratos.cargar(t, "descartes.json")]
    if t.ruta("silencios.json").exists():
        quitar += media.recortar_silencios(t.leer("silencios.json"), config.MARGEN)
    tramos = sh.tramos_del_clip(clip, plan, quitar)
    print("Ajustando los bordes del corte a pausas del habla…")
    tramos = sh.refinar_tramos(t.original, tramos, clip, plan, shorts.palabras(trans))
    total = sum(f - i for i, f, _ in tramos)
    for aviso in shorts.revisar(clip, trans, [(i, f) for i, f, e in tramos if e == "cuerpo"]):
        print(f"AVISO {a.nombre}: {aviso}")
    print(f"Duración del Short: {total:.1f} s")

    base = t.ruta("shorts") / a.nombre
    (base / "hf").mkdir(parents=True, exist_ok=True)
    tarjetas = [] if a.sin_tarjetas else plan.get("tarjetas", [])
    ventanas = [sh.ventana(x, tramos) for x in tarjetas]
    for x, w in zip(tarjetas, ventanas):   # cues: instantes del original en que dices cada ítem -> segundos desde que abre la tarjeta
        if x.get("cues"):
            x["slots"]["cues"] = ",".join(f"{max(0.0, sh.a_salida(c, tramos) - w[0]):.2f}" for c in x["cues"])
    cat = {c["id"]: c for c in json.loads((config.ESTILO / "hyperframes/catalogo.json").read_text())}
    vertical = [cat[x["id"]].get("formato") == "vertical" for x in tarjetas]

    # 1) tarjetas HyperFrames: siempre en Modal. Si fallan, el Short sale sin ellas (nunca bloquea).
    if tarjetas and a.reusar and all((base / 'hf' / f'tarjeta{j}.mp4').exists() for j in range(len(tarjetas))):
        print('Se reutilizan las tarjetas ya renderizadas.')
    elif tarjetas:
        lote = {"marca": marca, "tarjetas": [
            {"archivo": cat[x["id"]]["archivo"], "slots": x["slots"], "segundos": round(w[1] - w[0] + 0.2, 2),
             "alfa": False, "salida": f"tarjeta{j}.mp4"} for j, (x, w) in enumerate(zip(tarjetas, ventanas))]}
        progreso.fase("Renderizando tarjetas HyperFrames en Modal", 0.0)
        try:
            fallos = ejecutores.elegir(False).hyperframes(lote, base / "hf")
        except ErrorPipeline as e:
            print(f"AVISO: HyperFrames falló, el Short sale sin tarjetas: {e}")
            fallos = [x["salida"] for x in lote["tarjetas"]]
        ok = [j for j in range(len(tarjetas)) if not (base / "hf" / f"tarjeta{j}.mp4").exists() or f"tarjeta{j}.mp4" in str(fallos)]
        for j in sorted(ok, reverse=True):
            print(f"AVISO: se omite la tarjeta {tarjetas[j]['id']}")
            del tarjetas[j], ventanas[j], vertical[j]
        # renombrar para que queden contiguas
        vivas = [p for p in sorted((base / "hf").glob("tarjeta*.mp4"))]
        for k, p in enumerate(vivas):
            p.rename(base / "hf" / f"_t{k}.mp4")
        for k in range(len(vivas)):
            (base / "hf" / f"_t{k}.mp4").rename(base / "hf" / f"tarjeta{k}.mp4")

    # 2) subtítulos por palabra y rótulo
    palabras = sh.palabras_salida(trans, tramos)
    huecos, cursor = [], 0.0
    for t0, t1 in sorted(ventanas):
        huecos.append((cursor, t0)); cursor = t1
    huecos.append((cursor, total))
    (base / "subtitulos.ass").write_text(sh.ass(palabras, plan.get("acentos", []), plan.get("kicker", ""), huecos, marca, total))

    # 3) música (opcional)
    musica = None
    if plan.get("musica") and not a.sin_musica and (config.RAIZ / plan["musica"]["archivo"]).exists():
        musica = {"ruta": str(config.RAIZ / plan["musica"]["archivo"]), "desde": plan["musica"].get("desde", 0), "db": plan["musica"].get("db", -18)}

    # 4) composición final: ligera, una pasada de ffmpeg
    salida = t.ruta("clips") / f"{a.nombre}.mp4"
    t.ruta("clips").mkdir(exist_ok=True)
    progreso.fase("Componiendo el Short", 0.0)
    media.ffmpeg_con_progreso(sh.comando(t.original, tramos, [(w[0], w[1], v) for w, v in zip(ventanas, vertical)], base / "hf", str(base / "subtitulos.ass"), musica, total, salida, marca), total)
    lufs, pico = medir(salida)
    print(f"{salida} ({media.duracion(salida):.1f} s)  {lufs:.1f} LUFS  pico {pico:.1f} dBFS")
    if abs(lufs - sh.LUFS) > 1.0 or pico > sh.PICO + 0.3:
        print(f"AVISO: volumen fuera de objetivo ({sh.LUFS} LUFS, pico ≤ {sh.PICO})")
    return t, "modal+local"
