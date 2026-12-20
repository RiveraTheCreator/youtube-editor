"""La carpeta de un video (trabajo/<slug>/) y su estado.json."""
import fcntl
import json
import re
from datetime import datetime
from pathlib import Path

from . import config
from .config import ErrorPipeline

# (etapa, archivo que la da por hecha, quién la hace)
PASOS = [
    ("ingesta", "meta.json", "script"),
    ("transcripcion", "transcripcion.json", "script"),
    ("silencios", "silencios.json", "script"),
    ("descartes", "descartes.json", "juicio"),
    ("cortes", "cortes.json", "script"),
    ("render", "final.mp4", "script"),
    ("paquete", "paquete.md", "juicio"),
    ("momentos de clips", "clips.json", "juicio"),
    ("clips", "clips", "script"),
]


def validar_slug(slug):
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", slug):
        raise ErrorPipeline("El slug solo admite minúsculas, números y guiones.")


class Trabajo:
    def __init__(self, slug, nuevo=False):
        validar_slug(slug)
        self.slug = slug
        self.dir = config.TRABAJO / slug
        if not nuevo and not self.existe():
            raise ErrorPipeline(f"No existe el trabajo '{slug}'. Corre la ingesta primero.")

    def existe(self):
        return (self.dir / "meta.json").exists()

    def ruta(self, nombre):
        return self.dir / nombre

    def leer(self, nombre):
        ruta = self.ruta(nombre)
        if not ruta.exists():
            raise ErrorPipeline(f"Falta {ruta}. Revisa la directiva del paso anterior.")
        try:
            return json.loads(ruta.read_text(encoding="utf-8"))
        except json.JSONDecodeError as e:
            raise ErrorPipeline(f"{ruta} no es JSON válido: {e}")

    def guardar(self, nombre, datos):
        self.ruta(nombre).write_text(json.dumps(datos, ensure_ascii=False, indent=2), encoding="utf-8")

    @property
    def original(self):
        return Path(self.leer("meta.json")["original"])

    @property
    def duracion(self):
        return self.leer("meta.json")["duracion"]

    def apartar_anteriores(self):
        """Al reingestar, mueve lo derivado a anterior-<fecha>/ en lugar de borrarlo."""
        viejos = [self.ruta(a) for _, a, _ in PASOS] + [self.ruta("estado.json"),
                                                        self.ruta("transcripcion.txt"),
                                                        self.ruta("graficos.json")]
        viejos = [v for v in viejos if v.exists()]
        if viejos:
            destino = self.ruta(f"anterior-{datetime.now():%Y%m%d-%H%M%S-%f}")
            destino.mkdir()
            for v in viejos:
                v.rename(destino / v.name)

    def registrar(self, etapa, segundos, donde):
        with open(self.ruta(".estado.lock"), "w") as candado:  # dos etapas pueden terminar a la vez
            fcntl.flock(candado, fcntl.LOCK_EX)
            estado = self.leer("estado.json") if self.ruta("estado.json").exists() else {}
            estado[etapa] = {"segundos": round(segundos, 1), "donde": donde,
                             "cuando": f"{datetime.now():%Y-%m-%d %H:%M:%S}"}
            self.guardar("estado.json", estado)
