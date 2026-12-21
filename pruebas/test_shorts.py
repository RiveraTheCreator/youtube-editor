import json
import tempfile
import unittest
from pathlib import Path

import sys
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from ejecucion import contratos, shorts  # noqa: E402
from ejecucion.config import ErrorPipeline

TRANS = [{"inicio": 0, "fin": 10, "texto": "x", "palabras": [
    {"p": p, "inicio": 1 + i * 0.4, "fin": 1.3 + i * 0.4} for i, p in enumerate("uno dos tres cuatro cinco seis siete ocho nueve diez".split() * 4)]}]


class T:
    def __init__(self, d): self.d = Path(d)
    def ruta(self, n): return self.d / n


class PruebasShorts(unittest.TestCase):
    def test_aprobados_por_estado(self):
        with tempfile.TemporaryDirectory() as d:
            t = T(d)
            clips = [{"nombre": "a", "estado": "propuesto"}, {"nombre": "b", "estado": "propuesto"}, {"nombre": "c"}]
            self.assertEqual(shorts.aprobados(t, clips), [])
            (t.d / "clips_estado.json").write_text(json.dumps({"b": "aprobado", "a": "descartado"}))
            self.assertEqual([c["nombre"] for c in shorts.aprobados(t, clips)], ["b"])
            (t.d / "clips_estado.json").write_text(json.dumps({"b": {"estado": "aprobado", "fecha": "x"}, "a": {"estado": "descartado"}}))  # formato del portal
            self.assertEqual([c["nombre"] for c in shorts.aprobados(t, clips)], ["b"])

    def test_revisar_duracion_y_palabras(self):
        c = {"inicio": 0.95, "fin": 15.0}
        self.assertEqual(shorts.revisar(c, TRANS, [(0.95, 15.0)]), ["dura 14.1 s (esperado 20–61 s)"])
        c2 = {"inicio": 1.1, "fin": 30}   # corta la primera palabra
        self.assertTrue(any("corta la palabra" in a for a in shorts.revisar(c2, TRANS, [(1.1, 30)])))

    def test_contrato_clips_y_titulos(self):
        ok = [{"inicio": 1, "fin": 41, "nombre": "x", "gancho": "g", "promesa": "p", "cierre": "c", "razon": "r", "estado": "propuesto"}]
        contratos.validar("clips.json", ok, 100)
        with self.assertRaises(ErrorPipeline):
            contratos.validar("clips.json", [{**ok[0], "estado": "raro"}], 100)
        with self.assertRaises(ErrorPipeline):
            contratos.validar("clips.json", [{**ok[0], "fin": 5}], 100)   # dura 4 s
        t = {"lotes": [{"tipo": "default", "titulos": [{"titulo": "Un título de prueba válido", "plantilla": 5, "disparadores": ["curiosity", "knowledge"], "por_que": "x"}]}]}
        contratos.validar_titulos(t)
        t["lotes"][0]["titulos"][0]["disparadores"] = ["curiosity"]
        with self.assertRaises(ErrorPipeline):
            contratos.validar_titulos(t)

    def test_video_real_si_existe(self):
        base = Path(__file__).resolve().parent.parent / "trabajo/2026-12-20-primer-video"
        if not (base / "clips.json").exists():
            self.skipTest("sin video de ejemplo")
        clips = json.loads((base / "clips.json").read_text())
        contratos.validar("clips.json", clips, 1070)
        contratos.validar_titulos(json.loads((base / "titulos.json").read_text()))
        trans = json.loads((base / "transcripcion.json").read_text())
        for c in clips:
            self.assertEqual(shorts.revisar(c, trans, [(c["inicio"], c["fin"])]), [], c["nombre"])


class PruebasArmado(unittest.TestCase):
    TR = [(10.0, 12.0, "apertura"), (5.0, 8.0, "cuerpo"), (9.0, 11.0, "cuerpo")]

    def test_mapeo_a_salida(self):
        from ejecucion import short
        self.assertAlmostEqual(short.a_salida(6.0, self.TR), 3.0)      # 2 s de apertura + 1 s
        self.assertAlmostEqual(short.a_salida(9.5, self.TR), 5.5)      # tras el corte 8–9
        self.assertEqual(short.ventana({"parte": "apertura"}, self.TR), (0.0, 2.0))

    def test_bloques_y_ass(self):
        from ejecucion import short
        pal = [("Para", 0, .3), ("bajar", .3, .6), ("capital", .6, 1.0), ("requieres,", 1.1, 1.5), ("ser", 1.6, 1.8)]
        b = short.bloques(pal)
        self.assertTrue(all(1 <= len(x) <= 3 for x in b))
        self.assertEqual(sum(len(x) for x in b), 5)
        txt = short.ass(pal, ["capital"], "KICK", [(0, 3)], {"acento": "#5b9dff", "fondo": "#0b1220"}, 3.0)
        self.assertIn("PARA BAJAR ", txt)
        self.assertIn("&H00FF9D5B&}CAPITAL", txt)   # acento de marca en la palabra resaltada
        self.assertIn("Style: Cap", txt)


class PruebasBordes(unittest.TestCase):
    def test_cola_minima_en_cifras(self):
        from ejecucion import short
        pal = [{"inicio": 730.9, "fin": 731.0, "p": "el"}, {"inicio": 731.0, "fin": 731.83, "p": "80%."}, {"inicio": 732.99, "fin": 733.5, "p": "La"}]
        self.assertAlmostEqual(short.cola_minima(pal, 731.76), 732.28, places=2)   # «80 por ciento» no se corta
        pal[2]["inicio"] = 732.0
        self.assertAlmostEqual(short.cola_minima(pal, 731.76), 731.9, places=2)    # sin pasar de la siguiente palabra

    def test_refinar_borde_no_parte_la_palabra(self):
        import math, struct, wave
        from ejecucion import short
        with tempfile.TemporaryDirectory() as d:
            ruta = Path(d) / "a.wav"
            with wave.open(str(ruta), "wb") as w:
                w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
                for i in range(16000 * 4):   # "palabra" de 1.0 a 2.4 s sobre un ruido bajo; Whisper la marcaría terminando en 2.0
                    t = i / 16000
                    a = 0.3 if 1.0 <= t < 2.4 else 0.002
                    w.writeframes(struct.pack("<h", int(32767 * a * math.sin(2 * math.pi * 220 * t))))
            fin = short.refinar_borde(ruta, 2.0, +1)
            self.assertGreaterEqual(fin, 2.4)            # no corta la palabra
            self.assertLessEqual(fin, 2.6)               # y no se pasa de la pausa
            ini = short.refinar_borde(ruta, 1.2, -1)
            self.assertLessEqual(ini, 1.0)               # retrocede hasta el aire anterior
            self.assertGreaterEqual(ini, 0.85)


if __name__ == "__main__":
    unittest.main()
