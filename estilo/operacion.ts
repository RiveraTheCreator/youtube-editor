import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { hashPlan, leerEstado, leerPlan } from "./publicacion";

/** Panel «En vivo»: de los archivos de trabajo/<slug>/ se deduce en qué fase y subproceso va el video y a quién le toca. */
export type Quien = "script" | "claude" | "tu";
export type EstadoSub = "hecho" | "en-curso" | "espera-usuario" | "error" | "pendiente";
export type FaseId = "ingesta" | "transcripcion" | "cortes" | "render" | "graficos" | "paquete" | "miniaturas" | "shorts" | "publicacion";
export type Sub = { id: string; nombre: string; quien: Quien; estado: EstadoSub; pide?: string; detalle?: string; segundos?: number };
export type Fase = { id: FaseId; nombre: string; icono: string; vista: string; estado: EstadoSub; subs: Sub[]; hechas: number; total: number; resumen: string };
export type Aviso = { id: string; t: string; nivel: "info" | "ok" | "alerta" | "error"; fase: string; texto: string; espera_usuario: boolean };
export type Operacion = {
  slug: string; nombre: string; fases: Fase[]; actual: FaseId | null; hechas: number; total: number; fraccion: number; terminado: boolean;
  actividad: { texto: string; fase: string; nivel: string; desde: string; actualizado: string; esperaUsuario: boolean } | null;
  requiere: { fase: FaseId; texto: string; vista: string }[]; avisos: Aviso[]; ultima: number;
  corriendo: { etapa: string; fase: string; fraccion: number | null; inicio: number; estimado: number | null } | null;
};

const json = (ruta: string) => { try { return JSON.parse(readFileSync(ruta, "utf8")); } catch { return null; } };
const mtime = (ruta: string) => { try { return statSync(ruta).mtimeMs; } catch { return 0; } };
const archivosEn = (ruta: string, ext: RegExp) => { try { return readdirSync(ruta).filter((f) => ext.test(f)); } catch { return [] as string[]; } };
const vivo = (pid: unknown) => { if (typeof pid !== "number") return false; try { process.kill(pid, 0); return true; } catch { return false; } };

/** Etapa del pipeline (progreso.json) → fase del panel. */
const FASE_DE_ETAPA: Record<string, FaseId> = { ingesta: "ingesta", transcripcion: "transcripcion", silencios: "cortes", cortes: "cortes", render: "render", graficos: "graficos", clips: "shorts", short: "shorts", publicacion: "publicacion" };
/** Qué fases deben estar hechas para que a la persona «le toque» algo en la fase. */
const REQUIERE: Record<FaseId, FaseId[]> = { ingesta: [], transcripcion: ["ingesta"], cortes: ["transcripcion"], render: ["cortes"], graficos: ["render"], paquete: ["transcripcion"], miniaturas: ["paquete"], shorts: ["render"], publicacion: ["render", "paquete", "miniaturas"] };
const META: Record<FaseId, { nombre: string; icono: string; vista: string }> = {
  ingesta: { nombre: "Ingesta", icono: "⬇", vista: "resumen" }, transcripcion: { nombre: "Transcripción", icono: "✎", vista: "transcripcion" },
  cortes: { nombre: "Cortes", icono: "✂", vista: "resumen" }, render: { nombre: "Render", icono: "▶", vista: "resumen" },
  graficos: { nombre: "Gráficos", icono: "◈", vista: "resumen" }, paquete: { nombre: "Paquete", icono: "✦", vista: "titulos" },
  miniaturas: { nombre: "Miniaturas", icono: "▣", vista: "miniaturas" }, shorts: { nombre: "Shorts", icono: "❙❙", vista: "shorts" },
  publicacion: { nombre: "Publicación", icono: "➚", vista: "publicacion" },
};
const ORDEN: FaseId[] = ["ingesta", "transcripcion", "cortes", "render", "graficos", "paquete", "miniaturas", "shorts", "publicacion"];

