# 00 · Pipeline completo

**Entrada:** las grabaciones de OBS (INTRO + CONTENIDO) en `videos/` o `entrada/`. **Salida:** `trabajo/<slug>/final.mp4`, `clips/`, `paquete.md`.

Comandos: `.venv/bin/python -m ejecucion <etapa> <slug>`. Para saber en qué va un video: `estado <slug>`.

| # | Directiva | Etapa | Quién decide |
|---|---|---|---|
| 1 | 01_ingesta | `ingesta` | script |
| 2 | 02_transcripcion | `transcripcion` | script |
| 3 | 03_cortes | `silencios`, `cortes` | **Claude** marca tomas fallidas |
| 4 | 04_render | `render` | script; usuario revisa |
| 5 | 05_empaquetado | — | Claude propone, **usuario elige** |
| 5b | 05b_graficos | listo | graficos |
| 5c | 05d_miniaturas | portal | Claude investiga y propone; el usuario aprueba cada generación (tope US$1) |
| 6 | 06_clips (+ 06b_hyperframes) | `clips` | Claude propone, el usuario da banderazo en el portal |
| 7 | 07_publicacion | portal (Publicación) | Claude propone el calendario, **el usuario aprueba el plan** |
| 8 | 08_operacion | portal (En vivo) + `bitacora` | Claude opera todo de principio a fin y avisa; el usuario solo aprueba |

## Modo corte mínimo
Si no hay tiempo o algo falla, quita solo inicio y final: pasos 1, luego `descartes.json` con esos
dos rangos, `cortes <slug> --sin-silencios` y `render`. Publicar gana a pulir.

## Al terminar
Reporta: duración original y final, qué se quitó, y cuánto tardó de principio a fin (es la métrica).

## Aprendizajes
