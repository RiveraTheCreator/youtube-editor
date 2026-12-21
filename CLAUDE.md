# video-automations

Pipeline de edición para el canal de YouTube: de una toma de OBS a video largo, 2-3 Shorts y textos.
**Meta: menos de 2 horas de grabar a publicar. Piso: el pipeline nunca bloquea la publicación.**

## Arquitectura DOE

| Capa | Dónde | Qué hace |
|---|---|---|
| **Directivas** | `directivas/` | SOPs en Markdown: objetivo, entradas, pasos, salidas, errores. Definen *qué*. |
| **Orquestación** | tú (Claude) | Lees la directiva, decides, llamas etapas, revisas resultados, preguntas. |
| **Ejecución** | `ejecucion/` | Paquete Python determinista. Hace el trabajo. |

Todo lo repetible y exacto va en código; el juicio (qué toma sobra, qué título, qué clip) es tuyo.

```
ejecucion/
  __main__.py    única entrada: python -m ejecucion <etapa> <slug>
  config.py      rutas, parámetros y variables de entorno
  trabajo.py     trabajo/<slug>/ y estado.json
  media.py       ffmpeg y cálculo de tramos
  contratos.py   valida los JSON de juicio
  etapas/        un módulo por etapa
  ejecutores/    local.py y en_modal.py, misma interfaz
```

