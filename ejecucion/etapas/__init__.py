"""Una etapa por módulo: AYUDA, argumentos(parser) y ejecutar(args) -> (trabajo, donde).

Cada etapa lee y escribe archivos en trabajo/<slug>/; no sabe dónde corre lo pesado.
"""
from . import bitacora, cortes, graficos, ingesta, limpieza, render, silencios, transcripcion, clips, estado, tiempo, short

TODAS = {
    "ingesta": ingesta,
    "transcripcion": transcripcion,
    "silencios": silencios,
    "cortes": cortes,
    "render": render,
    "graficos": graficos,
    "clips": clips,
    "short": short,
    "tiempo": tiempo,
    "estado": estado,
    "bitacora": bitacora,
    "limpieza": limpieza,
}
