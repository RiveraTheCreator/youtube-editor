"""Lado local de Modal: sube el original una sola vez, lanza el render y descarga resultados."""
from pathlib import Path

import modal

import modal_app


def _subir(slug, original):
    info = original.stat()
    nombre = f"{info.st_size}-{int(info.st_mtime)}{original.suffix.lower()}"
    remoto = f"{slug}/entrada/{nombre}"
    try:
        existentes = {Path(e.path).name: e.size for e in modal_app.volumen.listdir(f"{slug}/entrada")}
    except (FileNotFoundError, modal.exception.NotFoundError):
        existentes = {}
    if existentes.get(nombre) != info.st_size:
        print(f"Subiendo {info.st_size / 1e6:.0f} MB a Modal...", flush=True)
        with modal_app.volumen.batch_upload(force=True) as lote:
            lote.put_file(original, remoto)
    return remoto


def renderizar(slug, original, trabajos, filtro=None):
    """trabajos: [(ruta_local_de_salida, tramos)]."""
    with modal.enable_output(), modal_app.app.run():
        entrada = _subir(slug, original)
        remotos = [(f"{slug}/salida/{Path(s).name}", tramos) for s, tramos in trabajos]
        modal_app.renderizar.remote(entrada, remotos, filtro)
        for (local, _), (remoto, _) in zip(trabajos, remotos):
            parcial = Path(f"{local}.parcial")
            with parcial.open("wb") as f:
                for bloque in modal_app.volumen.read_file(remoto):
                    f.write(bloque)
            parcial.replace(local)
    print("Renderizado en Modal")


def transcribir(audio, modelo, idioma):
    with modal.enable_output(), modal_app.app.run():
        return modal_app.transcribir.remote(audio, modelo, idioma)
