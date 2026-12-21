"""Valida los JSON que escribe quien pone el juicio (hoy Claude en terminal; después, la API)."""
import math
import re

from .config import PLANTILLAS, ErrorPipeline

CAMPOS = {
    "descartes.json": {},
    "clips.json": {"nombre": str},
    "graficos.json": {"plantilla": str, "datos": dict},
}


def catalogo_hyperframes() -> dict:
    import json
    from .config import ESTILO
    ruta = ESTILO / "hyperframes" / "catalogo.json"
    return {c["id"]: c for c in json.loads(ruta.read_text())} if ruta.exists() else {}


DISPARADORES = {"curiosity", "longing", "insecurity", "connection", "knowledge"}
ESTADOS_CLIP = {"propuesto", "aprobado", "descartado"}


def validar_titulos(datos):
    """titulos.json: {lote, titulos:[{titulo, plantilla 1-300, disparadores>=2, por_que}]} (lote: default|pedido)."""
    if not isinstance(datos, dict) or not isinstance(datos.get("lotes"), list):
        raise ErrorPipeline("titulos.json: se espera {'lotes': [...]}.")
    for lote in datos["lotes"]:
        if lote.get("tipo") not in ("default", "pedido") or not isinstance(lote.get("titulos"), list) or not lote["titulos"]:
            raise ErrorPipeline("titulos.json: cada lote necesita 'tipo' (default|pedido) y una lista 'titulos'.")
        for t in lote["titulos"]:
            if not (isinstance(t.get("titulo"), str) and 8 <= len(t["titulo"]) <= 110):
                raise ErrorPipeline(f"titulos.json: título inválido: {t}")
            if not (isinstance(t.get("plantilla"), int) and 1 <= t["plantilla"] <= 300):
                raise ErrorPipeline(f"titulos.json: 'plantilla' debe ser un número de 1 a 300: {t}")
            d = t.get("disparadores")
            if not (isinstance(d, list) and len(set(d)) >= 2 and set(d) <= DISPARADORES):
                raise ErrorPipeline(f"titulos.json: usa al menos 2 de {sorted(DISPARADORES)}: {t}")
    return datos


def validar_miniaturas(nombre, datos):
    """Contratos de trabajo/<slug>/miniaturas/: brief.json, investigacion.json, conceptos.json."""
    def txt(d, k, minimo=1):
        if not (isinstance(d.get(k), str) and len(d[k].strip()) >= minimo):
            raise ErrorPipeline(f"{nombre}: falta '{k}' (texto).")
    if not isinstance(datos, dict):
        raise ErrorPipeline(f"{nombre}: se espera un objeto.")
    if nombre == "brief.json":
        for k in ("titulo", "premisa", "payoff"):
            txt(datos, k, 3)
    elif nombre == "investigacion.json":
        if not (isinstance(datos.get("videos"), list) and datos["videos"]) or not isinstance(datos.get("patrones"), list):
            raise ErrorPipeline("investigacion.json: se esperan 'videos' y 'patrones'.")
        for v in datos["videos"]:
            for k in ("titulo", "canal", "url", "vistas", "antiguedad", "patron"):
                txt(v, k)
    elif nombre == "conceptos.json":
        cs = datos.get("conceptos")
        if not (isinstance(cs, list) and 3 <= len(cs) <= 6):
            raise ErrorPipeline("conceptos.json: entre 3 y 6 conceptos.")
        for c in cs:
            for k in ("id", "nombre", "idea", "por_que", "composicion", "prompt_imagen"):
                txt(c, k)
            if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", c["id"]):
                raise ErrorPipeline(f"conceptos.json: id inválido: {c['id']}")
            t = c.get("texto", "")
            if not isinstance(t, str) or len(t.split()) > 6:
                raise ErrorPipeline(f"conceptos.json: el texto de la miniatura va en 6 palabras o menos: {t!r}")
            d = c.get("disparadores")
            if not (isinstance(d, list) and len(set(d)) >= 2 and set(d) <= DISPARADORES):
                raise ErrorPipeline(f"conceptos.json: usa al menos 2 de {sorted(DISPARADORES)}: {c['id']}")
        if len({c["id"] for c in cs}) != len(cs):
            raise ErrorPipeline("conceptos.json: ids repetidos.")
    elif nombre == "plan_ab.json":
        if not (isinstance(datos.get("marcadas"), list) and all(isinstance(x, str) and "||" in x for x in datos["marcadas"])):
            raise ErrorPipeline("plan_ab.json: 'marcadas' es una lista de ids «miniatura||título».")
        rondas = datos.get("rondas", [])
        if not isinstance(rondas, list) or len(rondas) > 3:
            raise ErrorPipeline("plan_ab.json: máximo 3 rondas.")
        for r in rondas:
            miniaturas = {c.get("miniatura") for c in r.get("combinaciones", []) if c.get("miniatura")}
            titulos = {c.get("titulo") for c in r.get("combinaciones", [])}
            if not r.get("combinaciones") or len(miniaturas) > 3 or len(titulos) > 3:
                raise ErrorPipeline(f"plan_ab.json: la ronda {r.get('n')} debe probar 1–3 miniaturas y 1–3 títulos.")
    else:
        raise ErrorPipeline(f"Contrato desconocido: {nombre}")
    return datos


