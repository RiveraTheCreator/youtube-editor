"""Utilidades compartidas. Todos los tiempos son segundos del video original."""
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
TRABAJO = Path(os.environ.get("VA_TRABAJO", RAIZ / "trabajo"))

X264 = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18"]


def usar_local(bandera):
    return bandera or os.environ.get("VA_LOCAL") == "1"


def segmentos_a_datos(segmentos):
    return [{"inicio": round(s.start, 2), "fin": round(s.end, 2), "texto": s.text.strip(),
             "palabras": [{"inicio": round(w.start, 2), "fin": round(w.end, 2), "p": w.word.strip()}
                          for w in (s.words or [])]}
            for s in segmentos]


def ffmpeg_bin():
    ruta = shutil.which("ffmpeg")
    if ruta:
        return ruta
    try:
        import imageio_ffmpeg
    except ImportError:
        sys.exit("No hay ffmpeg. Instala: pip install -r requirements.txt")
    return imageio_ffmpeg.get_ffmpeg_exe()


def ffmpeg(*args):
    r = subprocess.run([ffmpeg_bin(), "-hide_banner", "-nostdin", *map(str, args)],
                       capture_output=True, text=True, errors="replace")
    if r.returncode != 0:
        sys.exit("ffmpeg falló:\n" + r.stderr[-2000:])
    return r.stderr


def duracion(ruta):
    r = subprocess.run([ffmpeg_bin(), "-hide_banner", "-i", str(ruta)],
                       capture_output=True, text=True, errors="replace")
    m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", r.stderr)
    if not m:
        sys.exit(f"No pude leer la duración de {ruta}")
    return int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3])


def carpeta(slug):
    d = TRABAJO / slug
    if not (d / "meta.json").exists():
        sys.exit(f"No existe el trabajo '{slug}'. Corre ingestar.py primero.")
    return d


def leer(ruta):
    ruta = Path(ruta)
    if not ruta.exists():
        sys.exit(f"Falta {ruta}. Revisa la directiva del paso anterior.")
    return json.loads(ruta.read_text(encoding="utf-8"))


def guardar(ruta, datos):
    Path(ruta).write_text(json.dumps(datos, ensure_ascii=False, indent=2), encoding="utf-8")


def original(d):
    return Path(leer(d / "meta.json")["original"])


def restar(base, quitar):
    """Devuelve los tramos de `base` (inicio, fin) que no caen en `quitar`."""
    resultado = []
    for ini, fin in base:
        actual = ini
        for q_ini, q_fin in sorted(quitar):
            if q_fin <= actual or q_ini >= fin:
                continue
            if q_ini > actual:
                resultado.append((actual, q_ini))
            actual = max(actual, q_fin)
        if actual < fin:
            resultado.append((actual, fin))
    return resultado


def recortar_silencios(silencios, margen):
    """Deja `margen` segundos de aire a cada lado para no cortar sílabas."""
    return [(s["inicio"] + margen, s["fin"] - margen)
            for s in silencios if s["fin"] - s["inicio"] > 2 * margen]


def unir(entrada, tramos, salida, tmp, filtro=None):
    """Renderiza cada tramo y los concatena. Audio PCM intermedio para no acumular desfase."""
    if not tramos:
        sys.exit("No queda nada que renderizar.")
    tmp.mkdir(parents=True, exist_ok=True)
    partes = []
    for i, (ini, fin) in enumerate(tramos):
        parte = tmp / f"{i:04d}.mkv"
        vf = ["-vf", filtro] if filtro else []
        ffmpeg("-y", "-ss", f"{ini:.3f}", "-t", f"{fin - ini:.3f}", "-i", entrada, *vf,
               *X264, "-pix_fmt", "yuv420p",
               "-c:a", "pcm_s16le", parte)
        partes.append(parte)
    lista = tmp / "lista.txt"
    lista.write_text("".join(f"file '{p.name}'\n" for p in partes), encoding="utf-8")
    ffmpeg("-y", "-f", "concat", "-safe", "0", "-i", lista,
           "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", salida)
    shutil.rmtree(tmp)
