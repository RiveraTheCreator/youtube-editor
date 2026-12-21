# Análisis de estilo: video de referencia de Nick Saraev

Fuente: https://youtu.be/25KVZUg56_s (28:24). Estudio privado de **estructura y movimiento**. No se copian logos, textos ni
identidad de su canal. Los fotogramas están en `referencia/hojas/` (no se publican). Revisé 11 de 24 hojas de contacto
(un fotograma cada 6 s, repartidas de principio a fin), 4 fotogramas completos y 83 cambios de escena.

## Cómo está armado el video
- Ritmo: un cambio de plano cada ~20 s de media (83 cambios en 1704 s).
- Tres planos: **(A)** cámara a pantalla completa, **(B)** gráfico a pantalla completa con un recuadro vertical de la cara a la
  derecha, **(C)** captura de una página web con la cara en recuadro.
- La cámara completa se usa para abrir y cerrar ideas y para decir lo personal; los gráficos ilustran cada afirmación.
- El gráfico no es una capa transparente: **reemplaza el plano** y la cara se muestra en un recuadro. Esto cambia el diseño
  de la fase 4 (ver abajo).

## Sistema visual (medido sobre los fotogramas)
| Elemento | Observado |
|---|---|
| Fondo | Casi negro: `#131313` en bordes, `#1a1a1a` al centro (viñeta suave) |
| Tarjeta | `#191919`, radio ~10 px, borde casi invisible, sombra suave, puntos de ventana en las maquetas de apps |
| Color | Prácticamente monocromo: blanco para lo seleccionado, grises `#bcbcbc` y `#5e5e5e` para el resto. Sin color de acento |
| Énfasis | Un elemento se rellena de blanco y los demás se atenúan |
| Títulos | Serif ligera (tipo Newsreader/Tiempos), con una línea gris de leyenda debajo ("Illustration") |
| Etiquetas | Sans geométrica (tipo Manrope), blanco y gris |
| Recuadro de cara | Vertical, ~12 % del ancho y ~29 % del alto, pegado al borde derecho, centrado en vertical, esquinas redondeadas |
| Duración de entrada | ~0.3 s entre plano y plano; las piezas dentro del gráfico entran escalonadas |

Aviso de medición: la tipografía es una estimación visual (no la leí del código), y el color de acento del recuadro lo tomé
de un solo punto de muestra por zona.

## Movimiento
1. Entrada escalonada: las piezas aparecen una tras otra con fundido y desplazamiento corto.
2. Trazos que se dibujan: aros, flechas, conectores y curvas se completan progresivamente.
3. Contadores que suben (de 6:00 a 28:30, o 5 000 personas).
4. Selección: el elemento activo se vuelve blanco y el resto baja de opacidad.
5. Cuadrículas de celdas o puntos que se rellenan para mostrar proporciones.
6. Cambio de plano rápido y limpio, sin transiciones decorativas.

## Categorías encontradas
| Categoría | Ejemplos vistos | Complejidad |
|---|---|---|
| Título grande | "Exactly how", línea fina debajo | Baja |
| Tablero de letras | "AI CONSULTING IN 2027" en casillas que giran | Media |
| Cita | Frase serif con comillas | Baja |
| Cifra y proporción | "17% to 20%", 100 casillas que se llenan, contadores | Baja |
| Lista con selección | Pasos donde uno se resalta | Baja |
| Árbol o jerarquía | Organigrama, árbol de decisiones que ilumina un nodo | Media |
| Ciclo | Aro de 6 pasos con flechas y "Rinse and repeat" al centro | Media |
| Dona o progreso | "1 of 6" con leyenda | Media |
| Línea de tiempo | Vertical, con año y título | Baja |
| Gráficas | Barras de cascada, línea con anotación manuscrita, radar, dispersión 2x2, Gantt | Media |
| Embudo y flujo | Sankey, embudo con puntos | Alta |
| Captura de página | Navegador con texto subrayado animado | Media |
| Maquetas de app | iPhone con notificaciones, bandeja de correo, calendario, mapa, hoja de cálculo | Media-alta |
| Tarjetas de precios | Tres planes con uno destacado | Baja |
| Ilustración 3D isométrica | Ciudad, fábrica, vías, arco, chip, tablero Plinko, faro, cohete, en escala de grises | Muy alta |
| Cambio de plano | Cámara completa a gráfico con recuadro de cara | Media |

