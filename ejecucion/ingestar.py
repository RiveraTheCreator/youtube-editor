#!/usr/bin/env python3
"""Crea trabajo/<slug>/meta.json a partir de un video original (no lo copia ni lo modifica)."""
import argparse
import re
import sys
from pathlib import Path

import comun

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("video", type=Path)
p.add_argument("--slug", required=True)
p.add_argument("--forzar", action="store_true")
a = p.parse_args()

if not a.video.is_file():
    sys.exit(f"No existe {a.video}")
if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", a.slug):
    sys.exit("El slug solo admite minúsculas, números y guiones.")
d = comun.TRABAJO / a.slug
if (d / "meta.json").exists() and not a.forzar:
    sys.exit(f"Ya existe {d}. Usa otro slug o --forzar.")
d.mkdir(parents=True, exist_ok=True)
meta = {"original": str(a.video.resolve()), "duracion": comun.duracion(a.video)}
comun.guardar(d / "meta.json", meta)
print(f"{a.slug}: {meta['duracion']:.1f} s")
