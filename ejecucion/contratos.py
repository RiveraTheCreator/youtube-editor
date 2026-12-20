"""Valida los JSON que escribe quien pone el juicio (hoy Claude en terminal; después, la API)."""
import math
import re

from .config import ErrorPipeline

CAMPOS = {
    "descartes.json": {},
    "clips.json": {"nombre": str},
    "graficos.json": {"plantilla": str, "datos": dict},
}


def _numero(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)


def validar(nombre, datos, duracion):
    if not isinstance(datos, list):
        raise ErrorPipeline(f"{nombre}: se espera una lista.")
    for x in datos:
        if not (isinstance(x, dict) and _numero(x.get("inicio")) and _numero(x.get("fin"))):
            raise ErrorPipeline(f"{nombre}: cada elemento necesita 'inicio' y 'fin' numéricos: {x}")
        if not 0 <= x["inicio"] < x["fin"] <= duracion + 0.5:
            raise ErrorPipeline(f"{nombre}: fuera de rango (0 a {duracion:.1f} s): {x}")
        for campo, tipo in CAMPOS[nombre].items():
            if not isinstance(x.get(campo), tipo):
                raise ErrorPipeline(f"{nombre}: falta '{campo}' o tiene otro tipo: {x}")
    if nombre == "clips.json":
        nombres = [x["nombre"] for x in datos]
        if not all(re.fullmatch(r"[a-z0-9][a-z0-9-]*", n) for n in nombres):
            raise ErrorPipeline("clips.json: 'nombre' solo admite minúsculas, números y guiones.")
        if len(set(nombres)) != len(nombres):
            raise ErrorPipeline("clips.json: hay nombres repetidos.")
    return datos


def cargar(trabajo, nombre):
    return validar(nombre, trabajo.leer(nombre), trabajo.duracion)
