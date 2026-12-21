import assert from "node:assert/strict";
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { after, before, test } from "node:test";
import * as ab from "../ab";
import * as miniaturas from "../miniaturas";
import * as openrouter from "../openrouter";

const RAIZ = resolve(process.cwd(), ".."); process.env.VA_RAIZ = RAIZ;
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(40, 1)]);
const dataUrl = (b: Buffer, t = "png") => `data:image/${t};base64,${b.toString("base64")}`;
let srv: ReturnType<typeof createServer>; const peticiones: any[] = []; let soloImagen = false;

before(async () => {
  srv = createServer((req, res) => {
    let t = ""; req.on("data", (c) => (t += c)); req.on("end", () => {
      const b = JSON.parse(t); peticiones.push(b);
      if (soloImagen && b.modalities.includes("text")) { res.statusCode = 404; return res.end(JSON.stringify({ error: { message: "No endpoints found that support the requested output modalities: image, text" } })); }
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ choices: [{ message: { images: [{ image_url: { url: dataUrl(PNG) } }] } }], usage: { cost: 0.037 } }));
    });
  });
  srv.keepAliveTimeout = 120000; // si no, el servidor cierra conexiones ociosas a los 5 s y el cliente reutiliza una ya cerrada («fetch failed») cuando la máquina va cargada
  await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", ok));
  process.env.OPENROUTER_BASE = `http://127.0.0.1:${(srv.address() as any).port}`;
});
after(() => srv.close());

const proyecto = () => { const d = mkdtempSync(resolve(tmpdir(), "mini-")); mkdirSync(resolve(d, "miniaturas"), { recursive: true }); return d; };
const concepto = { id: "lapida", texto: "70 LLAMADAS", composicion: "c", prompt_imagen: "p" };
const e = { key: "k", modeloFinal: "m-final", modeloBoceto: "m-boceto" };

test("imagen() devuelve bytes y costo; reintenta solo-imagen", async () => {
  soloImagen = true; peticiones.length = 0;
  const r = await openrouter.imagen({ key: "k", modelo: "x", prompt: "hola" });
  soloImagen = false;
  assert.equal(r.costo, 0.037); assert.equal(r.ext, "png"); assert.ok(r.datos.equals(PNG));
  assert.deepEqual(peticiones.map((p) => p.modalities), [["image", "text"], ["image"]]);
  assert.equal(peticiones[0].image_config.aspect_ratio, "16:9");
});

test("generar exige aprobación y no envía nada sin ella", async () => {
  const d = proyecto(); peticiones.length = 0;
  await assert.rejects(miniaturas.generar(d, e, { etapa: "final", concepto, refs: [], aprobado: false }), /aprobación/);
  assert.equal(peticiones.length, 0);
});

test("generar guarda la imagen, suma el gasto y usa el modelo de la etapa", async () => {
  const d = proyecto(); peticiones.length = 0;
  const r = await miniaturas.generar(d, e, { etapa: "boceto", concepto, refs: [], aprobado: true });
  assert.equal(peticiones[0].model, "m-boceto"); assert.equal(r.gasto.total, 0.037);
  assert.deepEqual(readdirSync(resolve(d, "miniaturas/bocetos")), ["lapida-1.png"]);
});

test("el tope de gasto bloquea antes de llamar a OpenRouter", async () => {
  const d = proyecto(); peticiones.length = 0;
  writeFileSync(resolve(d, "miniaturas/gasto.json"), JSON.stringify({ total: 0.98, items: [] }));
  await assert.rejects(miniaturas.generar(d, e, { etapa: "final", concepto, refs: [], aprobado: true }), /tope/);
  assert.equal(peticiones.length, 0);
});

