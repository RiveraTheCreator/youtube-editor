"""Graficos: planeación, validación y superposición (con gráficos sintéticos, sin Remotion)."""
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))
from ejecucion import config, contratos, media  # noqa: E402
from ejecucion.config import ErrorPipeline  # noqa: E402
from ejecucion.etapas import graficos  # noqa: E402
from test_pipeline import video_sintetico  # noqa: E402


def pixel(video, t, x, y):
    """RGB del pixel (x, y) del cuadro en el segundo t."""
    r = subprocess.run([media.ffmpeg_bin(), "-v", "error", "-ss", str(t), "-i", str(video), "-frames:v", "1",
                        "-vf", f"format=rgb24,crop=1:1:{x}:{y}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                       capture_output=True, check=True)
    return tuple(r.stdout[:3])


def rojo(p):
    return p[0] > 200 and p[1] < 60 and p[2] < 60


class Contratos(unittest.TestCase):
    def test_plantilla_desconocida_o_muy_corta(self):
        for g in ({"inicio": 0, "fin": 5, "plantilla": "no-existe", "datos": {}},
                  {"inicio": 0, "fin": 1, "plantilla": "cifra", "datos": {}}):
            with self.subTest(g=g), self.assertRaises(ErrorPipeline):
                contratos.validar("graficos.json", [g], 10)
        contratos.validar("graficos.json", [{"inicio": 0, "fin": 3, "plantilla": "cifra", "datos": {}}], 10)

    def test_plan_pasa_a_tiempo_final_y_omite_lo_cortado(self):
        tramos = [(0, 10), (20, 30)]
        g = [{"inicio": 8, "fin": 12, "plantilla": "cifra", "datos": {}},   # 8 a 10 s finales: 2 s, se queda
             {"inicio": 12, "fin": 19, "plantilla": "cifra", "datos": {}},  # cae en el corte: se omite
             {"inicio": 22, "fin": 26, "plantilla": "tercio", "datos": {}}]
        plan = graficos.planear(None, g, tramos)
        self.assertEqual([(p["n"], p["t0"], p["t1"]) for p in plan], [(0, 8, 10), (2, 12, 16)])


class Cues(unittest.TestCase):
    def test_validacion(self):
        base = {"inicio": 10, "fin": 20, "plantilla": "pasos", "datos": {}}
        contratos.validar("graficos.json", [{**base, "cues": [10, 12.5, 20]}], 30)
        for malos in ([12, 11], [9], [21], "12", [None]):
            with self.subTest(cues=malos), self.assertRaises(ErrorPipeline):
                contratos.validar("graficos.json", [{**base, "cues": malos}], 30)

    def test_cues_pasan_a_tiempo_del_grafico_en_el_video_cortado(self):
        tramos = [(0, 10), (14, 40)]  # se quitan 4 s
        g = [{"inicio": 16, "fin": 24, "plantilla": "pasos", "datos": {"items": ["a", "b"]}, "cues": [16.5, 20, 23]}]
        p = graficos.planear(None, g, tramos)[0]
        self.assertEqual((p["t0"], p["t1"]), (12, 20))
        self.assertEqual(p["datos"]["cues"], [0.5, 4, 7])
        self.assertEqual(p["datos"]["items"], ["a", "b"])

    def test_plantillas_nuevas_declaradas(self):
        self.assertTrue(config.PLANTILLAS_ALFA <= config.PLANTILLAS)
        self.assertTrue({"clave", "frase", "proceso", "etapas", "comparativa", "embudo"} <= config.PLANTILLAS)


class Superposicion(unittest.TestCase):
    def test_plano_opaco_con_cara_y_alfa(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            base = tmp / "base.mp4"
            video_sintetico(base, 8, tamano="1280x720")
            opaco, alfa, salida = tmp / "plano.mp4", tmp / "tercio.mov", tmp / "salida.mp4"
            media.ffmpeg("-f", "lavfi", "-i", "color=c=0xff0000:s=1920x1080:r=30:d=2", "-pix_fmt", "yuv420p", opaco)
            media.ffmpeg("-f", "lavfi", "-i", "color=c=0xff0000@1:s=1920x1080:r=30:d=2,format=rgba,"
                         "geq=r=255:g=0:b=0:a='if(lt(X,400),255,0)'", "-c:v", "prores_ks", "-profile:v", "4444",
                         "-pix_fmt", "yuva444p10le", alfa)
            media.superponer_graficos(base, [(opaco, 2, 4, False), (alfa, 5, 7, True)], salida)
            self.assertAlmostEqual(media.duracion(salida), 8, delta=0.3)

            c = config.CARA
            cara = (round((c["x"] + c["w"] / 2) * 1280), round((c["y"] + c["h"] / 2) * 720))
            self.assertFalse(rojo(pixel(salida, 1, 640, 360)), "antes: se ve la base")
            self.assertTrue(rojo(pixel(salida, 3, 640, 360)), "durante: plano opaco")
            self.assertFalse(rojo(pixel(salida, 3, *cara)), "durante: la cara de la base está en el recuadro")
            self.assertFalse(rojo(pixel(salida, 4.5, 640, 360)), "entre gráficos: base")
            cerca = lambda a, b: max(abs(i - j) for i, j in zip(a, b)) < 40  # noqa: E731
            self.assertTrue(rojo(pixel(salida, 6, 100, 360)), "alfa: zona opaca")
            self.assertFalse(cerca(pixel(base, 6, 100, 360), (255, 0, 0)), "(la base no era roja ahí)")
            self.assertTrue(cerca(pixel(salida, 6, 1000, 360), pixel(base, 6, 1000, 360)),
                            "alfa: zona transparente deja ver la base")
            self.assertFalse(rojo(pixel(salida, 7.5, 100, 360)), "después: base")


if __name__ == "__main__":
    unittest.main()
