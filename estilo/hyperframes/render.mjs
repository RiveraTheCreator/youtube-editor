// Uso (solo en Modal): node render.mjs lote.json salida/
// lote.json = { marca: {fondo, tarjeta, texto, suave, acento, titulo, cuerpo}, tarjetas: [{archivo, slots, segundos, alfa, salida, ancho?, alto?}] }
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "node-html-parser";

const AQUI = dirname(fileURLToPath(import.meta.url));
const [, , lotePath, salida] = process.argv;
const lote = JSON.parse(readFileSync(lotePath, "utf8"));
mkdirSync(salida, { recursive: true });

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ");
const m = lote.marca;
const tokens = readFileSync(join(AQUI, "tokens.kallaway.css"), "utf8") + `
/* === marca CabinaEdits (sobrescribe la paleta y la tipografía de la tarjeta) === */
@font-face { font-family: "Newsreader"; font-weight: 600; src: url("Newsreader-600.ttf"); }
@font-face { font-family: "Newsreader"; font-weight: 800; src: url("Newsreader-800.ttf"); }
@font-face { font-family: "Manrope"; font-weight: 600; src: url("Manrope-600.ttf"); }
@font-face { font-family: "Manrope"; font-weight: 800; src: url("Manrope-800.ttf"); }
:root {
  --canvas: ${m.fondo}; --canvas-deep: ${m.fondo}; --bg: ${m.fondo};
  --text: ${m.texto}; --fg: ${m.texto}; --paper: ${m.texto};
  --text-dim: ${m.suave}; --muted: ${m.suave}; --text-faint: ${m.suave};
  --accent: ${m.acento}; --accent-rgb: ${rgb(m.acento)};
  --font-display: "${m.titulo.replace(/\+/g, " ")}", serif; --font-body: "${m.cuerpo.replace(/\+/g, " ")}", sans-serif;
}
`;

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const fallos = [];
for (const [i, t] of lote.tarjetas.entries()) {
  const dir = resolve(salida, `_p${i}`);
  mkdirSync(dir, { recursive: true });
  const raiz = parse(readFileSync(join(AQUI, "tarjetas", t.archivo), "utf8"));
  for (const [slot, texto] of Object.entries(t.slots ?? {})) {
    const el = raiz.querySelector(`[data-slot="${slot}"]`);
    if (el) el.set_content(esc(texto));
  }
  let html = raiz.toString()
    .replace(/href="[^"]*tokens\.css"/, 'href="tokens.css"')
    .replace(/src="https:\/\/cdn\.jsdelivr\.net[^"]*gsap[^"]*"/, 'src="gsap.min.js"');
  writeFileSync(join(dir, "index.html"), html);
  writeFileSync(join(dir, "tokens.css"), tokens);
  copyFileSync(join(AQUI, "node_modules/gsap/dist/gsap.min.js"), join(dir, "gsap.min.js"));
  for (const f of ["Newsreader-600.ttf", "Newsreader-800.ttf", "Manrope-600.ttf", "Manrope-800.ttf"]) copyFileSync(join(AQUI, "fuentes", f), join(dir, f));
  writeFileSync(join(dir, "hyperframes.json"), JSON.stringify({ name: `t${i}` }));
  const bruto = join(salida, `_p${i}.${t.alfa ? "webm" : "mp4"}`);
  try {
    execFileSync("npx", ["hyperframes", "render", dir, "--output", bruto, "--quality", "standard", "--format", t.alfa ? "webm" : "mp4"],
      { cwd: AQUI, stdio: "inherit", env: { ...process.env, PRODUCER_HEADLESS_SHELL_PATH: process.env.CHROME_PATH ?? "" } });
    // Recorta a la duración pedida; con alfa, a ProRes 4444 para que ffmpeg lo superponga sin pérdidas.
    const args = t.alfa
      ? ["-y", "-c:v", "libvpx-vp9", "-i", bruto, "-t", String(t.segundos), "-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le", join(salida, t.salida)]
      : ["-y", "-i", bruto, "-t", String(t.segundos), "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p", join(salida, t.salida)];
    execFileSync("ffmpeg", args, { stdio: "inherit" });
  } catch (e) { fallos.push({ archivo: t.archivo, error: String(e.message).slice(0, 400) }); }
}
writeFileSync(join(salida, "resultado.json"), JSON.stringify({ fallos }));
if (fallos.length === lote.tarjetas.length) process.exit(1);
