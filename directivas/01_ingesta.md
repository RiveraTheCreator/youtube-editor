# 01 · Ingesta

**Objetivo:** crear la carpeta de trabajo del video sin tocar el original.

```bash
.venv/bin/python -m ejecucion ingesta 2026-12-19-tema-corto entrada/<seccion1> entrada/<seccion2> entrada/<seccion3>
```
Con un solo archivo se usa tal cual. Con varios se unen en el orden dado, sin recodificar, en
`trabajo/<slug>/original.*`; deben tener la misma configuración de grabación (si no, el comando se detiene).

**Salida:** `trabajo/<slug>/meta.json` (original, duración y secciones).

**Errores:** si el slug ya existe, el script se detiene; usa otro o confirma con el usuario antes de `--forzar`
(lo anterior se mueve a `anterior-<fecha>/`, no se borra).

Si el archivo está en Drive, pide al usuario que lo descargue a `entrada/`.

## Aprendizajes
