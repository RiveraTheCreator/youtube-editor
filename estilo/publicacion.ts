import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { compararCtr, ctrAFraccion, diasCompletos } from "./ab_stats";
import { avisar } from "./avisos";
import * as miniaturas from "./miniaturas";
import * as yt from "./youtube";

/** Publicación: plan calendarizado que el usuario aprueba una vez; el ejecutor solo hace lo que ese plan lista. */
const DIA = 86400000, HORA = 3600000;
export const TOLERANCIA_MS = 6 * HORA;     // rotación más tardía que esto no se ejecuta sola
export const RETRASO_ANALYTICS_MS = 3 * DIA; // las vistas de Analytics llegan con 2–3 días de retraso

const leer = (ruta: string) => { try { return JSON.parse(readFileSync(ruta, "utf8")); } catch { return null; } };
function escribir(ruta: string, datos: unknown) { mkdirSync(resolve(ruta, ".."), { recursive: true }); writeFileSync(`${ruta}.tmp`, JSON.stringify(datos, null, 2) + "\n"); renameSync(`${ruta}.tmp`, ruta); }
const pub = (dir: string, f: string) => resolve(dir, "publicacion", f);

export type Accion =
  | { id: string; tipo: "subir_video"; cuando: null }
  | { id: string; tipo: "subir_short"; cuando: null; clip: string }
  | { id: string; tipo: "miniatura"; cuando: string | null; archivo: string; ronda: number; combo: string }
  | { id: string; tipo: "titulo"; cuando: string | null; titulo: string; ronda: number; combo: string };
export type Ventana = { id: string; ronda: number; combo: string; desde: string; hasta: string };
export type Plan = {
  video: { titulo: string; descripcion: string; archivo: string; miniatura: string; publishAt: string };
  shorts: { clip: string; titulo: string; descripcion: string; publishAt: string }[];
  ventana_dias: number; ventanas: Ventana[]; acciones: Accion[];
  aprobado_hash: string | null; aprobado_en?: string;
};
export type EstadoItem = { estado: "hecho" | "error" | "atrasado" | "omitido" | "en-curso"; en?: string; error?: string; intentos?: number };
export type Estado = { videoId?: string; shorts: Record<string, string>; items: Record<string, EstadoItem>; ultimo_error?: string };

export const comboId = (m: string | null, t: string) => `${m ?? "?"}||${t}`;
const iso = (t: number) => new Date(t).toISOString();

const ordenar = (v: any): any => Array.isArray(v) ? v.map(ordenar) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordenar(v[k])])) : v;
/** Huella del contenido ejecutable: cualquier cambio al plan invalida la aprobación. */
export const hashPlan = (p: Plan) => createHash("sha256").update(JSON.stringify(ordenar({ video: p.video, shorts: p.shorts, ventana_dias: p.ventana_dias, ventanas: p.ventanas, acciones: p.acciones }))).digest("hex").slice(0, 16);

export const leerPlan = (dir: string): Plan | null => leer(pub(dir, "plan.json"));
export const leerEstado = (dir: string): Estado => ({ shorts: {}, items: {}, ...(leer(pub(dir, "estado.json")) ?? {}) });
const guardarEstado = (dir: string, e: Estado) => escribir(pub(dir, "estado.json"), e);
export const leerResultados = (dir: string) => leer(pub(dir, "ab_resultados.json"));

const LIMPIAR = /(ya29\.[\w.-]+|1\/\/[\w.-]+|Bearer\s+\S+)/g;
function registrar(dir: string, evento: Record<string, unknown>) {
  mkdirSync(resolve(dir, "publicacion"), { recursive: true });
  appendFileSync(pub(dir, "registro.jsonl"), JSON.stringify({ t: new Date().toISOString(), ...evento }).replace(LIMPIAR, "[oculto]") + "\n");
}

const seccion = (md: string, titulo: string) => new RegExp(`^## ${titulo}[^\\n]*\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`, "m").exec(md)?.[1].trim() ?? "";
const aprobados = (dir: string): string[] => Object.entries(leer(resolve(dir, "clips_estado.json")) ?? {}).filter(([, v]: any) => (typeof v === "string" ? v : v?.estado) === "aprobado").map(([k]) => k);

