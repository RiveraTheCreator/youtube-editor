import "./_entorno";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { after, before, test } from "node:test";
import * as h from "../hashtags";
import * as pub from "../publicacion";

const RAIZ = resolve(process.cwd(), ".."); process.env.VA_RAIZ = RAIZ;
let srv: ReturnType<typeof createServer>;
const pedidos: any[] = [];
let respuesta: unknown = { hashtags: [] };
before(async () => {
  srv = createServer((req, res) => {
    const c: Buffer[] = []; req.on("data", (x) => c.push(x)); req.on("end", () => {
      pedidos.push({ url: req.url, auth: req.headers.authorization, cuerpo: JSON.parse(Buffer.concat(c).toString() || "{}") });
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(respuesta) } }] }));
    });
  });
  srv.keepAliveTimeout = 120000;
  await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", ok));
  process.env.OPENROUTER_BASE = `http://127.0.0.1:${(srv.address() as any).port}`;
});
after(() => srv.close());

function proyecto() {
  const d = mkdtempSync(resolve(tmpdir(), "hash-"));
  for (const s of ["miniaturas/finales", "clips"]) mkdirSync(resolve(d, s), { recursive: true });
  writeFileSync(resolve(d, "miniaturas/finales/a-1.png"), Buffer.alloc(10, 1));
  writeFileSync(resolve(d, "miniaturas/ganadores.json"), JSON.stringify({ bocetos: [], finales: ["finales/a-1.png"] }));
  writeFileSync(resolve(d, "miniaturas/brief.json"), JSON.stringify({ titulo: "T1", premisa: "70 llamadas y una startup que murió", payoff: "Lo que aprendí de validar tarde", audiencia: "Founders en LatAm", contexto_canal: "Canal de IA y automatización" }));
  writeFileSync(resolve(d, "proyecto.json"), JSON.stringify({ titulo_elegido: "T1" }));
  writeFileSync(resolve(d, "final.mp4"), Buffer.alloc(300, 7));
  writeFileSync(resolve(d, "clips/corto.mp4"), Buffer.alloc(200, 1));
  writeFileSync(resolve(d, "clips.json"), JSON.stringify([{ nombre: "corto", gancho: "Un gancho.", promesa: "Una promesa." }]));
  writeFileSync(resolve(d, "clips_estado.json"), JSON.stringify({ corto: { estado: "aprobado" } }));
  writeFileSync(resolve(d, "paquete.md"), "## Descripción\nTexto de la descripción.\n\n#viejo #otro\n\n## Post\nno va\n");
  return d;
}
const P = new Date(Date.now() + 5 * 86400000).toISOString();

test("validarHashtags normaliza, quita repetidos y rechaza lo que YouTube ignoraría", () => {
  assert.deepEqual(h.validarHashtags(["IA", "#automatización", " ##Startups ", "ia"]), ["#IA", "#automatización", "#Startups"]);
  assert.throws(() => h.validarHashtags(["#dos palabras"]), /no es válido/);
  assert.throws(() => h.validarHashtags(["#a"]), /no es válido/);
  assert.throws(() => h.validarHashtags(["#con-guion"]), /no es válido/);
  assert.throws(() => h.validarHashtags(["#" + "x".repeat(31)]), /no es válido/);
  assert.throws(() => h.validarHashtags(["#2026"]), /solo números/);
  assert.throws(() => h.validarHashtags("#a"), /lista/);
  assert.equal(h.validarHashtags(Array.from({ length: 15 }, (_, i) => `#tag${i}`)).length, 15);
  assert.throws(() => h.validarHashtags(Array.from({ length: 16 }, (_, i) => `#tag${i}`)), /Máximo 15/);
  assert.deepEqual(h.validarHashtags(["", "  ", "#"]), []);
});

test("aplicarHashtags es idempotente y reemplaza el bloque anterior en vez de sumar otro", () => {
  const base = "Texto.\n\nCapítulos:\n00:00 inicio";
  const una = h.aplicarHashtags(base, ["#A1", "#B2", "#C3"]);
  assert.equal(una, `${base}\n\n#A1 #B2 #C3`);
  assert.equal(h.aplicarHashtags(una, ["#A1", "#B2", "#C3"]), una);
  assert.equal(h.aplicarHashtags(una, ["#Z9"]), `${base}\n\n#Z9`);
  assert.equal(h.aplicarHashtags(una, []), base);
  assert.equal(h.aplicarHashtags("", ["#A1"]), "#A1");
  assert.equal(h.aplicarHashtags("Un #hashtag en medio y texto después.", ["#A1"]), "Un #hashtag en medio y texto después.\n\n#A1");
  assert.equal(h.sinBloqueHashtags("Texto.\n\n#viejo #otro\n"), "Texto.");
  assert.equal(h.sinBloqueHashtags("Texto con #inline al final #asi"), "Texto con #inline al final #asi");
});