test("las referencias viajan reducidas y solo si el pedido las incluye", async () => {
  const d = proyecto();
  const ff = execFileSync(resolve(RAIZ, ".venv/bin/python"), ["-c", "from ejecucion import media;print(media.ffmpeg_bin())"], { cwd: RAIZ, encoding: "utf8" }).trim();
  const real = execFileSync(ff, ["-v", "error", "-f", "lavfi", "-i", "color=c=red:s=3000x2000", "-frames:v", "1", "-f", "image2", "-c:v", "png", "-"], { maxBuffer: 1 << 26 });
  const ref = miniaturas.guardarRef(d, "mi cara", dataUrl(real));
  peticiones.length = 0;
  await miniaturas.generar(d, e, { etapa: "final", concepto, refs: [], aprobado: true });
  assert.equal(peticiones[0].messages[0].content.length, 1);
  await miniaturas.generar(d, e, { etapa: "final", concepto, refs: [ref.id], aprobado: true });
  assert.equal(peticiones[1].messages[0].content.length, 2);
  const enviada = peticiones[1].messages[0].content[1].image_url.url as string;
  assert.ok(enviada.startsWith("data:image/jpeg;base64,"));
  assert.ok(enviada.length < real.length * 1.4, "la foto enviada debe ir reducida");
});

test("guardarRef rechaza tipos, firmas falsas y tamaños excesivos", () => {
  const d = proyecto();
  assert.throws(() => miniaturas.guardarRef(d, "x", "data:image/svg+xml;base64,AAAA"), /PNG o JPG/);
  assert.throws(() => miniaturas.guardarRef(d, "x", dataUrl(Buffer.from("no soy png"))), /válida/);
  assert.throws(() => miniaturas.guardarRef(d, "x", dataUrl(Buffer.concat([PNG, Buffer.alloc(9 * 1024 * 1024)]))), /8 MB/);
});

test("validarConceptos aplica el contrato", () => {
  const c = (i: number) => ({ id: `c${i}`, nombre: "n", idea: "i", por_que: "p", composicion: "c", texto: "70 llamadas", disparadores: ["curiosity", "knowledge"], prompt_imagen: "x", refs_sugeridas: ["ref-9", "ref-1"] });
  const ok = openrouter.validarConceptos([c(1), c(2), c(3)], ["ref-1"]);
  assert.deepEqual(ok[0].refs_sugeridas, ["ref-1"]); // descarta referencias inexistentes
  assert.throws(() => openrouter.validarConceptos([c(1), c(2)]), /entre 3 y 6/);
  assert.throws(() => openrouter.validarConceptos([c(1), c(2), { ...c(3), texto: "a b c d e f g" }]), /6 palabras/);
  assert.throws(() => openrouter.validarConceptos([c(1), c(2), { ...c(3), disparadores: ["curiosity"] }]), /disparadores/);
});

test("corregir una imagen: la base va primero, las notas viajan por referencia y la base se valida", async () => {
  const d = proyecto();
  const ff = execFileSync(resolve(RAIZ, ".venv/bin/python"), ["-c", "from ejecucion import media;print(media.ffmpeg_bin())"], { cwd: RAIZ, encoding: "utf8" }).trim();
  const real = execFileSync(ff, ["-v", "error", "-f", "lavfi", "-i", "color=c=blue:s=640x360", "-frames:v", "1", "-f", "image2", "-c:v", "png", "-"], { maxBuffer: 1 << 26 });
  const ref = miniaturas.guardarRef(d, "captura marcada", dataUrl(real));
  mkdirSync(resolve(d, "miniaturas/bocetos"), { recursive: true });
  writeFileSync(resolve(d, "miniaturas/bocetos/lapida-1.png"), real);
  peticiones.length = 0;
  await miniaturas.generar(d, e, { etapa: "boceto", concepto, refs: [ref.id], base: "bocetos/lapida-1.png", instruccion: "mueve el texto arriba a la derecha", notas: { [ref.id]: "el círculo rojo marca dónde va la vela" }, aprobado: true });
  const c = peticiones[0].messages[0].content;
  assert.equal(c.length, 3); // texto + base + 1 referencia
  assert.match(c[0].text, /Image 1 is the current composition sketch/);
  assert.match(c[0].text, /Image 2 is a reference .*círculo rojo/);
  assert.match(c[0].text, /mueve el texto arriba a la derecha/);
  assert.deepEqual(readdirSync(resolve(d, "miniaturas/bocetos")).sort(), ["lapida-1.png", "lapida-2.png"]);
  await assert.rejects(miniaturas.generar(d, e, { etapa: "boceto", concepto, refs: [], base: "../../etc/passwd", aprobado: true }), /no existe/);
});

