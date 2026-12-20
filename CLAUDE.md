# video-automations

Pipeline de edición para el canal de YouTube: de una toma de OBS a video largo, 2-3 Shorts y textos.
**Meta: menos de 2 horas de grabar a publicar. Piso: el pipeline nunca bloquea la publicación.**

## Arquitectura DOE

| Capa | Dónde | Qué hace |
|---|---|---|
| **Directivas** | `directivas/` | SOPs en Markdown: objetivo, entradas, pasos, salidas, errores. Definen *qué*. |
| **Orquestación** | tú (Claude) | Lees la directiva, decides, llamas scripts, revisas resultados, preguntas. Definen *en qué orden y con qué criterio*. |
| **Ejecución** | `ejecucion/` | Scripts Python deterministas. Hacen el trabajo. |

Por qué: cada paso hecho "a mano" por el modelo acumula error. Todo lo repetible y exacto
(cortar, transcribir, renderizar) va en un script; el juicio (qué toma sobra, qué título, qué clip) es tuyo.

## Cómo operar

1. Empieza por `directivas/00_pipeline.md` y sigue la directiva del paso actual.
2. Usa el script existente antes de escribir otro. Cada uno tiene `--help`.
3. Intérprete: `.venv/bin/python`.
4. Cada video vive en `trabajo/<slug>/`. Todos los tiempos son **segundos del video original**.
5. Si un script falla: lee el error, corrige el script, pruébalo (`.venv/bin/python -m unittest discover pruebas`)
   y anota lo aprendido en la sección "Aprendizajes" de la directiva.
6. No borres ni reescribas una directiva sin preguntar; agregar aprendizajes sí está permitido.

## Modal (procesos pesados)

**Por defecto** corren en Modal: transcripción en GPU (T4, L4 o A10, la que haya libre) y render y clips en
8 núcleos de CPU (NVENC no está disponible en los contenedores de Modal; no usar GPU para codificar). `--local` o `VA_LOCAL=1` usan esta máquina.
Ingesta, silencios y plan de cortes son ligeros y siempre son locales.

- Código remoto: `ejecucion/modal_app.py`; cliente: `ejecucion/nube.py`. Volumen: `video-automations`.
- El original se sube una vez por video y se reutiliza. Al publicar: `limpiar_nube.py <slug>`.
- Cuesta por segundo (incluido en los 30 USD/mes gratis al volumen actual). No lances renders repetidos sin motivo.
- Si Modal falla o la subida es muy lenta, usa `--local`: el pipeline no bloquea la publicación.

## Reglas

- El archivo en `entrada/` es el original: nunca se modifica ni se borra.
- Subir audio y video de este pipeline al Modal del usuario está autorizado (2026-12-19); no preguntes cada vez.
- Publicar o mandar cualquier otra cosa fuera de la máquina requiere confirmación explícita, cada vez.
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
