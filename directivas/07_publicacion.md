# 07 · Publicación

Se hace con el bot de Telegram/n8n que ya existe y la API de YouTube. **Este repo aún no lo integra.**

1. Verifica que existan `final.mp4`, título elegido, miniatura y descripción.
2. Pide confirmación explícita: título, visibilidad y fecha.
3. El usuario publica por el bot.
4. Ya publicado: `.venv/bin/python -m ejecucion limpieza <slug>`.

**Pendiente:** documentar aquí el webhook de n8n y sus campos; entonces crear `ejecucion/etapas/publicar.py`
(subida como privado por defecto).

## Aprendizajes