def _numero(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)


def validar(nombre, datos, duracion):
    if not isinstance(datos, list):
        raise ErrorPipeline(f"{nombre}: se espera una lista.")
    for x in datos:
        if not (isinstance(x, dict) and _numero(x.get("inicio")) and _numero(x.get("fin"))):
            raise ErrorPipeline(f"{nombre}: cada elemento necesita 'inicio' y 'fin' numéricos: {x}")
        if not 0 <= x["inicio"] < x["fin"] <= duracion + 0.5:
            raise ErrorPipeline(f"{nombre}: fuera de rango (0 a {duracion:.1f} s): {x}")
        for campo, tipo in CAMPOS[nombre].items():
            if not isinstance(x.get(campo), tipo):
                raise ErrorPipeline(f"{nombre}: falta '{campo}' o tiene otro tipo: {x}")
        if nombre == "clips.json":
            if x.get("estado", "propuesto") not in ESTADOS_CLIP:
                raise ErrorPipeline(f"clips.json: 'estado' debe ser uno de {sorted(ESTADOS_CLIP)}: {x}")
            if not 20 <= x["fin"] - x["inicio"] <= 61:
                raise ErrorPipeline(f"clips.json: un Short dura entre 20 y 60 s ({x['nombre']}: {x['fin'] - x['inicio']:.0f} s).")
            for campo in ("gancho", "promesa", "cierre", "razon"):
                if campo in x and not isinstance(x[campo], str):
                    raise ErrorPipeline(f"clips.json: '{campo}' debe ser texto: {x['nombre']}")
    if nombre == "graficos.json":
        for x in datos:
            if x["plantilla"].startswith("hf:"):
                if x["plantilla"] not in catalogo_hyperframes():
                    raise ErrorPipeline(f"graficos.json: tarjeta HyperFrames '{x['plantilla']}' no está en el catálogo "
                                        f"(estilo/hyperframes/catalogo.json).")
            elif x["plantilla"] not in PLANTILLAS:
                raise ErrorPipeline(f"graficos.json: plantilla '{x['plantilla']}' no existe. "
                                    f"Opciones: {', '.join(sorted(PLANTILLAS))}")
            cues = x.get("cues")
            if cues is not None:
                ok = (isinstance(cues, list) and all(_numero(c) for c in cues) and cues == sorted(cues)
                      and all(x["inicio"] <= c <= x["fin"] for c in cues))
                if not ok:
                    raise ErrorPipeline(f"graficos.json: 'cues' debe ser una lista creciente de segundos dentro de "
                                        f"[inicio, fin] (del original): {x}")
            if x["fin"] - x["inicio"] < 1.5:
                raise ErrorPipeline(f"graficos.json: un gráfico necesita al menos 1.5 s: {x}")
    if nombre == "clips.json":
        nombres = [x["nombre"] for x in datos]
        if not all(re.fullmatch(r"[a-z0-9][a-z0-9-]*", n) for n in nombres):
            raise ErrorPipeline("clips.json: 'nombre' solo admite minúsculas, números y guiones.")
        if len(set(nombres)) != len(nombres):
            raise ErrorPipeline("clips.json: hay nombres repetidos.")
    return datos


def cargar(trabajo, nombre):
    return validar(nombre, trabajo.leer(nombre), trabajo.duracion)


