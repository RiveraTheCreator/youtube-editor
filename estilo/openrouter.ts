import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { RAIZ } from "./ambiente";

const BASE = () => process.env.OPENROUTER_BASE ?? "https://openrouter.ai/api/v1";

export type Modelo = { id: string; nombre: string; creado: number };
export const DISPARADORES = {
  curiosity: "Curiosity: intriga y novedad; un loop abierto que obliga a saber.",
  longing: "Longing: acerca a la meta o al deseo de quien mira.",
  insecurity: "Insecurity: saca de un dolor, duda o error que cuesta.",
  connection: "Connection: «yo lo viví»; historia personal y verdad cruda.",
  knowledge: "Knowledge: experiencia, método probado, cifras y autoridad.",
} as const;
export type Disparador = keyof typeof DISPARADORES;

export type Titulo = { titulo: string; plantilla: number; disparadores: Disparador[]; por_que: string };

/** Modelos de OpenRouter; el predeterminado es el DeepSeek «flash» más reciente. */
export async function modelos(): Promise<{ lista: Modelo[]; predeterminado: string | null }> {
  const r = await fetch(`${BASE()}/models`);
  if (!r.ok) throw new Error(`OpenRouter respondió ${r.status} al listar modelos`);
  const d = (await r.json()) as { data: { id: string; name: string; created?: number }[] };
  const lista = d.data.map((m) => ({ id: m.id, nombre: m.name, creado: m.created ?? 0 })).sort((a, b) => b.creado - a.creado);
  const flash = lista.find((m) => /^deepseek\/.*flash/i.test(m.id) && !/:free$/.test(m.id)) ?? lista.find((m) => /^deepseek\//i.test(m.id));
  return { lista, predeterminado: flash?.id ?? null };
}

async function chat(key: string, modelo: string, mensajes: { role: string; content: string }[], extra: Record<string, unknown> = {}) {
  const r = await fetch(`${BASE()}/chat/completions`, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "x-title": "CabinaEdits" },
    body: JSON.stringify({ model: modelo, messages: mensajes, ...extra }),
  });
  const texto = await r.text();
  if (!r.ok) {
    let msg = texto.slice(0, 300);
    try { msg = JSON.parse(texto).error?.message ?? msg; } catch { /* texto plano */ }
    throw new Error(`OpenRouter ${r.status}: ${msg}`);
  }
  const d = JSON.parse(texto);
  const c = d.choices?.[0]?.message?.content;
  if (typeof c !== "string" || !c.trim()) throw new Error("OpenRouter no devolvió contenido");
  return c as string;
}

export async function verificar(key: string, modelo: string) {
  await chat(key, modelo, [{ role: "user", content: "Responde solo: ok" }], { max_tokens: 300 });
}

const marco = (archivo: string) => {
  const ruta = resolve(RAIZ, "directivas/marcos", archivo);
  return existsSync(ruta) ? readFileSync(ruta, "utf8") : "";
};

/** Contrato de titulos.json (espejo de ejecucion/contratos.py). Lanza si no cumple. */
export function validarTitulos(lista: unknown): Titulo[] {
  if (!Array.isArray(lista) || !lista.length) throw new Error("La respuesta no trae títulos");
  return lista.map((t: any, i) => {
    const d = Array.isArray(t?.disparadores) ? t.disparadores.map((x: string) => String(x).toLowerCase()) : [];
    if (typeof t?.titulo !== "string" || t.titulo.trim().length < 8 || t.titulo.length > 110) throw new Error(`Título ${i + 1}: texto inválido`);
    if (!Number.isInteger(t.plantilla) || t.plantilla < 1 || t.plantilla > 300) throw new Error(`Título ${i + 1}: plantilla fuera de 1–300`);
    if (d.length < 2 || d.some((x: string) => !(x in DISPARADORES))) throw new Error(`Título ${i + 1}: necesita al menos 2 disparadores válidos`);
    return { titulo: t.titulo.trim(), plantilla: t.plantilla, disparadores: d, por_que: String(t.por_que ?? "").trim() };
  });
}

