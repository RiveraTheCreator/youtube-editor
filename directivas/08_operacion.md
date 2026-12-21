# 08 · Operación: del «ya subí el video» a publicado

**Objetivo:** que el usuario grabe, deje los archivos y solo apruebe (título, hashtags, miniaturas, fechas y A/B). Claude opera todo el pipeline, avisa en el chat y en el panel *En vivo* del portal, corrige los bugs que encuentre y publica solo lo que el plan aprobado lista. Meta de siempre: **menos de 2 horas de grabar a publicar; el pipeline nunca bloquea la publicación.**

**Disparador:** el usuario dice «ya subí el video» (en una sesión nueva o la misma). No se vigila la carpeta sola.

## 1 · Arrancar
1. `cd estilo && npm run encender` (portal en http://127.0.0.1:5173/ y planificador; idempotente; `-- --estado` dice qué corre, `-- --apagar` detiene solo lo que este script arrancó). Dile al usuario que abra la pestaña **En vivo**.
2. Busca los archivos nuevos: `ls -la videos/ entrada/` (el usuario deja **`INTRO`** y **`CONTENIDO`** de OBS en `videos/`; `entrada/` también vale). **Nunca se modifican ni se borran.** Si no está claro cuál es la intro, el contenido o el orden, pregunta.
3. Propón el slug (`AAAA-MM-DD-tema-corto`, minúsculas y guiones) y córrelo: `.venv/bin/python -m ejecucion ingesta <slug> videos/INTRO.mp4 videos/CONTENIDO.mp4` (la intro va primero). Si el slug ya existe, usa otro; `--forzar` solo con permiso.
4. `.venv/bin/python -m ejecucion estado <slug>` dice qué sigue.

## 2 · Narrar (siempre)
Antes y después de cada fase, y en cada bloqueo:
```bash
.venv/bin/python -m ejecucion bitacora <slug> "Qué hago / qué terminó" --fase <fase> --nivel info|ok|alerta|error [--espera-usuario]
```
`fase`: `ingesta transcripcion cortes render graficos paquete miniaturas shorts publicacion general`. `ok` = terminó; `alerta` + `--espera-usuario` = le toca al usuario (el panel lo pone en ámbar con el enlace a la pestaña); `error` = me atoré (rojo, hasta que haya un aviso posterior de esa fase). Una línea, en español, con cifras útiles («Render listo en 7 min, 18:42 → 11:05»). Además escribo en el chat lo mismo al cerrar cada fase grande y al atorarme. Las etapas con barra de progreso (`transcripcion`, `render`, `graficos`, `clips`, `short`) ya se ven solas en el panel.

## 3 · Orden de fases (cada una con su directiva)
| Fase | Qué se hace | Directiva | Quién |
|---|---|---|---|
| Ingesta | unir INTRO + CONTENIDO | 01 | script |
| Transcripción | Modal GPU | 02 | script |
| Cortes | silencios → **yo** decido `descartes.json` → cortes | 03 | Claude |
| Render | Modal 8 CPU | 04 | script; el usuario revisa |
| Gráficos | `graficos.json` (yo) → render en Modal | 05b | Claude |
| Paquete | 3 títulos C.L.I.C.K., descripción y capítulos | 05 | Claude propone, **el usuario elige** |
| Miniaturas | brief → investigación → conceptos (yo); bocetos y finales **con su clic** (tope US$1) | 05d | usuario aprueba cada generación |
| Shorts | proponer momentos → aprobar → música → render | 06 | ver tope abajo |
| Publicación | plan → hashtags → **el usuario aprueba** → subir → rotación A/B | 07 | usuario aprueba |

Paquete, miniaturas y Shorts pueden avanzar en paralelo al render/gráficos (no dependen de ellos): aprovecha las esperas de Modal.

## 4 · Qué decido yo y qué decide el usuario
**Autorizado de forma permanente (2026-12-20):**
- **Shorts: elijo y renderizo hasta 3 por video** (los mejor puntuados de `clips.json`). Los apruebo en `clips_estado.json` con `{"estado": "aprobado", "por": "claude-autorizado", "fecha": …}` para dejar rastro. Si el usuario quiere otros, los elige él en el portal.
- **Música con Kie.ai** para esos Shorts. Kie cobra **por petición, no por segundo** (12 créditos ≈ US$0.06 por 2 pistas de ~75–130 s), así que el ahorro está en **adaptar el Short a la música y reutilizarla**: (1) revisa `musica/catalogo.json` y reutiliza una pista de la vibe adecuada; (2) una pista de ~90–130 s alcanza para los 3 Shorts del video usando distinto `desde` (cada Short dura 30–60 s); (3) elige las ventanas de cada Short para que `desde + duración` ≤ duración de la pista, y recorta con fundido en vez de regenerar; (4) genera una pista nueva **solo si ninguna vibe del catálogo encaja**, una petición por video como máximo, y regístrala en el catálogo (nota: duración y uso).
- **IA de texto para proponer** títulos, descripción, hashtags y el plan A/B (centavos). Es propuesta: el usuario elige.

**Sigue exigiendo al usuario (no lo hago solo):** elegir el título; **elegir los hashtags** (yo propongo); generar imágenes de miniaturas (cada clic gasta ≈US$0.04); **aprobar el plan calendarizado** (fechas + rotación A/B); renderizar Shorts extra más allá de los 3; commit/push; publicar o mandar cualquier otra cosa fuera de la máquina.

**Cómo dejo todo listo para su revisión (sin esperar):**
- Hashtags: tras armar el plan, pido propuestas con `curl -s -X POST localhost:5173/api/trabajos/<slug>/publicacion/hashtags-proponer -H 'content-type: application/json' -d '{}'` (necesita brief de miniaturas y OpenRouter verificado) y avisa con `--espera-usuario --fase paquete`: «Elige tus hashtags en Publicación».
- Plan: `curl … /publicacion/plan` arma el calendario (video +1 día 10:00, Shorts cada 2 días, rotación por ventanas); el usuario ajusta fechas con el calendario del portal y aprueba.

## 5 · Terminar
Cuando solo falte lo del usuario: un resumen corto en el chat (qué se hizo, tiempos, qué le toca y dónde) y un aviso `--espera-usuario`. Al publicarse todo: `limpieza <slug>` (libera el volumen de Modal) y reporta la métrica de principio a fin.

## 6 · Si algo falla
1. Lee el error completo; 2. corrígelo en el código (no a mano en los archivos de salida); 3. corre las pruebas relevantes (`.venv/bin/python -m unittest discover pruebas -p test_<x>.py`, `estilo/pruebas/correr.sh <nombre>`, `npx tsc --noEmit`; reparte en paralelo lo lento); 4. reintenta **una vez**; 5. anota el aprendizaje en «Aprendizajes» de la directiva de esa etapa; 6. si sigue fallando, `bitacora --nivel error` explicando la causa y qué probé, y dile al usuario. Si Modal falla o es lento, `--local`: **publicar gana a pulir** (modo corte mínimo de `00_pipeline.md`).

## Reglas
- Nada sale de esta máquina sin plan aprobado (excepto Modal, Kie y OpenRouter dentro de lo autorizado arriba).
- Jamás pruebes escrituras sobre `trabajo/` real: usa una copia con `VA_TRABAJO` (y `meta.json`).
- Detén solo los procesos que tú arrancaste (`npm run encender -- --apagar`).
- Secretos solo en `.env`; no los repitas en el chat ni en avisos.

## Aprendizajes
- (2026-12-20) La grabación vive en `videos/` (INTRO.mp4 + CONTENIDO.mp4), no en `entrada/`; ambas carpetas están fuera de git.