def validar_publicacion(nombre, datos):
    """Contratos de trabajo/<slug>/publicacion/: plan.json (lo que el usuario aprueba) y estado.json."""
    import re
    from datetime import datetime
    if not isinstance(datos, dict):
        raise ErrorPipeline(f"{nombre}: se espera un objeto.")

    def fecha(v, donde):
        try:
            datetime.fromisoformat(str(v).replace("Z", "+00:00"))
        except ValueError:
            raise ErrorPipeline(f"{nombre}: {donde} no es una fecha ISO.")
    if nombre == "plan.json":
        v = datos.get("video")
        if not isinstance(v, dict) or not all(isinstance(v.get(k), str) and v[k].strip() for k in ("titulo", "archivo", "miniatura", "publishAt")):
            raise ErrorPipeline("plan.json: 'video' necesita titulo, archivo, miniatura y publishAt.")
        if len(v["titulo"]) > 100:
            raise ErrorPipeline("plan.json: el título pasa de 100 caracteres (límite de YouTube).")
        if not re.match(r"^(bocetos|finales)/[\w-]+\.(png|jpg|webp)$", v["miniatura"]):
            raise ErrorPipeline("plan.json: 'miniatura' debe ser una imagen de finales/ o bocetos/.")
        fecha(v["publishAt"], "video.publishAt")
        for s in datos.get("shorts", []):
            if not (isinstance(s.get("clip"), str) and isinstance(s.get("titulo"), str) and s["titulo"].strip()):
                raise ErrorPipeline("plan.json: cada Short necesita clip y titulo.")
            fecha(s.get("publishAt"), f"short {s.get('clip')}.publishAt")
        dias = datos.get("ventana_dias")
        if not (isinstance(dias, int) and 1 <= dias <= 14):
            raise ErrorPipeline("plan.json: 'ventana_dias' va de 1 a 14.")
        ids = set()
        for a in datos.get("acciones", []):
            if a.get("tipo") not in ("subir_video", "subir_short", "miniatura", "titulo") or not a.get("id"):
                raise ErrorPipeline(f"plan.json: acción inválida {a.get('id')}.")
            if a["id"] in ids:
                raise ErrorPipeline(f"plan.json: acción repetida {a['id']}.")
            ids.add(a["id"])
            if a.get("cuando") is not None:
                fecha(a["cuando"], f"acción {a['id']}.cuando")
        if datos.get("aprobado_hash") is not None and not re.match(r"^[0-9a-f]{16}$", str(datos["aprobado_hash"])):
            raise ErrorPipeline("plan.json: 'aprobado_hash' inválido.")
    elif nombre == "estado.json":
        for k, v in datos.get("items", {}).items():
            if v.get("estado") not in ("hecho", "error", "atrasado", "omitido", "en-curso"):
                raise ErrorPipeline(f"estado.json: estado inválido en {k}.")
    elif nombre == "hashtags.json":
        cuerpo = re.compile(r"^#[^\W]{2,30}$")  # letras, números y guion bajo
        listas = {k: datos.get(k, []) for k in ("elegidos", "en_titulo")}
        for k, lista in listas.items():
            if not isinstance(lista, list) or not all(isinstance(t, str) and cuerpo.match(t) for t in lista):
                raise ErrorPipeline(f"hashtags.json: '{k}' debe ser una lista de hashtags válidos (#palabra).")
            if len({t.lower() for t in lista}) != len(lista):
                raise ErrorPipeline(f"hashtags.json: '{k}' tiene hashtags repetidos.")
        if len(listas["elegidos"]) > 15:
            raise ErrorPipeline("hashtags.json: más de 15 hashtags; YouTube los ignora todos.")
        if len(listas["en_titulo"]) > 1:
            raise ErrorPipeline("hashtags.json: solo 1 hashtag cabe en el título.")
        if not {t.lower() for t in listas["en_titulo"]} <= {t.lower() for t in listas["elegidos"]}:
            raise ErrorPipeline("hashtags.json: el hashtag del título debe estar entre los elegidos.")
        for sg in datos.get("sugeridos", []):
            if not (isinstance(sg, dict) and isinstance(sg.get("tag"), str) and cuerpo.match(sg["tag"])):
                raise ErrorPipeline("hashtags.json: cada sugerido necesita un 'tag' válido.")
    else:
        raise ErrorPipeline(f"Contrato desconocido: {nombre}")


NIVELES_AVISO = ("info", "ok", "alerta", "error")
FASES_OPERACION = ("general", "ingesta", "transcripcion", "cortes", "render", "graficos", "paquete", "miniaturas", "shorts", "publicacion")


def validar_operacion(nombre, datos):
    """Contratos de la bitácora: una línea de avisos.jsonl («aviso») y operacion.json (la actividad actual)."""
    from datetime import datetime
    if not isinstance(datos, dict):
        raise ErrorPipeline(f"{nombre}: se espera un objeto.")
    if datos.get("nivel") not in NIVELES_AVISO:
        raise ErrorPipeline(f"{nombre}: 'nivel' debe ser uno de {', '.join(NIVELES_AVISO)}.")
    if datos.get("fase") not in FASES_OPERACION:
        raise ErrorPipeline(f"{nombre}: 'fase' debe ser una de {', '.join(FASES_OPERACION)}.")
    if not isinstance(datos.get("espera_usuario"), bool):
        raise ErrorPipeline(f"{nombre}: 'espera_usuario' debe ser verdadero o falso.")
    texto = datos.get("texto" if nombre == "aviso" else "actividad")
    if not isinstance(texto, str) or not texto.strip() or len(texto) > 300:
        raise ErrorPipeline(f"{nombre}: el texto va de 1 a 300 caracteres.")
    for k in (("t",) if nombre == "aviso" else ("desde", "actualizado")):
        try:
            datetime.fromisoformat(str(datos.get(k)).replace("Z", "+00:00"))
        except ValueError:
            raise ErrorPipeline(f"{nombre}: '{k}' no es una fecha ISO.")
    if nombre == "aviso" and not datos.get("id"):
        raise ErrorPipeline("aviso: falta el id.")
    if nombre not in ("aviso", "operacion.json"):
        raise ErrorPipeline(f"Contrato desconocido: {nombre}")
