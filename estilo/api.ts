import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import { guardarEnv, leerEnv } from "./ambiente";
import { PALETAS, PARES } from "./src/tipos";
import * as drive from "./drive";
import * as pub from "./publicacion";
import * as hashtags from "./hashtags";
import * as youtube from "./youtube";
import * as openrouter from "./openrouter";
import { validarTitulosAb } from "./ab";
import * as miniaturas from "./miniaturas";

const TRABAJO = process.env.VA_TRABAJO ?? resolve(__dirname, "../trabajo");
const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const CLIP = /^[a-z0-9][a-z0-9-]*$/;
const SUBIBLES = /^(final_graficos\.mp4|final\.mp4|paquete\.md|transcripcion\.txt|titulos\.json|clips\/[a-z0-9-]+\.(mp4|txt))$/;

const leer = (ruta: string) => { try { return JSON.parse(readFileSync(ruta, "utf8")); } catch { return null; } };
function escribir(ruta: string, datos: unknown) {
  const tmp = `${ruta}.tmp`;
  writeFileSync(tmp, JSON.stringify(datos, null, 2) + "\n");
  renameSync(tmp, ruta);
}
const enviar = (res: ServerResponse, datos: unknown, codigo = 200) => {
  res.statusCode = codigo;
  res.setHeader("content-type", "application/json");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(datos));
};
const cuerpo = (req: IncomingMessage, limite = 1_000_000) => new Promise<any>((ok, mal) => {
  let t = "";
  req.on("data", (c) => { t += c; if (t.length > limite) req.destroy(); });
  req.on("end", () => { try { ok(t ? JSON.parse(t) : {}); } catch { mal(new Error("JSON inválido")); } });
});
const origenDe = (req: IncomingMessage) => `http://${req.headers.host ?? "127.0.0.1:5173"}`;
const puerto = (req: IncomingMessage) => Number((req.headers.host ?? "").split(":")[1] ?? 5173);

const textoTranscripcion = (slug: string) =>
  ((leer(resolve(TRABAJO, slug, "transcripcion.json")) ?? []) as { texto: string }[]).map((s) => s.texto.trim()).join(" ");

function estadoAjustes(req: IncomingMessage) {
  const e = leerEnv();
  return {
    openrouter: { llave: Boolean(e.OPENROUTER_API_KEY), modelo: e.OPENROUTER_MODEL ?? "", verificado: e.OPENROUTER_VERIFICADO === (e.OPENROUTER_MODEL ?? "") && Boolean(e.OPENROUTER_VERIFICADO) },
    drive: { client_id: Boolean(e.GOOGLE_CLIENT_ID), client_secret: Boolean(e.GOOGLE_CLIENT_SECRET), autorizado: Boolean(e.GOOGLE_REFRESH_TOKEN), cuenta: e.GOOGLE_ACCOUNT ?? "", verificado: e.GOOGLE_VERIFICADO === "1" },
    youtube: { autorizado: Boolean(e.YOUTUBE_REFRESH_TOKEN), canal: e.YOUTUBE_CANAL ?? "", verificado: e.YOUTUBE_VERIFICADO === "1" },
    dominios: drive.dominios(puerto(req)),
    redireccionesYoutube: youtube.redirecciones(puerto(req)),
  };
}

function progreso(slug: string, etapa: string, fase: string, fraccion: number | null, estado = "corriendo", mensaje = "") {
  const ruta = resolve(TRABAJO, slug, "progreso.json");
  const antes = leer(ruta);
  const ahora = Date.now() / 1000;
  const inicio = antes?.etapa === etapa && antes?.estado === "corriendo" ? antes.inicio : ahora;
  escribir(ruta, { etapa, estado, fase, fraccion, inicio, estimado: null, pid: process.pid, actualizado: ahora, mensaje, ...(estado !== "corriendo" ? { fin: ahora } : {}) });
}

