# 05b · Gráficos animados (Remotion)

## Objetivo
Poner sobre `final.mp4` los gráficos animados de la marca elegida en la galería (`estilo/marca.json`).

## Entradas
- `trabajo/<slug>/final.mp4` y `cortes.json` (etapa `render` hecha).
- `trabajo/<slug>/graficos.json`, escrito por Claude y aprobado por el usuario. Tiempos en **segundos del original**:
  ```json
  [{"inicio": 12.0, "fin": 16.5, "plantilla": "cifra", "datos": {"valor": 39, "texto": "respuesta rápida"}},
   {"inicio": 20.0, "fin": 38.0, "plantilla": "pasos", "cues": [20.4, 25.1, 30.8], "datos": {"items": ["A", "B", "C"]}}]
  ```
  `cues` (opcional, segundos del original, crecientes y dentro de `[inicio, fin]`): el momento en que **dices** cada ítem, paso, nodo o hito. Sin `cues` el gráfico avanza a ritmo fijo y se desincroniza de tu explicación.
- `estilo/marca.json` (paleta, tipografías, fondo, tarjeta, movimiento). Se cambia con `cd estilo && npx vite`.

## Pasos
1. Proponer `graficos.json` desde la transcripción: un gráfico por idea que lo pida (cifra, lista, proceso, comparación). Mínimo 1.5 s cada uno, sin encimarse. La referencia alterna cara completa y gráfico, con un visual cada pocos segundos mientras explica.
   - **Todo gráfico con varios ítems lleva `cues`** (`pasos`, `proceso`, `etapas`, `comparativa`, `embudo`, `dona`, `arbol`, `ciclo`, `tiempo`, `barras`, `lista-viva`, `frase`): saca cada tiempo de `transcripcion.json` (`palabras[].inicio` de la primera palabra de cada ítem). No propongas uno de estos sin `cues`.
   - **Énfasis ligero** (`clave`, `frase`, `cifra-mini`, `lista-viva`, `tercio`): transparentes, van sobre tu cara. Úsalos para palabras clave, frases memorables y cifras sueltas, aprox. uno cada 30 a 60 s.
   - **Explicaciones** (`proceso`, `etapas`, `comparativa`, `embudo`, `balanza`, `definicion`): cuando expliques un flujo, fases, un antes/después o un costo contra beneficio.
2. El usuario aprueba o corrige. Publicar nada: es solo local.
3. `python -m ejecucion graficos <slug>` (Modal por defecto, `--local` aquí).
4. Revisar `final_graficos.mp4`. `final.mp4` no se toca.

## Cómo funciona
- Cada gráfico se renderiza como video de la duración exacta del tramo (Remotion, `estilo/render_lote.mjs`).
- **Planos opacos** (todas menos `tercio`): ocupan todo el cuadro y ffmpeg recorta tu cara de `final.mp4` al recuadro de la derecha. Es lo que hace el video de referencia.
- **Transparentes** (`tercio`, `clave`, `frase`, `cifra-mini`, `lista-viva`): se renderizan con alfa (ProRes 4444) y solo se superponen.
- Un gráfico que cae casi entero en un corte se omite con un aviso.
- Si tu cara no está centrada en la toma: `VA_CARA_X` (0 izquierda, 1 derecha; por defecto 0.43, calibrado con la primera grabación).

## Plantillas y `datos` (todo opcional; hay valores de ejemplo)
| plantilla | datos |
|---|---|
| `titulo` | `titulo`, `subtitulo` |
| `tablero` | `filas` (lista de textos cortos, máx. 15 letras) |
| `cita` | `texto`, `autor` |
| `tercio` | `nombre`, `cargo` |
| `cifra` | `valor` (0-100), `contexto`, `texto` |
| `barras` | `titulo`, `leyenda`, `barras: [{n, v, base}]` (`base` 0 = barra total) |
| `linea` | `titulo`, `leyenda`, `serie` (números), `nota`, `notaEn` (índice) |
| `dona` | `titulo`, `leyenda`, `pasos` (lista) |
| `pasos` | `titulo`, `leyenda`, `items` (lista) |
| `arbol` | `raiz`, `hijos` (lista), `activo` (índice), `pie` |
| `ciclo` | `nodos` (lista), `centro` |
| `tiempo` | `titulo`, `leyenda`, `hitos: [{a, n}]` |
| `captura` | `url`, `titular`, `frase` (es un navegador dibujado, no una captura real) |
| `plano` | `titulo`, `subtitulo` |
| `clave` | `texto`, `detalle`, `lado` (`izquierda`/`derecha`) |
| `frase` | `texto`, `autor` (un `cue` por palabra; sin `cues`, ritmo fijo) |
| `cifra-mini` | `valor` (texto, p. ej. `"13 %"`), `etiqueta` |
| `lista-viva` | `items` (2 a 4 textos) |
| `proceso` | `titulo`, `leyenda`, `pasos` (textos o `{n, detalle}`, 3 a 6) |
| `etapas` | `titulo`, `leyenda`, `etapas` (`{n, detalle}`) |
| `comparativa` | `titulo`, `izquierda`, `derecha`, `filas` (pares), `veredicto`; un `cue` por fila y uno más para el veredicto |
| `embudo` | `titulo`, `etapas: [{n, v}]` |
| `definicion` | `termino`, `tipo`, `definicion`, `nota` |
| `balanza` | `titulo`, `izquierda: {n, v}`, `derecha: {n, v}`, `simbolo` |

## Salidas
`trabajo/<slug>/graficos/NN-<plantilla>.mp4|mov` (regenerables) y `final_graficos.mp4`.

## Errores
- «Falta estilo/marca.json»: abre la galería y guarda la elección.
- «Remotion falló»: reintenta con `--local`; local necesita Node 20, `npm install` en `estilo/` y Chromium (`VA_NAVEGADOR`).
- Modal: la primera vez construye la imagen (~2 min); después tarda lo que el render (~1 min para 3 gráficos).

## Nueva plantilla
Componente en `estilo/src/composiciones/` con props `{marca, datos, real}`, entrada en `estilo/src/registro.ts`, el id en `config.PLANTILLAS` y una fila en la tabla de arriba.

## Aprendizajes
- Primer video real: los gráficos con pasos iban a destiempo (ritmo fijo) y solo hubo 7 en 17 min. Se agregaron `cues` y la familia de énfasis y de procesos.
- La composición con ffmpeg tardaba ~23 min en local para 984 s de video; ahora corre en Modal (8 núcleos) y reutiliza el `final.mp4` que dejó el render si sigue en el volumen.
- Los gráficos de Nick son planos opacos con recuadro de cara, no overlays; por eso `tercio` es la única plantilla con alfa.
- `overlay` de ffmpeg necesita `format=auto` para respetar la transparencia.
- Un `line-height: 0` heredado del CSS de la galería encimaba el texto: las composiciones fijan el suyo.
- Render local de 3 gráficos ≈ 75 s (casi todo es el bundle y el arranque de Chromium); en Modal sale igual al decibel (PSNR 60 contra el local).
- `plano` con `real` no dibuja la cámara de relleno: la cara llega del recorte de ffmpeg, sin la animación de encogerse.
