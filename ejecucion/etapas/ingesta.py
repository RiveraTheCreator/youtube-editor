from pathlib import Path

from .. import media
from ..config import ErrorPipeline
from ..trabajo import Trabajo

AYUDA = "crea el trabajo a partir de uno o varios archivos (se unen en el orden dado)"


def argumentos(p):
    p.add_argument("videos", nargs="+", type=Path)
    p.add_argument("--forzar", action="store_true", help="reingestar un slug que ya existe")


def ejecutar(a):
    for v in a.videos:
        if not v.is_file():
            raise ErrorPipeline(f"No existe {v}")
    t = Trabajo(a.slug, nuevo=True)
    if t.existe() and not a.forzar:
        raise ErrorPipeline(f"Ya existe {t.dir}. Usa otro slug o --forzar.")
    videos = [v.resolve() for v in a.videos]
    t.dir.mkdir(parents=True, exist_ok=True)

    original = videos[0]
    unido = None
    if len(videos) > 1:
        sufijo = videos[0].suffix.lower()
        nuevo = t.ruta(f".original-nuevo{sufijo}")
        media.concatenar_sin_recodificar(videos, nuevo)  # si falla, lo anterior queda intacto
        original = unido = t.ruta(f"original{sufijo}")
    secciones = [{"archivo": str(v), "duracion": media.duracion(v)} for v in videos]

    t.apartar_anteriores()
    if unido:
        nuevo.replace(unido)
    meta = {"original": str(original), "duracion": media.duracion(original), "secciones": secciones}
    t.guardar("meta.json", meta)
    print(f"{a.slug}: {meta['duracion']:.1f} s en {len(videos)} sección(es)")
    return t, "local"
