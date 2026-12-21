"""ffmpeg y cálculo de tramos. No sabe de carpetas de trabajo ni de dónde corre."""
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

from . import config, progreso
from .config import X264, ErrorPipeline


def ffmpeg_bin():
    ruta = shutil.which("ffmpeg")
    if ruta:
        return ruta
    try:
        import imageio_ffmpeg
    except ImportError:
        raise ErrorPipeline("No hay ffmpeg. Instala: pip install -r requirements.txt")
    return imageio_ffmpeg.get_ffmpeg_exe()


def _correr(args):
    return subprocess.run([ffmpeg_bin(), "-hide_banner", "-nostdin", *map(str, args)],
                          capture_output=True, text=True, errors="replace")


def ffmpeg(*args):
    r = _correr(args)
    if r.returncode != 0:
        raise ErrorPipeline("ffmpeg falló:\n" + r.stderr[-2000:])
    return r.stderr


def ffmpeg_con_progreso(args, total):
    """Como ffmpeg(), pero informa el avance (0 a 1) según el tiempo de salida procesado."""
    with tempfile.TemporaryFile(mode="w+", errors="replace") as err:
        p = subprocess.Popen([ffmpeg_bin(), "-hide_banner", "-nostdin", "-nostats", "-progress", "pipe:1", *map(str, args)],
                             stdout=subprocess.PIPE, stderr=err, text=True)
        for linea in p.stdout:
            if linea.startswith("out_time_us="):
                try:
                    progreso.avance(int(linea.split("=")[1]) / 1e6 / total)
                except ValueError:
                    pass
        if p.wait() != 0:
            err.seek(0)
            raise ErrorPipeline("ffmpeg falló:\n" + err.read()[-2000:])


def _info(ruta):
    return _correr(["-i", ruta]).stderr  # sin salida ffmpeg devuelve error, pero describe el archivo


def duracion(ruta):
    m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", _info(ruta))
    if not m:
        raise ErrorPipeline(f"No pude leer la duración de {ruta}")
    return int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3])


def formato(ruta):
    """Lo que debe coincidir entre archivos para unirlos sin recodificar."""
    pistas = []
    for linea in _info(ruta).splitlines():
        m = re.search(r"Stream #\S+.*?: (Video|Audio): (.*)", linea)
        if not m:
            continue
        tipo, resto = m[1], m[2]
        codec = resto.split()[0].rstrip(",")
        if tipo == "Video":
            tam = re.search(r", (\d{2,5}x\d{2,5})", resto)
            fps = re.search(r"([\d.]+k?) fps", resto)
            pix = re.search(r", (yuv\w+|nv12|rgb\w*|gbrp\w*)", resto)
            pistas.append((tipo, codec, tam and tam[1], fps and fps[1], pix and pix[1]))
        else:
            hz = re.search(r"(\d+) Hz, ([^,]+)", resto)
            pistas.append((tipo, codec, hz and hz[1], hz and hz[2]))
    return pistas


def _lista_concat(lista, rutas):
    lineas = ("file '%s'\n" % str(Path(r).resolve()).replace("'", "'\\''") for r in rutas)
    Path(lista).write_text("".join(lineas), encoding="utf-8")


def concatenar_sin_recodificar(entradas, salida):
    formatos = [formato(e) for e in entradas]
    for ruta, f in zip(entradas[1:], formatos[1:]):
        if f != formatos[0]:
            raise ErrorPipeline(f"No coincide la configuración de grabación:\n"
                                f"  {entradas[0].name}: {formatos[0]}\n  {ruta.name}: {f}")
    lista = salida.with_suffix(".lista.txt")
    _lista_concat(lista, entradas)
    try:
        ffmpeg("-y", "-f", "concat", "-safe", "0", "-i", lista,
               "-map", "0:v", "-map", "0:a?", "-c", "copy", salida)
    finally:
        lista.unlink()


def extraer_audio(entrada, salida):
    """Audio mono comprimido: es lo único que hace falta para transcribir."""
    ffmpeg("-y", "-i", entrada, "-vn", "-ac", "1", "-ar", "16000",
           "-c:a", "libopus", "-b:a", "32k", salida)