/** Ventanas de rotación y las acciones que las ejecutan. Solo entran rondas ya decididas (miniatura conocida y ronda previa con ganadora). */
function armarRotacion(dir: string, video: Plan["video"], dias: number) {
  const rondas = miniaturas.rondas(dir);
  const ventanas: Ventana[] = [], acciones: Accion[] = [];
  let k = 0, actualM = "", actualT = "";
  const inicio = Date.parse(video.publishAt);
  for (const r of rondas) {
    if (r.combinaciones.some((c) => c.miniatura === null) || (r.n > 1 && !rondas[r.n - 2]?.ganadora)) break;
    if (r.combinaciones.length < 2 && r.n < 3) continue; // una ronda de una sola combinación no es un test
    for (const c of r.combinaciones) {
      const id = comboId(c.miniatura, c.titulo), cuando = k === 0 ? null : iso(inicio + k * dias * DIA);
      if (c.miniatura !== actualM) acciones.push({ id: `r${r.n}-${k}-miniatura`, tipo: "miniatura", cuando, archivo: c.miniatura!, ronda: r.n, combo: id });
      if (c.titulo !== actualT) acciones.push({ id: `r${r.n}-${k}-titulo`, tipo: "titulo", cuando, titulo: c.titulo, ronda: r.n, combo: id });
      actualM = c.miniatura!; actualT = c.titulo;
      ventanas.push({ id: `r${r.n}-${k}`, ronda: r.n, combo: id, desde: iso(inicio + k * dias * DIA), hasta: iso(inicio + (k + 1) * dias * DIA) });
      k++;
    }
  }
  return { ventanas, acciones };
}

function armarAcciones(dir: string, p: Pick<Plan, "video" | "shorts" | "ventana_dias">): Pick<Plan, "ventanas" | "acciones"> {
  const rot = armarRotacion(dir, p.video, p.ventana_dias);
  if (!rot.acciones.some((a) => a.tipo === "miniatura" && a.cuando === null)) rot.acciones.unshift({ id: "inicial-miniatura", tipo: "miniatura", cuando: null, archivo: p.video.miniatura, ronda: 0, combo: comboId(p.video.miniatura, p.video.titulo) });
  const acciones: Accion[] = [{ id: "subir-video", tipo: "subir_video", cuando: null }, ...p.shorts.map((s): Accion => ({ id: `subir-${s.clip}`, tipo: "subir_short", cuando: null, clip: s.clip })), ...rot.acciones];
  return { ventanas: rot.ventanas, acciones };
}

/** Propone el plan desde lo que ya existe (título principal, descripción, miniatura ganadora, Shorts aprobados). Conserva lo que el usuario ya editó. */
export function proponerPlan(dir: string, ahora: Date, opciones: { publishAt?: string } = {}): Plan {
  const previo = leerPlan(dir);
  const pr = leer(resolve(dir, "proyecto.json")) ?? {};
  const g = miniaturas.ganadores(dir);
  if (!g.finales.length) throw new Error("Marca al menos una miniatura final ganadora antes de armar el plan.");
  const md = existsSync(resolve(dir, "paquete.md")) ? readFileSync(resolve(dir, "paquete.md"), "utf8") : "";
  const manana = new Date(ahora.getTime() + DIA); manana.setHours(10, 0, 0, 0);
  const publishAt = opciones.publishAt ?? previo?.video.publishAt ?? iso(manana.getTime());
  const rondas = miniaturas.rondas(dir);
  const primera = rondas[0]?.combinaciones[0];
  const titulo = primera?.titulo ?? pr.titulo_elegido;
  if (!titulo) throw new Error("Elige el título principal antes de armar el plan.");
  const video = { titulo, descripcion: previo?.video.descripcion ?? seccion(md, "Descripción"), archivo: existsSync(resolve(dir, "final_graficos.mp4")) ? "final_graficos.mp4" : "final.mp4",
    miniatura: primera?.miniatura ?? g.finales[0], publishAt };
  const clips: any[] = leer(resolve(dir, "clips.json")) ?? [];
  const shorts = aprobados(dir).filter((n) => existsSync(resolve(dir, "clips", `${n}.mp4`))).map((n, i) => {
    const prev = previo?.shorts.find((s) => s.clip === n), c = clips.find((x) => x.nombre === n);
    return prev ?? { clip: n, titulo: `${String(c?.gancho ?? n).slice(0, 86)}`.replace(/\.$/, "") + " #Shorts", descripcion: `${c?.promesa ?? ""}\n\n#Shorts`.trim(), publishAt: iso(Date.parse(publishAt) + (2 * i + 1) * DIA) };
  });
  const base = { video, shorts, ventana_dias: previo?.ventana_dias ?? 3 };
  const plan: Plan = { ...base, ...armarAcciones(dir, base), aprobado_hash: null };
  escribir(pub(dir, "plan.json"), plan);
  return plan;
}

