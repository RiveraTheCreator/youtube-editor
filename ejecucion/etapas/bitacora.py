"""Bitácora de operación: una línea de aviso para el panel «En vivo» (avisos.jsonl) y la actividad actual (operacion.json).

La usa Claude para narrar cada fase y cada bloqueo sin código nuevo en las etapas. Nunca falla por un slug
que aún no existe (antes de la ingesta no hay carpeta): lo dice y sale bien.
"""
import fcntl
import json
import os
import secrets
import time
from datetime import datetime, timezone

from .. import contratos
from ..config import ErrorPipeline
from ..trabajo import Trabajo

AYUDA = "anota un aviso en el panel «En vivo» (qué estoy haciendo, qué terminó, qué te toca o dónde me atoré)"


def argumentos(p):
    p.add_argument("texto", help="el aviso, en español y en una línea")
    p.add_argument("--nivel", choices=contratos.NIVELES_AVISO, default="info")
    p.add_argument("--fase", choices=contratos.FASES_OPERACION, default="general")
    p.add_argument("--espera-usuario", action="store_true", help="marca que ahora te toca a ti (el panel lo pone en ámbar con un enlace)")


def _escribir(ruta, datos):
    tmp = ruta.with_suffix(".tmp")
    tmp.write_text(json.dumps(datos, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, ruta)


def ejecutar(a):
    t = Trabajo(a.slug, nuevo=True)
    if not t.existe():
        print(f"{a.slug}: aún no hay carpeta de trabajo (falta la ingesta); el aviso no se guardó.")
        return None, "local"
    texto = " ".join(a.texto.split())[:300]
    if not texto:
        raise ErrorPipeline("El aviso no puede estar vacío.")
    ahora = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    aviso = {"id": f"{int(time.time() * 1000)}-{secrets.token_hex(2)}", "t": ahora, "nivel": a.nivel, "fase": a.fase, "texto": texto,
             "espera_usuario": bool(a.espera_usuario)}
    contratos.validar_operacion("aviso", aviso)
    with open(t.ruta(".avisos.lock"), "w") as candado:
        fcntl.flock(candado, fcntl.LOCK_EX)
        with open(t.ruta("avisos.jsonl"), "a", encoding="utf-8") as f:
            f.write(json.dumps(aviso, ensure_ascii=False) + "\n")
        previo = {}
        try:
            previo = json.loads(t.ruta("operacion.json").read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            pass
        desde = previo.get("desde", ahora) if previo.get("fase") == a.fase else ahora  # cuánto lleva en esta fase
        op = {"actividad": texto, "fase": a.fase, "nivel": a.nivel, "espera_usuario": bool(a.espera_usuario), "desde": desde, "actualizado": ahora}
        contratos.validar_operacion("operacion.json", op)
        _escribir(t.ruta("operacion.json"), op)
    print(f"[{a.nivel}] {a.fase}: {texto}")
    return None, "local"