export async function generarTitulos(o: { key: string; modelo: string; transcripcion: string; disparadores: Disparador[]; previos: string[]; cantidad?: number }) {
  const n = o.cantidad ?? 3;
  const sistema = [
    "Eres editor de títulos de YouTube en español para un canal de automatización con IA. Sigues al pie de la letra este marco.",
    "== MARCO C.L.I.C.K. ==", marco("click.md"), "== PLANTILLAS (cita el número) ==", marco("titulos_300.md"), "== HOOK 5P (contexto) ==", marco("hook_5p.md"),
    `Reglas: cada título usa al menos 2 disparadores; parte de UNA plantilla numerada rellenando sus paréntesis con datos reales del video y adaptada a un español natural; no reveles la solución (curiosity gap); máximo 90 caracteres; no inventes cifras que no estén en la transcripción.`,
    `Responde SOLO con JSON: {"titulos":[{"titulo":"...","plantilla":<número 1-300>,"disparadores":["curiosity"|"longing"|"insecurity"|"connection"|"knowledge",...],"por_que":"una línea"}]}`,
  ].join("\n\n");
  const usuario = [
    `Genera ${n} títulos nuevos para este video.`,
    o.disparadores.length ? `Disparadores a priorizar: ${o.disparadores.map((d) => DISPARADORES[d]).join(" | ")}` : "Elige tú los disparadores que mejor encajen (mínimo 2 por título).",
    o.previos.length ? `No repitas ni se parezcan a: ${o.previos.join(" | ")}` : "",
    "TRANSCRIPCIÓN:", o.transcripcion.slice(0, 120_000),
  ].filter(Boolean).join("\n\n");
  const salida = await chat(o.key, o.modelo, [{ role: "system", content: sistema }, { role: "user", content: usuario }],
    { response_format: { type: "json_object" }, temperature: 0.8, max_tokens: 1500 });
  const m = /\{[\s\S]*\}/.exec(salida);
  if (!m) throw new Error("La respuesta no es JSON");
  return validarTitulos(JSON.parse(m[0]).titulos);
}

// ───────────── Miniaturas ─────────────
export type Concepto = { id: string; nombre: string; idea: string; por_que: string; composicion: string; texto: string; disparadores: Disparador[]; prompt_imagen: string; refs_sugeridas: string[] };

/** Contrato de conceptos.json (espejo de validar_miniaturas en ejecucion/contratos.py). */
export function validarConceptos(lista: unknown, refsValidas: string[] = []): Concepto[] {
  if (!Array.isArray(lista) || lista.length < 3 || lista.length > 6) throw new Error("Se esperan entre 3 y 6 conceptos");
  const ids = new Set<string>();
  return lista.map((c: any, i) => {
    const t = (k: string) => { if (typeof c?.[k] !== "string" || !c[k].trim()) throw new Error(`Concepto ${i + 1}: falta '${k}'`); return c[k].trim(); };
    const id = t("id").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
    if (!id || ids.has(id)) throw new Error(`Concepto ${i + 1}: id inválido o repetido`);
    ids.add(id);
    const texto = typeof c.texto === "string" ? c.texto.trim() : "";
    if (texto.split(/\s+/).filter(Boolean).length > 6) throw new Error(`Concepto ${i + 1}: el texto va en 6 palabras o menos`);
    const d = Array.isArray(c.disparadores) ? c.disparadores.map((x: string) => String(x).toLowerCase()) : [];
    if (new Set(d).size < 2 || d.some((x: string) => !(x in DISPARADORES))) throw new Error(`Concepto ${i + 1}: necesita al menos 2 disparadores válidos`);
    const refs = (Array.isArray(c.refs_sugeridas) ? c.refs_sugeridas : []).map(String).filter((r: string) => refsValidas.includes(r));
    return { id, nombre: t("nombre"), idea: t("idea"), por_que: t("por_que"), composicion: t("composicion"), texto, disparadores: d, prompt_imagen: t("prompt_imagen"), refs_sugeridas: refs };
  });
}

