#!/usr/bin/env python3
"""Borra de Modal los archivos de un video ya terminado (no toca nada local)."""
import argparse

import comun

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("slug")
a = p.parse_args()

comun.carpeta(a.slug)  # valida que el slug sea un trabajo real
import modal_app

modal_app.volumen.remove_file(a.slug, recursive=True)
print(f"Borrado de Modal: {a.slug}")
