#!/usr/bin/env python3
"""Detecta silencios con el filtro silencedetect de ffmpeg. Escribe silencios.json."""
import argparse
import re

import comun

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("slug")
p.add_argument("--ruido", type=float, default=-35, help="umbral en dB")
p.add_argument("--minimo", type=float, default=0.8, help="duración mínima en segundos")
a = p.parse_args()

d = comun.carpeta(a.slug)
log = comun.ffmpeg("-i", comun.original(d), "-vn", "-af",
                   f"silencedetect=noise={a.ruido}dB:d={a.minimo}", "-f", "null", "-")
inicios = [max(0.0, float(x)) for x in re.findall(r"silence_start: (-?[\d.]+)", log)]
fines = [float(x) for x in re.findall(r"silence_end: (-?[\d.]+)", log)]
if len(fines) < len(inicios):  # silencio que llega hasta el final
    fines.append(comun.leer(d / "meta.json")["duracion"])
datos = [{"inicio": i, "fin": f} for i, f in zip(inicios, fines)]
comun.guardar(d / "silencios.json", datos)
print(f"{len(datos)} silencios, {sum(s['fin'] - s['inicio'] for s in datos):.1f} s en total")
