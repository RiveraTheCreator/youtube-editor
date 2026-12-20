from ..trabajo import Trabajo

AYUDA = "borra de Modal los archivos de un video terminado (no toca nada local)"


def argumentos(p):
    pass


def ejecutar(a):
    t = Trabajo(a.slug)  # valida que el slug sea un trabajo real
    from ..ejecutores import en_modal

    print(f"Borrado de Modal: {a.slug}" if en_modal.limpiar(a.slug) else "No había nada en Modal.")
    return t, "modal"
