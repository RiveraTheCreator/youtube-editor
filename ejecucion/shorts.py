"""Plan y revisión de Shorts: solo lo determinista. El juicio (qué clip, qué gancho) vive en clips.json."""
import json

from . import config

MAX_GANCHO = 3.0       # el gancho debe sonar en los primeros 3 s
MIN_DUR, MAX_DUR = 20.0, 61.0


def aprobados(t, clips):
    """Clips con banderazo: estado 'aprobado' en clips.json o en clips_estado.json (lo escribe el portal)."""
    est = json.loads(t.ruta("clips_estado.json").read_text()) if t.ruta("clips_estado.json").exists() else {}
    def estado(c):  # el portal guarda {"estado", "fecha"}; a mano basta el texto
        v = est.get(c["nombre"], c.get("estado", "propuesto"))
        return v.get("estado") if isinstance(v, dict) else v
    return [c for c in clips if estado(c) == "aprobado"]


def palabras(trans):
    return [w for s in trans for w in s.get("palabras", [])]


def revisar(clip, trans, tramos):
    """Avisos (lista de textos) de un clip antes de renderizarlo. Vacía = sin observaciones."""
    avisos = []
    dur = sum(f - i for i, f in tramos)
    if not MIN_DUR <= dur <= MAX_DUR:
        avisos.append(f"dura {dur:.1f} s (esperado {MIN_DUR:.0f}–{MAX_DUR:.0f} s)")
    ws = palabras(trans)
    dentro = [w for w in ws if w["fin"] > clip["inicio"] and w["inicio"] < clip["fin"]]
    if not dentro:
        return avisos + ["no hay palabras transcritas en el rango"]
    for w, lado in ((dentro[0], "inicio"), (dentro[-1], "fin")):
        if w["inicio"] < clip["inicio"] - 0.01 or w["fin"] > clip["fin"] + 0.01:
            avisos.append(f"el {lado} corta la palabra «{w['p'].strip()}»")
    if dentro[0]["inicio"] - clip["inicio"] > 0.6:
        avisos.append(f"hay {dentro[0]['inicio'] - clip['inicio']:.1f} s de aire antes de la primera palabra")
    if len(" ".join(w["p"] for w in dentro if w["fin"] <= clip["inicio"] + MAX_GANCHO).split()) < 4:
        avisos.append("casi no se habla en los primeros 3 s (el gancho no llega)")
    return avisos
