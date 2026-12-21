import { execFileSync } from "node:child_process";
import { createReadStream, existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import * as miniaturas from "./miniaturas";
import * as publicacion from "./publicacion";
import { derivarTodos } from "./operacion";

const TRABAJO = process.env.VA_TRABAJO ?? resolve(__dirname, "../trabajo");
const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const MEDIA = /^(poster\.jpg|original\.mp4|final\.mp4|final_graficos\.mp4|clips\/[a-z0-9-]+\.mp4|graficos\/[\w.-]+\.mp4|miniaturas\/(bocetos|finales|refs)\/[\w-]+\.(png|jpg|webp))$/;
// Igual que ejecucion/trabajo.py: (etapa, archivo que la da por hecha, quién la hace)
const PASOS: [string, string, string][] = [
  ["ingesta", "meta.json", "script"], ["transcripcion", "transcripcion.json", "script"],
  ["silencios", "silencios.json", "script"], ["descartes", "descartes.json", "juicio"],
  ["cortes", "cortes.json", "script"], ["render", "final.mp4", "script"],
  ["graficos", "final_graficos.mp4", "script"], ["paquete", "paquete.md", "juicio"],
  ["momentos de clips", "clips.json", "juicio"], ["clips", "clips", "script"],
];

const json = (ruta: string) => { try { return JSON.parse(readFileSync(ruta, "utf8")); } catch { return null; } };
const info = (ruta: string) => { try { const s = statSync(ruta); return { size: s.size, mtime: s.mtimeMs }; } catch { return null; } };

function paquete(slug: string) {
  const d = resolve(TRABAJO, slug);
  const archivos: Record<string, { size: number; mtime: number } | null> = {};
  for (const f of ["original.mp4", "final.mp4", "final_graficos.mp4"]) archivos[f] = info(resolve(d, f));
  for (const sub of ["clips", "graficos"]) {
    if (existsSync(resolve(d, sub))) for (const f of readdirSync(resolve(d, sub))) archivos[`${sub}/${f}`] = info(resolve(d, sub, f));
  }
  const estado = json(resolve(d, "estado.json")) ?? {};
  const transcripcion = (json(resolve(d, "transcripcion.json")) ?? []).map((s: any) => ({ inicio: s.inicio, fin: s.fin, texto: s.texto }));
  return {
    slug, meta: json(resolve(d, "meta.json")), estado,
    pasos: PASOS.map(([paso, archivo, quien]) => ({ paso, quien, // final_graficos.mp4 existe a medias mientras ffmpeg escribe: solo cuenta cuando la etapa se registró
      hecho: paso === "graficos" ? Boolean(estado.graficos) : existsSync(resolve(d, archivo)), ...(estado[paso] ?? {}) })),
    descartes: json(resolve(d, "descartes.json")), cortes: json(resolve(d, "cortes.json")),
    silencios: json(resolve(d, "silencios.json")), graficos: json(resolve(d, "graficos.json")),
    clips: json(resolve(d, "clips.json")), transcripcion, archivos,
    miniaturas: miniaturas.estado(d), publicacion: publicacion.resumen(d),
    shorts: Object.fromEntries((existsSync(resolve(d, "shorts")) ? readdirSync(resolve(d, "shorts")) : []).filter((f) => f.endsWith(".json")).map((f) => [f.slice(0, -5), json(resolve(d, "shorts", f))])),
    titulos: json(resolve(d, "titulos.json")), pedido: json(resolve(d, "pedido_titulos.json")),
    proyecto: json(resolve(d, "proyecto.json")), clipsEstado: json(resolve(d, "clips_estado.json")), drive: json(resolve(d, "drive.json")),
    paquete: existsSync(resolve(d, "paquete.md")) ? readFileSync(resolve(d, "paquete.md"), "utf8") : null,
  };
}

let ffmpegBin: string | null = null;
/** Un fotograma de portada (ligero: un solo cuadro con ffmpeg). */
function hacerPoster(d: string) {
  try {
    ffmpegBin ??= execFileSync(resolve(__dirname, "../.venv/bin/python"), ["-c", "from ejecucion import media;print(media.ffmpeg_bin())"], { cwd: resolve(__dirname, ".."), encoding: "utf8" }).trim();
    const fuente = ["final_graficos.mp4", "final.mp4", "original.mp4"].map((f) => resolve(d, f)).find((f) => existsSync(f));
    if (fuente) execFileSync(ffmpegBin, ["-v", "error", "-y", "-ss", "20", "-i", fuente, "-frames:v", "1", "-vf", "scale=640:-2", "-q:v", "4", resolve(d, "poster.jpg")], { timeout: 20000 });
  } catch { /* sin portada: la interfaz muestra un marcador */ }
}

const vivo = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };

/** Procesos `python -m ejecucion <etapa> <slug>` en marcha: {slug: {etapa, segundos}} (para corridas sin progreso.json). */
function procesos(): Record<string, { etapa: string; segundos: number }> {
  const salida: Record<string, { etapa: string; segundos: number }> = {};
  try {
    for (const l of execFileSync("ps", ["-eo", "etimes=,args="], { encoding: "utf8" }).split("\n")) {
      const m = /^\s*(\d+)\s+.*-m ejecucion (\w+) ([a-z0-9-]+)/.exec(l);
      if (m && SLUG.test(m[3])) salida[m[3]] = { etapa: m[2], segundos: Number(m[1]) };
    }
  } catch { /* sin ps: solo se usa progreso.json */ }
  return salida;
}

