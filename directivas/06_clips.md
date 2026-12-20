# 06 · Clips verticales

Elige 2 o 3 momentos de `transcripcion.txt` y escribe `trabajo/<slug>/clips.json`:
```json
[{"inicio": 95.2, "fin": 141.0, "nombre": "39-por-ciento-cero-citas"}]
```
```bash
.venv/bin/python -m ejecucion clips <slug>
```
Corre en Modal; `--local` para hacerlo aquí.
**Salida:** `clips/<nombre>.mp4`, 1080x1920, recorte centrado. Menos de 60 s cada uno.

## Criterio
Funciona la acción real: la calle, un cliente, un número honesto, construir en vivo, una lección corta.
El clip se entiende sin ver el video largo y abre con la frase fuerte.

Los silencios ya detectados dentro del clip también se quitan. En video de pantalla el recorte
centrado puede cortar contenido: avisa al usuario.

## Aprendizajes