/** El usuario edita fechas, títulos y descripciones; las acciones se rearman y la aprobación se invalida. */
export function editarPlan(dir: string, cambios: any): Plan {
  const plan = leerPlan(dir);
  if (!plan) throw new Error("Aún no hay plan.");
  const f = (v: unknown, def: string) => (typeof v === "string" && v.trim() ? v.trim() : def);
  const fecha = (v: unknown, def: string) => { const t = Date.parse(String(v)); if (typeof v === "string" && !Number.isNaN(t)) return iso(t); return def; };
  const video = { ...plan.video, titulo: f(cambios.video?.titulo, plan.video.titulo).slice(0, 100), descripcion: typeof cambios.video?.descripcion === "string" ? cambios.video.descripcion.slice(0, 5000) : plan.video.descripcion, publishAt: fecha(cambios.video?.publishAt, plan.video.publishAt) };
  const shorts = plan.shorts.map((s) => { const c = (cambios.shorts ?? []).find((x: any) => x?.clip === s.clip) ?? {}; return { ...s, titulo: f(c.titulo, s.titulo).slice(0, 100), descripcion: typeof c.descripcion === "string" ? c.descripcion.slice(0, 5000) : s.descripcion, publishAt: fecha(c.publishAt, s.publishAt) }; });
  const dias = Number.isInteger(cambios.ventana_dias) && cambios.ventana_dias >= 1 && cambios.ventana_dias <= 14 ? cambios.ventana_dias : plan.ventana_dias;
  if (Date.parse(video.publishAt) < Date.now() - HORA && !leerEstado(dir).videoId) throw new Error("La fecha de publicación del video ya pasó.");
  const base = { video, shorts, ventana_dias: dias };
  const nuevo: Plan = { ...base, ...armarAcciones(dir, base), aprobado_hash: null };
  escribir(pub(dir, "plan.json"), nuevo);
  return nuevo;
}

export function aprobar(dir: string, hashVisto: string, ahora: Date): Plan {
  const plan = leerPlan(dir);
  if (!plan) throw new Error("Aún no hay plan.");
  if (hashPlan(plan) !== hashVisto) throw new Error("El plan cambió desde que lo viste; revísalo y aprueba de nuevo.");
  const est = leerEstado(dir);
  if (!est.videoId && Date.parse(plan.video.publishAt) <= ahora.getTime()) throw new Error("La fecha de publicación del video ya pasó; edítala y guarda antes de aprobar.");
  const vencido = plan.shorts.find((x) => !est.shorts[x.clip] && Date.parse(x.publishAt) <= ahora.getTime());
  if (vencido) throw new Error(`La fecha de publicación del Short «${vencido.clip}» ya pasó; edítala y guarda antes de aprobar.`);
  const aprobado = { ...plan, aprobado_hash: hashVisto, aprobado_en: ahora.toISOString() };
  escribir(pub(dir, "plan.json"), aprobado);
  registrar(dir, { evento: "plan-aprobado", hash: hashVisto });
  return aprobado;
}

export type Reporte = { id: string; resultado: "hecho" | "error" | "atrasado" | "espera" | "simulado" | "sin-aprobar"; detalle?: string };
type Opciones = { simulacro?: boolean; avance?: (id: string, f: number) => void; soloId?: string; forzar?: boolean };

