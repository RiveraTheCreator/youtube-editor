import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { construirRondas, validarPlanAb, type PlanAb } from "./ab";
import * as openrouter from "./openrouter";

const raiz = () => process.env.VA_RAIZ ?? resolve(__dirname, "..");
export const TOPE_USD = 1;
export const COSTO_ESTIMADO = 0.04; // por imagen 16:9 (medido: Nano Banana 3 ≈ US$0.037)
const MAX_REF = 8 * 1024 * 1024;

const leer = (ruta: string) => { try { return JSON.parse(readFileSync(ruta, "utf8")); } catch { return null; } };
function escribir(ruta: string, datos: unknown) { writeFileSync(`${ruta}.tmp`, JSON.stringify(datos, null, 2) + "\n"); renameSync(`${ruta}.tmp`, ruta); }

export type Gasto = { total: number; tope: number; items: { fecha: string; etapa: string; concepto: string; modelo: string; usd: number; archivo: string; base?: string }[] };
export type Ref = { id: string; etiqueta: string; archivo: string };

export const gasto = (dir: string): Gasto => ({ total: 0, items: [], ...(leer(resolve(dir, "miniaturas/gasto.json")) ?? {}), tope: TOPE_USD });
export const refs = (dir: string): Ref[] => leer(resolve(dir, "miniaturas/refs/refs.json")) ?? [];

/** Guarda una foto de referencia subida como data URL; solo png/jpg reales de hasta 8 MB. */
export function guardarRef(dir: string, etiqueta: string, dataUrl: string): Ref {
  const m = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl ?? "");
  if (!m) throw new Error("Sube una imagen PNG o JPG.");
  const bytes = Buffer.from(m[2], "base64");
  if (bytes.length > MAX_REF) throw new Error("La imagen pesa más de 8 MB.");
  const png = bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const jpg = bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  if ((m[1] === "png" && !png) || (m[1] === "jpeg" && !jpg)) throw new Error("El archivo no es una imagen válida.");
  const carpeta = resolve(dir, "miniaturas/refs");
  mkdirSync(carpeta, { recursive: true });
  const lista = refs(dir);
  const id = `ref-${Math.max(0, ...lista.map((r) => Number(r.id.slice(4)) || 0)) + 1}`;
  const archivo = `${id}.${m[1] === "png" ? "png" : "jpg"}`;
  writeFileSync(resolve(carpeta, archivo), bytes);
  const nueva = { id, etiqueta: String(etiqueta ?? "").trim().slice(0, 60) || "foto", archivo };
  escribir(resolve(carpeta, "refs.json"), [...lista, nueva]);
  return nueva;
}

let ffmpeg: string | null = null;
export function ffmpegBin(): string {
  ffmpeg ??= execFileSync(resolve(raiz(), ".venv/bin/python"), ["-c", "from ejecucion import media;print(media.ffmpeg_bin())"], { cwd: raiz(), encoding: "utf8" }).trim();
  return ffmpeg;
}
/** Copia reducida (≤1280 px, JPEG): las fotos de cámara pesan 3–6 MB y no hace falta mandarlas enteras. Se guarda en caché. */
function reducir(origen: string, destino: string): Buffer {
  if (!existsSync(destino)) {
    mkdirSync(resolve(destino, ".."), { recursive: true });
    execFileSync(ffmpegBin(), ["-v", "error", "-y", "-i", origen, "-vf", "scale='min(1280,iw)':-2", "-q:v", "3", destino]);
  }
  return readFileSync(destino);
}
const urlJpeg = (b: Buffer) => `data:image/jpeg;base64,${b.toString("base64")}`;

export const BASE_VALIDA = /^(bocetos|finales)\/[\w-]+\.(png|jpg|webp)$/;
export type Pedido = {
  etapa: "boceto" | "final"; concepto: { id: string; texto: string; composicion: string; prompt_imagen: string };
  refs: string[]; instruccion?: string; aprobado: boolean;
  base?: string;                      // imagen ya generada (p. ej. «bocetos/lapida-1.png») que se corrige en lugar de partir de cero
  notas?: Record<string, string>;     // por referencia: qué es y qué corregir con ella
};