def unir(entrada, tramos, salida, tmp, filtro=None):
    """Renderiza cada tramo y los concatena. Audio PCM intermedio para no acumular desfase."""
    if not tramos:
        raise ErrorPipeline("No queda nada que renderizar.")
    tmp.mkdir(parents=True, exist_ok=True)
    partes = []
    for i, (ini, fin) in enumerate(tramos):
        parte = tmp / f"{i:04d}.mkv"
        vf = ["-vf", filtro] if filtro else []
        ffmpeg("-y", "-ss", f"{ini:.3f}", "-t", f"{fin - ini:.3f}", "-i", entrada, *vf,
               *X264, "-pix_fmt", "yuv420p", "-c:a", "pcm_s16le", parte)
        partes.append(parte)
        progreso.avance((i + 1) / len(tramos))
    lista = tmp / "lista.txt"
    _lista_concat(lista, partes)
    ffmpeg("-y", "-f", "concat", "-safe", "0", "-i", lista,
           "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", salida)
    shutil.rmtree(tmp)


def segmentos_a_datos(segmentos):
    """Convierte la salida de faster-whisper a la estructura de transcripcion.json."""
    return [{"inicio": round(s.start, 2), "fin": round(s.end, 2), "texto": s.text.strip(),
             "palabras": [{"inicio": round(w.start, 2), "fin": round(w.end, 2), "p": w.word.strip()}
                          for w in (s.words or [])]}
            for s in segmentos]


# --- Tramos. Todos los tiempos son segundos del video original. ---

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


def a_tiempo_final(t, tramos):
    """Dónde cae el segundo `t` del original en el video ya cortado."""
    return sum(max(0.0, min(t, fin) - ini) for ini, fin in tramos)


def superponer_graficos(base, items, salida, cara_centro=None):
    """Pone cada gráfico sobre `base` en su instante. items: [(archivo, t0, t1, con_alfa)] en segundos del video final.

    Los planos opacos tapan el cuadro y recortan tu cara de la propia base dentro del recuadro.
    Los gráficos con transparencia solo se superponen.
    """
    tam = next(p[2] for p in formato(base) if p[0] == "Video")
    ancho, alto = (int(v) for v in tam.split("x"))
    c = config.CARA
    cw, ch = round(c["w"] * ancho) // 2 * 2, round(c["h"] * alto) // 2 * 2
    cx, cy = round(c["x"] * ancho), round(c["y"] * alto)
    opacos = sum(1 for it in items if not it[3])
    etiquetas = ["b"] + [f"c{i}" for i in range(opacos)]
    f = [f"[0:v]split={len(etiquetas)}" + "".join(f"[{e}]" for e in etiquetas)] if opacos else ["[0:v]null[b]"]
    actual, usados = "b", 0
    for i, (_, t0, t1, alfa) in enumerate(items):
        habilitar = f"enable='between(t,{t0:.3f},{t1:.3f})'"
        f.append(f"[{i + 1}:v]setpts=PTS-STARTPTS+{t0:.3f}/TB,scale={ancho}:{alto},format={'yuva444p' if alfa else 'yuv420p'}[g{i}]")
        f.append(f"[{actual}][g{i}]overlay=0:0:eof_action=pass:format=auto:{habilitar}[o{i}]")
        actual = f"o{i}"
        if not alfa:
            # recorte de la cara: 65 % del alto, con la proporción del recuadro, centrado en CARA_CENTRO
            f.append(f"[c{usados}]crop=w='ih*0.65*{cw}/{ch}':h='ih*0.65':x='(iw-ow)*{config.CARA_CENTRO if cara_centro is None else cara_centro}':y='ih*0.04',"
                     f"scale={cw}:{ch}[f{i}]")
            f.append(f"[{actual}][f{i}]overlay={cx}:{cy}:{habilitar}[p{i}]")
            actual, usados = f"p{i}", usados + 1
    entradas = ["-i", base]
    for it in items:
        entradas += ["-i", it[0]]
    progreso.fase("Componiendo el video con los gráficos", 0.0)
    ffmpeg_con_progreso(["-y", *entradas, "-filter_complex", ";".join(f), "-map", f"[{actual}]", "-map", "0:a?",
                         *X264, "-pix_fmt", "yuv420p", "-c:a", "copy", "-movflags", "+faststart", salida], duracion(base))
