# 05 · Empaquetado

**Salida:** `trabajo/<slug>/paquete.md` con:
1. **Títulos** en `titulos.json` (no en `paquete.md`), con el marco C.L.I.C.K. (ver abajo). Concretos:
   números honestos, cliente, algo en juego. Nada de opinión abstracta.
2. **Descripción** (primeras 2 líneas = de qué trata y para quién).
3. **Capítulos** `mm:ss título`, el primero en `00:00`, mínimo 3, separados 10 s o más.
4. **1 borrador de post de LinkedIn.**

Los capítulos usan tiempos del **video final**, no del original. Conviértelos con:
```bash
.venv/bin/python -m ejecucion tiempo <slug> 95.2 310.0
```

No inventes cifras ni resultados que no estén en la transcripción. Cuida datos de clientes.

**El usuario elige el título y hace la miniatura.**

## Títulos con el marco C.L.I.C.K.
El marco vive en `directivas/marcos/` (`click.md`, `titulos_300.md`, `hook_5p.md`, `miniaturas.md`; copiado de Notion,
gitignored porque es material de un curso de terceros; si falta, vuelve a copiarlo de ahí). No lo leas de Notion cada vez.
- Cada título usa **≥2 disparadores** (curiosity, longing, insecurity, connection, knowledge) y **cita el número de plantilla** (1–300).
- Español natural, sin revelar la solución (curiosity gap), cifras solo si salen de la transcripción.
- Formato: `{"lotes":[{"tipo":"default|pedido","titulos":[{"titulo","plantilla","disparadores","por_que"}]}]}`;
  lo valida `contratos.validar_titulos`. 3 por defecto elegidos por ti; en el portal (Títulos) el usuario marca
  disparadores y la IA (OpenRouter, solo texto) genera 3 más. **El usuario elige** 2–3 candidatos para el A/B (`proyecto.json: titulos_ab`) y uno principal (`titulo_elegido`); la combinación con miniaturas está en `05d_miniaturas.md`.
- Miniatura: la hace el usuario; texto ≤6 palabras que no repita el título (`marcos/miniaturas.md`).

## Aprendizajes
- (2026-12-20) Hashtags: se proponen en la pestaña *Publicación* (IA de texto, desde `miniaturas/brief.json`) y los elige el usuario; ver `07_publicacion.md`. No se escriben a mano en `paquete.md`: el plan los pone al final de la descripción.
