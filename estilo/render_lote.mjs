// Renderiza varios gráficos con un solo bundle: node render_lote.mjs lote.json carpeta_salida [navegador]
// lote.json: [{ id, salida, duracion, alfa, props: { marca, datos } }]
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { readFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const aqui = dirname(fileURLToPath(import.meta.url));
const [, , archivoLote, carpeta, navegador] = process.argv;
const lote = JSON.parse(readFileSync(archivoLote, "utf8"));
mkdirSync(carpeta, { recursive: true });

const sitio = await bundle({ entryPoint: join(aqui, "src/remotion/index.ts") });
const opciones = navegador ? { browserExecutable: navegador } : {};
const concurrencia = Number(process.env.VA_CONCURRENCIA) || undefined;

for (const g of lote) {
  const inputProps = { ...g.props, real: true, duracion: g.duracion };
  const composicion = await selectComposition({ serveUrl: sitio, id: g.id, inputProps, ...opciones });
  const alfa = g.alfa
    ? { codec: "prores", proResProfile: "4444", imageFormat: "png", pixelFormat: "yuva444p10le" }
    : { codec: "h264", crf: 16, pixelFormat: "yuv420p" };
  await renderMedia({
    composition: composicion, serveUrl: sitio, inputProps, outputLocation: resolve(carpeta, g.salida),
    concurrency: concurrencia, logLevel: "warn", ...alfa, ...opciones,
  });
  console.log("ok", g.salida);
}