/** Texto para el modelo. Orden de las imágenes adjuntas: primero la base (si hay), luego las referencias en el orden de `refsOrdenadas`. */
export function prompt(p: Pedido, refsOrdenadas: { id: string; etiqueta: string }[]) {
  const c = p.concepto;
  const texto = c.texto ? `Render exactly this short text, large and legible, nothing else written: "${c.texto}"` : "";
  const partes: string[] = [];
  const baseEsBoceto = p.base?.startsWith("bocetos/");
  if (p.base && p.etapa === "final" && baseEsBoceto && !p.instruccion) {
    partes.push("Image 1 is the approved composition sketch of this concept. Turn it into the final polished 16:9 YouTube thumbnail: keep its layout, element placement and text position exactly; replace the rough shapes with realistic, high-contrast rendering, readable at 168x94 px.");
  } else if (p.base && p.etapa === "final" && baseEsBoceto) {
    partes.push("Image 1 is the approved composition sketch of this concept. Turn it into the final polished 16:9 YouTube thumbnail: keep its layout and element placement, except for the corrections listed below; render realistically with high contrast, readable at 168x94 px.");
  } else if (p.base) {
    partes.push(`Image 1 is the current ${p.etapa === "boceto" ? "composition sketch" : "thumbnail"} of this concept. REVISE it: keep every element, layout and style that the corrections do not mention, and change only what is asked below. Output the full revised 16:9 image.`);
  } else if (p.etapa === "boceto") {
    partes.push("Rough, simple composition sketch of a 16:9 YouTube thumbnail: flat shapes, clear placement of every element, minimal detail, no polish. Show where the person, objects and the text go.");
  } else {
    partes.push("Final polished 16:9 YouTube thumbnail, high contrast, readable at 168x94 px, rule of thirds, max 3 prominent elements.");
  }
  partes.push(`Concept: ${c.prompt_imagen}`, `Composition: ${c.composicion}`);
  if (texto) partes.push(texto);
  const desfase = p.base ? 2 : 1;
  refsOrdenadas.forEach((r, i) => {
    const nota = (p.notas?.[r.id] ?? "").trim();
    partes.push(`Image ${i + desfase} is a reference supplied by the user (${r.etiqueta})${nota ? `: ${nota}` : "."}`);
  });
  if (refsOrdenadas.some((r) => /cara|rostro|face|foto|yo|persona/i.test(r.etiqueta)))
    partes.push("Photos of the person are the reference of the real person: keep his exact likeness (face, hair, glasses, skin tone) and use the photo with the best matching expression and angle.");
  if (p.instruccion) partes.push(`Corrections to apply (what, how and where): ${p.instruccion}`);
  return partes.join("\n");
}

/** Genera y guarda una imagen. Exige aprobación y respeta el tope de gasto por proyecto. */
export async function generar(dir: string, e: { key: string; modeloFinal: string; modeloBoceto: string }, p: Pedido) {
  if (p.aprobado !== true) throw new Error("Falta tu aprobación (“Aprobar y generar”).");
  if (!["boceto", "final"].includes(p.etapa)) throw new Error("Etapa inválida.");
  const g = gasto(dir);
  if (g.total + COSTO_ESTIMADO > g.tope) throw new Error(`Se alcanzó el tope de gasto del proyecto (US$${g.tope.toFixed(2)}; llevas US$${g.total.toFixed(3)}).`);
  const lista = refs(dir);
  const elegidas = p.refs.map((id) => lista.find((r) => r.id === id)).filter((r): r is Ref => Boolean(r));
  const urls: string[] = [];
  if (p.base) {
    if (!BASE_VALIDA.test(p.base) || !existsSync(resolve(dir, "miniaturas", p.base))) throw new Error("La imagen a corregir no existe.");
    if (p.etapa === "boceto" && !p.base.startsWith("bocetos/")) throw new Error("Un boceto solo se corrige desde otro boceto; para partir de cero quita la imagen base.");
    if (p.base.split("/")[1].replace(/-\d+\.\w+$/, "") !== p.concepto.id) throw new Error("La imagen a corregir es de otro concepto.");
    urls.push(urlJpeg(reducir(resolve(dir, "miniaturas", p.base), resolve(dir, "miniaturas/.reducidas", p.base.replace("/", "-") + ".jpg"))));
  }
  for (const r of elegidas) urls.push(urlJpeg(reducir(resolve(dir, "miniaturas/refs", r.archivo), resolve(dir, "miniaturas/refs/.reducidas", `${r.id}.jpg`))));
  const modelo = p.etapa === "boceto" ? e.modeloBoceto : e.modeloFinal;
  const r = await openrouter.imagen({ key: e.key, modelo, prompt: prompt(p, elegidas), refs: urls });
  const carpeta = resolve(dir, p.etapa === "boceto" ? "miniaturas/bocetos" : "miniaturas/finales");
  mkdirSync(carpeta, { recursive: true });
  const n = readdirSync(carpeta).filter((f) => f.startsWith(`${p.concepto.id}-`)).length + 1;
  const archivo = `${p.concepto.id}-${n}.${r.ext}`;
  writeFileSync(resolve(carpeta, archivo), r.datos);
  g.total = Math.round((g.total + r.costo) * 1e6) / 1e6;
  g.items.push({ fecha: new Date().toISOString(), etapa: p.etapa, concepto: p.concepto.id, modelo, usd: r.costo, archivo: `${p.etapa === "boceto" ? "bocetos" : "finales"}/${archivo}`, ...(p.base ? { base: p.base } : {}) } as Gasto["items"][number]);
  mkdirSync(resolve(dir, "miniaturas"), { recursive: true });
  escribir(resolve(dir, "miniaturas/gasto.json"), g);
  return { archivo: g.items[g.items.length - 1].archivo, usd: r.costo, gasto: g };
}

