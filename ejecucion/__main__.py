"""Única entrada de comandos: python -m ejecucion <etapa> <slug> [opciones]."""
import argparse
import sys
import time

from . import progreso
from .config import ErrorPipeline
from .trabajo import Trabajo
from .etapas import TODAS


def main():
    p = argparse.ArgumentParser(prog="python -m ejecucion", description=__doc__)
    sub = p.add_subparsers(dest="etapa", required=True)
    for nombre, modulo in TODAS.items():
        s = sub.add_parser(nombre, help=modulo.AYUDA, description=modulo.AYUDA)
        s.add_argument("slug")
        modulo.argumentos(s)
    a = p.parse_args()

    inicio = time.monotonic()
    if a.etapa not in ("estado", "tiempo", "limpieza", "ingesta", "bitacora"):
        try:
            progreso.iniciar(Trabajo(a.slug), a.etapa)
        except ErrorPipeline:
            pass  # el slug no existe: la etapa dará el error de siempre
    try:
        trabajo, donde = TODAS[a.etapa].ejecutar(a)
    except ErrorPipeline as e:
        progreso.terminar(False, str(e))
        sys.exit(str(e))
    except BaseException as e:
        progreso.terminar(False, repr(e))
        raise
    progreso.terminar(True)
    if trabajo and a.etapa != "limpieza":
        trabajo.registrar(a.etapa, time.monotonic() - inicio, donde)


main()