/** Candado por proyecto: el portal y el planificador no deben subir lo mismo a la vez. Caduca si el proceso murió o pasaron 3 h. */
const candadoVivo = (dir: string) => { const ruta = pub(dir, ".ejecutando"); try { const { pid } = JSON.parse(readFileSync(ruta, "utf8")); process.kill(pid, 0); return Date.now() - statSync(ruta).mtimeMs < 3 * HORA; } catch { return false; } };
function tomarCandado(dir: string): (() => void) | null {
  const ruta = pub(dir, ".ejecutando");
  mkdirSync(resolve(dir, "publicacion"), { recursive: true });
  try { writeFileSync(ruta, JSON.stringify({ pid: process.pid }), { flag: "wx" }); } catch {
    if (candadoVivo(dir)) return null;
    writeFileSync(ruta, JSON.stringify({ pid: process.pid }));
  }
  return () => { try { unlinkSync(ruta); } catch { /* ya no está */ } };
}

/** Ejecuta lo aprobado y vencido (reloj inyectado). Sin aprobación vigente no hace nada. */
export async function ejecutarVencidos(dir: string, ahora: Date, op: Opciones = {}): Promise<Reporte[]> {
  const plan0 = leerPlan(dir);
  if (!plan0 || !plan0.aprobado_hash || plan0.aprobado_hash !== hashPlan(plan0)) return [{ id: "-", resultado: "sin-aprobar" }];
  const liberar = op.simulacro ? () => {} : tomarCandado(dir);
  if (!liberar) return [{ id: "-", resultado: "espera", detalle: "otra ejecución está en curso" }];
  try { return await ejecutar(dir, ahora, op); } finally { liberar(); }
}

async function ejecutar(dir: string, ahora: Date, op: Opciones): Promise<Reporte[]> {
  const plan = leerPlan(dir);
  if (!plan || !plan.aprobado_hash || plan.aprobado_hash !== hashPlan(plan)) return [{ id: "-", resultado: "sin-aprobar" }];
  const estado = leerEstado(dir), reportes: Reporte[] = [];
  const orden = [...plan.acciones].sort((a, b) => (a.cuando ? Date.parse(a.cuando) : 0) - (b.cuando ? Date.parse(b.cuando) : 0));
  for (const a of orden) {
    if (op.soloId && a.id !== op.soloId) continue;
    const st = estado.items[a.id];
    if (st?.estado === "hecho" || st?.estado === "omitido") continue;
    if (st?.estado === "error" && (st.intentos ?? 0) >= 3 && !op.forzar) { reportes.push({ id: a.id, resultado: "error", detalle: st.error }); continue; }
    const vence = a.cuando ? Date.parse(a.cuando) : 0;
    if (ahora.getTime() < vence) continue;
    const rotacion = a.tipo === "miniatura" || a.tipo === "titulo";
    if (rotacion && a.cuando && ahora.getTime() - vence > TOLERANCIA_MS && !op.forzar) {
      estado.items[a.id] = { estado: "atrasado", en: ahora.toISOString() }; reportes.push({ id: a.id, resultado: "atrasado" });
      if (st?.estado !== "atrasado") avisar(dir, "alerta", "publicacion", `Se pasó la hora de cambiar ${aTexto(plan, a)}: ejecútalo ahora o reprograma (Publicación)`, true, ahora); continue;
    }
    if (a.tipo !== "subir_video" && !estado.videoId) { reportes.push({ id: a.id, resultado: "espera", detalle: "espera la subida del video" }); continue; }
    if (rotacion && !op.simulacro) {
      try { if (!(await yt.procesado(estado.videoId!))) { reportes.push({ id: a.id, resultado: "espera", detalle: "YouTube sigue procesando el video" }); continue; } }
      catch (e) { reportes.push({ id: a.id, resultado: "error", detalle: String((e as Error).message) }); continue; }
    }
    if (op.simulacro) { reportes.push({ id: a.id, resultado: "simulado", detalle: `${a.tipo}${"titulo" in a ? `: ${a.titulo}` : ""}` }); continue; }
    estado.items[a.id] = { estado: "en-curso", en: ahora.toISOString(), intentos: st?.intentos }; guardarEstado(dir, estado); // el portal lo pinta azul; si el proceso muere, queda como pendiente
    try {
      await ejecutarAccion(dir, plan, estado, a, op);
      estado.items[a.id] = { estado: "hecho", en: ahora.toISOString() };
      registrar(dir, { evento: a.tipo, id: a.id, resultado: "hecho" });
      avisar(dir, "ok", "publicacion", aRealizado(plan, a), false, ahora);
      reportes.push({ id: a.id, resultado: "hecho" });
    } catch (e) {
      const msg = String((e as Error).message).replace(LIMPIAR, "[oculto]");
      estado.items[a.id] = { estado: "error", error: msg, en: ahora.toISOString(), intentos: (st?.intentos ?? 0) + 1 };
      estado.ultimo_error = msg;
      registrar(dir, { evento: a.tipo, id: a.id, resultado: "error", error: msg });
      avisar(dir, "error", "publicacion", `No pude subir/cambiar ${aTexto(plan, a)}: ${msg}${(st?.intentos ?? 0) + 1 >= 3 ? " (3 intentos; ya no reintento solo)" : ""}`, true, ahora);
      reportes.push({ id: a.id, resultado: "error", detalle: msg });
    }
    guardarEstado(dir, estado);
  }
  guardarEstado(dir, estado);
  return reportes;
}

