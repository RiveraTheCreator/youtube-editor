# 07 · Publicación, distribución y monitoreo del A/B

**Objetivo:** subir el video largo y los Shorts aprobados a YouTube, calendarizarlos, rotar miniatura/título para el A/B y medir el resultado, todo desde el portal (pestaña *Publicación*). Sin bots externos (se descartó el bot de Telegram/n8n, 2026-12-20).
**Quién decide:** el usuario aprueba **un plan calendarizado**; el código ejecuta solo lo que está en ese plan.

## Entradas
`final.mp4` (o `final_graficos.mp4`), título principal y 2–3 candidatos (`proyecto.json`), descripción (`paquete.md`), miniaturas ganadoras y `miniaturas/plan_ab.json` (rondas), Shorts con banderazo en `clips_estado.json`.

## Pasos
1. **Conectar YouTube** (Ajustes → YouTube). Token propio `YOUTUBE_REFRESH_TOKEN` con `youtube.upload`, `youtube` y `yt-analytics.readonly`; el de Drive no se toca. Requiere activar *YouTube Data API v3* y *YouTube Analytics API* en el proyecto de Google Cloud.
2. **Verificar el paquete** (lista del portal): video, título, descripción, miniatura, Shorts aprobados.
3. **Proponer calendario**: el portal arma `publicacion/plan.json` (video + Shorts escalonados +1/+3/+5 días a la misma hora; rotación A/B con ventanas de días completos, por defecto 3). El usuario edita fechas.
4. **Aprobar el plan**: el portal muestra el calendario exacto; al aprobar se guarda `aprobado_hash`. Cualquier cambio posterior invalida la aprobación.
5. **Subida**: siempre como **privado**; para programar se usa `publishAt` (lo ejecuta YouTube, no esta máquina).
6. **Rotación A/B**: el planificador local (`npm run planificador`, desde `estilo/`) cambia miniatura/título en las fechas aprobadas.
7. **Monitoreo**: las vistas se leen de YouTube Analytics (por día); **impresiones y CTR los copia el usuario de Studio** (Analytics → Alcance, con el rango de fechas de cada ventana) porque la API no los entrega. El portal agrega por ventana y sugiere ganador solo con diferencia clara (intervalos de Wilson, ≥1 000 impresiones). El usuario confirma y pulsa **Aplicar ganador**.

## Salida
`trabajo/<slug>/publicacion/`: `plan.json`, `estado.json`, `ab_manual.json` (impresiones/CTR copiados de Studio), `ab_resultados.json`, `registro.jsonl` (sin tokens). Validados por `contratos.py` (`validar_publicacion`).

## Reglas
- Nada se vuelve público sin plan aprobado: ni subida, ni cambio de miniatura/título, ni ganador. La aprobación cubre solo lo listado en el plan.
- Los Shorts solo se suben si tienen banderazo. El título final lo elige el usuario.
- Todo el contenido público va en español. Tokens solo en `.env`; nunca en logs ni en el portal.
- No se borra ningún video ni se toca contenido ajeno al plan.
- Si falta una pieza o algo falla, el pipeline no bloquea: se puede publicar a mano en Studio.

## Criterio y errores conocidos
- **Video bloqueado como privado:** los videos subidos por API desde proyectos de Google Cloud sin auditar (creados tras 28-jul-2020) quedan privados. La API no muestra ese bloqueo (el video sale `private` igual que uno normal); solo se vería al llegar `publishAt` o por el correo de YouTube. Si pasa, el usuario sube en Studio y el módulo gestiona miniatura, título y monitoreo con el `videoId` (campo manual en el portal).
- **Mientras YouTube procesa el video (~20 s en uno de 3 s; minutos en uno largo) los cambios de título y programación se ignoran en silencio** aunque la API responda 200: el ejecutor espera `processingStatus=succeeded` y verifica la respuesta.
- **Analytics es diario y llega con 2–3 días de retraso:** las ventanas son de días completos (zona del Pacífico) y se descartan los días de transición.
- **La API de Analytics no tiene impresiones ni CTR de miniatura** (`videoThumbnailImpressions…` da «query not supported»; `impressions` no existe; los «impressions» de la documentación son de anuncios, tarjetas y anotaciones). Por eso el CTR se captura a mano.
- **A/B propio, no nativo:** «Probar y comparar» de Studio no tiene API. La rotación compara ventanas distintas (distinto tráfico): el portal avisa de muestras pequeñas (<1 000 impresiones) o intervalos que se traslapan.
- **Token caduca a los 7 días** si el consentimiento OAuth está en modo «Testing»: reautorizar en Ajustes.
- **Máquina apagada:** las rotaciones con más de 6 h de retraso no se ejecutan solas; quedan *atrasado* con «Ejecutar ahora» / «Reprogramar».
- **Cuota:** 10 000 unidades/día (subida 1 600; miniatura y título 50 c/u). Miniaturas personalizadas exigen canal verificado y ≤2 MB (el módulo recomprime).

## Aprendizajes
- (2026-12-20) Código en `estilo/youtube.ts`, `publicacion.ts`, `ab_stats.ts`, `planificador.ts`, probado con un servidor YouTube falso (subida reanudable tras corte, miniatura, título, programación, candado entre portal y planificador).
- **Prueba real (3 videos de 3 s, privados, borrados al terminar):** subida privada OK con y sin `publishAt` en el insert; `thumbnails.set` OK (canal con miniaturas personalizadas); título y programación OK una vez procesado; Analytics básicas OK (sin filas en un video recién subido); impresiones/CTR no disponibles por API; `videos.delete` con el alcance `youtube` OK. **Pendiente de confirmar:** cambiar un `publishAt` ya programado a otra fecha no se reflejó al leerlo (el código ahora lo detecta y falla); si hace falta, cámbialo en Studio. El bloqueo por proyecto sin auditar solo se verá en la primera publicación programada real.
- Los servidores falsos de pruebas deben poner `keepAliveTimeout` alto: con la máquina cargada el cliente reutilizaba una conexión ociosa ya cerrada y fallaba con «fetch failed».
- Pruebas Python: `unittest discover pruebas -p test_x.py` por módulo y en paralelo; con todo junto bajo carga excede ~100 s.
- (2026-12-20) El calendario usa un selector propio (mes + hora cada 30 min, días con video/Short/rotación marcados) y cada acción lleva semáforo: verde hecho, azul en curso (`en-curso` en `estado.json`; si el proceso muere queda «Interrumpido» en ámbar y se reintenta), ámbar atrasado/por ejecutar, rojo error, gris pendiente.
- (2026-12-20) Hashtags: `publicacion/hashtags.json` (`sugeridos`, `elegidos`, `en_titulo`). Máximo 15 en total (YouTube los ignora **todos** si pasan) y los 3 primeros son los que se ven sobre el título; en el título cabe a lo sumo 1 (por defecto ninguno). «Aplicar al plan» reescribe el último párrafo de la descripción (idempotente) y los Shorts llevan `#Shorts` + 2. Aplicar es una edición del plan: pide aprobar otra vez.
- (2026-12-20) El ejecutor escribe avisos (`avisos.jsonl`) en cada acción hecha, error (hasta 3 intentos) y rotación atrasada (una sola vez): aparecen en la campana y en *En vivo*.
