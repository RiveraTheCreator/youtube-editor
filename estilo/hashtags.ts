import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import * as openrouter from "./openrouter";
import { editarPlan, leerPlan, type Plan } from "./publicacion";

/** Hashtags del video y de los Shorts: la IA propone (con clic), el usuario elige, y se aplican al plan. */
export * from "./etiquetas";
import { aplicarEnTitulo, aplicarHashtags, hashtagsDeShort, sinBloqueHashtags, validarHashtags } from "./etiquetas";

export type Sugerido = { tag: string; motivo: string };
export type Hashtags = { sugeridos: Sugerido[]; elegidos: string[]; en_titulo: string[]; modelo?: string; generado_en?: string };

/** De lo que devuelve la IA se queda lo válido, sin repetidos, con un tope de 12. */
export function filtrarSugeridos(crudos: { tag: unknown; motivo: unknown }[]): Sugerido[] {
  const salida: Sugerido[] = [];
  for (const c of crudos) {
    let tag: string;
    try { [tag] = validarHashtags([c.tag]); } catch { continue; }
    if (!tag || salida.some((s) => s.tag.toLocaleLowerCase("es") === tag.toLocaleLowerCase("es"))) continue;
    salida.push({ tag, motivo: String(c.motivo ?? "").trim().slice(0, 160) });
    if (salida.length >= 12) break;
  }
  return salida;
}

const archivo = (dir: string) => resolve(dir, "publicacion", "hashtags.json");
export function leerHashtags(dir: string): Hashtags {
  try { const j = JSON.parse(readFileSync(archivo(dir), "utf8")); return { sugeridos: [], elegidos: [], en_titulo: [], ...j }; } catch { return { sugeridos: [], elegidos: [], en_titulo: [] }; }
}
function guardar(dir: string, h: Hashtags) {
  mkdirSync(resolve(dir, "publicacion"), { recursive: true });
  writeFileSync(`${archivo(dir)}.tmp`, JSON.stringify(h, null, 2) + "\n"); renameSync(`${archivo(dir)}.tmp`, archivo(dir));
}

/** Lo que el usuario eligió; el hashtag del título debe estar entre los elegidos (y es 1 como máximo). */
export function elegirHashtags(dir: string, elegidos: unknown, enTitulo: unknown): Hashtags {
  const el = validarHashtags(elegidos);
  const claves = new Set(el.map((t) => t.toLocaleLowerCase("es")));
  const ti = validarHashtags(enTitulo ?? [], 1).filter((t) => claves.has(t.toLocaleLowerCase("es")));
  const nuevo = { ...leerHashtags(dir), elegidos: el, en_titulo: ti };
  guardar(dir, nuevo);
  return nuevo;
}

/** Pide propuestas a la IA de texto (solo con clic del usuario). No toca lo que el usuario ya eligió. */
export async function proponerHashtags(dir: string, o: { key: string; modelo: string }, ahora: Date): Promise<Hashtags> {
  const leer = (f: string) => { try { return JSON.parse(readFileSync(resolve(dir, f), "utf8")); } catch { return null; } };
  const brief = leer("miniaturas/brief.json"), plan = leerPlan(dir), pr = leer("proyecto.json") ?? {};
  const titulo = plan?.video.titulo ?? pr.titulo_elegido ?? brief?.titulo ?? "";
  if (!brief) throw new Error("Primero llena el brief en Miniaturas: de ahí salen los hashtags.");
  if (!titulo) throw new Error("Elige el título del video primero.");
  const crudos = await openrouter.sugerirHashtags({ key: o.key, modelo: o.modelo, brief, titulo, descripcion: sinBloqueHashtags(plan?.video.descripcion ?? "") });
  const sugeridos = filtrarSugeridos(crudos);
  if (sugeridos.length < 3) throw new Error("La IA no devolvió hashtags utilizables; intenta de nuevo.");
  const nuevo: Hashtags = { ...leerHashtags(dir), sugeridos, modelo: o.modelo, generado_en: ahora.toISOString() };
  guardar(dir, nuevo);
  return nuevo;
}

/** Pasa lo elegido al plan (título, descripción y Shorts). Es una edición del plan: invalida la aprobación. */
export function aplicarAlPlan(dir: string): Plan {
  const plan = leerPlan(dir);
  if (!plan) throw new Error("Aún no hay plan: arma el calendario primero.");
  const h = leerHashtags(dir);
  if (!h.elegidos.length && !h.en_titulo.length) throw new Error("Elige al menos un hashtag.");
  const video = { titulo: aplicarEnTitulo(plan.video.titulo, h.en_titulo), descripcion: aplicarHashtags(plan.video.descripcion, h.elegidos) };
  const shorts = plan.shorts.map((s) => ({ clip: s.clip, descripcion: aplicarHashtags(s.descripcion, hashtagsDeShort(h.elegidos)) }));
  return editarPlan(dir, { video, shorts });
}
