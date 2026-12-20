from .. import config, ejecutores
from ..trabajo import Trabajo

AYUDA = "transcribe con Whisper (Modal en GPU; --local en CPU)"


def argumentos(p):
    p.add_argument("--modelo", help="por defecto: large-v3 en Modal, small en local")
    p.add_argument("--idioma", default=config.IDIOMA)
    p.add_argument("--local", action="store_true", help="no usar Modal")


def ejecutar(a):
    t = Trabajo(a.slug)
    ejecutor = ejecutores.elegir(a.local)
    datos = ejecutor.transcribir(t.original, a.modelo, a.idioma)
    t.guardar("transcripcion.json", datos)
    t.ruta("transcripcion.txt").write_text(
        "".join(f"[{s['inicio']:8.2f} - {s['fin']:8.2f}] {s['texto']}\n" for s in datos),
        encoding="utf-8")
    print(f"{len(datos)} segmentos -> {t.ruta('transcripcion.txt')}")
    return t, ejecutor.NOMBRE