const aTexto = (plan: Plan, a: Accion) => a.tipo === "subir_video" ? "el video" : a.tipo === "subir_short" ? `el Short «${a.clip}»` : a.tipo === "miniatura" ? `la miniatura ${a.archivo.split("/")[1]}` : `el título de la ronda ${a.ronda}`;
const aRealizado = (plan: Plan, a: Accion) => a.tipo === "subir_video" ? `Video subido a YouTube (privado, programado para ${new Date(plan.video.publishAt).toLocaleString("es", { dateStyle: "medium", timeStyle: "short" })})` : a.tipo === "subir_short" ? `Short «${a.clip}» subido a YouTube (privado, programado)` : a.tipo === "miniatura" ? `Miniatura puesta en YouTube: ${a.archivo.split("/")[1]} (ronda ${a.ronda})` : `Título cambiado en YouTube (ronda ${a.ronda})`;

async function ejecutarAccion(dir: string, plan: Plan, estado: Estado, a: Accion, op: Opciones) {
  const avance = (f: number) => op.avance?.(a.id, f);
  if (a.tipo === "subir_video") {
    if (estado.videoId) return;
    const ruta = resolve(dir, plan.video.archivo);
    if (!existsSync(ruta)) throw new Error(`Falta ${plan.video.archivo}.`);
    estado.videoId = (await yt.subir(ruta, { titulo: plan.video.titulo, descripcion: plan.video.descripcion, publishAt: plan.video.publishAt }, avance)).videoId;
    guardarEstado(dir, estado);
  } else if (a.tipo === "subir_short") {
    if (estado.shorts[a.clip]) return;
    const s = plan.shorts.find((x) => x.clip === a.clip)!;
    const ruta = resolve(dir, "clips", `${a.clip}.mp4`);
    if (!existsSync(ruta)) throw new Error(`Falta clips/${a.clip}.mp4.`);
    estado.shorts[a.clip] = (await yt.subir(ruta, { titulo: s.titulo, descripcion: s.descripcion, publishAt: s.publishAt }, avance)).videoId;
    guardarEstado(dir, estado);
  } else if (a.tipo === "miniatura") {
    if (!miniaturas.BASE_VALIDA.test(a.archivo)) throw new Error("Ruta de miniatura inválida.");
    const origen = resolve(dir, "miniaturas", a.archivo);
    await yt.ponerMiniatura(estado.videoId!, yt.prepararMiniatura(origen, resolve(dir, "publicacion/tmp", a.archivo.replace("/", "-") + ".jpg")));
  } else if (a.tipo === "titulo") {
    await yt.cambiarTitulo(estado.videoId!, a.titulo);
  }
}

/** Plan B: el video ya existe en YouTube (subido a mano en Studio); se gestiona su miniatura, título y monitoreo. */
export function usarVideoExistente(dir: string, videoId: string, ahora: Date) {
  if (!/^[\w-]{6,20}$/.test(videoId)) throw new Error("ID de video inválido (son ~11 caracteres, p. ej. dQw4w9WgXcQ).");
  const e = leerEstado(dir);
  e.videoId = videoId; e.items["subir-video"] = { estado: "omitido", en: ahora.toISOString() };
  guardarEstado(dir, e);
  registrar(dir, { evento: "video-existente", videoId });
  return e;
}

