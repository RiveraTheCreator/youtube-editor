# 03 · Cortes

**Objetivo:** quitar silencios largos y tomas repetidas sin mutilar frases.

1. Silencios:
   ```bash
   .venv/bin/python ejecucion/detectar_silencios.py <slug>   # --ruido -35 --minimo 0.8
   ```
2. **Tu juicio:** lee `transcripcion.txt` completa y escribe `trabajo/<slug>/descartes.json`:
   ```json
   [{"inicio": 12.4, "fin": 31.0, "motivo": "toma repetida"}]
   ```
   Si no hay nada que quitar, escribe `[]`.
3. Plan:
   ```bash
   .venv/bin/python ejecucion/plan_cortes.py <slug>          # --margen 0.15
   ```

## Criterio
- Toma repetida: se conserva **la última** versión completa.
- Quitar: arranques en falso, "a ver, otra vez", aplausos o pausas de cambio de sección, ritual antes del saludo.
- No quitar: errores contados a propósito ("qué se rompió" es parte del formato) ni pausas con intención.
- Los límites deben caer entre palabras (usa los tiempos de `transcripcion.json`).
- Ante la duda, conserva.

## Revisión
Antes de renderizar, muestra al usuario los descartes con su motivo y los segundos totales quitados.
Si se quita más del 40 %, revisa el umbral de ruido antes de seguir.

## Aprendizajes
