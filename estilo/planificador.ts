import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import * as pub from "./publicacion";
import { leerEnv } from "./ambiente";

/**
 * Planificador local de la rotación A/B: cada minuto ejecuta lo aprobado y vencido de cada proyecto y, cada 6 h, lee Analytics.
 *   npm run planificador               (queda corriendo)
 *   npm run planificador -- --simulacro  (imprime lo que haría, sin llamar a YouTube)
 *   npm run planificador -- --una-vez
 * Si la máquina estuvo apagada, las rotaciones con más de 6 h de retraso no se ejecutan solas: quedan «atrasado» en el portal.
 */
const TRABAJO = process.env.VA_TRABAJO ?? resolve(__dirname, "../trabajo");
const args = new Set(process.argv.slice(2));
const log = (m: string) => console.log(`[${new Date().toLocaleString("es")}] ${m}`);
let ultimoAnalytics = 0;

const proyectos = () => (existsSync(TRABAJO) ? readdirSync(TRABAJO) : []).filter((s) => existsSync(resolve(TRABAJO, s, "publicacion/plan.json")));

async function pasada() {
  if (!args.has("--simulacro") && !leerEnv().YOUTUBE_REFRESH_TOKEN) return log("YouTube no está conectado (Ajustes → YouTube); no hay nada que hacer.");
  for (const slug of proyectos()) {
    const dir = resolve(TRABAJO, slug);
    try {
      const r = await pub.ejecutarVencidos(dir, new Date(), { simulacro: args.has("--simulacro") });
      for (const x of r) if (x.resultado !== "sin-aprobar") log(`${slug} · ${x.id}: ${x.resultado}${x.detalle ? ` (${x.detalle})` : ""}`);
      if (!args.has("--simulacro") && Date.now() - ultimoAnalytics > 6 * 3600000 && pub.leerEstado(dir).videoId) {
        const res: any = await pub.recogerResultados(dir, new Date());
        log(`${slug} · resultados: ${res.ventanas.length} ventana(s) con datos${res.nota ? ` — ${res.nota}` : ""}`);
      }
    } catch (e) { log(`${slug}: ${(e as Error).message}`); }
  }
  if (Date.now() - ultimoAnalytics > 6 * 3600000) ultimoAnalytics = Date.now();
}

async function main() {
  log(`Planificador de publicación ${args.has("--simulacro") ? "(simulacro) " : ""}— proyectos con plan: ${proyectos().join(", ") || "ninguno"}`);
  do { await pasada(); if (args.has("--una-vez") || args.has("--simulacro")) break; await new Promise((ok) => setTimeout(ok, 60000)); } while (true);
}
void main();
