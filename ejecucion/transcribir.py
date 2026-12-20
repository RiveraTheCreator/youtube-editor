#!/usr/bin/env python3
"""Transcribe con faster-whisper en Modal (GPU) o en local (--local). Escribe transcripcion.json y transcripcion.txt."""
import argparse
import tempfile
from pathlib import Path

import comun

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("slug")
p.add_argument("--modelo", help="por defecto: large-v3 en Modal, small en local")
p.add_argument("--idioma", default="es")
p.add_argument("--local", action="store_true", help="no usar Modal")
a = p.parse_args()

d = comun.carpeta(a.slug)
if comun.usar_local(a.local):
    from faster_whisper import WhisperModel  # import tardío: --help no requiere el modelo

    modelo = WhisperModel(a.modelo or "small", device="cpu", compute_type="int8")
    segmentos, _ = modelo.transcribe(str(comun.original(d)), language=a.idioma,
                                     word_timestamps=True, vad_filter=True)
    datos = comun.segmentos_a_datos(segmentos)
else:
    import nube

    with tempfile.TemporaryDirectory() as tmp:  # solo se sube el audio comprimido
        audio = Path(tmp) / "audio.ogg"
        comun.ffmpeg("-i", comun.original(d), "-vn", "-ac", "1", "-ar", "16000",
                     "-c:a", "libopus", "-b:a", "32k", audio)
        datos = nube.transcribir(audio.read_bytes(), a.modelo or "large-v3", a.idioma)
comun.guardar(d / "transcripcion.json", datos)
(d / "transcripcion.txt").write_text(
    "".join(f"[{s['inicio']:8.2f} - {s['fin']:8.2f}] {s['texto']}\n" for s in datos), encoding="utf-8")
print(f"{len(datos)} segmentos -> {d / 'transcripcion.txt'}")
