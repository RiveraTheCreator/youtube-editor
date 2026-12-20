# 00 · Pipeline completo

**Entrada:** un video de OBS en `entrada/`. **Salida:** `trabajo/<slug>/final.mp4`, `clips/`, `paquete.md`.

Comandos: `.venv/bin/python -m ejecucion <etapa> <slug>`. Para saber en qué va un video: `estado <slug>`.

| # | Directiva | Etapa | Quién decide |
|---|---|---|---|
| 1 | 01_ingesta | `ingesta` | script |
| 2 | 02_transcripcion | `transcripcion` | script |
| 3 | 03_cortes | `silencios`, `cortes` | **Claude** marca tomas fallidas |
| 4 | 04_render | `render` | script; usuario revisa |
| 5 | 05_empaquetado | — | Claude propone, **usuario elige** |
| 5b | 05b_graficos | pendiente | — |
| 6 | 06_clips | `clips` | Claude elige momentos |
| 7 | 07_publicacion | — (bot n8n) | **usuario confirma** |

## Modo corte mínimo
Si no hay tiempo o algo falla, quita solo inicio y final: pasos 1, luego `descartes.json` con esos
dos rangos, `cortes <slug> --sin-silencios` y `render`. Publicar gana a pulir.

## Al terminar
Reporta: duración original y final, qué se quitó, y cuánto tardó de principio a fin (es la métrica).

## Aprendizajes
