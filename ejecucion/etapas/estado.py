from ..trabajo import PASOS, Trabajo

AYUDA = "muestra qué pasos están hechos, cuál sigue y cuánto tardó cada uno"


def argumentos(p):
    pass


def ejecutar(a):
    t = Trabajo(a.slug)
    registro = t.leer("estado.json") if t.ruta("estado.json").exists() else {}
    siguiente = None
    for paso, archivo, quien in PASOS:
        hecho = t.ruta(archivo).exists()
        r = registro.get(paso)
        detalle = f"{r['segundos']:8.1f} s  {r['donde']}" if hecho and r else ""
        print(f"{'✓' if hecho else '·'} {paso:<18} {quien:<7} {detalle}")
        if not hecho and siguiente is None:
            siguiente = f"{paso} ({quien})"
    total = sum(r["segundos"] for r in registro.values())
    print(f"Tiempo de scripts: {total:.1f} s. Sigue: {siguiente or 'publicación (ver 07)'}")
    return None, "local"
