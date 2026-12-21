"""Progreso de la etapa en curso, en trabajo/<slug>/progreso.json (lo lee el panel de estilo/).

No hace nada si nadie llamó a `iniciar`, así que las etapas lo usan sin saber quién las corre.
"""
import json
import os
import time

_ahora = {}
_ultimo = 0.0

# Estimaciones iniciales (segundos) medidas en el primer video real; cuando hay una corrida previa
# de la misma etapa en estado.json se usa su duración. Con avance conocido, la interfaz las reemplaza.
ESTIMACION = {
    "ingesta": lambda d: 5 + 0.005 * d, "silencios": lambda d: 2 + 0.003 * d, "cortes": lambda d: 1,
    "transcripcion": lambda d: 20 + 0.07 * d, "render": lambda d: 30 + 0.4 * d,
    "graficos": lambda d: 240 + 0.9 * d, "clips": lambda d: 60,
}


def estimar(trabajo, etapa):
    try:
        previo = trabajo.leer("estado.json").get(etapa)
        if previo:
            return previo["segundos"]
        return ESTIMACION[etapa](trabajo.duracion) if etapa in ESTIMACION else None
    except Exception:  # noqa: BLE001 - el progreso nunca debe romper una etapa
        return None


def _escribir():
    if not _ahora:
        return
    d = _ahora["datos"]
    d["actualizado"] = time.time()
    ruta = _ahora["ruta"]
    tmp = ruta.with_suffix(".tmp")
    tmp.write_text(json.dumps(d, ensure_ascii=False), encoding="utf-8")
    tmp.replace(ruta)


def iniciar(trabajo, etapa):
    _ahora.clear()
    _ahora.update(ruta=trabajo.ruta("progreso.json"), datos={
        "etapa": etapa, "estado": "corriendo", "fase": "Empezando", "fraccion": None,
        "inicio": time.time(), "estimado": estimar(trabajo, etapa), "pid": os.getpid()})
    _escribir()


def fase(texto, fraccion=None):
    """Cambia la fase. `fraccion` (0 a 1) si se puede medir; si no, la barra queda indeterminada."""
    global _ultimo
    if _ahora:
        _ahora["datos"].update(fase=texto, fraccion=fraccion)
        _ultimo = time.monotonic()
        _escribir()


def avance(fraccion):
    """Avance dentro de la fase actual; se escribe como mucho cada 0.5 s."""
    global _ultimo
    if _ahora and (time.monotonic() - _ultimo > 0.5 or fraccion >= 1):
        _ahora["datos"]["fraccion"] = max(0.0, min(1.0, fraccion))
        _ultimo = time.monotonic()
        _escribir()


def terminar(ok=True, mensaje=""):
    if _ahora:
        _ahora["datos"].update(estado="listo" if ok else "error", fraccion=1.0 if ok else _ahora["datos"]["fraccion"],
                               fase="Terminado" if ok else "Falló", mensaje=mensaje[-300:], fin=time.time())
        _escribir()
        _ahora.clear()
