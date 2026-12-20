"""ffmpeg y cálculo de tramos. No sabe de carpetas de trabajo ni de dónde corre."""
import re
import shutil
import subprocess
from pathlib import Path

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
