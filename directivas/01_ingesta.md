# 01 · Ingesta

**Objetivo:** crear la carpeta de trabajo del video sin tocar el original.

```bash
.venv/bin/python ejecucion/ingestar.py entrada/<archivo> --slug 2026-12-19-tema-corto
```
**Salida:** `trabajo/<slug>/meta.json` (ruta del original y duración).

**Errores:** si el slug ya existe, el script se detiene; usa otro o confirma con el usuario antes de `--forzar`.

Si el archivo está en Drive, pide al usuario que lo descargue a `entrada/`.

## Aprendizajes
