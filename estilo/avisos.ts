import { appendFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";

/** Avisos del panel «En vivo» escritos desde TypeScript (publicación). Mismo formato que `python -m ejecucion bitacora`. */
export type Nivel = "info" | "ok" | "alerta" | "error";
const LIMPIAR = /(ya29\.[\w.-]+|1\/\/[\w.-]+|Bearer\s+\S+)/g;

/** Nunca lanza: un aviso que no se pudo escribir no debe tumbar una subida. */
export function avisar(dir: string, nivel: Nivel, fase: string, texto: string, esperaUsuario = false, ahora = new Date()) {
  try {
    const t = ahora.toISOString().replace(/\.\d{3}Z$/, "Z"), limpio = texto.replace(LIMPIAR, "[oculto]").replace(/\s+/g, " ").trim().slice(0, 300);
    if (!limpio) return;
    const aviso = { id: `${ahora.getTime()}-${randomBytes(2).toString("hex")}`, t, nivel, fase, texto: limpio, espera_usuario: esperaUsuario };
    appendFileSync(resolve(dir, "avisos.jsonl"), JSON.stringify(aviso) + "\n");
    let previo: any = {};
    try { previo = JSON.parse(readFileSync(resolve(dir, "operacion.json"), "utf8")); } catch { /* primera vez */ }
    const op = { actividad: limpio, fase, nivel, espera_usuario: esperaUsuario, desde: previo.fase === fase ? previo.desde ?? t : t, actualizado: t };
    const ruta = resolve(dir, "operacion.json");
    mkdirSync(dir, { recursive: true }); writeFileSync(`${ruta}.tmp`, JSON.stringify(op, null, 2) + "\n"); renameSync(`${ruta}.tmp`, ruta);
  } catch { /* sin aviso */ }
}