/** Botón «Ejecutar ahora» sobre una acción atrasada o con error. */
export const ejecutarAhora = (dir: string, id: string, ahora: Date, op: Opciones = {}) => ejecutarVencidos(dir, ahora, { ...op, soloId: id, forzar: true });

/** «Reprogramar»: corre las rotaciones pendientes lo que haga falta. Cambia el plan, así que exige aprobar de nuevo. */
export function reprogramar(dir: string, ahora: Date): Plan {
  const plan = leerPlan(dir), estado = leerEstado(dir);
  if (!plan) throw new Error("Aún no hay plan.");
  const pendientes = plan.acciones.filter((a) => a.cuando && estado.items[a.id]?.estado !== "hecho");
  if (!pendientes.length) throw new Error("No hay rotaciones pendientes.");
  const delta = Math.max(0, ahora.getTime() - Math.min(...pendientes.map((a) => Date.parse(a.cuando!)))) + HORA;
  const mover = (t: string) => iso(Date.parse(t) + delta);
  const hechas = new Set(plan.ventanas.filter((v) => estado.items[`${v.id}-miniatura`]?.estado === "hecho" || estado.items[`${v.id}-titulo`]?.estado === "hecho").map((v) => v.id));
  const nuevo: Plan = { ...plan, aprobado_hash: null, aprobado_en: undefined,
    ventanas: plan.ventanas.map((v) => (hechas.has(v.id) ? v : { ...v, desde: mover(v.desde), hasta: mover(v.hasta) })),
    acciones: plan.acciones.map((a) => (a.cuando && estado.items[a.id]?.estado !== "hecho" ? { ...a, cuando: mover(a.cuando) } : a)) };
  for (const a of pendientes) if (estado.items[a.id]?.estado === "atrasado") delete estado.items[a.id];
  guardarEstado(dir, estado);
  escribir(pub(dir, "plan.json"), nuevo);
  registrar(dir, { evento: "reprogramado", desplazamiento_h: Math.round(delta / HORA) });
  return nuevo;
}

export const leerManual = (dir: string): Record<string, { impresiones: number; ctr: number }> => leer(pub(dir, "ab_manual.json")) ?? {};

/**
 * La API de Analytics no entrega impresiones ni CTR de miniatura (verificado con la cuenta real). El usuario los copia de Studio
 * (Analytics → Alcance, con el rango de fechas de la ventana) y aquí se guardan por ventana. `ctr` va en porcentaje (4.5 = 4,5 %).
 */
export function guardarManual(dir: string, ventanaId: string, impresiones: unknown, ctr: unknown) {
  const plan = leerPlan(dir);
  if (!plan?.ventanas.some((v) => v.id === ventanaId)) throw new Error("Esa ventana no está en el plan.");
  const imp = Number(impresiones), c = Number(ctr);
  if (!Number.isInteger(imp) || imp < 0 || imp > 1e9) throw new Error("Las impresiones deben ser un número entero (0 o más).");
  if (!Number.isFinite(c) || c < 0 || c > 100) throw new Error("El CTR va en porcentaje, entre 0 y 100 (p. ej. 4.5).");
  const m = leerManual(dir); m[ventanaId] = { impresiones: imp, ctr: c };
  escribir(pub(dir, "ab_manual.json"), m);
  registrar(dir, { evento: "manual", ventana: ventanaId });
  return m;
}