export type Ganadores = { bocetos: string[]; finales: string[] };
const MAX_GANADORES = 3;
/** Lee ganadores.json; migra el formato viejo `{boceto, final}` (una sola imagen) a listas. */
export function ganadores(dir: string): Ganadores {
  const g = leer(resolve(dir, "miniaturas/ganadores.json")) ?? {};
  const lista = (nuevo: unknown, viejo: unknown) => (Array.isArray(nuevo) ? nuevo : typeof viejo === "string" ? [viejo] : []).filter((x: unknown): x is string => typeof x === "string").slice(0, MAX_GANADORES);
  return { bocetos: lista(g.bocetos, g.boceto), finales: lista(g.finales, g.final) };
}

/** Marca o desmarca una imagen como ganadora (hasta 3 por tipo). `activo` omitido = alternar. */
export function elegirGanador(dir: string, etapa: string, archivo: string | null, activo?: boolean): Ganadores {
  if (etapa !== "boceto" && etapa !== "final") throw new Error("Etapa inválida.");
  const g = ganadores(dir);
  const clave = etapa === "boceto" ? "bocetos" : "finales";
  if (archivo === null) { g[clave] = []; } else {
    if (!BASE_VALIDA.test(archivo) || !archivo.startsWith(`${clave}/`) || !existsSync(resolve(dir, "miniaturas", archivo))) throw new Error("Esa imagen no existe.");
    const esta = g[clave].includes(archivo);
    const poner = activo ?? !esta;
    if (poner && !esta) {
      if (g[clave].length >= MAX_GANADORES) throw new Error(`Ya tienes ${MAX_GANADORES} ${etapa === "boceto" ? "bocetos" : "miniaturas"} ganadoras; quita una primero.`);
      g[clave].push(archivo);
    }
    if (!poner) g[clave] = g[clave].filter((x) => x !== archivo);
  }
  mkdirSync(resolve(dir, "miniaturas"), { recursive: true });
  escribir(resolve(dir, "miniaturas/ganadores.json"), g);
  return g;
}

export const planAb = (dir: string): PlanAb => { try { return validarPlanAb(leer(resolve(dir, "miniaturas/plan_ab.json"))); } catch { return { marcadas: [], resultados: {} }; } };

/** Guarda las combinaciones marcadas y los resultados de ronda, con una copia de las rondas vigentes. */
export function guardarPlanAb(dir: string, entrada: unknown) {
  const plan = validarPlanAb(entrada);
  mkdirSync(resolve(dir, "miniaturas"), { recursive: true });
  escribir(resolve(dir, "miniaturas/plan_ab.json"), { ...plan, rondas: rondas(dir, plan) });
  return plan;
}

export function rondas(dir: string, plan: PlanAb = planAb(dir)) {
  const pr = leer(resolve(dir, "proyecto.json")) ?? {};
  const titulos: string[] = Array.isArray(pr.titulos_ab) ? pr.titulos_ab : [];
  return construirRondas({ titulos, finales: ganadores(dir).finales, principal: pr.titulo_elegido ?? titulos[0] ?? "", resultados: plan.resultados });
}

export function estado(dir: string) {
  const c = resolve(dir, "miniaturas");
  const lista = (sub: string) => (existsSync(resolve(c, sub)) ? readdirSync(resolve(c, sub)).filter((f) => /\.(png|jpg|webp)$/.test(f)).sort() : []);
  return {
    brief: leer(resolve(c, "brief.json")), investigacion: leer(resolve(c, "investigacion.json")), conceptos: leer(resolve(c, "conceptos.json")),
    refs: refs(dir), bocetos: lista("bocetos"), finales: lista("finales"), gasto: gasto(dir), ganadores: ganadores(dir), planAb: planAb(dir), rondas: rondas(dir), costoEstimado: COSTO_ESTIMADO,
  };
}