**Gráficos:** `estilo/` es un proyecto Node (Remotion + galería de estilos). La marca elegida vive en `estilo/marca.json`; `graficos.json` admite `cues` (cuándo dices cada ítem) y la composición final también corre en Modal; la etapa `graficos` los renderiza (Modal por defecto) y los pone sobre `final.mp4`. Ver `directivas/05b_graficos.md`. `cd estilo && npx vite` abre **CabinaEdits** (http://127.0.0.1:5173/): *Inicio* (cada video es un proyecto), *Estilos*, *Ajustes* (OpenRouter y Google Drive con ✓) y por proyecto Resumen, Transcripción, Títulos y paquete, Shorts (banderazo) y Miniaturas (en construcción). Antes era la pestaña *Videos* (estado, descartes, gráficos, clips y paquete propuestos, y los videos ya procesados; solo lectura) y la pestaña *Estilos*. Arriba hay una barra de progreso de la etapa en curso: cada etapa informa con `ejecucion/progreso.py` (`progreso.fase(...)`, `progreso.avance(0..1)`; escribe `trabajo/<slug>/progreso.json`). Una etapa nueva que tarde más de unos segundos debe llamarlo. Cuando propongas algo, déjalo en `trabajo/<slug>/` (descartes.json, graficos.json, clips.json, paquete.md) y el panel lo muestra.

**Se empieza en local y después se migra a la nube.** Para no romper eso:
- Cada etapa lee y escribe archivos; no sabe dónde corre lo pesado.
- Solo `ejecutores/` importa Modal.
- El juicio entra como JSON que pasa por `contratos.py`. Hoy lo escribes tú; en la nube lo hará la API de Claude.
- Un paso nuevo es un módulo en `etapas/`, registrado en `etapas/__init__.py`, con su directiva.

## Cómo operar

1. Corre `.venv/bin/python -m ejecucion estado <slug>` para saber qué sigue (`--help` lista las etapas).
2. Lee la directiva de ese paso (`directivas/00_pipeline.md` es el índice).
3. Usa la etapa existente antes de escribir código nuevo.
4. Cada video vive en `trabajo/<slug>/`. Todos los tiempos son **segundos del video original**.
5. Si una etapa falla: lee el error, corrige, prueba (`.venv/bin/python -m unittest discover pruebas`)
   y anota lo aprendido en la sección "Aprendizajes" de la directiva.
6. No borres ni reescribas una directiva sin preguntar; agregar aprendizajes sí está permitido.

**CabinaEdits (portal):** los títulos se generan con el marco C.L.I.C.K. de `directivas/marcos/` (gitignored; ver `05_empaquetado.md`); la IA es OpenRouter (solo texto, llave en `.env`, modelo elegible) y solo se llama con el clic del usuario. *Subir a Google Drive* usa OAuth (`drive.file`) desde el portal; las llaves van a `.env`. Los Shorts solo se renderizan con banderazo (`clips_estado.json`): el del usuario, o el mío hasta 3 por video (autorización de `directivas/08_operacion.md`). HyperFrames (`hf:<id>`) se renderiza **solo en Modal** (`directivas/06b_hyperframes.md`).

**Modo operación:** el usuario graba en OBS (INTRO + CONTENIDO), deja los archivos en `videos/` (o `entrada/`) y dice «ya subí el video». Yo enciendo todo con `cd estilo && npm run encender`, opero el pipeline entero siguiendo `directivas/08_operacion.md`, narro cada fase en el chat y en el panel **En vivo** del portal (`python -m ejecucion bitacora <slug> "texto" --fase … --nivel …`; `#/vivo`, con campana y avisos), corrijo los bugs que aparezcan (con pruebas y «Aprendizajes») y dejo listo para que el usuario solo apruebe título, hashtags, miniaturas, fechas y A/B. El calendario del portal usa selector de fecha y hora y semáforo de estados; los hashtags los propone la IA desde el brief de Miniaturas y los elige el usuario.

**Publicación:** `directivas/07_publicacion.md` (YouTube desde el portal: subida privada/programada, rotación A/B y monitoreo; planificador local `npm run planificador` en `estilo/`). Sin bot externo.

**Shorts:** `directivas/06_clips.md` (comando `short`, plan por clip, reglas aprendidas). **Borradores en directivas:** `05c_intro.md` (intro animada), `05d_miniaturas.md` (OpenRouter imágenes). Música generada con Kie.ai solo con confirmación del gasto (`KIE_API_KEY` en `.env`).

## Modal (procesos pesados)

**Por defecto** corren en Modal: transcripción en GPU (T4, L4 o A10, la que haya libre) y render y clips en
8 núcleos de CPU (NVENC no está disponible en los contenedores de Modal; no usar GPU para codificar). `--local` o `VA_LOCAL=1` usan esta máquina.
Los gráficos (Remotion) corren en 8 núcleos de CPU en Modal, sin subir video: solo viajan el JSON del lote y los clips de gráficos. Ingesta, silencios, cortes y la superposición final con ffmpeg son ligeros y siempre locales.

- Todo el código de Modal está en `ejecucion/ejecutores/en_modal.py`. Volumen: `video-automations`.
- El original se sube una vez por video y se reutiliza. Al publicar: `limpieza <slug>`.
- Cuesta por segundo (incluido en los 30 USD/mes gratis al volumen actual). No lances renders repetidos sin motivo.
- Si Modal falla o la subida es muy lenta, usa `--local`: el pipeline no bloquea la publicación.

## Reglas

- Los archivos en `entrada/` y `videos/` (grabaciones de OBS) son el original: nunca se modifican ni se borran.
- Subir audio y video de este pipeline al Modal del usuario está autorizado (2026-12-19); no preguntes cada vez.
- Autorizado de forma permanente (2026-12-20), sin preguntar cada vez: elegir y renderizar **hasta 3 Shorts por video**; generar su música con Kie.ai (reutiliza el catálogo y adapta la duración del Short a la pista para gastar pocos créditos; ver `08_operacion.md`); y proponer títulos, hashtags y plan A/B con IA de texto. El título y los hashtags los elige el usuario; las imágenes de miniaturas siguen con su clic (tope US$1).
- Publicar o mandar cualquier otra cosa fuera de la máquina requiere confirmación explícita, cada vez. Excepción (2026-12-20): en la pestaña *Publicación* del portal, el usuario aprueba un **plan calendarizado**; esa aprobación cubre solo lo listado en él (subidas privadas/programadas y rotaciones A/B). Cualquier cambio al plan exige aprobar de nuevo.
- El título lo elige el usuario y la miniatura la hace el usuario. Tú propones.
- Todo el contenido público va en español.
- Secretos solo en `.env` (ver `.env.example`). Nunca en scripts ni directivas.
- Temporales en `trabajo/<slug>/tmp/`; se pueden regenerar.

## Instalación

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
# Si falla por "ensurepip is not available" (sin python3-venv):
python3 -m venv --clear --without-pip .venv && python3 -m pip --python .venv/bin/python install -r requirements.txt
```
Si no hay `ffmpeg` en el sistema, los scripts usan el que trae `imageio-ffmpeg`.
