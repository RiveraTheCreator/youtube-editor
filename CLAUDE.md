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

## Modal (procesos pesados)

**Por defecto** corren en Modal: transcripción en GPU (T4, L4 o A10, la que haya libre) y render y clips en
8 núcleos de CPU (NVENC no está disponible en los contenedores de Modal; no usar GPU para codificar). `--local` o `VA_LOCAL=1` usan esta máquina.
Ingesta, silencios y cortes son ligeros y siempre son locales.

- Todo el código de Modal está en `ejecucion/ejecutores/en_modal.py`. Volumen: `video-automations`.
- El original se sube una vez por video y se reutiliza. Al publicar: `limpieza <slug>`.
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
