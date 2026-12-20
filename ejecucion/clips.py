#!/usr/bin/env python3
"""Genera clips verticales 1080x1920 (recorte centrado) definidos en clips.json."""
import argparse
import re
import sys

import comun

VERTICAL = "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1"

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("slug")
p.add_argument("--margen", type=float, default=0.15)
p.add_argument("--local", action="store_true", help="no usar Modal")
a = p.parse_args()

d = comun.carpeta(a.slug)
total = comun.leer(d / "meta.json")["duracion"]
clips = comun.leer(d / "clips.json")
quitar = [(x["inicio"], x["fin"]) for x in comun.leer(d / "descartes.json")] \
    if (d / "descartes.json").exists() else []
if (d / "silencios.json").exists():
    quitar += comun.recortar_silencios(comun.leer(d / "silencios.json"), a.margen)

(d / "clips").mkdir(exist_ok=True)
trabajos = []
for c in clips:
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", c["nombre"]):
        sys.exit(f"Nombre de clip inválido: {c['nombre']}")
    if not 0 <= c["inicio"] < c["fin"] <= total + 0.5:
        sys.exit(f"Clip fuera de rango: {c}")
    tramos = [(i, f) for i, f in comun.restar([(c["inicio"], c["fin"])], quitar) if f - i >= 0.3]
    trabajos.append((d / "clips" / f"{c['nombre']}.mp4", tramos))

if comun.usar_local(a.local):
    for salida, tramos in trabajos:
        comun.unir(comun.original(d), tramos, salida, d / "tmp", VERTICAL)
else:
    import nube

    nube.renderizar(a.slug, comun.original(d), trabajos, VERTICAL)
for salida, _ in trabajos:
    seg = comun.duracion(salida)
    print(f"{salida} ({seg:.1f} s)" + ("  AVISO: supera 60 s" if seg > 60 else ""))
