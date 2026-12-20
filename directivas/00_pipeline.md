# 00 · Pipeline completo

**Entrada:** un video de OBS en `entrada/`. **Salida:** `trabajo/<slug>/final.mp4`, `clips/`, `paquete.md`.

| # | Directiva | Script | Quién decide |
|---|---|---|---|
| 1 | 01_ingesta | `ingestar.py` | script |
| 2 | 02_transcripcion | `transcribir.py` | script |
| 3 | 03_cortes | `detectar_silencios.py`, `plan_cortes.py` | **Claude** marca tomas fallidas |
| 4 | 04_render | `renderizar.py` | script; usuario revisa |
| 5 | 05_empaquetado | — | Claude propone, **usuario elige** |
| 6 | 06_clips | `clips.py` | Claude elige momentos |
| 7 | 07_publicacion | — (bot n8n) | **usuario confirma** |

## Modo corte mínimo
Si no hay tiempo o algo falla, quita solo inicio y final: pasos 1, luego `descartes.json` con esos
dos rangos, `plan_cortes.py --sin-silencios` y `renderizar.py`. Publicar gana a pulir.

## Al terminar
Reporta: duración original y final, qué se quitó, y cuánto tardó de principio a fin (es la métrica).

## Aprendizajes
