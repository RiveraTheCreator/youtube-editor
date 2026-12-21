import copy
import unittest

from ejecucion import contratos
from ejecucion.config import ErrorPipeline

C = {"id": "lapida", "nombre": "Lápida", "idea": "i", "por_que": "p", "composicion": "c", "texto": "70 LLAMADAS, 0 CLIENTES",
     "disparadores": ["curiosity", "knowledge"], "prompt_imagen": "x"}


def conceptos(n=3):
    return {"conceptos": [dict(copy.deepcopy(C), id=f"c{i}") for i in range(n)]}


class PruebasMiniaturas(unittest.TestCase):
    def test_conceptos_validos(self):
        contratos.validar_miniaturas("conceptos.json", conceptos())

    def test_conceptos_rechaza(self):
        for mal in (conceptos(2), conceptos(7)):
            with self.assertRaises(ErrorPipeline):
                contratos.validar_miniaturas("conceptos.json", mal)
        d = conceptos(); d["conceptos"][0]["texto"] = "uno dos tres cuatro cinco seis siete"
        with self.assertRaises(ErrorPipeline):
            contratos.validar_miniaturas("conceptos.json", d)
        d = conceptos(); d["conceptos"][1]["disparadores"] = ["curiosity"]
        with self.assertRaises(ErrorPipeline):
            contratos.validar_miniaturas("conceptos.json", d)
        d = conceptos(); d["conceptos"][1]["id"] = d["conceptos"][0]["id"]
        with self.assertRaises(ErrorPipeline):
            contratos.validar_miniaturas("conceptos.json", d)

    def test_brief_e_investigacion(self):
        contratos.validar_miniaturas("brief.json", {"titulo": "Hice 70 llamadas", "premisa": "premisa", "payoff": "payoff"})
        with self.assertRaises(ErrorPipeline):
            contratos.validar_miniaturas("brief.json", {"titulo": "x"})
        import json
        from pathlib import Path
        ruta = Path(__file__).resolve().parents[1] / "trabajo/2026-12-20-primer-video/miniaturas/investigacion.json"
        if ruta.exists():
            contratos.validar_miniaturas("investigacion.json", json.loads(ruta.read_text()))

    def test_plan_ab(self):
        ok = {"marcadas": ["finales/a-1.png||T1"], "rondas": [{"n": 1, "combinaciones": [{"titulo": "T1", "miniatura": "finales/a-1.png"}]}]}
        contratos.validar_miniaturas("plan_ab.json", ok)
        with self.assertRaises(ErrorPipeline):
            contratos.validar_miniaturas("plan_ab.json", {"marcadas": ["sin-separador"]})
        cuatro = {"marcadas": [], "rondas": [{"n": 1, "combinaciones": [{"titulo": "T", "miniatura": f"m{i}"} for i in range(4)]}]}
        with self.assertRaises(ErrorPipeline):
            contratos.validar_miniaturas("plan_ab.json", cuatro)


if __name__ == "__main__":
    unittest.main()
