import { createReadStream, readFileSync, statSync, mkdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname } from "node:path";
import { Readable } from "node:stream";
import { guardarEnv, leerEnv } from "./ambiente";
import { ffmpegBin } from "./miniaturas";

/** YouTube (Data API v3 + Analytics) por OAuth, con su propio token (YOUTUBE_REFRESH_TOKEN); el de Drive no se toca. Fetch nativo. */
const OAUTH = () => process.env.GOOGLE_OAUTH_BASE ?? "https://accounts.google.com";
const TOKEN = () => process.env.GOOGLE_TOKEN_URL ?? "https://oauth2.googleapis.com/token";
const API = () => process.env.YOUTUBE_API_BASE ?? "https://www.googleapis.com";
const SUBIDA = () => process.env.YOUTUBE_UPLOAD_BASE ?? API();
const ANALYTICS = () => process.env.YOUTUBE_ANALYTICS_BASE ?? "https://youtubeanalytics.googleapis.com";
export const ALCANCES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
];
export const RUTA_CALLBACK = "/api/youtube/callback";
export const redirecciones = (puerto = 5173) => [`http://127.0.0.1:${puerto}${RUTA_CALLBACK}`, `http://localhost:${puerto}${RUTA_CALLBACK}`];

export function urlAutorizacion(origen: string, estado: string) {
  const e = leerEnv();
  if (!e.GOOGLE_CLIENT_ID) throw new Error("Falta el Client ID de Google (Ajustes → Drive).");
  const q = new URLSearchParams({ client_id: e.GOOGLE_CLIENT_ID, redirect_uri: origen + RUTA_CALLBACK, response_type: "code", scope: ALCANCES.join(" "), access_type: "offline", prompt: "consent", state: estado });
  return `${OAUTH()}/o/oauth2/v2/auth?${q}`;
}

async function pedirToken(cuerpo: Record<string, string>) {
  const r = await fetch(TOKEN(), { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(cuerpo) });
  const d = (await r.json()) as any;
  if (!r.ok) throw new Error(`Google respondió ${r.status}: ${d.error_description ?? d.error ?? "error"}${d.error === "invalid_grant" ? " (el permiso caducó o se revocó: vuelve a conectar YouTube en Ajustes)" : ""}`);
  return d as { access_token: string; refresh_token?: string };
}

export async function canjear(codigo: string, origen: string) {
  const e = leerEnv();
  const t = await pedirToken({ code: codigo, client_id: e.GOOGLE_CLIENT_ID, client_secret: e.GOOGLE_CLIENT_SECRET, redirect_uri: origen + RUTA_CALLBACK, grant_type: "authorization_code" });
  if (!t.refresh_token) throw new Error("Google no devolvió refresh token (revoca el acceso previo en tu cuenta de Google y reautoriza).");
  guardarEnv({ YOUTUBE_REFRESH_TOKEN: t.refresh_token, YOUTUBE_VERIFICADO: null });
}

export async function acceso() {
  const e = leerEnv();
  if (!e.YOUTUBE_REFRESH_TOKEN) throw new Error("YouTube aún no está conectado (Ajustes → YouTube).");
  return (await pedirToken({ refresh_token: e.YOUTUBE_REFRESH_TOKEN, client_id: e.GOOGLE_CLIENT_ID, client_secret: e.GOOGLE_CLIENT_SECRET, grant_type: "refresh_token" })).access_token;
}

async function api(token: string, base: string, ruta: string, init: RequestInit = {}) {
  const r = await fetch(`${base}${ruta}`, { ...init, headers: { authorization: `Bearer ${token}`, ...(init.headers ?? {}) } });
  const texto = await r.text();
  if (!r.ok) throw Object.assign(new Error(`YouTube ${r.status}: ${texto.slice(0, 300)}`), { estado: r.status });
  return texto ? JSON.parse(texto) : null;
}
const json = { "content-type": "application/json" };

/** Solo lectura: canal conectado. No sube ni cambia nada. */
export async function verificar() {
  const token = await acceso();
  const c = (await api(token, API(), "/youtube/v3/channels?part=snippet&mine=true")) as any;
  const canal = c.items?.[0]?.snippet?.title;
  if (!canal) throw new Error("La cuenta no tiene un canal de YouTube.");
  guardarEnv({ YOUTUBE_CANAL: canal });
  return canal as string;
}

export type MetaVideo = { titulo: string; descripcion: string; publishAt?: string };

/** Subida reanudable en bloques de 8 MiB, siempre como privado (con `publishAt` YouTube lo publica solo). Reanuda tras un corte. */
export async function subir(ruta: string, meta: MetaVideo, avance: (fraccion: number) => void = () => {}) {
  const token = await acceso();
  const size = statSync(ruta).size;
  const cuerpo = { snippet: { title: meta.titulo.slice(0, 100), description: meta.descripcion.slice(0, 5000), categoryId: "22", defaultLanguage: "es" },
    status: { privacyStatus: "private", selfDeclaredMadeForKids: false, ...(meta.publishAt ? { publishAt: meta.publishAt } : {}) } };
  const ini = await fetch(`${SUBIDA()}/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status`, {
    method: "POST", headers: { authorization: `Bearer ${token}`, ...json, "x-upload-content-type": "video/mp4", "x-upload-content-length": String(size) }, body: JSON.stringify(cuerpo) });
  if (!ini.ok) throw new Error(`YouTube ${ini.status} al iniciar la subida: ${(await ini.text()).slice(0, 300)}`);
  const sesion = ini.headers.get("location")!;
  const BLOQUE = 8 * 1024 * 1024;
  let enviado = 0, fallos = 0;
  for (;;) {
    const fin = Math.min(size, enviado + BLOQUE);
    try {
      const r = await fetch(sesion, { method: "PUT", body: Readable.toWeb(createReadStream(ruta, { start: enviado, end: fin - 1 })) as any, duplex: "half",
        headers: { "content-length": String(fin - enviado), "content-range": `bytes ${enviado}-${fin - 1}/${size}` } } as any);
      if (r.ok) { const v = (await r.json()) as any; avance(1); return { videoId: v.id as string, bytes: size }; }
      if (r.status !== 308) throw new Error(`YouTube ${r.status} subiendo: ${(await r.text()).slice(0, 200)}`);
      enviado = fin; fallos = 0; avance(enviado / size);
    } catch (e) {
      if (++fallos > 3) throw e;
      // Corte de red: se pregunta al servidor hasta dónde llegó y se sigue desde ahí.
      const q = await fetch(sesion, { method: "PUT", headers: { "content-length": "0", "content-range": `bytes */${size}` } });
      const rango = /bytes=0-(\d+)/.exec(q.headers.get("range") ?? "");
      enviado = rango ? Number(rango[1]) + 1 : 0;
    }
  }
}

