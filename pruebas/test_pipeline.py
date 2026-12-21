"""Pruebas locales con video sintético (sin transcripción y sin Modal)."""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))
from ejecucion import contratos, media  # noqa: E402
from ejecucion.config import ErrorPipeline  # noqa: E402


def video_sintetico(ruta, segundos, silencio=None, tamano="640x360"):
    mudo = ["-af", f"volume=0:enable='between(t,{silencio[0]},{silencio[1]})'"] if silencio else []
    media.ffmpeg("-f", "lavfi", "-i", f"testsrc=size={tamano}:rate=30:duration={segundos}",
                 "-f", "lavfi", "-i", f"sine=frequency=440:duration={segundos}",
                 *mudo, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", ruta)


class Unidades(unittest.TestCase):
    def test_restar(self):
        self.assertEqual(media.restar([(0, 10)], [(2, 3), (2.5, 5), (9, 12)]), [(0, 2), (5, 9)])

    def test_tiempo_final(self):
        tramos = [(0, 2), (5, 9)]
        self.assertEqual([media.a_tiempo_final(t, tramos) for t in (1, 3, 6, 20)], [1, 2, 3, 6])

    def test_contratos_invalidos(self):
        malos = [
            ("descartes.json", {}),
            ("descartes.json", [{"inicio": 5, "fin": 1}]),
            ("descartes.json", [{"inicio": "1", "fin": 2}]),
            ("clips.json", [{"inicio": 0, "fin": 1, "nombre": "../x"}]),
            ("clips.json", [{"inicio": 0, "fin": 1, "nombre": "a"}] * 2),
            ("graficos.json", [{"inicio": 0, "fin": 1, "plantilla": "t"}]),
        ]
        for nombre, datos in malos:
            with self.subTest(datos=datos), self.assertRaises(ErrorPipeline):
                contratos.validar(nombre, datos, 10)


class Comandos(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = Path(self._tmp.name)
        self.env = {**os.environ, "VA_TRABAJO": str(self.tmp / "trabajo"), "VA_LOCAL": "1"}
        self.d = self.tmp / "trabajo" / "prueba"

    def tearDown(self):
        self._tmp.cleanup()

    def correr(self, *args, falla=False):
        r = subprocess.run([sys.executable, "-m", "ejecucion", *map(str, args)],
                           cwd=RAIZ, env=self.env, capture_output=True, text=True)
        self.assertEqual(r.returncode != 0, falla, r.stderr + r.stdout)
        return r.stdout + r.stderr

    def test_extremo_a_extremo(self):
        video = self.tmp / "toma.mp4"
        video_sintetico(video, 9, silencio=(3, 6))
        self.correr("ingesta", "prueba", video)
        self.correr("silencios", "prueba")
        (self.d / "descartes.json").write_text(json.dumps([{"inicio": 8, "fin": 9}]))
        self.correr("cortes", "prueba")
        self.correr("render", "prueba")
        self.assertAlmostEqual(media.duracion(self.d / "final.mp4"), 5.3, delta=0.3)
        (self.d / "clips.json").write_text(json.dumps([{"inicio": 0, "fin": 7, "nombre": "uno"}]))
        self.assertIn("entre 20 y 60 s", self.correr("clips", "prueba", falla=True))
        self.assertIn("00:03", self.correr("tiempo", "prueba", "6"))
        salida = self.correr("estado", "prueba")
        self.assertIn("✓ render", salida)
        self.assertIn("Sigue: transcripcion", salida)

        # reingestar aparta lo anterior en lugar de borrarlo
        self.correr("ingesta", "prueba", video, falla=True)
        self.correr("ingesta", "prueba", video, "--forzar")
        self.assertFalse((self.d / "final.mp4").exists())
        self.assertEqual(len(list(self.d.glob("anterior-*/descartes.json"))), 1)

    def test_clips_solo_con_banderazo(self):
        video = self.tmp / "larga.mp4"
        video_sintetico(video, 30)
        self.correr("ingesta", "prueba", video)
        (self.d / "clips.json").write_text(json.dumps([
            {"inicio": 0, "fin": 25, "nombre": "uno", "estado": "propuesto"},
            {"inicio": 2, "fin": 28, "nombre": "dos", "estado": "propuesto"}]))
        self.assertIn("banderazo", self.correr("clips", "prueba", falla=True))
        (self.d / "clips_estado.json").write_text(json.dumps({"dos": "aprobado"}))
        self.correr("clips", "prueba")
        self.assertFalse((self.d / "clips" / "uno.mp4").exists())
        self.assertAlmostEqual(media.duracion(self.d / "clips" / "dos.mp4"), 26, delta=0.5)
        # 1080x1920
        self.assertIn("1080x1920", str(media.formato(self.d / "clips" / "dos.mp4")))

    def test_tres_secciones(self):
        secciones = [self.tmp / f"s{i}.mp4" for i in (1, 2, 3)]
        for s in secciones:
            video_sintetico(s, 2)
        self.correr("ingesta", "prueba", *secciones)
        meta = json.loads((self.d / "meta.json").read_text())
        self.assertAlmostEqual(meta["duracion"], 6, delta=0.3)
        self.assertEqual(len(meta["secciones"]), 3)

        distinta = self.tmp / "otra.mp4"
        video_sintetico(distinta, 2, tamano="320x240")
        salida = self.correr("ingesta", "otro", secciones[0], distinta, falla=True)
        self.assertIn("No coincide", salida)


if __name__ == "__main__":
    unittest.main()
