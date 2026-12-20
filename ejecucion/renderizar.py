#!/usr/bin/env python3
"""Renderiza final.mp4 con los tramos de cortes.json."""
import argparse

import comun

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("slug")
p.add_argument("--local", action="store_true", help="no usar Modal")
a = p.parse_args()

d = comun.carpeta(a.slug)
tramos = [(t["inicio"], t["fin"]) for t in comun.leer(d / "cortes.json")]
salida = d / "final.mp4"
if comun.usar_local(a.local):
    comun.unir(comun.original(d), tramos, salida, d / "tmp")
else:
    import nube

    nube.renderizar(a.slug, comun.original(d), [(salida, tramos)])
print(f"{salida} ({comun.duracion(salida):.1f} s)")
