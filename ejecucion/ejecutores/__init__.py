"""Dónde corre lo pesado. local.py y en_modal.py tienen la misma interfaz:

NOMBRE, transcribir(original, modelo, idioma), renderizar(slug, original, trabajos, filtro),
graficos(lote, carpeta), componer(slug, base, items, salida)
donde trabajos = [(ruta_de_salida, tramos)].
"""
from .. import config


def elegir(local):
    if local or config.SIEMPRE_LOCAL:
        from . import local as ejecutor
    else:
        from . import en_modal as ejecutor
    return ejecutor