test("contextos separados: boceto no parte de una final, otro concepto se rechaza y la final desde boceto lo trata como boceto aprobado", async () => {
  const d = proyecto();
  const ff = execFileSync(resolve(RAIZ, ".venv/bin/python"), ["-c", "from ejecucion import media;print(media.ffmpeg_bin())"], { cwd: RAIZ, encoding: "utf8" }).trim();
  const real = execFileSync(ff, ["-v", "error", "-f", "lavfi", "-i", "color=c=blue:s=640x360", "-frames:v", "1", "-f", "image2", "-c:v", "png", "-"], { maxBuffer: 1 << 26 });
  mkdirSync(resolve(d, "miniaturas/bocetos"), { recursive: true }); mkdirSync(resolve(d, "miniaturas/finales"), { recursive: true });
  writeFileSync(resolve(d, "miniaturas/bocetos/lapida-1.png"), real); writeFileSync(resolve(d, "miniaturas/finales/lapida-1.png"), real); writeFileSync(resolve(d, "miniaturas/bocetos/otro-1.png"), real);
  await assert.rejects(miniaturas.generar(d, e, { etapa: "boceto", concepto, refs: [], base: "finales/lapida-1.png", aprobado: true }), /solo se corrige desde otro boceto/);
  await assert.rejects(miniaturas.generar(d, e, { etapa: "final", concepto, refs: [], base: "bocetos/otro-1.png", aprobado: true }), /otro concepto/);
  peticiones.length = 0;
  await miniaturas.generar(d, e, { etapa: "final", concepto, refs: [], base: "bocetos/lapida-1.png", aprobado: true });
  assert.match(peticiones[0].messages[0].content[0].text, /approved composition sketch.*keep its layout/s);
  assert.doesNotMatch(peticiones[0].messages[0].content[0].text, /Corrections to apply/);
});

function conImagenes(n = 4) {
  const d = proyecto();
  mkdirSync(resolve(d, "miniaturas/bocetos"), { recursive: true }); mkdirSync(resolve(d, "miniaturas/finales"), { recursive: true });
  for (let i = 1; i <= n; i++) { writeFileSync(resolve(d, `miniaturas/bocetos/a-${i}.png`), PNG); writeFileSync(resolve(d, `miniaturas/finales/a-${i}.png`), PNG); }
  return d;
}

test("ganadores: alternan hasta 3, validan la imagen y distinguen boceto de final", () => {
  const d = conImagenes();
  assert.deepEqual(miniaturas.elegirGanador(d, "final", "finales/a-1.png").finales, ["finales/a-1.png"]);
  miniaturas.elegirGanador(d, "final", "finales/a-2.png"); miniaturas.elegirGanador(d, "final", "finales/a-3.png");
  assert.throws(() => miniaturas.elegirGanador(d, "final", "finales/a-4.png"), /Ya tienes 3/);
  assert.deepEqual(miniaturas.elegirGanador(d, "final", "finales/a-2.png").finales, ["finales/a-1.png", "finales/a-3.png"]); // alterna: quita
  assert.deepEqual(miniaturas.elegirGanador(d, "final", "finales/a-4.png", true).finales.length, 3);
  assert.throws(() => miniaturas.elegirGanador(d, "final", "bocetos/a-1.png"), /no existe/);
  assert.throws(() => miniaturas.elegirGanador(d, "boceto", "../../x.png"), /no existe/);
  assert.deepEqual(miniaturas.elegirGanador(d, "boceto", "bocetos/a-1.png").bocetos, ["bocetos/a-1.png"]);
  assert.deepEqual(miniaturas.elegirGanador(d, "final", null).finales, []);
});

