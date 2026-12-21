"""La bitácora de operación (avisos.jsonl y operacion.json) que alimenta el panel «En vivo»."""
import json
import os
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))
from ejecucion import contratos  # noqa: E402
from ejecucion.config import ErrorPipeline  # noqa: E402


class Bitacora(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        (self.dir / "mi-video").mkdir()
        (self.dir / "mi-video" / "meta.json").write_text(json.dumps({"original": "x.mp4", "duracion": 10, "secciones": []}))

    def tearDown(self):
        self.tmp.cleanup()

    def correr(self, *args, slug="mi-video"):
        return subprocess.run([sys.executable, "-m", "ejecucion", "bitacora", slug, *args], cwd=RAIZ, capture_output=True, text=True,
                              env={**os.environ, "VA_TRABAJO": str(self.dir)})

    def test_escribe_aviso_y_actividad(self):
        r = self.correr("Renderizando el video con cortes", "--nivel", "info", "--fase", "render")
        self.assertEqual(r.returncode, 0, r.stderr)
        lineas = (self.dir / "mi-video" / "avisos.jsonl").read_text().splitlines()
        self.assertEqual(len(lineas), 1)
        aviso = json.loads(lineas[0])
        contratos.validar_operacion("aviso", aviso)
        self.assertEqual((aviso["nivel"], aviso["fase"], aviso["espera_usuario"]), ("info", "render", False))
        op = json.loads((self.dir / "mi-video" / "operacion.json").read_text())
        contratos.validar_operacion("operacion.json", op)
        self.assertEqual(op["actividad"], "Renderizando el video con cortes")
        self.assertFalse((self.dir / "mi-video" / "progreso.json").exists(), "la bitácora no es una etapa con barra de progreso")
        self.assertFalse((self.dir / "mi-video" / "estado.json").exists(), "ni se registra como etapa")

    def test_desde_se_conserva_en_la_misma_fase_y_se_reinicia_al_cambiar(self):
        self.correr("Empiezo", "--fase", "render")
        a = json.loads((self.dir / "mi-video" / "operacion.json").read_text())["desde"]
        time.sleep(1.1)
        self.correr("Sigo", "--fase", "render")
        self.assertEqual(json.loads((self.dir / "mi-video" / "operacion.json").read_text())["desde"], a)
        self.correr("Ahora gráficos", "--fase", "graficos", "--nivel", "ok")
        op = json.loads((self.dir / "mi-video" / "operacion.json").read_text())
        self.assertGreater(op["desde"], a)
        self.assertEqual(len((self.dir / "mi-video" / "avisos.jsonl").read_text().splitlines()), 3)

    def test_espera_usuario_y_texto_largo(self):
        self.correr("x" * 500, "--fase", "paquete", "--espera-usuario", "--nivel", "alerta")
        op = json.loads((self.dir / "mi-video" / "operacion.json").read_text())
        self.assertTrue(op["espera_usuario"])
        self.assertEqual(len(op["actividad"]), 300)

    def test_slug_inexistente_no_falla_ni_crea_nada(self):
        r = self.correr("Todavía no hay carpeta", slug="no-existe")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertFalse((self.dir / "no-existe").exists())

    def test_rechaza_lo_invalido(self):
        self.assertEqual(self.correr("hola", "--nivel", "grave").returncode, 2)
        self.assertEqual(self.correr("hola", "--fase", "inventada").returncode, 2)
        self.assertNotEqual(self.correr("   ").returncode, 0)
        self.assertFalse((self.dir / "mi-video" / "avisos.jsonl").exists())

    def test_contrato(self):
        ok = {"id": "1-ab", "t": "2026-12-20T22:00:00Z", "nivel": "ok", "fase": "shorts", "texto": "Listo", "espera_usuario": False}
        contratos.validar_operacion("aviso", ok)
        for malo in ({**ok, "nivel": "x"}, {**ok, "fase": "x"}, {**ok, "texto": ""}, {**ok, "t": "ayer"}, {**ok, "id": ""}, {**ok, "espera_usuario": "si"}):
            with self.assertRaises(ErrorPipeline):
                contratos.validar_operacion("aviso", malo)
        with self.assertRaises(ErrorPipeline):
            contratos.validar_operacion("otra-cosa", ok)


if __name__ == "__main__":
    unittest.main()
