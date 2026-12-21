"""Arma un Short vertical: corte (con apertura), panel de cara, tarjetas HyperFrames, subtítulos por palabra y música.

El juicio (qué tarjetas, qué palabras resaltar, qué música) vive en trabajo/<slug>/shorts/<nombre>.json.
Aquí solo hay cálculo determinista y la orden de ffmpeg. Las tarjetas se renderizan en Modal.
"""
import re
from pathlib import Path

from . import config, media

ANCHO, ALTO = 1080, 1920
PANEL_Y, PANEL_H = 920, 1000          # panel de la cara: abajo
CARTA_H = round(ANCHO * 9 / 16)       # 608: la tarjeta 16:9 escalada a 1080 de ancho
CARTA_Y = (PANEL_Y - CARTA_H) // 2
LUFS, PICO = -14.0, -1.5
TP_OBJETIVO = -2.0   # margen sobre el pico permitido


def tramos_del_clip(clip, plan, quitar):
    """[(inicio, fin, etiqueta)] en orden de salida: apertura (si hay) y cuerpo sin silencios ni descartes."""
    t = []
    if plan.get("apertura"):
        t.append((plan["apertura"]["inicio"], plan["apertura"]["fin"], "apertura"))
    t += [(i, f, "cuerpo") for i, f in media.restar([(clip["inicio"], clip["fin"])], quitar) if f - i >= config.TRAMO_MINIMO]
    return t