## Qué replico y qué no
- **Sí:** estructura de planos, movimientos, sistema monocromo de tarjetas, categorías 2D (hasta "Media").
- **Opcional más adelante:** ilustraciones 3D (requieren Three.js; es lo más caro de producir).
- **No:** su paleta exacta como identidad, sus textos, ni sus ilustraciones concretas. Tú eliges la marca en la galería.

## Consecuencia para la fase 4
El plan decía "superponer gráficos con transparencia". Con este estilo conviene otra cosa: renderizar el **plano completo
del gráfico** (fondo opaco) y componerlo con ffmpeg en el tramo correspondiente, con la cara recortada del original en el
recuadro. Solo el tercio inferior y la cita pueden ir con transparencia.


---

## Segundo video de referencia (cSdTCIKrUiE, "What I'd Learn Instead of Prompt Engineering in 2027?", 11 min)

Revisadas las 12 hojas de contacto (un fotograma cada 5 s, 60 s por hoja).

**Ritmo:** casi no hay tramos de cara sola: dominan los planos de gráfico con el recuadro de cara a la derecha, y la cara completa vuelve unos segundos cada minuto. Un visual nuevo cada 5 a 15 s.

**Mismo sistema visual** que el primero (fondo casi negro, serif ligera + sans, monocromo), con más "ilustraciones" que acompañan una idea:
| Tipo visto | Ejemplos | ¿Remotion 2D? |
|---|---|---|
| Línea de tiempo con barra | "Seven years of building AI systems" | sí (`tiempo`) |
| Definición tipo diccionario | "role engineering" | sí (`definicion`) |
| Cita con atribución | "It can go for days, weeks, months…" | sí (`cita`) |
| Pantallas de interfaz | iPhone, navegador, correo, Slack, mapas, tablero kanban | parcial (`captura`); cada una es un dibujo a medida |
| Terminal / log | "Here's the goal. Keep going." | posible, no incluida aún |
| Tablero de letras y tarjetas con selección | SMART: "SPECIFIC / MEASURABLE…" | sí (`tablero`, `pasos`) |
| Comparativa en tabla con puntos | "What a new hire gets" (empleado vs Claude) | sí (`comparativa`) |
| Proceso y puente | "The shift: Prompting AI → Managing AI" | sí (`proceso`) |
| Etapas en secuencia | "Once… Then…" | sí (`etapas`) |
| Ciclo con cifra al centro | "The training loop ×1.4" | sí (`ciclo`) |
| Embudo de puntos | "Out of 100 businesses you reach → 12" | sí (`embudo`, `cifra`) |
| Costo contra beneficio | "Is the support agent worth it?" (balanza) | sí (`balanza`) |
| Calculadora con sliders | "One day, extrapolated" | posible, no incluida aún |
| Pizarra con anotación a mano | "Task A / Opens with small talk" | posible con una fuente manuscrita |
| Gráficos de datos | barras, líneas, columnas apiladas | sí (`barras`, `linea`) |
| **Escenas 3D** | monedas apiladas, globo, pirámide de bolas, terreno, estante | **fuera de alcance** con Remotion 2D; haría falta `@remotion/three` y modelado |

**Lo que cambia respecto al primero:** los gráficos siguen lo que dice (cada ítem entra en la palabra correspondiente), no un reloj fijo; y casi cada idea lleva su metáfora visual. Para replicarlo con un solo creador, la regla práctica es subir la densidad de visuales ligeros (énfasis) y sincronizar con `cues`.

## Tercer video de referencia (yOUUHBFsMcc, Dill Toma, "The Newest and Best AI Thumbnail Workflow in 2027", 9:19)
Estudio privado de los primeros 45 s (hojas a 4 cuadros/s; el video descargado se borra). Solo se imita la técnica, no la marca.

