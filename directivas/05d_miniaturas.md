# 05d · Miniaturas con OpenRouter (portal CabinaEdits, pestaña Miniaturas)

El usuario hace y elige la miniatura; tú propones conceptos y borradores. Marcos (gitignored): `directivas/marcos/miniaturas.md` (checklist), `click.md`, `miniaturas_flujo.md` (resumen del PDF de Dill Toma; solo estudio privado).

**Por qué OpenRouter y no Higgsfield (de pago):** mismos modelos, pago por uso. Medido el 2026-12-20, 16:9, prompt de texto: Nano Banana 3 (`google/gemini-nano-banana-3`) US$0.037 en 10 s; Seedream 5.5 US$0.035 en 25 s (solo acepta `modalities:["image"]`). Higgsfield Starter US$19/mes: Nano Banana 3 ≈ US$0.035. No hay opción gratuita equivalente.

## Flujo y archivos (`trabajo/<slug>/miniaturas/`)
1. `brief.json` (portal; «Sugerir con IA» usa solo texto). 2. `investigacion.json`: **la haces tú en la sesión** con Firecrawl (`youtube-com/videos/search_videos`, ~7–8 videos con vistas, antigüedad y patrón de miniatura; descarga las miniaturas solo para mirarlas y bórralas). Contrato en `contratos.validar_miniaturas`.
3. `refs/` + `refs.json`: fotos del usuario (solo png/jpg ≤8 MB, se guardan locales). 4. `conceptos.json`: 3 conceptos (texto de OpenRouter con los marcos; clic del usuario). 5. `bocetos/` y `finales/`: «Aprobar y generar» (clic = consentimiento; las fotos viajan a OpenRouter solo entonces y solo las marcadas). 6. `gasto.json`: suma de `usage.cost`; **tope US$1 por proyecto** (bloquea antes de llamar).

## Código
`estilo/openrouter.ts` (`imagen`, `generarConceptos`, `sugerirBrief`, `validarConceptos`), `estilo/miniaturas.ts` (tope, refs, `generar`, `estado`), endpoints `miniaturas/*` en `estilo/api.ts`, UI `estilo/src/portal/Miniaturas.tsx`. Modelos en `.env`: `OPENROUTER_IMAGE_MODEL` (final) y `OPENROUTER_SKETCH_MODEL` (bocetos); por defecto Nano Banana 3.
**Pruebas:** `python -m unittest discover pruebas` (contratos) y `estilo/pruebas/correr.sh` (Node, con un OpenRouter falso vía `OPENROUTER_BASE`).

## Corregir y regenerar
En cada concepto puedes marcar imágenes de referencia (con una nota por imagen: qué es o qué corregir), agregar más medios en cualquier momento, escribir *qué corregir, cómo y dónde* y pulsar «Corregir esta» en un boceto/final: esa imagen viaja primero como base y el prompt pide revisarla cambiando solo lo indicado (`base`, `notas`, `instruccion` en `miniaturas/generar`). Cada regeneración guarda un archivo nuevo (`<concepto>-N`) y registra su gasto.

## Qué viaja y ganadores
Nada viaja por defecto: en cada concepto marcas las imágenes de esta iteración y (opcional) la imagen base a corregir; el recuadro «Se enviará a OpenRouter» lo muestra antes del clic. Las sugeridas por la IA solo se marcan con su botón. Cada boceto/final alterna «Marcar ganador» (`ganadores.json` = `{bocetos[], finales[]}`, hasta 3 de cada tipo para el A/B; el formato viejo de una sola imagen se migra solo). Nunca pruebes endpoints de escritura sobre un proyecto real del usuario: `ganadores.json`, `gasto.json` y `conceptos.json` son su trabajo.

## Contextos separados (bug corregido)
Cada iteración debe partir limpia. Reglas: una imagen base solo sirve para su propio concepto; un boceto solo se corrige desde otro boceto (no desde una final); una final puede partir de un boceto aprobado (el prompt lo trata como «boceto aprobado: conserva su composición», no como «miniatura actual»). Tras cada generación el portal vacía la base, la corrección y las notas por imagen; las fotos marcadas se conservan y el recuadro «Se enviará a OpenRouter» siempre muestra lo que viaja.

## Errores conocidos
- **OpenRouter 402 «requires at least $1.00 in balance for image or video output»:** OpenRouter exige que la llave tenga ≥US$1 de saldo/límite disponible para generar imagen. Se arregla en su panel: subir el límite total de la llave (o recargar saldo). No es un error del portal ni cuenta contra el tope del proyecto.
- Fotos de cámara de 3–6 MB: se reducen a 1280 px antes de enviar.

## Reglas
No generar ni gastar sin aprobación; no repetir el título en la imagen; texto ≤6 palabras; cara con ojos visibles a un tercio; legible a 168×94. Nunca incluyas nombre ni correo del usuario en peticiones externas.
**Pendiente de validar con el usuario:** fidelidad de rostro con sus fotos y si conviene un modelo más barato para bocetos (medir antes de cambiar).


## A/B: 2–3 miniaturas × 2–3 títulos
- Títulos: en «Títulos y paquete», «+ A/B» marca 2–3 candidatos (`proyecto.json: titulos_ab`) y «★ Principal» elige el que da nombre al proyecto y alimenta el brief (`titulo_elegido`).
- Panel «Ganadores y A/B» (Miniaturas): matriz título × miniatura con vista tipo YouTube (escritorio/móvil), casilla «Probar» por combinación (`plan_ab.json: marcadas`) y plan por rondas generado por código (`estilo/ab.ts: construirRondas`): 1) miniaturas con el título principal, 2) títulos con la miniatura ganadora de la ronda 1, 3) combinación final. Por ronda se marca la ganadora y se anota el resultado; «Copiar plan de pruebas» lo exporta.
- Todo es local (sin OpenRouter). Para probar escrituras usa una copia con `VA_TRABAJO` y un `meta.json`, nunca `trabajo/` real.
