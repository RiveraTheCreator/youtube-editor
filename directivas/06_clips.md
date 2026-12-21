# 06 · Clips y Shorts verticales

Referencia de estilo: Short de 51 s, 9:16, gancho en 3 s, subtítulos por palabra, un visual por idea, cierre limpio.
Notas de estudio en `referencia/analisis.md`.

## Flujo
1. **Proponer** (juicio tuyo) → `trabajo/<slug>/clips.json`:
```json
[{"inicio": 93.45, "fin": 148.95, "nombre": "prototipo-dos-ofertas",
  "gancho": "frase de los primeros 3 s", "promesa": "qué se lleva el espectador",
  "cierre": "frase final", "razon": "por qué funciona", "estado": "propuesto"}]
```
   Reglas: gancho dentro de los primeros 3 s, 30–60 s (el contrato admite 20–61), empieza y termina en palabra
   completa (ajusta con los tiempos de `palabras` de `transcripcion.json`), se entiende sin el video largo y
   cierra una idea. Evita arranques con aire o muletillas.
2. **Banderazo**: el usuario marca *Dar banderazo* en la pestaña Shorts del portal (guarda `clips_estado.json`)
   o te lo dice. **Nunca renderices un clip sin banderazo.** `--todos` existe solo por si el usuario lo pide.
3. **Cortar y revisar**: `python -m ejecucion clips <slug>` descarta silencios y descartes del rango, imprime
   `AVISO` si algo falla (duración, palabra cortada, gancho que no llega; `ejecucion/shorts.py`).
4. **Subtítulos por palabra y motions verticales** (iteración 2): composición Remotion transparente
   (1–3 palabras por bloque, nunca sobre boca ni mentón) y tarjetas de impacto `hf:<id>` (ver `06b_hyperframes.md`).
5. **Audio** (opcional): −14 LUFS y true peak ≤ −1.5 dBTP medidos en el archivo final.
6. **Render** en Modal (8 CPU), 1080×1920. `--local` solo para el corte simple.
7. **Revisión humana**: el usuario ve cada Short antes de publicar. Salida: `clips/<nombre>.mp4`.

Funciona la acción real: la calle, un cliente, un número honesto, construir en vivo, una lección corta.
En video de pantalla el recorte centrado puede cortar contenido: avisa al usuario.

## Comando de un Short
`python -m ejecucion short <slug> <nombre> [--reusar] [--sin-tarjetas] [--sin-musica]` (solo clips con banderazo).
Lee el plan `trabajo/<slug>/shorts/<nombre>.json` (juicio tuyo): `apertura` (cold open: segundos del original), `kicker`,
`acentos` (palabras resaltadas), `tarjetas` (`hf:v.gancho|v.lista|v.cita`, `parte: apertura` o `desde/hasta`, `cues` en segundos
del original, `slots`), `musica {archivo, desde, db}`. Tarjetas HyperFrames en Modal; subtítulos `.ass` y mezcla en una pasada de ffmpeg local
(~5 min). `--reusar` evita volver a llamar a Modal. Diseño: panel de cara abajo (1080×1000, recorte centrado en `CARA_CENTRO`), tarjeta arriba
(1080×920), subtítulos de 1–3 palabras sobre el pecho. Código: `ejecucion/short.py`, `ejecucion/etapas/short.py`.

## Reglas aprendidas (Short 1)
- Los tiempos de palabra de Whisper llegan ~0.2–0.3 s antes del final real: nunca cortes en `fin` de palabra. `short.refinar_tramos` mueve inicio y
  final del clip a una pausa medida en el audio y deja ~60 ms de cola; micro-fundidos de 20/40 ms en cada corte.
- Con poca señal sobre el ruido del cuarto (voz ~5 dB sobre el piso) la energía no separa habla de silencio: el Short 2 cortó «80 po(r ciento)». `short.cola_minima` estima el fin real desde la transcripción (+0.30 s; +0.45 s en cifras/«%», sin pasar de la siguiente palabra) y el corte final nunca queda antes. Al planear una apertura, termina en una pausa clara y revisa el último fotograma/audio.
- `v-gancho`: la palabra clave se encoge sola si pasa de 900 px (p. ej. «AGRADECIDO»); en listas, entre una tarjeta y la siguiente puede quedar un hueco de ~0.7 s por el fundido: solápalas 0.3 s en el plan si molesta.
- Las tarjetas 16:9 del kit se ven diminutas en vertical: usa las verticales nativas (`v-*.html`, 1080×920, letra ≥58 px). Cada tarjeta lleva fuentes
  empaquetadas (`estilo/hyperframes/fuentes/`) porque Modal no carga Google Fonts. No uses glifos (✓): dibuja con CSS.
- Un selector `#ID` sin sustituir deja el elemento invisible: revisa un fotograma a tamaño completo de cada tarjeta nueva.
- Que no quede el panel superior vacío: cubre toda la voz con tarjetas (la zona sin tarjeta solo muestra el rótulo).
- Mezcla: voz −16 LUFS, música 18 dB abajo, `loudnorm` −14 y `alimiter` con `level=false` (sin eso sube el volumen). Mide con `ebur128`; el último render dio
  −15.1 LUFS y pico −2.3 dBFS: sube la voz ~1 LU en el siguiente.
- Música: carpeta `musica/` (gitignored, sin licencias de terceros). Generar con Kie.ai (`KIE_API_KEY` en `.env`) cuesta 12 créditos por llamada V6 (2 pistas);
  confirma el gasto con el usuario. No hay versión más barata: Kie.ai cobra 12 créditos (≈US$0.06) por petición de generación, que devuelve 2 pistas (el «desde 0.4» de su página es de operaciones auxiliares). Suno no respeta la duración pedida (salen ~75–120 s): el costo es por petición, no por segundo; recorta con ffmpeg a ~60 s con fundido de salida (`-t 60 -af afade=t=out:st=56:d=4`) y registra ese archivo en el catálogo. La opción sin costo es una pista con drums de YouTube Audio Library/Pixabay en `musica/` más una entrada en `musica/catalogo.json`. Selector de vibe por Short en el portal (pestaña Shorts; lee `musica/catalogo.json`, guarda `musica` en el plan). Vibes previstos: *Sobrio* (take-0) y *Desafiante* (drums, ~110 bpm).

## Aprendizajes
- Un clip empezaba con 4 s de silencio antes de la primera palabra: `shorts.revisar` lo avisa; ajusta `inicio` a la palabra.