/** Lo que se está procesando (o terminó hace poco) en cada video. */
function progresos() {
  const enMarcha = procesos();
  const ahora = Date.now() / 1000;
  const lista: any[] = [];
  if (!existsSync(TRABAJO)) return lista;
  for (const slug of readdirSync(TRABAJO).filter((x) => SLUG.test(x))) {
    const d = resolve(TRABAJO, slug);
    let p = json(resolve(d, "progreso.json"));
    const proc = enMarcha[slug];
    if (p?.estado === "corriendo" && !vivo(p.pid)) p = { ...p, estado: "interrumpido", fase: "Se interrumpió" };
    if (proc && (!p || p.estado !== "corriendo")) {
      // corrida sin progreso.json (versión anterior del pipeline): se infiere lo que se pueda
      p = { etapa: proc.etapa, estado: "corriendo", fase: "En proceso", fraccion: null, inicio: ahora - proc.segundos, estimado: null, aproximado: true };
      const a = info(resolve(d, "final_graficos.mp4")), b = info(resolve(d, "final.mp4"));
      if (proc.etapa === "graficos" && a && b) { p.fase = "Componiendo el video con los gráficos"; p.fraccion = Math.min(0.97, a.size / b.size); }
    }
    if (!p) continue;
    const reciente = p.estado === "corriendo" || ahora - (p.fin ?? p.actualizado ?? 0) < (p.estado === "listo" ? 90 : 900);
    if (reciente) lista.push({ slug, ...p });
  }
  return lista.sort((x, y) => (y.inicio ?? 0) - (x.inicio ?? 0));
}

/** Panel de solo lectura sobre trabajo/: datos de cada video y los videos ya procesados (con soporte de Range). */
export function panel(): Plugin {
  return {
    name: "panel-trabajo",
    configureServer(servidor) {
      servidor.middlewares.use("/api/operacion", (_req, res) => {
        res.setHeader("content-type", "application/json");
        res.setHeader("cache-control", "no-store");
        res.end(JSON.stringify(derivarTodos(TRABAJO)));
      });
      servidor.middlewares.use("/api/progreso", (_req, res) => {
        res.setHeader("content-type", "application/json");
        res.setHeader("cache-control", "no-store");
        res.end(JSON.stringify(progresos()));
      });
      servidor.middlewares.use("/api/trabajos", (req, res) => {
        const url = new URL(req.url ?? "/", "http://x");
        const slug = url.pathname.replace(/^\//, "");
        res.setHeader("content-type", "application/json");
        res.setHeader("cache-control", "no-store");
        if (!slug) {
          const lista = existsSync(TRABAJO) ? readdirSync(TRABAJO).filter((s) => SLUG.test(s) && existsSync(resolve(TRABAJO, s, "meta.json"))) : [];
          res.end(JSON.stringify(lista.sort().reverse()));
        } else if (SLUG.test(slug) && existsSync(resolve(TRABAJO, slug, "meta.json"))) {
          res.end(JSON.stringify(paquete(slug)));
        } else { res.statusCode = 404; res.end("null"); }
      });
      servidor.middlewares.use("/musica", (req, res) => {
        const f = decodeURIComponent((req.url ?? "").split("?")[0]).replace(/^\//, "");
        const ruta = resolve(__dirname, "../musica", f);
        if (!/^[\w-]+\.(mp3|json)$/.test(f) || !existsSync(ruta)) { res.statusCode = 404; res.end(); return; }
        res.setHeader("content-type", f.endsWith(".json") ? "application/json" : "audio/mpeg"); res.setHeader("cache-control", "no-store"); res.setHeader("content-length", statSync(ruta).size);
        createReadStream(ruta).pipe(res);
      });
      servidor.middlewares.use("/media", (req, res) => {
        const [, slug, ...resto] = decodeURIComponent((req.url ?? "").split("?")[0]).split("/");
        const sub = resto.join("/");
        const ruta = resolve(TRABAJO, slug ?? "", sub);
        if (sub === "poster.jpg" && SLUG.test(slug ?? "") && !existsSync(ruta)) hacerPoster(resolve(TRABAJO, slug));
        if (!SLUG.test(slug ?? "") || !MEDIA.test(sub) || !existsSync(ruta)) { res.statusCode = 404; res.end(); return; }
        const { size } = statSync(ruta);
        const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? "");
        const ini = m && m[1] ? Number(m[1]) : 0;
        const fin = m && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
        res.setHeader("accept-ranges", "bytes");
        res.setHeader("content-type", /\.jpg$/.test(sub) ? "image/jpeg" : /\.png$/.test(sub) ? "image/png" : /\.webp$/.test(sub) ? "image/webp" : "video/mp4");
        if (m) { res.statusCode = 206; res.setHeader("content-range", `bytes ${ini}-${fin}/${size}`); }
        res.setHeader("content-length", fin - ini + 1);
        createReadStream(ruta, { start: ini, end: fin }).pipe(res);
      });
    },
  };
}