def _rms_db(original, i, f):
    """Energía por tramos de 10 ms (dBFS) del audio original entre i y f."""
    import subprocess

    import numpy as np
    r = subprocess.run([media.ffmpeg_bin(), "-v", "error", "-nostdin", "-ss", f"{max(0.0, i):.3f}", "-t", f"{f - i:.3f}", "-i", str(original),
                        "-vn", "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], capture_output=True)
    x = np.frombuffer(r.stdout, dtype="<i2").astype(np.float32) / 32768.0
    n = len(x) // 160
    if n == 0:
        return np.array([])
    return 20 * np.log10(np.sqrt((x[: n * 160].reshape(n, 160) ** 2).mean(axis=1)) + 1e-9)


def refinar_borde(original, t, sentido, alcance=0.6, calma=0.07):
    """Mueve un corte a un instante en calma para no partir palabras.

    sentido=+1 (final del clip): sigue hacia adelante hasta una pausa y deja un poco de cola.
    sentido=-1 (inicio del clip): retrocede hasta la pausa anterior y deja un poco de aire.
    Si el habla no se detiene dentro del alcance, no mueve más de lo prudente (0.25 s hacia afuera).
    """
    a, b = (t - 0.25, t + alcance) if sentido > 0 else (t - alcance, t + 0.25)
    db = _rms_db(original, a, b)
    if len(db) < 10:
        return t
    habla, ruido = float(db.max()), float(max(db.min(), -80))
    umbral = max(ruido + 6.0, habla - 30.0)
    calma_n = round(calma / 0.01)
    quiet = db < umbral
    k0 = round((t - a) / 0.01)                      # posición de t dentro de la ventana
    rango = range(k0, len(db) - calma_n) if sentido > 0 else range(k0, calma_n - 1, -1)
    for k in rango:
        ok = quiet[k: k + calma_n].all() if sentido > 0 else quiet[k - calma_n + 1: k + 1].all()
        if ok:
            # final: el inicio de la calma + 60 ms de cola; inicio: el fin de la calma − 50 ms de aire
            return round(a + (k + 6) * 0.01, 3) if sentido > 0 else round(a + (k - 5) * 0.01, 3)
    return round(t + (0.25 if sentido > 0 else -0.25), 3)


def cola_minima(palabras, t):
    """Instante antes del cual un corte final en `t` partiría la última palabra.

    Whisper marca el fin de palabra antes del real (0.2–0.3 s; más en cifras y «%», que se dicen largas).
    Con poca señal sobre el ruido la energía no distingue habla de cuarto, así que el fin real se estima
    desde la transcripción, sin pasar de la siguiente palabra.
    """
    previas = [w for w in palabras if w["inicio"] <= t]
    if not previas:
        return t
    w = previas[-1]
    cola = 0.45 if any(c.isdigit() or c == "%" for c in w["p"]) else 0.30
    sig = [x["inicio"] for x in palabras if x["inicio"] > w["inicio"]]
    return min(w["fin"] + cola, (sig[0] - 0.10) if sig else 1e9)


def refinar_tramos(original, tramos, clip, plan, palabras=()):
    """Ajusta solo los bordes del clip (inicio y final de la apertura y del cuerpo); los cortes internos ya llevan margen."""
    res = list(tramos)
    for k, (i, f, et) in enumerate(res):
        if et == "apertura":
            ni, nf = refinar_borde(original, i, -1), refinar_borde(original, f, +1)
            nf = max(nf, cola_minima(palabras, f))
        else:
            ni = refinar_borde(original, i, -1) if abs(i - clip["inicio"]) < 0.05 else i
            nf = refinar_borde(original, f, +1) if abs(f - clip["fin"]) < 0.05 else f
            if abs(f - clip["fin"]) < 0.05:
                nf = max(nf, cola_minima(palabras, f))
        if (ni, nf) != (i, f):
            print(f"  borde ajustado ({et}): {i:.2f}→{ni:.2f}  {f:.2f}→{nf:.2f}")
        res[k] = (ni, nf, et)
    return res


def a_salida(t, tramos, parte="cuerpo"):
    """Segundo de salida de un instante del original, dentro de la parte indicada."""
    acum = 0.0
    for i, f, et in tramos:
        if et == parte and i - 0.001 <= t <= f + 0.001:
            return acum + (t - i)
        acum += f - i
    # cae en un corte: el instante vivo más cercano hacia adelante
    acum = 0.0
    for i, f, et in tramos:
        if et == parte and t < i:
            return acum
        acum += f - i
    return acum


def ventana(tarjeta, tramos):
    """(t0, t1) de salida de una tarjeta, según 'parte: apertura' o 'desde/hasta' (segundos del original)."""
    if tarjeta.get("parte") == "apertura":
        d = next(f - i for i, f, et in tramos if et == "apertura")
        return 0.0, d
    return a_salida(tarjeta["desde"], tramos), a_salida(tarjeta["hasta"], tramos)


def palabras_salida(trans, tramos):
    """[(texto, t0, t1)] en tiempo de salida, solo palabras completas dentro de cada tramo."""
    out, acum = [], 0.0
    ws = [w for s in trans for w in s.get("palabras", [])]
    for i, f, _ in tramos:
        for w in ws:
            if w["inicio"] >= i - 0.02 and w["fin"] <= f + 0.08:
                out.append((w["p"].strip(), acum + max(0.0, w["inicio"] - i), acum + min(f - i, w["fin"] - i)))
        acum += f - i
    return out


def bloques(palabras, max_pal=3, hueco=0.35):
    """Agrupa palabras en bloques de 1–3; corta en puntuación fuerte o pausa."""
    res, cur = [], []
    for p in palabras:
        if cur and (len(cur) >= max_pal or p[1] - cur[-1][2] > hueco):
            res.append(cur); cur = []
        cur.append(p)
        if re.search(r"[.?!,;:]$", p[0]):
            res.append(cur); cur = []
    if cur:
        res.append(cur)
    return res


def _ass_color(hex_):
    h = hex_.lstrip("#")
    return f"&H00{h[4:6]}{h[2:4]}{h[0:2]}&".upper()


def _t(s):
    h, r = divmod(max(0.0, s), 3600)
    m, r = divmod(r, 60)
    return f"{int(h)}:{int(m):02d}:{r:05.2f}"


def ass(palabras, acentos, kicker, huecos_kicker, marca, total):
    """Texto .ass: subtítulos por palabra abajo (sobre el pecho, nunca la boca) y un rótulo fijo arriba."""
    acc = _ass_color(marca["acento"])
    claves = {re.sub(r"\W", "", a.lower()) for a in acentos}
    cab = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {ANCHO}
PlayResY: {ALTO}
WrapStyle: 2

[V4+ Styles]
Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding
Style: Cap,Manrope ExtraBold,76,&H00FFFFFF&,&H00FFFFFF&,&HB0140C08&,&H00000000&,1,0,0,0,100,100,1,0,3,16,0,2,60,60,170,1
Style: Kick,Manrope ExtraBold,38,{acc},{acc},&H00000000&,&H00000000&,1,0,0,0,100,100,6,0,1,0,0,8,60,60,70,1

[Events]
Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text
"""
    ev = []
    bl = bloques(palabras)
    for k, b in enumerate(bl):
        ini = b[0][1]
        fin = min(b[-1][2] + 0.25, bl[k + 1][0][1] if k + 1 < len(bl) else total)
        texto = " ".join(
            ("{\\c" + acc + "}" + w.upper().rstrip(".,;:") + "{\\c&H00FFFFFF&}") if re.sub(r"\W", "", w.lower()) in claves
            else w.upper().rstrip(".,;:") for w, _, _ in b)
        ev.append(f"Dialogue: 1,{_t(ini)},{_t(fin)},Cap,,0,0,0,,{texto}")
    if kicker:
        for a, b in huecos_kicker:
            if b - a > 0.8:
                ev.append(f"Dialogue: 0,{_t(a)},{_t(b)},Kick,,0,0,0,,{kicker}")
    return cab + "\n".join(ev) + "\n"


def comando(original, tramos, tarjetas, hf_dir, ass_ruta, musica, total, salida, marca):
    """ffmpeg de una pasada: cortes -> panel de cara sobre fondo de marca -> tarjetas -> subtítulos; voz + música a −14 LUFS."""
    f, v, a = [], [], []
    for k, (i, fin, _) in enumerate(tramos):
        f.append(f"[0:v]trim={i:.3f}:{fin:.3f},setpts=PTS-STARTPTS[v{k}]")
        d = fin - i
        f.append(f"[0:a]atrim={i:.3f}:{fin:.3f},asetpts=PTS-STARTPTS,afade=t=in:d=0.02,afade=t=out:st={d - 0.04:.3f}:d=0.04[a{k}]")
        v.append(f"[v{k}]"); a.append(f"[a{k}]")
    n = len(tramos)
    f.append("".join(x for pair in zip(v, a) for x in pair) + f"concat=n={n}:v=1:a=1[vc][ac]")
    ancho_src = round(ALTO and 720 * ANCHO / PANEL_H)   # recorte con la proporción del panel, a la altura del original
    cx = config.CARA_CENTRO
    f.append(f"[vc]crop=w={ancho_src}:h=720:x='max(0,min(iw-{ancho_src},iw*{cx}-{ancho_src}/2))':y=0,scale={ANCHO}:{PANEL_H}:flags=lanczos[sp]")
    f.append(f"color=c={marca['fondo']}:s={ANCHO}x{ALTO}:r=30:d={total:.3f}[bg]")
    f.append(f"[bg][sp]overlay=0:{PANEL_Y}:shortest=0[b0]")
    actual = "b0"
    for j, (t0, t1, vert) in enumerate(tarjetas):
        alto, y = (PANEL_Y, 0) if vert else (CARTA_H, CARTA_Y)   # las verticales nacen de 1080x920
        f.append(f"[{j + 1}:v]scale={ANCHO}:{alto},setpts=PTS-STARTPTS+{t0:.3f}/TB,format=yuv420p[k{j}]")
        f.append(f"[{actual}][k{j}]overlay=0:{y}:eof_action=pass:enable='between(t,{t0:.3f},{t1:.3f})'[o{j}]")
        actual = f"o{j}"
    f.append(f"[{actual}]ass='{ass_ruta}':fontsdir='{config.ESTILO / 'fuentes'}'[vout]")
    ent = ["-i", original]
    for j in range(len(tarjetas)):
        ent += ["-i", f"{hf_dir}/tarjeta{j}.mp4"]
    if musica:
        k_m = len(tarjetas) + 1
        ent += ["-ss", str(musica["desde"]), "-i", musica["ruta"]]
        f.append(f"[ac]loudnorm=I=-16:TP=-3:LRA=7[voz]")
        f.append(f"[{k_m}:a]atrim=0:{total:.3f},asetpts=PTS-STARTPTS,loudnorm=I={-16 + musica.get('db', -18)}:TP=-8,"
                 f"afade=t=in:d=0.6,afade=t=out:st={total - 1.6:.3f}:d=1.6[mus]")
        f.append("[voz][mus]amix=inputs=2:duration=first:normalize=0[mix]")
        f.append(f"[mix]loudnorm=I={LUFS}:TP={TP_OBJETIVO}:LRA=9,alimiter=limit=0.8:attack=2:release=60:level=false[aout]")
    else:
        f.append(f"[ac]loudnorm=I={LUFS}:TP={TP_OBJETIVO}:LRA=9,alimiter=limit=0.8:attack=2:release=60:level=false[aout]")
    return ["-y", *ent, "-filter_complex", ";".join(f), "-map", "[vout]", "-map", "[aout]", "-r", "30",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k",
            "-ar", "48000", "-threads", "4", "-movflags", "+faststart", "-t", f"{total:.3f}", salida]