/** Miniatura ≤2 MB, 1280×720 como máximo, JPEG; se recomprime con ffmpeg si hace falta. */
export function prepararMiniatura(origen: string, destino: string) {
  mkdirSync(dirname(destino), { recursive: true });
  for (const q of [3, 6, 10, 15]) {
    execFileSync(ffmpegBin(), ["-v", "error", "-y", "-i", origen, "-vf", "scale='min(1280,iw)':'min(720,ih)':force_original_aspect_ratio=decrease", "-q:v", String(q), destino]);
    if (statSync(destino).size <= 2 * 1024 * 1024) return destino;
  }
  throw new Error("No pude reducir la miniatura a menos de 2 MB.");
}

export async function ponerMiniatura(videoId: string, imagen: string) {
  const token = await acceso();
  if (!existsSync(imagen)) throw new Error("No existe la imagen de la miniatura.");
  await api(token, SUBIDA(), `/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}`, { method: "POST", headers: { "content-type": "image/jpeg" }, body: readFileSync(imagen) });
}

async function fragmento(token: string, videoId: string, parte: "snippet" | "status") {
  const l = (await api(token, API(), `/youtube/v3/videos?part=${parte}&id=${encodeURIComponent(videoId)}`)) as any;
  const v = l.items?.[0];
  if (!v) throw new Error(`No encuentro el video ${videoId} en tu canal.`);
  return v[parte];
}

/** ¿YouTube terminó de procesar el video? Mientras procesa, los cambios de título y programación se ignoran en silencio. */
export async function procesado(videoId: string): Promise<boolean> {
  const token = await acceso();
  const l = (await api(token, API(), `/youtube/v3/videos?part=processingDetails&id=${encodeURIComponent(videoId)}`)) as any;
  const estado = l.items?.[0]?.processingDetails?.processingStatus;
  if (estado === "failed" || estado === "terminated") throw new Error(`YouTube no pudo procesar el video (${estado}).`);
  return !estado || estado === "succeeded";
}

/** Cambia solo el título: conserva el resto del snippet. Comprueba la respuesta: si YouTube la ignoró, falla en vez de fingir éxito. */
export async function cambiarTitulo(videoId: string, titulo: string) {
  const token = await acceso();
  const snippet = await fragmento(token, videoId, "snippet");
  const r = (await api(token, API(), "/youtube/v3/videos?part=snippet", { method: "PUT", headers: json, body: JSON.stringify({ id: videoId, snippet: { ...snippet, title: titulo.slice(0, 100) } }) })) as any;
  if (r?.snippet?.title !== undefined && r.snippet.title !== titulo.slice(0, 100)) throw new Error("YouTube no aplicó el cambio de título (¿sigue procesando el video?).");
}

/** Deja el video privado y programado: YouTube lo publica en `publishAt` (ISO UTC). Comprueba que quedó aplicado. */
export async function programar(videoId: string, publishAt: string) {
  const token = await acceso();
  const status = await fragmento(token, videoId, "status");
  const r = (await api(token, API(), "/youtube/v3/videos?part=status", { method: "PUT", headers: json, body: JSON.stringify({ id: videoId, status: { ...status, privacyStatus: "private", publishAt } }) })) as any;
  if (r?.status && Date.parse(r.status.publishAt ?? "") !== Date.parse(publishAt)) throw new Error("YouTube no aplicó la programación (¿sigue procesando el video, o ya tenía otra fecha programada?).");
}

export type DiaAnalytics = { dia: string; vistas: number; minutos: number; duracionMedia: number };

/**
 * Métricas diarias del video. La API de Analytics NO entrega impresiones ni CTR de miniatura (verificado con la cuenta real, 2026-12-20):
 * esas cifras se copian a mano desde Studio (ver `guardarManual` en publicacion.ts).
 */
export async function leerAnalytics(videoId: string, desde: string, hasta: string): Promise<DiaAnalytics[]> {
  const token = await acceso();
  const r = (await api(token, ANALYTICS(), `/v2/reports?${new URLSearchParams({ ids: "channel==MINE", startDate: desde, endDate: hasta, metrics: "views,estimatedMinutesWatched,averageViewDuration", dimensions: "day", filters: `video==${videoId}`, sort: "day" })}`)) as any;
  const col = (n: string) => (r.columnHeaders as any[]).findIndex((c) => c.name === n);
  return (r.rows ?? []).map((f: any[]) => ({ dia: f[col("day")], vistas: f[col("views")] ?? 0, minutos: f[col("estimatedMinutesWatched")] ?? 0, duracionMedia: f[col("averageViewDuration")] ?? 0 }));
}
