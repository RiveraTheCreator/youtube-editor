import { createReadStream, statSync } from "node:fs";
import { Readable } from "node:stream";
import { guardarEnv, leerEnv } from "./ambiente";

/** Google Drive por OAuth con el alcance mínimo (drive.file). Fetch nativo, sin dependencias. */
const OAUTH = () => process.env.GOOGLE_OAUTH_BASE ?? "https://accounts.google.com";
const TOKEN = () => process.env.GOOGLE_TOKEN_URL ?? "https://oauth2.googleapis.com/token";
const API = () => process.env.GOOGLE_API_BASE ?? "https://www.googleapis.com";
export const ALCANCE = "https://www.googleapis.com/auth/drive.file";
export const RUTA_CALLBACK = "/api/drive/callback";

export const dominios = (puerto = 5173) => ({
  origenes: [`http://127.0.0.1:${puerto}`, `http://localhost:${puerto}`],
  redirecciones: [`http://127.0.0.1:${puerto}${RUTA_CALLBACK}`, `http://localhost:${puerto}${RUTA_CALLBACK}`],
});

export function urlAutorizacion(origen: string, estado: string) {
  const e = leerEnv();
  if (!e.GOOGLE_CLIENT_ID) throw new Error("Falta el Client ID");
  const q = new URLSearchParams({
    client_id: e.GOOGLE_CLIENT_ID, redirect_uri: origen + RUTA_CALLBACK, response_type: "code", scope: ALCANCE,
    access_type: "offline", prompt: "consent", state: estado,
  });
  return `${OAUTH()}/o/oauth2/v2/auth?${q}`;
}

async function pedirToken(cuerpo: Record<string, string>) {
  const r = await fetch(TOKEN(), { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(cuerpo) });
  const d = (await r.json()) as any;
  if (!r.ok) throw new Error(`Google respondió ${r.status}: ${d.error_description ?? d.error ?? "error"}`);
  return d as { access_token: string; refresh_token?: string };
}

export async function canjear(codigo: string, origen: string) {
  const e = leerEnv();
  const t = await pedirToken({ code: codigo, client_id: e.GOOGLE_CLIENT_ID, client_secret: e.GOOGLE_CLIENT_SECRET, redirect_uri: origen + RUTA_CALLBACK, grant_type: "authorization_code" });
  if (!t.refresh_token) throw new Error("Google no devolvió refresh token (revoca el acceso previo en tu cuenta y reautoriza).");
  guardarEnv({ GOOGLE_REFRESH_TOKEN: t.refresh_token });
}

async function acceso() {
  const e = leerEnv();
  if (!e.GOOGLE_REFRESH_TOKEN) throw new Error("Drive aún no está autorizado");
  return (await pedirToken({ refresh_token: e.GOOGLE_REFRESH_TOKEN, client_id: e.GOOGLE_CLIENT_ID, client_secret: e.GOOGLE_CLIENT_SECRET, grant_type: "refresh_token" })).access_token;
}

async function api(token: string, ruta: string, init: RequestInit = {}) {
  const r = await fetch(`${API()}${ruta}`, { ...init, headers: { authorization: `Bearer ${token}`, ...(init.headers ?? {}) } });
  if (!r.ok && r.status !== 204) throw new Error(`Drive ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.status === 204 ? null : r.json();
}

/** Prueba de punta a punta: cuenta, carpeta CabinaEdits y un archivo de prueba creado y borrado. */
export async function verificar() {
  const token = await acceso();
  const acerca = (await api(token, "/drive/v3/about?fields=user")) as any;
  const carpeta = await carpetaDe(token, "CabinaEdits");
  const prueba = (await api(token, "/drive/v3/files?fields=id", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "prueba-cabinaedits.txt", parents: [carpeta], mimeType: "text/plain" }) })) as any;
  await api(token, `/drive/v3/files/${prueba.id}`, { method: "DELETE" });
  const cuenta = acerca.user?.emailAddress ?? acerca.user?.displayName ?? "cuenta de Google";
  guardarEnv({ GOOGLE_ACCOUNT: cuenta });
  return cuenta as string;
}

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
async function carpetaDe(token: string, nombre: string, padre?: string): Promise<string> {
  const q = `name='${esc(nombre)}' and mimeType='application/vnd.google-apps.folder' and trashed=false${padre ? ` and '${padre}' in parents` : ""}`;
  const l = (await api(token, `/drive/v3/files?fields=files(id)&q=${encodeURIComponent(q)}`)) as any;
  if (l.files?.length) return l.files[0].id;
  const c = (await api(token, "/drive/v3/files?fields=id", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: nombre, mimeType: "application/vnd.google-apps.folder", ...(padre ? { parents: [padre] } : {}) }) })) as any;
  return c.id;
}

const TIPOS: Record<string, string> = { ".mp4": "video/mp4", ".md": "text/markdown", ".txt": "text/plain", ".json": "application/json", ".mov": "video/quicktime" };

/** Subida reanudable en bloques de 8 MiB; informa el avance de cada archivo. */
export async function subir(slug: string, archivos: { ruta: string; nombre: string }[], avance: (fase: string, fraccion: number) => void) {
  const token = await acceso();
  const raiz = await carpetaDe(token, "CabinaEdits");
  const carpeta = await carpetaDe(token, slug, raiz);
  const total = archivos.reduce((a, f) => a + statSync(f.ruta).size, 0) || 1;
  let hecho = 0;
  const enlaces: string[] = [];
  for (const f of archivos) {
    const size = statSync(f.ruta).size;
    const ext = f.nombre.slice(f.nombre.lastIndexOf("."));
    const ini = await fetch(`${API()}/upload/drive/v3/files?uploadType=resumable&fields=id,webViewLink`, {
      method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "x-upload-content-type": TIPOS[ext] ?? "application/octet-stream", "x-upload-content-length": String(size) },
      body: JSON.stringify({ name: f.nombre, parents: [carpeta] }),
    });
    if (!ini.ok) throw new Error(`Drive ${ini.status} al iniciar la subida de ${f.nombre}`);
    const sesion = ini.headers.get("location")!;
    const BLOQUE = 8 * 1024 * 1024;
    let enviado = 0, ultimo: any = null;
    do {
      const fin = Math.min(size, enviado + BLOQUE);
      const trozo = size ? Readable.toWeb(createReadStream(f.ruta, { start: enviado, end: fin - 1 })) : undefined;
      const r = await fetch(sesion, { method: "PUT", body: trozo as any, duplex: "half", headers: { "content-length": String(fin - enviado), "content-range": size ? `bytes ${enviado}-${fin - 1}/${size}` : "bytes */0" } } as any);
      if (r.status !== 308 && !r.ok) throw new Error(`Drive ${r.status} subiendo ${f.nombre}: ${(await r.text()).slice(0, 200)}`);
      if (r.ok) ultimo = await r.json();
      enviado = fin;
      avance(`Subiendo ${f.nombre}`, (hecho + enviado) / total);
    } while (enviado < size);
    hecho += size;
    if (ultimo?.webViewLink) enlaces.push(ultimo.webViewLink);
  }
  return { carpeta: `CabinaEdits/${slug}`, enlaces };
}