test("en el título cabe a lo sumo uno y nunca pasa de 100 caracteres", () => {
  assert.equal(h.aplicarEnTitulo("Mi título", ["#IA", "#X"]), "Mi título #IA");
  assert.equal(h.aplicarEnTitulo("Mi título #IA", ["#Otro"]), "Mi título #Otro");
  assert.equal(h.aplicarEnTitulo("Mi título #IA", []), "Mi título");
  const largo = "x".repeat(97);
  assert.equal(h.aplicarEnTitulo(largo, ["#IA"]), largo);
  assert.equal(h.aplicarEnTitulo("x".repeat(95), ["#IA"]).length, 99);
});

test("un Short lleva #Shorts y como mucho 2 de los elegidos", () => {
  assert.deepEqual(h.hashtagsDeShort(["#A1", "#shorts", "#B2", "#C3"]), ["#Shorts", "#A1", "#B2"]);
  assert.deepEqual(h.hashtagsDeShort([]), ["#Shorts"]);
});

test("proponer manda el brief a la IA, filtra lo inválido y no pisa lo elegido", async () => {
  const d = proyecto(); pub.proponerPlan(d, new Date(), { publishAt: P });
  h.elegirHashtags(d, ["#Startups"], []);
  respuesta = { hashtags: [{ tag: "#Startups", motivo: "tema" }, { tag: "#startups", motivo: "repetido" }, { tag: "#dos palabras", motivo: "mal" }, { tag: "#viral", motivo: "ok" }, "#Validacion", { tag: "#AutomatizacionConIA", motivo: "nicho" }, { tag: "#2026", motivo: "solo números" }] };
  const r = await h.proponerHashtags(d, { key: "k-prueba", modelo: "m/x" }, new Date("2026-12-20T10:00:00Z"));
  assert.deepEqual(r.sugeridos.map((s) => s.tag), ["#Startups", "#viral", "#Validacion", "#AutomatizacionConIA"]);
  assert.deepEqual(r.elegidos, ["#Startups"]);
  assert.equal(pedidos.length, 1); assert.equal(pedidos[0].auth, "Bearer k-prueba"); assert.equal(pedidos[0].cuerpo.model, "m/x");
  const texto = JSON.stringify(pedidos[0].cuerpo.messages);
  assert.ok(texto.includes("70 llamadas") && texto.includes("Founders en LatAm") && texto.includes("Texto de la descripción")); assert.ok(!texto.includes("@"));
  assert.ok(!texto.includes("#viejo"), "el bloque de hashtags anterior no se manda como descripción");
  assert.equal(JSON.parse(readFileSync(resolve(d, "publicacion/hashtags.json"), "utf8")).modelo, "m/x");
});

test("proponer exige brief y falla claro si la IA no da nada útil", async () => {
  const d = proyecto(); pub.proponerPlan(d, new Date(), { publishAt: P });
  respuesta = { hashtags: ["#solo", "#dos palabras", "x"] };
  await assert.rejects(h.proponerHashtags(d, { key: "k", modelo: "m" }, new Date()), /utilizables/);
  const sin = mkdtempSync(resolve(tmpdir(), "hash-sin-")); writeFileSync(resolve(sin, "proyecto.json"), JSON.stringify({ titulo_elegido: "T" }));
  await assert.rejects(h.proponerHashtags(sin, { key: "k", modelo: "m" }, new Date()), /brief/);
});

test("elegir valida y el hashtag del título debe estar entre los elegidos", () => {
  const d = proyecto();
  const r = h.elegirHashtags(d, ["#A1", "#B2"], ["#B2"]);
  assert.deepEqual(r.elegidos, ["#A1", "#B2"]); assert.deepEqual(r.en_titulo, ["#B2"]);
  assert.deepEqual(h.elegirHashtags(d, ["#A1"], ["#B2"]).en_titulo, []);
  assert.throws(() => h.elegirHashtags(d, ["#A1"], ["#A1", "#B2"]), /Máximo 1/);
  assert.throws(() => h.elegirHashtags(d, ["#mal uno"], []), /no es válido/);
});

test("aplicar al plan toca título, descripción y Shorts, es idempotente e invalida la aprobación", () => {
  const d = proyecto(); const p = pub.proponerPlan(d, new Date(), { publishAt: P });
  pub.aprobar(d, pub.hashPlan(p), new Date());
  assert.equal(pub.resumen(d).vigente, true);
  assert.throws(() => h.aplicarAlPlan(d), /al menos un hashtag/);
  h.elegirHashtags(d, ["#Startups", "#Validacion", "#IA"], ["#Startups"]);
  const a = h.aplicarAlPlan(d);
  assert.equal(a.video.titulo, "T1 #Startups");
  assert.equal(a.video.descripcion, "Texto de la descripción.\n\n#Startups #Validacion #IA".replace("\n\n#Startups", "\n\n#Startups"));
  assert.match(a.shorts[0].descripcion, /Una promesa\.\n\n#Shorts #Startups #Validacion$/);
  assert.equal(a.aprobado_hash, null); assert.equal(pub.resumen(d).vigente, false);
  const b = h.aplicarAlPlan(d);
  assert.equal(b.video.titulo, a.video.titulo); assert.equal(b.video.descripcion, a.video.descripcion); assert.equal(b.shorts[0].descripcion, a.shorts[0].descripcion);
  h.elegirHashtags(d, ["#Startups"], []);
  assert.equal(h.aplicarAlPlan(d).video.titulo, "T1");
});