export async function generarConceptos(o: { key: string; modelo: string; brief: Record<string, unknown>; investigacion: unknown; refs: { id: string; etiqueta: string }[] }) {
  const sistema = [
    "Eres estratega, investigador, director creativo y diseñador de miniaturas de YouTube para un canal en español. Todo lo que escribes va en español, salvo los prompts de imagen, que van en inglés.",
    "== CHECKLIST ==", marco("miniaturas.md"), "== MARCO C.L.I.C.K. ==", marco("click.md"), "== FLUJO DE TRABAJO ==", marco("miniaturas_flujo.md"),
    "Reglas: propón EXACTAMENTE 3 conceptos realmente distintos entre sí (composición, emoción y elemento dominante); texto de miniatura de 6 palabras o menos que NO repita el título; máximo 3 elementos que destaquen; cara con ojos visibles a un tercio de la imagen cuando haya una referencia de cara; fiel al payoff real del video; apóyate en los patrones de la investigación y diferénciate de ellos. No generes nada todavía.",
    `Responde SOLO con JSON: {"conceptos":[{"id":"slug-corto","nombre":"...","idea":"...","por_que":"...","composicion":"...","texto":"...","disparadores":["curiosity"|"longing"|"insecurity"|"connection"|"knowledge",...],"prompt_imagen":"prompt en inglés para un modelo de imagen 16:9, sin texto dentro salvo el indicado","refs_sugeridas":["id de referencia", ...]}]}`,
  ].join("\n\n");
  const usuario = [
    "BRIEF:", JSON.stringify(o.brief, null, 1),
    "INVESTIGACIÓN (videos reales y patrones):", JSON.stringify(o.investigacion, null, 1),
    "REFERENCIAS DISPONIBLES (solo etiquetas; no ves las fotos):", o.refs.length ? o.refs.map((r) => `${r.id}: ${r.etiqueta}`).join("\n") : "(ninguna aún)",
  ].join("\n\n");
  // Un modelo con razonamiento gasta tokens pensando y puede cortar el JSON: margen amplio y un reintento.
  let ultimo = "";
  for (let intento = 0; intento < 2; intento++) {
    const salida = await chat(o.key, o.modelo, [{ role: "system", content: sistema }, { role: "user", content: usuario + (intento ? "\n\nIMPORTANTE: tu respuesta anterior no era JSON válido. Sé más breve en cada campo y devuelve SOLO el JSON completo." : "") }],
      { response_format: { type: "json_object" }, temperature: intento ? 0.5 : 0.9, max_tokens: 12000 });
    const m = /\{[\s\S]*\}/.exec(salida);
    try { if (m) return validarConceptos(JSON.parse(m[0]).conceptos, o.refs.map((r) => r.id)); ultimo = "La respuesta no es JSON"; }
    catch (e) { ultimo = (e as Error).message; if (!(e instanceof SyntaxError)) throw e; }
  }
  throw new Error(`El modelo no devolvió JSON válido tras 2 intentos (${ultimo}). Prueba con otro modelo en Ajustes.`);
}

/** Genera una imagen 16:9. Devuelve el PNG/JPEG y el costo real en USD que reporta OpenRouter. */
export async function imagen(o: { key: string; modelo: string; prompt: string; refs?: string[]; aspecto?: string }) {
  const contenido: unknown[] = [{ type: "text", text: o.prompt }, ...(o.refs ?? []).map((u) => ({ type: "image_url", image_url: { url: u } }))];
  const intento = async (modalidades: string[]) => {
    const r = await fetch(`${BASE()}/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${o.key}`, "content-type": "application/json", "x-title": "CabinaEdits" },
      body: JSON.stringify({ model: o.modelo, messages: [{ role: "user", content: contenido }], modalities: modalidades, image_config: { aspect_ratio: o.aspecto ?? "16:9" }, usage: { include: true } }),
    });
    const texto = await r.text();
    return { ok: r.ok, estado: r.status, texto };
  };
  let r = await intento(["image", "text"]);
  if (!r.ok && /output modalities/i.test(r.texto)) r = await intento(["image"]); // p. ej. Seedream solo emite imagen
  if (!r.ok) {
    let msg = r.texto.slice(0, 300);
    try { msg = JSON.parse(r.texto).error?.message ?? msg; } catch { /* texto plano */ }
    throw new Error(`OpenRouter ${r.estado}: ${msg}`);
  }
  const d = JSON.parse(r.texto);
  const url: string | undefined = d.choices?.[0]?.message?.images?.[0]?.image_url?.url;
  const m = /^data:image\/(png|jpeg|webp);base64,(.+)$/.exec(url ?? "");
  if (!m) throw new Error("OpenRouter no devolvió una imagen");
  const costo = Number(d.usage?.cost);
  return { datos: Buffer.from(m[2], "base64"), ext: m[1] === "jpeg" ? "jpg" : m[1], costo: Number.isFinite(costo) ? costo : 0 };
}

