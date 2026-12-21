import copy
import unittest

from ejecucion import contratos
from ejecucion.config import ErrorPipeline

PLAN = {
    "video": {"titulo": "T1", "descripcion": "d", "archivo": "final.mp4", "miniatura": "finales/a-1.png", "publishAt": "2026-12-22T16:00:00.000Z"},
    "shorts": [{"clip": "corto", "titulo": "Un gancho #Shorts", "descripcion": "x", "publishAt": "2026-12-23T16:00:00.000Z"}],
    "ventana_dias": 3,
    "acciones": [{"id": "subir-video", "tipo": "subir_video", "cuando": None},
                 {"id": "r1-1-miniatura", "tipo": "miniatura", "cuando": "2026-12-25T16:00:00.000Z", "archivo": "finales/a-2.png"}],
    "aprobado_hash": None,
}


def con(**cambios):
    d = copy.deepcopy(PLAN)
    d.update(cambios)
    return d


class PruebasPublicacion(unittest.TestCase):
    def test_plan_valido(self):
        contratos.validar_publicacion("plan.json", PLAN)
        contratos.validar_publicacion("plan.json", con(aprobado_hash="0123456789abcdef"))

    def test_plan_rechaza(self):
        malos = [
            con(ventana_dias=0), con(ventana_dias=30),
            con(video={**PLAN["video"], "titulo": "x" * 101}),
            con(video={**PLAN["video"], "miniatura": "../../etc/passwd"}),
            con(video={**PLAN["video"], "publishAt": "mañana"}),
            con(shorts=[{"clip": "c", "titulo": " ", "publishAt": "2026-12-23T16:00:00Z"}]),
            con(acciones=[{"id": "a", "tipo": "borrar_video", "cuando": None}]),
            con(acciones=[PLAN["acciones"][0], PLAN["acciones"][0]]),
            con(aprobado_hash="no-es-hash"),
        ]
        for mal in malos:
            with self.assertRaises(ErrorPipeline):
                contratos.validar_publicacion("plan.json", mal)

    def test_estado(self):
        contratos.validar_publicacion("estado.json", {"items": {"a": {"estado": "hecho"}}})
        with self.assertRaises(ErrorPipeline):
            contratos.validar_publicacion("estado.json", {"items": {"a": {"estado": "raro"}}})

    def test_hashtags(self):
        ok = {"sugeridos": [{"tag": "#Startups", "motivo": "tema"}], "elegidos": ["#Startups", "#IA"], "en_titulo": ["#IA"]}
        contratos.validar_publicacion("hashtags.json", ok)
        contratos.validar_publicacion("hashtags.json", {})
        malos = [
            {**ok, "elegidos": ["#dos palabras"]}, {**ok, "elegidos": ["sin-numeral"]}, {**ok, "elegidos": ["#IA", "#ia"]},
            {**ok, "elegidos": [f"#tag{i}" for i in range(16)], "en_titulo": []}, {**ok, "en_titulo": ["#IA", "#Startups"]},
            {**ok, "en_titulo": ["#Otro"]}, {**ok, "sugeridos": [{"motivo": "sin tag"}]},
        ]
        for m in malos:
            with self.assertRaises(ErrorPipeline, msg=str(m)[:60]):
                contratos.validar_publicacion("hashtags.json", m)


if __name__ == "__main__":
    unittest.main()