export function leerAvisos(dir: string, max = 50): Aviso[] {
  try {
    return readFileSync(resolve(dir, "avisos.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } })
      .filter((a): a is Aviso => Boolean(a && a.id && a.t && a.texto)).slice(-max);
  } catch { return []; }
}

type Borrador = Omit<Sub, "estado"> & { hecho: boolean; etapa?: string };

function subsDe(dir: string, slug: string): Record<FaseId, Borrador[]> {
  const f = (n: string) => resolve(dir, n);
  const pr = json(f("proyecto.json")) ?? {}, estado = json(f("estado.json")) ?? {}, md = existsSync(f("paquete.md")) ? readFileSync(f("paquete.md"), "utf8") : "";
  const clipsEst = json(f("clips_estado.json")) ?? {}, clips = json(f("clips.json")) ?? [];
  const aprobados = Object.entries(clipsEst).filter(([, v]: any) => (typeof v === "string" ? v : v?.estado) === "aprobado").map(([k]) => k);
  const planes = archivosEn(f("shorts"), /\.json$/).map((n) => ({ n: n.slice(0, -5), p: json(f(`shorts/${n}`)) }));
  const conMusica = planes.filter((x) => aprobados.includes(x.n) && x.p?.musica?.archivo).length;
  const renderizados = archivosEn(f("clips"), /\.mp4$/).map((n) => n.slice(0, -4)).filter((n) => aprobados.includes(n)).length;
  const g = json(f("miniaturas/ganadores.json")) ?? {}, plan = leerPlan(dir), est = leerEstado(dir);
  const hashtags = json(f("publicacion/hashtags.json")) ?? {};
  const rotacion = (plan?.acciones ?? []).filter((a) => (a.tipo === "miniatura" || a.tipo === "titulo") && a.cuando);
  const rotHechas = rotacion.filter((a) => est.items[a.id]?.estado === "hecho").length;
  const vigente = Boolean(plan && plan.aprobado_hash && plan.aprobado_hash === hashPlan(plan));
  const shortsPlan = plan?.shorts.length ?? 0, shortsSubidos = Object.keys(est.shorts).length;
  const b = (id: string, nombre: string, quien: Quien, hecho: boolean, extra: Partial<Borrador> = {}): Borrador => ({ id, nombre, quien, hecho, ...extra });
  return {
    ingesta: [b("meta", "Carpeta de trabajo y original", "script", existsSync(f("meta.json")), { etapa: "ingesta" })],
    transcripcion: [b("texto", "Transcripción con marcas de tiempo", "script", existsSync(f("transcripcion.json")), { etapa: "transcripcion" })],
    cortes: [
      b("silencios", "Detectar silencios", "script", existsSync(f("silencios.json")), { etapa: "silencios" }),
      b("descartes", "Decidir qué tomas sobran", "claude", existsSync(f("descartes.json"))),
      b("cortes", "Calcular los cortes", "script", existsSync(f("cortes.json")), { etapa: "cortes" }),
    ],
    render: [b("final", "Video con cortes", "script", existsSync(f("final.mp4")), { etapa: "render" })],
    graficos: [
      b("plan", "Plan de gráficos", "claude", existsSync(f("graficos.json"))),
      b("final", "Video con gráficos", "script", Boolean(estado.graficos) && existsSync(f("final_graficos.mp4")), { etapa: "graficos" }),
    ],
    paquete: [
      b("titulos", "Títulos propuestos (C.L.I.C.K.)", "claude", existsSync(f("titulos.json"))),
      b("elegido", "Título elegido", "tu", Boolean(pr.titulo_elegido), { pide: "Elige el título" }),
      b("descripcion", "Descripción y capítulos", "claude", md.includes("## Descripción")),
      b("hashtags", "Hashtags", "tu", Array.isArray(hashtags.elegidos) && hashtags.elegidos.length > 0, { pide: Array.isArray(hashtags.sugeridos) && hashtags.sugeridos.length ? "Elige tus hashtags" : "Pide propuestas de hashtags y elige", detalle: Array.isArray(hashtags.sugeridos) && hashtags.sugeridos.length ? `${hashtags.sugeridos.length} propuestos` : undefined }),
    ],
    miniaturas: [
      b("brief", "Brief", "claude", existsSync(f("miniaturas/brief.json"))),
      b("investigacion", "Investigación de referencias", "claude", existsSync(f("miniaturas/investigacion.json"))),
      b("conceptos", "Conceptos", "claude", existsSync(f("miniaturas/conceptos.json"))),
      b("bocetos", "Bocetos", "tu", archivosEn(f("miniaturas/bocetos"), /\.(png|jpg|webp)$/).length > 0, { pide: "Genera los bocetos (cuesta ≈US$0.04 por imagen)" }),
      b("finales", "Miniaturas finales", "tu", archivosEn(f("miniaturas/finales"), /\.(png|jpg|webp)$/).length > 0, { pide: "Genera las finales a partir del boceto que elijas" }),
      b("ganadoras", "Ganadoras elegidas (A/B)", "tu", Array.isArray(g.finales) && g.finales.length > 0, { pide: "Marca de 2 a 3 miniaturas ganadoras" }),
    ],
    shorts: [
      b("momentos", "Momentos propuestos", "claude", clips.length > 0),
      b("aprobados", "Shorts aprobados", "tu", aprobados.length > 0, { pide: "Aprueba los Shorts (yo puedo aprobar hasta 3 si me lo autorizas)", detalle: clips.length ? `${aprobados.length} de ${clips.length}` : undefined }),
      b("musica", "Música", "claude", aprobados.length > 0 && conMusica >= aprobados.length, { detalle: aprobados.length ? `${conMusica}/${aprobados.length}` : undefined }),
      b("render", "Render de cada Short", "script", aprobados.length > 0 && renderizados >= aprobados.length, { etapa: "clips", detalle: aprobados.length ? `${renderizados}/${aprobados.length}` : undefined }),
    ],
    publicacion: [
      b("plan", "Plan de publicación propuesto", "claude", Boolean(plan)),
      b("aprobado", "Plan aprobado", "tu", vigente, { pide: "Revisa fechas y A/B y aprueba el plan" }),
      b("video", "Video subido a YouTube", "script", Boolean(est.videoId), { etapa: "publicacion" }),
      b("shorts", "Shorts subidos", "script", Boolean(plan) && shortsSubidos >= shortsPlan, { detalle: shortsPlan ? `${shortsSubidos}/${shortsPlan}` : undefined }),
      b("rotacion", "Rotación A/B", "script", Boolean(plan) && rotHechas >= rotacion.length, { detalle: rotacion.length ? `${rotHechas}/${rotacion.length}` : "sin rotación", etapa: "publicacion" }),
      b("resultados", "Resultados del A/B", "tu", existsSync(f("publicacion/ab_resultados.json")), { pide: "Copia impresiones y CTR de Studio por ventana" }),
    ],
  };
}

export function derivar(dir: string, slug: string, ahoraMs = Date.now()): Operacion {
  const subs = subsDe(dir, slug);
  const estado = json(resolve(dir, "estado.json")) ?? {};
  const avisos = leerAvisos(dir), op = json(resolve(dir, "operacion.json"));
  const prog = json(resolve(dir, "progreso.json"));
  const corriendoProg = prog?.estado === "corriendo" && vivo(prog.pid) ? prog : null;
  const falloProg = prog?.estado === "error" ? prog : null;
  const faseCorriendo = corriendoProg ? FASE_DE_ETAPA[corriendoProg.etapa] : undefined, faseFallo = falloProg ? FASE_DE_ETAPA[falloProg.etapa] : undefined;

  // un aviso de error sigue vigente hasta que haya uno posterior de la misma fase que no sea error
  const errorBitacora = new Map<string, Aviso>();
  for (const a of avisos) { if (a.nivel === "error") errorBitacora.set(a.fase, a); else errorBitacora.delete(a.fase); }

  const hechas = new Set<FaseId>(ORDEN.filter((id) => subs[id].every((s) => s.hecho)));
  const fases: Fase[] = ORDEN.map((id) => {
    let primero = subs[id].findIndex((s) => !s.hecho);
    const lista: Sub[] = subs[id].map((s) => ({ id: s.id, nombre: s.nombre, quien: s.quien, estado: s.hecho ? "hecho" : "pendiente", pide: s.pide, detalle: s.detalle, segundos: s.hecho && s.etapa && estado[s.etapa] ? estado[s.etapa].segundos : undefined }));
    if (primero >= 0) {
      const s = lista[primero];
      const prerequisitos = REQUIERE[id].every((p) => hechas.has(p));
      const ocupadoScript = lista.findIndex((x) => x.estado !== "hecho" && x.quien === "script");
      if (faseCorriendo === id && ocupadoScript >= 0) lista[ocupadoScript].estado = "en-curso";
      else if (faseFallo === id && ocupadoScript >= 0) { lista[ocupadoScript].estado = "error"; lista[ocupadoScript].detalle = String(falloProg.mensaje ?? "Falló la etapa").slice(0, 200); }
      else if (errorBitacora.has(id)) { s.estado = "error"; s.detalle = errorBitacora.get(id)!.texto; }
      else if (s.quien === "tu" && prerequisitos) s.estado = "espera-usuario";
      else if (op && op.fase === id && op.espera_usuario && s.quien !== "script") s.estado = "espera-usuario";
    }
    const h = lista.filter((s) => s.estado === "hecho").length;
    let est: EstadoSub = h === lista.length ? "hecho" : lista.some((s) => s.estado === "error") ? "error" : lista.some((s) => s.estado === "en-curso") ? "en-curso" : lista.some((s) => s.estado === "espera-usuario") ? "espera-usuario" : "pendiente";
    // Claude trabajando según la bitácora (reciente) también es «en curso»
    if (est === "pendiente" && op && op.fase === id && ahoraMs - Date.parse(op.actualizado) < 20 * 60_000 && op.nivel !== "ok") est = "en-curso";
    const sig = lista.find((s) => s.estado !== "hecho");
    const resumen = est === "hecho" ? "Listo" : est === "error" ? `Se atoró: ${sig?.nombre ?? ""}` : est === "en-curso" ? `En curso: ${sig?.nombre ?? ""}` : est === "espera-usuario" ? `Te toca: ${sig?.pide ?? sig?.nombre ?? ""}` : sig ? `Sigue: ${sig.nombre}` : "";
    return { id, ...META[id], estado: est, subs: lista, hechas: h, total: lista.length, resumen };
  });

  const total = fases.reduce((n, x) => n + x.total, 0), hechasN = fases.reduce((n, x) => n + x.hechas, 0);
  const actualFase = fases.find((x) => x.estado !== "hecho");
  const requiere = fases.filter((x) => x.estado === "espera-usuario").map((x) => { const s = x.subs.find((y) => y.estado === "espera-usuario")!; return { fase: x.id, texto: s.pide ?? s.nombre, vista: x.vista }; });
  const pr = json(resolve(dir, "proyecto.json")) ?? {};
  const ultima = Math.max(mtime(resolve(dir, "avisos.jsonl")), mtime(resolve(dir, "progreso.json")), mtime(resolve(dir, "operacion.json")), mtime(resolve(dir, "meta.json")));
  return {
    slug, nombre: pr.nombre ?? pr.titulo_elegido ?? slug, fases, actual: actualFase?.id ?? null, hechas: hechasN, total, fraccion: total ? hechasN / total : 0, terminado: !actualFase,
    actividad: op ? { texto: op.actividad, fase: op.fase, nivel: op.nivel, desde: op.desde, actualizado: op.actualizado, esperaUsuario: Boolean(op.espera_usuario) } : null,
    requiere, avisos, ultima,
    corriendo: corriendoProg ? { etapa: corriendoProg.etapa, fase: FASE_DE_ETAPA[corriendoProg.etapa] ?? "", fraccion: corriendoProg.fraccion ?? null, inicio: corriendoProg.inicio, estimado: corriendoProg.estimado ?? null } : null,
  };
}

/** Todos los videos con carpeta de trabajo, el más reciente primero. Nunca lanza. */
export function derivarTodos(trabajo: string, ahoraMs = Date.now()): Operacion[] {
  let slugs: string[] = [];
  try { slugs = readdirSync(trabajo).filter((s) => /^[a-z0-9][a-z0-9-]*$/.test(s) && existsSync(resolve(trabajo, s, "meta.json"))); } catch { return []; }
  const lista: Operacion[] = [];
  for (const s of slugs) { try { lista.push(derivar(resolve(trabajo, s), s, ahoraMs)); } catch { /* un proyecto roto no debe tumbar el panel */ } }
  return lista.sort((a, b) => b.ultima - a.ultima);
}