export async function sugerirBrief(o: { key: string; modelo: string; titulo: string; transcripcion: string }) {
  const salida = await chat(o.key, o.modelo, [
    { role: "system", content: `Resumes un video de YouTube para briefear a un diseñador de miniaturas. Español. Responde SOLO JSON: {"premisa":"de qué trata, 1–2 frases","payoff":"lo que el espectador realmente obtiene/aprende, concreto y fiel al video, con cifras solo si están en la transcripción","audiencia":"quién lo ve","contexto_canal":"qué tipo de canal es, 1 frase"}` },
    { role: "user", content: `Título elegido: ${o.titulo}\n\nTRANSCRIPCIÓN:\n${o.transcripcion.slice(0, 120_000)}` },
  ], { response_format: { type: "json_object" }, temperature: 0.4, max_tokens: 800 });
  const m = /\{[\s\S]*\}/.exec(salida);
  if (!m) throw new Error("La respuesta no es JSON");
  const j = JSON.parse(m[0]);
  const t = (k: string) => String(j[k] ?? "").trim();
  if (t("premisa").length < 3 || t("payoff").length < 3) throw new Error("El resumen vino incompleto");
  return { titulo: o.titulo, premisa: t("premisa"), payoff: t("payoff"), audiencia: t("audiencia"), contexto_canal: t("contexto_canal") };
}

/** Propone hashtags en español a partir del brief de miniaturas (premisa, payoff, audiencia, canal). Devuelve crudo; `hashtags.ts` filtra. */
export async function sugerirHashtags(o: { key: string; modelo: string; brief: Record<string, unknown>; titulo: string; descripcion: string }) {
  const b = (k: string) => String(o.brief[k] ?? "").trim().slice(0, 600);
  const salida = await chat(o.key, o.modelo, [
    { role: "system", content: `Eres editor de un canal de YouTube en español. Propones hashtags para un video. Reglas: 10 a 12 hashtags ordenados de más a menos relevantes (YouTube muestra los 3 primeros sobre el título, así que esos 3 deben ser los más específicos del tema del video); mezcla 4–5 de tema concreto, 3–4 de audiencia o formato y 2–3 amplios del nicho; en español salvo términos que la gente busca en inglés; cada uno de 2 a 30 letras o números, sin espacios ni signos (usa mayúscula en cada palabra, p. ej. #AutomatizacionConIA); NADA genérico de relleno (#viral, #fyp, #youtube, #parati, #trending); nada que el video no cubra. Responde SOLO JSON: {"hashtags":[{"tag":"#Ejemplo","motivo":"por qué sirve, 1 frase"}]}` },
    { role: "user", content: `Título: ${o.titulo}\nDe qué trata: ${b("premisa")}\nLo que el espectador obtiene: ${b("payoff")}\nAudiencia: ${b("audiencia")}\nCanal: ${b("contexto_canal")}\n\nDescripción actual:\n${o.descripcion.slice(0, 2000)}` },
  ], { response_format: { type: "json_object" }, temperature: 0.5, max_tokens: 900 });
  const m = /\{[\s\S]*\}/.exec(salida);
  if (!m) throw new Error("La respuesta no es JSON");
  const lista = JSON.parse(m[0]).hashtags;
  if (!Array.isArray(lista)) throw new Error("La respuesta no trae hashtags");
  return lista.map((x: any) => ({ tag: typeof x === "string" ? x : x?.tag, motivo: typeof x === "string" ? "" : x?.motivo }));
}