const HF = resolve(__dirname, "hyperframes");
const gfont = (n: string) => n.replace(/(?<!^)(?=[A-Z])/g, "+");
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(", ");
/** tokens.css de la tarjeta con la marca elegida (misma regla que hyperframes/render.mjs). */
function tokensHf() {
  const marca = leer(resolve(__dirname, "marca.json")) ?? {};
  const p = PALETAS.find((x) => x.id === marca.paleta) ?? PALETAS[0];
  const par = PARES.find((x) => x.id === marca.fuentes) ?? PARES[0];
  return readFileSync(resolve(HF, "tokens.kallaway.css"), "utf8") + `
@import url("https://fonts.googleapis.com/css2?family=${gfont(par.titulo)}:wght@400;600;800&family=${gfont(par.cuerpo)}:wght@400;600;800&display=swap");
:root { --canvas: ${p.fondo}; --canvas-deep: ${p.fondo}; --bg: ${p.fondo}; --text: ${p.texto}; --fg: ${p.texto}; --paper: ${p.texto};
  --text-dim: ${p.suave}; --muted: ${p.suave}; --text-faint: ${p.suave}; --accent: ${p.acento}; --accent-rgb: ${rgb(p.acento)};
  --font-display: "${gfont(par.titulo).replace(/\+/g, " ")}", serif; --font-body: "${gfont(par.cuerpo).replace(/\+/g, " ")}", sans-serif; }
`;
}

