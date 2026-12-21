# 06b · Tarjetas HyperFrames (motions de impacto)

HyperFrames (HTML + GSAP) da las animaciones de impacto de los Shorts. **Siempre se renderiza en Modal**
(`cpu_hyperframes`, imagen `imagen_hyperframes`: Node 22 + Chromium + FFmpeg); nunca en la máquina del usuario.

- Catálogo: `estilo/hyperframes/catalogo.json` (16 tarjetas, `tarjetas/*.html`, derivadas de herk-edit-kit, licencia MIT en
  `estilo/hyperframes/LICENSE-herk-edit-kit`). Cada tarjeta declara sus `slots` de texto: **rellénalos todos** (los vacíos muestran el texto de ejemplo en inglés).
- En `graficos.json`: `"plantilla": "hf:<id>"`, `datos` = slots, `inicio`/`fin` en segundos del original. Tarjetas
  tier1 ocupan pantalla; tier2 (`alfa`) se superponen.
- Marca: `config.marca_hyperframes()` toma `estilo/marca.json` y la inyecta como variables CSS en `render.mjs`.
- Limitación: la animación interna dura lo que dura su timeline GSAP; se sincroniza con el habla solo por el inicio.
- Vista previa en el portal: Estilos → HyperFrames (iframe con tu marca).
- Si Modal falla, entrega el Short sin esas tarjetas y avisa (el pipeline no bloquea la publicación).

## Aprendizajes
- Salida alfa en `.mov` ProRes pesa ~12 MB/s; preferir webm VP9 con alfa.