test("ganadores migra el formato viejo de una sola imagen", () => {
  const d = conImagenes(1);
  writeFileSync(resolve(d, "miniaturas/ganadores.json"), JSON.stringify({ boceto: "bocetos/a-1.png", final: "finales/a-1.png" }));
  assert.deepEqual(miniaturas.ganadores(d), { bocetos: ["bocetos/a-1.png"], finales: ["finales/a-1.png"] });
  assert.deepEqual(miniaturas.estado(d).ganadores.finales, ["finales/a-1.png"]);
});

test("titulos A/B: 2–3, conocidos y principal dentro de la lista", () => {
  const k = ["A título uno", "B título dos", "C título tres", "D título cuatro"];
  assert.deepEqual(ab.validarTitulosAb([k[0], k[1]], k[1], k), { titulos: [k[0], k[1]], principal: k[1] });
  assert.equal(ab.validarTitulosAb([k[0], k[1], k[2]], "otro", k).principal, k[0]); // principal inválido → el primero
  assert.throws(() => ab.validarTitulosAb([k[0]], k[0], k), /entre 2 y 3/);
  assert.throws(() => ab.validarTitulosAb(k, k[0], k), /entre 2 y 3/);
  assert.throws(() => ab.validarTitulosAb([k[0], "inventado"], k[0], k), /no está en las propuestas/);
});

test("rondas: miniaturas primero, luego títulos con la miniatura ganadora, luego la combinación", () => {
  const f = ["finales/a-1.png", "finales/a-2.png", "finales/a-3.png"], t = ["T1", "T2"];
  let r = ab.construirRondas({ titulos: t, finales: f, principal: "T1" });
  assert.deepEqual(r.map((x) => x.nombre.split(" ")[0]), ["Miniaturas", "Títulos", "Combinación"]);
  assert.equal(r[0].combinaciones.length, 3); assert.ok(r[0].combinaciones.every((c) => c.titulo === "T1"));
  assert.ok(r[1].combinaciones.every((c) => c.miniatura === null)); // aún sin ganadora de la ronda 1
  r = ab.construirRondas({ titulos: t, finales: f, principal: "T1", resultados: { "1": { ganadora: ab.comboId({ titulo: "T1", miniatura: f[1] }) }, "2": { ganadora: ab.comboId({ titulo: "T2", miniatura: f[1] }) } } });
  assert.ok(r[1].combinaciones.every((c) => c.miniatura === f[1]));
  assert.deepEqual(r[2].combinaciones, [{ titulo: "T2", miniatura: f[1] }]);
  // una sola miniatura: solo se prueban títulos; un solo título: solo miniaturas
  assert.deepEqual(ab.construirRondas({ titulos: t, finales: [f[0]], principal: "T1" }).map((x) => x.nombre), ["Títulos"]);
  assert.deepEqual(ab.construirRondas({ titulos: ["T1"], finales: f, principal: "T1" }).map((x) => x.nombre), ["Miniaturas"]);
});

test("plan A/B: valida lo guardado y deja la copia de rondas", () => {
  const d = conImagenes(2);
  writeFileSync(resolve(d, "proyecto.json"), JSON.stringify({ titulos_ab: ["T1", "T2"], titulo_elegido: "T1" }));
  miniaturas.elegirGanador(d, "final", "finales/a-1.png"); miniaturas.elegirGanador(d, "final", "finales/a-2.png");
  const id = ab.comboId({ titulo: "T1", miniatura: "finales/a-1.png" });
  miniaturas.guardarPlanAb(d, { marcadas: [id, id], resultados: { "1": { ganadora: id, nota: "ctr 6.1%" } } });
  assert.deepEqual(miniaturas.planAb(d).marcadas, [id]);
  const guardado = JSON.parse(readFileSync(resolve(d, "miniaturas/plan_ab.json"), "utf8"));
  assert.equal(guardado.rondas.length, 3);
  assert.throws(() => miniaturas.guardarPlanAb(d, { marcadas: ["sin-separador"] }), /inválidas/);
  assert.throws(() => miniaturas.guardarPlanAb(d, { marcadas: [], resultados: { "9": {} } }), /Ronda inválida/);
});