/** API local de CabinaEdits: ajustes (OpenRouter, Drive), títulos con IA y estado de proyectos. Solo 127.0.0.1. */
export function api(): Plugin {
  const pendientes = new Map<string, number>();
  return {
    name: "cabina-api",
    configureServer(servidor) {
      // Vista previa de las tarjetas HyperFrames con tu marca (solo lectura; el render real ocurre en Modal).
      servidor.middlewares.use("/hf", (req, res) => {
        const ruta = (req.url ?? "/").split("?")[0];
        if (ruta === "/catalogo.json") { res.setHeader("content-type", "application/json"); return res.end(readFileSync(resolve(HF, "catalogo.json"))); }
        if (ruta === "/tokens.css") { res.setHeader("content-type", "text/css"); res.setHeader("cache-control", "no-store"); return res.end(tokensHf()); }
        const m = /^\/t\/([a-z0-9.-]+\.html)$/.exec(ruta);
        if (m && existsSync(resolve(HF, "tarjetas", m[1]))) {
          res.setHeader("content-type", "text/html; charset=utf-8");
          return res.end(readFileSync(resolve(HF, "tarjetas", m[1]), "utf8").replace(/href="[^"]*tokens\.css"/, 'href="/hf/tokens.css"'));
        }
        res.statusCode = 404; res.end();
      });

      servidor.middlewares.use("/api/ajustes", async (req, res) => {
        try {
          const ruta = (req.url ?? "/").split("?")[0];
          if (req.method === "GET") return enviar(res, estadoAjustes(req));
          const b = await cuerpo(req);
          if (ruta === "/openrouter") {
            const c: Record<string, string | null> = {};
            if (typeof b.llave === "string" && b.llave.trim()) { c.OPENROUTER_API_KEY = b.llave.trim(); c.OPENROUTER_VERIFICADO = null; }
            if (typeof b.modelo === "string" && /^[\w.\-:/]+$/.test(b.modelo)) { c.OPENROUTER_MODEL = b.modelo; c.OPENROUTER_VERIFICADO = null; }
            guardarEnv(c);
          } else if (ruta === "/drive") {
            const c: Record<string, string | null> = {};
            if (typeof b.client_id === "string" && b.client_id.trim()) c.GOOGLE_CLIENT_ID = b.client_id.trim();
            if (typeof b.client_secret === "string" && b.client_secret.trim()) c.GOOGLE_CLIENT_SECRET = b.client_secret.trim();
            Object.assign(c, { GOOGLE_REFRESH_TOKEN: null, GOOGLE_VERIFICADO: null, GOOGLE_ACCOUNT: null });
            guardarEnv(c);
          } else return enviar(res, { error: "no existe" }, 404);
          enviar(res, estadoAjustes(req));
        } catch (e) { enviar(res, { error: String((e as Error).message) }, 400); }
      });

      servidor.middlewares.use("/api/openrouter", async (req, res) => {
        const ruta = (req.url ?? "/").split("?")[0];
        try {
          if (ruta === "/modelos") return enviar(res, await openrouter.modelos());
          if (ruta === "/verificar" && req.method === "POST") {
            const e = leerEnv();
            if (!e.OPENROUTER_API_KEY) throw new Error("Pega primero tu API key de OpenRouter.");
            const modelo = e.OPENROUTER_MODEL || (await openrouter.modelos()).predeterminado;
            if (!modelo) throw new Error("No encontré un modelo DeepSeek Flash; elige uno de la lista.");
            await openrouter.verificar(e.OPENROUTER_API_KEY, modelo);
            guardarEnv({ OPENROUTER_MODEL: modelo, OPENROUTER_VERIFICADO: modelo });
            return enviar(res, { ok: true, modelo });
          }
          enviar(res, { error: "no existe" }, 404);
        } catch (e) { guardarEnv({ OPENROUTER_VERIFICADO: null }); enviar(res, { ok: false, error: String((e as Error).message) }, 400); }
      });

      servidor.middlewares.use("/api/drive", async (req, res) => {
        const url = new URL(req.url ?? "/", "http://x");
        try {
          if (url.pathname === "/autorizar") {
            const estado = randomBytes(12).toString("hex");
            pendientes.set(estado, Date.now());
            res.statusCode = 302;
            res.setHeader("location", drive.urlAutorizacion(origenDe(req), estado));
            return res.end();
          }
          if (url.pathname === "/callback") {
            const estado = url.searchParams.get("state") ?? "";
            if (!pendientes.delete(estado)) throw new Error("Estado de autorización desconocido; vuelve a pulsar Autorizar.");
            const error = url.searchParams.get("error");
            if (error) throw new Error(`Google: ${error}`);
            await drive.canjear(url.searchParams.get("code") ?? "", origenDe(req));
            res.statusCode = 302; res.setHeader("location", "/#/ajustes?drive=autorizado"); return res.end();
          }
          if (url.pathname === "/verificar" && req.method === "POST") {
            const cuenta = await drive.verificar();
            guardarEnv({ GOOGLE_VERIFICADO: "1" });
            return enviar(res, { ok: true, cuenta });
          }
          enviar(res, { error: "no existe" }, 404);
        } catch (e) {
          guardarEnv({ GOOGLE_VERIFICADO: null });
          if (url.pathname === "/callback") { res.statusCode = 302; res.setHeader("location", `/#/ajustes?drive_error=${encodeURIComponent(String((e as Error).message))}`); return res.end(); }
          enviar(res, { ok: false, error: String((e as Error).message) }, 400);
        }
      });

      servidor.middlewares.use("/api/youtube", async (req, res) => {
        const url = new URL(req.url ?? "/", "http://x");
        try {
          if (url.pathname === "/autorizar") {
            const estado = randomBytes(12).toString("hex");
            pendientes.set(estado, Date.now());
            res.statusCode = 302; res.setHeader("location", youtube.urlAutorizacion(origenDe(req), estado)); return res.end();
          }
          if (url.pathname === "/callback") {
            const estado = url.searchParams.get("state") ?? "";
            if (!pendientes.delete(estado)) throw new Error("Estado de autorización desconocido; vuelve a pulsar Conectar YouTube.");
            const error = url.searchParams.get("error");
            if (error) throw new Error(`Google: ${error}`);
            await youtube.canjear(url.searchParams.get("code") ?? "", origenDe(req));
            res.statusCode = 302; res.setHeader("location", "/#/ajustes?youtube=autorizado"); return res.end();
          }
          if (url.pathname === "/verificar" && req.method === "POST") {
            const canal = await youtube.verificar();
            guardarEnv({ YOUTUBE_VERIFICADO: "1" });
            return enviar(res, { ok: true, canal });
          }
          enviar(res, { error: "no existe" }, 404);
        } catch (e) {
          guardarEnv({ YOUTUBE_VERIFICADO: null });
          if (url.pathname === "/callback") { res.statusCode = 302; res.setHeader("location", `/#/ajustes?youtube_error=${encodeURIComponent(String((e as Error).message))}`); return res.end(); }
          enviar(res, { ok: false, error: String((e as Error).message) }, 400);
        }
      });

      // Escrituras por proyecto: solo archivos de la lista blanca.
      servidor.middlewares.use("/api/trabajos", async (req, res, next) => {
        const m = /^\/([a-z0-9][a-z0-9-]*)\/([a-z-]+(?:\/[a-z-]+)?)$/.exec((req.url ?? "").split("?")[0]);
        if (!m || req.method !== "POST") return next();
        const [, slug, accion] = m;
        const dir = resolve(TRABAJO, slug);
        if (!SLUG.test(slug) || !existsSync(resolve(dir, "meta.json"))) return enviar(res, { error: "proyecto no encontrado" }, 404);
        try {
          const b = await cuerpo(req, accion === "miniaturas/ref" ? 12_000_000 : 1_000_000);
          if (accion === "proyecto" || accion === "titulo-elegido") {
            const p = leer(resolve(dir, "proyecto.json")) ?? {};
            if (accion === "proyecto" && typeof b.nombre === "string") p.nombre = b.nombre.trim().slice(0, 80);
            if (accion === "titulo-elegido" && typeof b.titulo === "string") p.titulo_elegido = b.titulo.slice(0, 120);
            escribir(resolve(dir, "proyecto.json"), p);
            return enviar(res, p);
          }
          if (accion === "titulos-ab") {
            const conocidos: string[] = (leer(resolve(dir, "titulos.json"))?.lotes ?? []).flatMap((l: any) => l.titulos.map((x: any) => x.titulo));
            const p = leer(resolve(dir, "proyecto.json")) ?? {};
            if (Array.isArray(b.titulos) && b.titulos.length === 0) { delete p.titulos_ab; }
            else { const v = validarTitulosAb(b.titulos, b.principal, conocidos); p.titulos_ab = v.titulos; p.titulo_elegido = v.principal; }
            escribir(resolve(dir, "proyecto.json"), p);
            return enviar(res, p);
          }
          if (accion === "pedido") {
            const ok = (Array.isArray(b.disparadores) ? b.disparadores : []).filter((d: string) => d in openrouter.DISPARADORES);
            escribir(resolve(dir, "pedido_titulos.json"), { disparadores: ok, fecha: new Date().toISOString() });
            return enviar(res, { disparadores: ok });
          }
          if (accion === "clips-estado") {
            if (!CLIP.test(b.nombre ?? "") || !["propuesto", "aprobado", "descartado"].includes(b.estado)) throw new Error("datos inválidos");
            const est = leer(resolve(dir, "clips_estado.json")) ?? {};
            est[b.nombre] = { estado: b.estado, fecha: new Date().toISOString() };
            escribir(resolve(dir, "clips_estado.json"), est);
            return enviar(res, est);
          }
          if (accion === "short-plan") {
            // Solo la música (vibe y volumen) del plan de un Short; la pista debe estar en el catálogo.
            const cat = leer(resolve(__dirname, "../musica/catalogo.json")) ?? [];
            const pista = cat.find((c: any) => c.archivo === b.archivo);
            const ruta = resolve(dir, "shorts", `${b.nombre}.json`);
            if (!CLIP.test(b.nombre ?? "") || !pista || !existsSync(ruta)) throw new Error("datos inválidos");
            const db = Math.max(-30, Math.min(-8, Number(b.db)));
            if (!Number.isFinite(db)) throw new Error("volumen inválido");
            const plan = leer(ruta);
            plan.musica = { ...(plan.musica ?? {}), archivo: pista.archivo, db, vibe: pista.vibe };
            escribir(ruta, plan);
            return enviar(res, plan);
          }
          if (accion.startsWith("miniaturas/")) {
            const mdir = resolve(dir, "miniaturas");
            mkdirSync(mdir, { recursive: true });
            const e = leerEnv();
            const listoIA = () => { if (!e.OPENROUTER_API_KEY || !e.OPENROUTER_VERIFICADO) throw new Error("Configura y verifica OpenRouter en Ajustes."); };
            if (accion === "miniaturas/brief") {
              let brief = b.brief;
              if (b.sugerir) {
                listoIA();
                const titulo = (leer(resolve(dir, "proyecto.json")) ?? {}).titulo_elegido ?? "";
                if (!titulo) throw new Error("Elige primero el título del video.");
                brief = await openrouter.sugerirBrief({ key: e.OPENROUTER_API_KEY, modelo: e.OPENROUTER_MODEL, titulo, transcripcion: textoTranscripcion(slug) });
              }
              const t = (k: string) => String(brief?.[k] ?? "").trim().slice(0, 1500);
              if (t("titulo").length < 3 || t("premisa").length < 3 || t("payoff").length < 3) throw new Error("El brief necesita título, premisa y payoff.");
              const limpio = { titulo: t("titulo"), premisa: t("premisa"), payoff: t("payoff"), audiencia: t("audiencia"), contexto_canal: t("contexto_canal"), restricciones: t("restricciones") };
              escribir(resolve(mdir, "brief.json"), limpio);
              return enviar(res, limpio);
            }
            if (accion === "miniaturas/conceptos") {
              listoIA();
              const brief = leer(resolve(mdir, "brief.json"));
              const inv = leer(resolve(mdir, "investigacion.json"));
              if (!brief) throw new Error("Guarda primero el brief.");
              if (!inv) throw new Error("Falta la investigación de videos (me la pides en la sesión y la guardo).");
              const conceptos = await openrouter.generarConceptos({ key: e.OPENROUTER_API_KEY, modelo: e.OPENROUTER_MODEL, brief, investigacion: inv, refs: miniaturas.refs(dir).map((r) => ({ id: r.id, etiqueta: r.etiqueta })) });
              const salida = { fecha: new Date().toISOString(), modelo: e.OPENROUTER_MODEL, conceptos };
              escribir(resolve(mdir, "conceptos.json"), salida);
              return enviar(res, salida);
            }
            if (accion === "miniaturas/ganador") return enviar(res, miniaturas.elegirGanador(dir, b.etapa, b.archivo === null ? null : String(b.archivo), typeof b.activo === "boolean" ? b.activo : undefined));
            if (accion === "miniaturas/ab") return enviar(res, miniaturas.guardarPlanAb(dir, b));
            if (accion === "miniaturas/ref") return enviar(res, miniaturas.guardarRef(dir, b.etiqueta, b.imagen));
            if (accion === "miniaturas/generar") {
              listoIA();
              const c = (leer(resolve(mdir, "conceptos.json"))?.conceptos ?? []).find((x: any) => x.id === b.concepto);
              if (!c) throw new Error("Concepto no encontrado.");
              const r = await miniaturas.generar(dir, { key: e.OPENROUTER_API_KEY, modeloFinal: e.OPENROUTER_IMAGE_MODEL || "google/gemini-nano-banana-3", modeloBoceto: e.OPENROUTER_SKETCH_MODEL || e.OPENROUTER_IMAGE_MODEL || "google/gemini-nano-banana-3" },
                { etapa: b.etapa, concepto: c, refs: Array.isArray(b.refs) ? b.refs.map(String) : [], instruccion: typeof b.instruccion === "string" ? b.instruccion.slice(0, 1200) : undefined, base: typeof b.base === "string" ? b.base : undefined,
                  notas: Object.fromEntries(Object.entries(b.notas ?? {}).filter(([k, v]) => /^ref-\d+$/.test(k) && typeof v === "string").map(([k, v]) => [k, (v as string).slice(0, 400)])), aprobado: b.aprobado === true });
              return enviar(res, r);
            }
            return enviar(res, { error: "acción desconocida" }, 404);
          }
          if (accion === "titulos/generar") {
            const e = leerEnv();
            if (!e.OPENROUTER_API_KEY || !e.OPENROUTER_VERIFICADO) throw new Error("Configura y verifica OpenRouter en Ajustes.");
            const disparadores = (Array.isArray(b.disparadores) ? b.disparadores : []).filter((d: string) => d in openrouter.DISPARADORES);
            const tj = leer(resolve(dir, "titulos.json")) ?? { lotes: [] };
            const previos = tj.lotes.flatMap((l: any) => l.titulos.map((t: any) => t.titulo));
            const titulos = await openrouter.generarTitulos({ key: e.OPENROUTER_API_KEY, modelo: e.OPENROUTER_MODEL, transcripcion: textoTranscripcion(slug), disparadores, previos });
            tj.lotes.push({ tipo: "pedido", disparadores, modelo: e.OPENROUTER_MODEL, fecha: new Date().toISOString(), titulos });
            escribir(resolve(dir, "titulos.json"), tj);
            return enviar(res, tj);
          }
          if (accion.startsWith("publicacion/")) {
            const ahora = new Date();
            const fondo = (id: string, trabajo: () => Promise<unknown>) => {
              progreso(slug, "publicacion", "Publicando en YouTube", 0);
              void trabajo().then((r: any) => {
                const malos = Array.isArray(r) ? r.filter((x: any) => x.resultado === "error" || x.resultado === "sin-aprobar") : [];
                progreso(slug, "publicacion", malos.length ? "Terminó con errores" : "Listo", 1, malos.length ? "error" : "listo", malos.map((x: any) => `${x.id}: ${x.detalle}`).join(" · "));
              }).catch((err) => progreso(slug, "publicacion", "Falló la publicación", null, "error", String(err.message)));
            };
            const dir2 = dir;
            switch (accion) {
              case "publicacion/plan": return enviar(res, (pub.proponerPlan(dir2, ahora, { publishAt: typeof b.publishAt === "string" ? new Date(b.publishAt).toISOString() : undefined }), pub.resumen(dir2)));
              case "publicacion/editar": pub.editarPlan(dir2, b); return enviar(res, pub.resumen(dir2));
              case "publicacion/aprobar": pub.aprobar(dir2, String(b.hash ?? ""), ahora); return enviar(res, pub.resumen(dir2));
              case "publicacion/ejecutar": fondo("ejecutar", () => pub.ejecutarVencidos(dir2, new Date(), { avance: (id, f) => progreso(slug, "publicacion", `Subiendo ${id}`, f) })); return enviar(res, { ok: true });
              case "publicacion/ejecutarid": fondo("ejecutarid", () => pub.ejecutarAhora(dir2, String(b.id ?? ""), new Date())); return enviar(res, { ok: true });
              case "publicacion/reprogramar": pub.reprogramar(dir2, ahora); return enviar(res, pub.resumen(dir2));
              case "publicacion/videoexistente": pub.usarVideoExistente(dir2, String(b.videoId ?? "").trim(), ahora); return enviar(res, pub.resumen(dir2));
              case "publicacion/resultados": await pub.recogerResultados(dir2, ahora); return enviar(res, pub.resumen(dir2));
              case "publicacion/hashtags": hashtags.elegirHashtags(dir2, b.elegidos, b.en_titulo); return enviar(res, pub.resumen(dir2));
              case "publicacion/hashtags-proponer": {
                const e = leerEnv();
                if (!e.OPENROUTER_API_KEY || !e.OPENROUTER_VERIFICADO) throw new Error("Configura y verifica OpenRouter en Ajustes.");
                await hashtags.proponerHashtags(dir2, { key: e.OPENROUTER_API_KEY, modelo: e.OPENROUTER_MODEL }, ahora);
                return enviar(res, pub.resumen(dir2));
              }
              case "publicacion/hashtags-aplicar": hashtags.aplicarAlPlan(dir2); return enviar(res, pub.resumen(dir2));
              case "publicacion/manual": pub.guardarManual(dir2, String(b.ventana ?? ""), b.impresiones, b.ctr); return enviar(res, pub.resumen(dir2));
              case "publicacion/ganador": enviar(res, await pub.aplicarGanador(dir2, String(b.combo ?? ""), ahora)); return;
            }
            return enviar(res, { error: "no existe" }, 404);
          }
          if (accion === "drive/subir") {
            const archivos = (Array.isArray(b.archivos) ? b.archivos : []).filter((a: string) => SUBIBLES.test(a) && existsSync(resolve(dir, a)));
            if (!archivos.length) throw new Error("No hay archivos válidos para subir.");
            if (!leerEnv().GOOGLE_VERIFICADO) throw new Error("Verifica Google Drive en Ajustes primero.");
            progreso(slug, "drive", "Preparando la subida a Drive", 0);
            void drive.subir(slug, archivos.map((a: string) => ({ ruta: resolve(dir, a), nombre: a.replace("clips/", "") })), (f, x) => progreso(slug, "drive", f, x))
              .then((r) => { escribir(resolve(dir, "drive.json"), { ...r, fecha: new Date().toISOString(), archivos }); progreso(slug, "drive", "Subido a Drive", 1, "listo", r.carpeta); })
              .catch((err) => progreso(slug, "drive", "Falló la subida a Drive", null, "error", String(err.message)));
            return enviar(res, { ok: true });
          }
          enviar(res, { error: "acción desconocida" }, 404);
        } catch (e) { enviar(res, { error: String((e as Error).message) }, 400); }
      });
    },
  };
}
