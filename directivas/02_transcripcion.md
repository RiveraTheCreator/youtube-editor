# 02 · Transcripción

```bash
.venv/bin/python -m ejecucion transcripcion <slug>            # Modal, large-v3
.venv/bin/python -m ejecucion transcripcion <slug> --local    # esta máquina, small
```
**Salida:** `transcripcion.json` (segmentos y palabras con tiempos) y `transcripcion.txt` (para leer).

A Modal solo se sube el audio comprimido. La primera vez descarga el modelo (se guarda en el volumen).
Revisa nombres propios (Base44, Hotelerium, n8n) antes de usarlos en textos públicos.

## Aprendizajes
