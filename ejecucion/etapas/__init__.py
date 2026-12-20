"""Una etapa por módulo: AYUDA, argumentos(parser) y ejecutar(args) -> (trabajo, donde).

Cada etapa lee y escribe archivos en trabajo/<slug>/; no sabe dónde corre lo pesado.
"""
from . import cortes, ingesta, limpieza, render, silencios, transcripcion, clips, estado, tiempo

TODAS = {
    "ingesta": ingesta,
    "transcripcion": transcripcion,
    "silencios": silencios,
    "cortes": cortes,
    "render": render,
    "clips": clips,
    "tiempo": tiempo,
    "estado": estado,
    "limpieza": limpieza,
}
