"""Única entrada de comandos: python -m ejecucion <etapa> <slug> [opciones]."""
import argparse
import sys
import time

from .config import ErrorPipeline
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
    try:
        trabajo, donde = TODAS[a.etapa].ejecutar(a)
    except ErrorPipeline as e:
        sys.exit(str(e))
    if trabajo and a.etapa != "limpieza":
        trabajo.registrar(a.etapa, time.monotonic() - inicio, donde)


main()
