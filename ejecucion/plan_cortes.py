#!/usr/bin/env python3
"""Combina silencios.json y descartes.json en cortes.json (tramos que se conservan)."""
import argparse
import sys

import comun

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("slug")
p.add_argument("--margen", type=float, default=0.15)
p.add_argument("--minimo-tramo", type=float, default=0.3)
p.add_argument("--sin-silencios", action="store_true")
a = p.parse_args()

d = comun.carpeta(a.slug)
total = comun.leer(d / "meta.json")["duracion"]
descartes = comun.leer(d / "descartes.json")
for x in descartes:
    if not 0 <= x["inicio"] < x["fin"] <= total + 0.5:
        sys.exit(f"Descarte fuera de rango: {x}")
quitar = [(x["inicio"], x["fin"]) for x in descartes]
if not a.sin_silencios:
    quitar += comun.recortar_silencios(comun.leer(d / "silencios.json"), a.margen)
tramos = [(i, f) for i, f in comun.restar([(0.0, total)], quitar) if f - i >= a.minimo_tramo]
final = sum(f - i for i, f in tramos)
comun.guardar(d / "cortes.json", [{"inicio": round(i, 3), "fin": round(f, 3)} for i, f in tramos])
print(f"{len(tramos)} tramos. Original {total:.1f} s -> final {final:.1f} s "
      f"(se quita {100 * (1 - final / total):.0f} %)")
