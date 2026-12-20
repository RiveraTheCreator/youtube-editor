"""Prueba de extremo a extremo con un video sintético (sin transcripción)."""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

EJ = Path(__file__).resolve().parent.parent / "ejecucion"
sys.path.insert(0, str(EJ))
import comun  # noqa: E402


class Pipeline(unittest.TestCase):
    def test_restar(self):
        self.assertEqual(comun.restar([(0, 10)], [(2, 3), (2.5, 5), (9, 12)]), [(0, 2), (5, 9)])

    def test_extremo_a_extremo(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            video = tmp / "toma.mp4"
            # 9 s: tono 0-3, silencio 3-6, tono 6-9
            comun.ffmpeg("-f", "lavfi", "-i", "testsrc=size=640x360:rate=30:duration=9",
                         "-f", "lavfi", "-i", "sine=frequency=440:duration=9",
                         "-af", "volume=0:enable='between(t,3,6)'",
                         "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", video)
            env = {**os.environ, "VA_TRABAJO": str(tmp / "trabajo"), "VA_LOCAL": "1"}

            def correr(script, *args):
                r = subprocess.run([sys.executable, str(EJ / script), *map(str, args)],
                                   env=env, capture_output=True, text=True)
                self.assertEqual(r.returncode, 0, r.stderr)

            d = tmp / "trabajo" / "prueba"
            correr("ingestar.py", video, "--slug", "prueba")
            correr("detectar_silencios.py", "prueba")
            (d / "descartes.json").write_text(json.dumps([{"inicio": 8, "fin": 9, "motivo": "x"}]))
            correr("plan_cortes.py", "prueba")
            correr("renderizar.py", "prueba")
            self.assertAlmostEqual(comun.duracion(d / "final.mp4"), 5.3, delta=0.3)
            (d / "clips.json").write_text(json.dumps([{"inicio": 0, "fin": 7, "nombre": "uno"}]))
            correr("clips.py", "prueba")
            self.assertAlmostEqual(comun.duracion(d / "clips" / "uno.mp4"), 4.3, delta=0.3)


if __name__ == "__main__":
    unittest.main()