**Apertura (0–45 s): lo medido**
- Cortes de escena en los primeros 60 s: ~1.8, 3.7, 5.3, 6.8, 8.3, 13.2, 16.0, 19.4, 25.7, 28.8, 30.6, 35.5, 42.3, 43.9, 51.6, 58.1 s → un cambio cada ~3.5 s (cada 1.5–2 s en el arranque).
- Alternancia fija: **cara (2–6 s) → intercalado ilustrativo (1.5–3 s) → cara**. Nunca más de ~6 s seguidos sin un elemento visual.
- Palabra clave en pantalla desde el cuadro 0 (con la cara de fondo): 0.0 s icono de la herramienta + "has completely changed" aparece palabra por palabra al lado del icono (una palabra cada ~0.3–0.5 s, siguiendo la voz).
- Intercalados (todos sobre fondo gris claro con degradado suave, estilo "app", sin decoración):
  1. 1.75–3.5 s: maqueta de la interfaz del chat escribiendo la petición ("Make me the best thumbnail in the world").
  2. 5.25–6.75 s: icono de carpeta con cursor (metáfora de "archivos").
  3. 6.75–8.25 s: tarjeta negra con tipografía cinética "what's actually *possible*": palabras que entran una a una; la palabra clave en cursiva y color de acento (azul).
  4. 13.25–15 s: el icono sale "pegado" a la barbilla del presentador, crece a pantalla completa y las palabras se acomodan alrededor ("your own personal creative partner").
  5. 3.3–4.3 s y 14–15 s (segunda hoja): logo de YouTube como sticker junto a la cara; luego un chat vacío con texto cinético "research and ideation" y una miniatura real que cae en la caja con la etiqueta BANNED (1.5 s por miniatura); después un carrusel de miniaturas con bordes difuminados.
  6. 34–35 s: "2027" gigante azul detrás de la cabeza (texto grande entre el fondo y la persona, con efecto de recorte tipo cortina negra al salir); burbuja de chat "..." como sticker; 42 s: logos de herramientas que aparecen en fila.
- Tipografía: sans geométrica gruesa, minúsculas, una sola palabra de acento en cursiva/color; todo muy legible a 1.5 s.
- Música: cama continua bajo la voz (aparece una nota musical en la descripción de la transcripción); no hay efectos fuertes.
- Guion de apertura: gancho = afirmación ("la IA cambió por completo las miniaturas") → promesa ("tu socio creativo personal: investiga, idea, bocetea y crea") → prueba rápida (miniaturas reales y la interfaz) → credencial ("diseñé miniaturas 10 años para los mayores creadores"). Todo en ~45 s antes del primer paso.

**Qué replicar en nuestras intros (con ilustraciones propias del tema)**
- Plantilla cara + palabra clave cinética desde el segundo 0 (ya tenemos `lista-viva`, `clave`, `frase`; falta `cinetica-junto-a-icono`).
- Intercalados de 1.5–3 s con maquetas limpias (UI de chat, carpeta, tarjeta de miniatura) en gris claro o en nuestra paleta océano.
- "Sticker" que nace del cuerpo del presentador y crece a pantalla completa (transición de icono → escena).
- Texto gigante detrás de la persona (requiere recorte de la silueta: se puede aproximar con el recuadro/mascara de la cara que ya usamos o con un modelo de segmentación en Modal).
- Una palabra de acento por frase, cursiva y color de marca.

**Metodología de miniaturas (de la transcripción)**: brief → investigación web de ~7 videos reales y sus miniaturas (patrones con vistas y antigüedad) → 3 conceptos (más si se piden; sirven para prueba A/B/C) → bocetos de composición 3D baratos de los elegidos → correcciones por texto → 6 fotos del creador, el asistente elige las mejores → render final con Nano Banana 3 → arreglar parecido → revisiones. Costo del ejemplo completo: <50 créditos de Higgsfield. Video patrocinado por Higgsfield.
