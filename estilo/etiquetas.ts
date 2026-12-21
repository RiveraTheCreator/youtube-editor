/** Hashtags: funciones puras (sin Node) para que las use el servidor y también la vista previa del portal. */
export const MAX_TOTAL = 15; // YouTube ignora TODOS los hashtags de un video si pasan de 15
export const MAX_TITULO = 100;
const CUERPO = /^[\p{L}\p{N}_]{2,30}$/u;

/** Limpia lo escrito: recorta, quita # sobrantes y deja uno al inicio. No une palabras: «#dos palabras» sigue siendo inválido. */
export function normalizarTag(t: unknown): string {
  const s = String(t ?? "").trim().replace(/^#+\s*/, "");
  return s ? `#${s}` : "";
}

/** Normaliza y valida una lista de hashtags elegidos. Devuelve la lista limpia o lanza un error que dice cuál falla. */
export function validarHashtags(lista: unknown, max = MAX_TOTAL): string[] {
  if (!Array.isArray(lista)) throw new Error("Los hashtags deben ser una lista.");
  const vistos = new Set<string>(), salida: string[] = [];
  for (const crudo of lista) {
    const tag = normalizarTag(crudo);
    if (!tag) continue;
    const cuerpo = tag.slice(1);
    if (!CUERPO.test(cuerpo)) throw new Error(`«${tag}» no es válido: solo letras, números y guion bajo, de 2 a 30 caracteres, sin espacios ni signos.`);
    if (/^\p{N}+$/u.test(cuerpo)) throw new Error(`«${tag}» es solo números: YouTube lo ignora.`);
    const clave = cuerpo.toLocaleLowerCase("es");
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    salida.push(tag);
  }
  if (salida.length > max) throw new Error(`Máximo ${max} hashtags: si pasas de ${max}, YouTube ignora todos.`);
  return salida;
}

const SOLO_TAGS = /^(?:#[\p{L}\p{N}_]+)(?:[ \t]+#[\p{L}\p{N}_]+)*$/u;

/** Quita el bloque final de hashtags (último párrafo hecho solo de hashtags) y deja el texto limpio. */
export function sinBloqueHashtags(texto: string): string {
  const t = texto.replace(/\s+$/, "");
  const i = t.lastIndexOf("\n");
  const ultima = (i < 0 ? t : t.slice(i + 1)).trim();
  if (ultima && SOLO_TAGS.test(ultima)) return t.slice(0, Math.max(i, 0)).replace(/\s+$/, "");
  return t;
}

/** Pone los hashtags como último párrafo de la descripción. Idempotente: reemplaza el bloque anterior en vez de sumar otro. */
export function aplicarHashtags(texto: string, tags: string[]): string {
  const base = sinBloqueHashtags(texto);
  if (!tags.length) return base;
  return `${base}${base ? "\n\n" : ""}${tags.join(" ")}`;
}

/** Título con a lo sumo 1 hashtag al final (nunca pasa de 100 caracteres: si no cabe, queda sin él). */
export function aplicarEnTitulo(titulo: string, tags: string[]): string {
  const base = titulo.replace(/(?:\s+#[\p{L}\p{N}_]+)+\s*$/u, "").trim();
  const tag = tags[0];
  if (!tag) return base;
  const con = `${base} ${tag}`;
  return con.length <= MAX_TITULO ? con : base;
}

/** Hashtags de un Short: #Shorts siempre y, a lo sumo, 2 de los elegidos. */
export const hashtagsDeShort = (elegidos: string[]) => ["#Shorts", ...elegidos.filter((t) => t.toLocaleLowerCase("es") !== "#shorts").slice(0, 2)];

