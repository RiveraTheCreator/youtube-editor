# youtube-editor

Pipeline de edición de video con arquitectura DOE (Directivas, Orquestación, Ejecución): de tomas de OBS a
video largo, clips verticales y textos. Corre en local y en Modal.

- Cómo se opera: [`CLAUDE.md`](CLAUDE.md)
- Pasos del pipeline: [`directivas/00_pipeline.md`](directivas/00_pipeline.md)

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python -m ejecucion --help
.venv/bin/python -m unittest discover pruebas
```
