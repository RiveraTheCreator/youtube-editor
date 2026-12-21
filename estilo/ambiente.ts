import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

/** Lee y escribe el .env de la raíz del proyecto (nunca se devuelve su contenido al navegador). */
export const RAIZ = resolve(__dirname, "..");
const ARCHIVO = process.env.VA_ENV ?? resolve(RAIZ, ".env");

export function leerEnv(): Record<string, string> {
  const salida: Record<string, string> = {};
  if (!existsSync(ARCHIVO)) return salida;
  for (const l of readFileSync(ARCHIVO, "utf8").split("\n")) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(l);
    if (m) salida[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return salida;
}

export function guardarEnv(cambios: Record<string, string | null>) {
  const lineas = existsSync(ARCHIVO) ? readFileSync(ARCHIVO, "utf8").split("\n") : [];
  const hechos = new Set<string>();
  const nuevas = lineas.flatMap((l) => {
    const m = /^\s*([A-Z0-9_]+)\s*=/.exec(l);
    if (!m || !(m[1] in cambios)) return [l];
    hechos.add(m[1]);
    return cambios[m[1]] === null ? [] : [`${m[1]}=${cambios[m[1]]}`];
  });
  for (const [k, v] of Object.entries(cambios)) if (!hechos.has(k) && v !== null) nuevas.push(`${k}=${v}`);
  writeFileSync(ARCHIVO, nuevas.join("\n").replace(/\n*$/, "\n"), { mode: 0o600 });
}