/** Junta vistas de Analytics (si responde) con las impresiones/CTR que el usuario copió de Studio, agrega por ventana y sugiere ganador por ronda. */
export async function recogerResultados(dir: string, ahora: Date) {
  const plan = leerPlan(dir), estado = leerEstado(dir);
  if (!plan || !estado.videoId) throw new Error("El video aún no está subido.");
  const cerradas = plan.ventanas.filter((v) => Date.parse(v.hasta) <= ahora.getTime());
  if (!cerradas.length) return { ventanas: [], sugerencias: {}, actualizado: ahora.toISOString(), nota: "Aún no se cierra ninguna ventana." };
  const dias0 = cerradas.flatMap((v) => diasCompletos(new Date(v.desde), new Date(v.hasta))).sort();
  if (!dias0.length) throw new Error("Las ventanas son demasiado cortas: ninguna contiene un día completo. Usa ventanas de 2 días o más.");
  let dias: yt.DiaAnalytics[] = [], errorAnalytics: string | undefined;
  try { dias = await yt.leerAnalytics(estado.videoId, dias0[0], dias0[dias0.length - 1]); } catch (e) { errorAnalytics = String((e as Error).message).replace(LIMPIAR, "[oculto]"); }
  const manual = leerManual(dir);
  const ventanas = cerradas.map((v) => {
    const set = new Set(diasCompletos(new Date(v.desde), new Date(v.hasta)));
    const d = dias.filter((x) => set.has(x.dia));
    const m = manual[v.id];
    const vistas = d.reduce((s, x) => s + x.vistas, 0);
    const impresiones = m?.impresiones ?? 0, clics = Math.round(impresiones * ctrAFraccion(m?.ctr ?? 0));
    return { id: v.id, ronda: v.ronda, combo: v.combo, desde: v.desde, hasta: v.hasta, dias: [...set], impresiones, clics, ctr: impresiones ? clics / impresiones : 0, vistas,
      duracionMedia: vistas ? d.reduce((s, x) => s + x.duracionMedia * x.vistas, 0) / vistas : 0, sinImpresiones: !m, vistasProvisionales: Date.parse(v.hasta) + RETRASO_ANALYTICS_MS > ahora.getTime() };
  });
  const sugerencias: Record<string, ReturnType<typeof compararCtr>> = {};
  for (const r of new Set(ventanas.map((v) => v.ronda))) {
    const delaRonda = ventanas.filter((x) => x.ronda === r), faltan = delaRonda.filter((x) => x.sinImpresiones).length;
    const porCombo = new Map<string, { id: string; impresiones: number; clics: number }>();
    for (const v of delaRonda.filter((x) => !x.sinImpresiones)) { const g = porCombo.get(v.combo) ?? { id: v.combo, impresiones: 0, clics: 0 }; g.impresiones += v.impresiones; g.clics += v.clics; porCombo.set(v.combo, g); }
    const c = compararCtr([...porCombo.values()]);
    sugerencias[String(r)] = faltan ? { ...c, ganador: null, motivo: `Faltan las impresiones y el CTR de Studio de ${faltan} ventana(s) cerrada(s).` } : c;
  }
  const salida = { ventanas, sugerencias, actualizado: ahora.toISOString(), ...(errorAnalytics ? { errorAnalytics } : {}) };
  escribir(pub(dir, "ab_resultados.json"), salida);
  registrar(dir, { evento: "resultados", ventanas: ventanas.length });
  return salida;
}

/** Aplica el ganador elegido por el usuario (miniatura y título de la combinación) y lo anota en el plan de rondas. */
export async function aplicarGanador(dir: string, combo: string, ahora: Date) {
  const estado = leerEstado(dir), plan = leerPlan(dir);
  if (!plan || !estado.videoId) throw new Error("El video aún no está subido.");
  const v = plan.ventanas.find((x) => x.combo === combo) ?? null;
  const [m, ...t] = combo.split("||"); const titulo = t.join("||");
  if (!v || !miniaturas.BASE_VALIDA.test(m)) throw new Error("Esa combinación no está en el plan.");
  await yt.ponerMiniatura(estado.videoId, yt.prepararMiniatura(resolve(dir, "miniaturas", m), resolve(dir, "publicacion/tmp", m.replace("/", "-") + ".jpg")));
  await yt.cambiarTitulo(estado.videoId, titulo);
  const ab = miniaturas.planAb(dir);
  miniaturas.guardarPlanAb(dir, { ...ab, resultados: { ...ab.resultados, [String(v.ronda)]: { ...ab.resultados[String(v.ronda)], ganadora: combo } } });
  registrar(dir, { evento: "ganador-aplicado", combo });
  return { aplicado: combo, en: ahora.toISOString() };
}

/** Lo que ve el portal (solo lectura). */
export function resumen(dir: string) {
  const plan = leerPlan(dir);
  return { plan, hash: plan ? hashPlan(plan) : null, vigente: Boolean(plan && plan.aprobado_hash === hashPlan(plan)), estado: leerEstado(dir), ejecutando: candadoVivo(dir), resultados: leerResultados(dir), manual: leerManual(dir), hashtags: { sugeridos: [], elegidos: [], en_titulo: [], ...(leer(pub(dir, "hashtags.json")) ?? {}) } };
}
