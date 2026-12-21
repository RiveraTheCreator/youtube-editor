import "./_entorno";
import assert from "node:assert/strict";
import { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { test } from "node:test";
import { derivar, derivarTodos, leerAvisos } from "../operacion";
import * as pub from "../publicacion";

const RAIZ = resolve(process.cwd(), ".."); process.env.VA_RAIZ = RAIZ;
const J = (d: string, n: string, v: unknown) => { mkdirSync(resolve(d, n, ".."), { recursive: true }); writeFileSync(resolve(d, n), typeof v === "string" ? v : JSON.stringify(v)); };
const nuevo = () => { const d = mkdtempSync(resolve(tmpdir(), "op-")); J(d, "meta.json", { original: "x.mp4", duracion: 100, secciones: [] }); return d; };
const fase = (o: ReturnType<typeof derivar>, id: string) => o.fases.find((f) => f.id === id)!;
const hasta = (d: string, ...archivos: string[]) => { for (const a of archivos) J(d, a, a.endsWith(".json") ? {} : "x"); };
const AHORA = Date.parse("2026-12-20T20:00:00Z");

test("un proyecto recién ingestado: ingesta hecha, sigue la transcripción y nada espera al usuario", () => {
  const o = derivar(nuevo(), "p1");
  assert.deepEqual(o.fases.map((f) => f.id), ["ingesta", "transcripcion", "cortes", "render", "graficos", "paquete", "miniaturas", "shorts", "publicacion"]);
  assert.equal(fase(o, "ingesta").estado, "hecho"); assert.equal(o.actual, "transcripcion");
  assert.equal(fase(o, "transcripcion").estado, "pendiente"); assert.deepEqual(o.requiere, []);
  assert.equal(o.terminado, false); assert.ok(o.fraccion > 0 && o.fraccion < 0.2);
});

test("una etapa corriendo (pid vivo) marca su subproceso en curso; con pid muerto no", () => {
  const d = nuevo();
  J(d, "progreso.json", { etapa: "transcripcion", estado: "corriendo", fase: "x", fraccion: 0.4, inicio: 1, estimado: 60, pid: process.pid });
  let o = derivar(d, "p");
  assert.equal(fase(o, "transcripcion").estado, "en-curso"); assert.equal(fase(o, "transcripcion").subs[0].estado, "en-curso");
  assert.equal(o.corriendo?.etapa, "transcripcion"); assert.equal(o.corriendo?.fraccion, 0.4);
  J(d, "progreso.json", { etapa: "transcripcion", estado: "corriendo", pid: 99999999 });
  o = derivar(d, "p"); assert.equal(fase(o, "transcripcion").estado, "pendiente"); assert.equal(o.corriendo, null);
});

test("silencios y cortes comparten fase; un fallo de etapa pone rojo el subproceso con su mensaje", () => {
  const d = nuevo(); hasta(d, "transcripcion.json");
  J(d, "progreso.json", { etapa: "silencios", estado: "error", mensaje: "ffmpeg murió", pid: 1 });
  const f = fase(derivar(d, "p"), "cortes");
  assert.equal(f.estado, "error"); assert.equal(f.subs[0].estado, "error"); assert.match(f.subs[0].detalle!, /ffmpeg murió/);
  assert.equal(f.subs[1].estado, "pendiente");
});

test("espera al usuario solo cuando ya puede actuar: elegir título, hashtags, miniaturas y aprobar Shorts", () => {
  const d = nuevo(); hasta(d, "transcripcion.json", "titulos.json");
  let o = derivar(d, "p");
  assert.equal(fase(o, "paquete").estado, "espera-usuario");
  assert.deepEqual(o.requiere, [{ fase: "paquete", texto: "Elige el título", vista: "titulos" }]);
  J(d, "proyecto.json", { titulo_elegido: "T" }); J(d, "paquete.md", "## Descripción\nx\n");
  o = derivar(d, "p"); assert.match(fase(o, "paquete").resumen, /Pide propuestas de hashtags/);
  J(d, "publicacion/hashtags.json", { sugeridos: [{ tag: "#A1", motivo: "" }], elegidos: [], en_titulo: [] });
  o = derivar(d, "p"); assert.match(fase(o, "paquete").resumen, /Elige tus hashtags/); assert.equal(fase(o, "paquete").subs.find((s) => s.id === "hashtags")!.detalle, "1 propuestos");
  J(d, "publicacion/hashtags.json", { sugeridos: [], elegidos: ["#A1"], en_titulo: [] });
  o = derivar(d, "p"); assert.equal(fase(o, "paquete").estado, "hecho");
  // miniaturas: brief/investigación/conceptos son de Claude; ya con conceptos le toca generar bocetos
  assert.equal(fase(o, "miniaturas").estado, "pendiente");
  hasta(d, "miniaturas/brief.json", "miniaturas/investigacion.json", "miniaturas/conceptos.json");
  o = derivar(d, "p"); assert.equal(fase(o, "miniaturas").estado, "espera-usuario"); assert.match(o.requiere.find((r) => r.fase === "miniaturas")!.texto, /bocetos/);
  // shorts: render del video hecho → aprobar
  hasta(d, "silencios.json", "descartes.json", "cortes.json", "final.mp4", "clips.json");
  J(d, "clips.json", [{ nombre: "a" }, { nombre: "b" }]);
  o = derivar(d, "p"); const sh = fase(o, "shorts");
  assert.equal(sh.estado, "espera-usuario"); assert.equal(sh.subs[1].detalle, "0 de 2");
});

test("Shorts: aprobados, música y render se cuentan contra los aprobados", () => {
  const d = nuevo(); hasta(d, "final.mp4");
  J(d, "clips.json", [{ nombre: "a" }, { nombre: "b" }, { nombre: "c" }]);
  J(d, "clips_estado.json", { a: "aprobado", b: { estado: "aprobado" }, c: "propuesto" });
  J(d, "shorts/a.json", { musica: { archivo: "x.mp3" } }); J(d, "shorts/b.json", { tarjetas: [] });
  J(d, "clips/a.mp4", "v");
  const sh = fase(derivar(d, "p"), "shorts");
  assert.deepEqual(sh.subs.map((s) => [s.id, s.estado, s.detalle]), [["momentos", "hecho", undefined], ["aprobados", "hecho", "2 de 3"], ["musica", "pendiente", "1/2"], ["render", "pendiente", "1/2"]]);
  J(d, "shorts/b.json", { musica: { archivo: "y.mp3" } }); J(d, "clips/b.mp4", "v");
  assert.equal(fase(derivar(d, "p"), "shorts").estado, "hecho");
});

test("la bitácora: actividad reciente = en curso; espera_usuario manda; un error dura hasta que haya un aviso posterior", () => {
  const d = nuevo(); hasta(d, "transcripcion.json", "silencios.json", "descartes.json", "cortes.json", "final.mp4");
  const ahora = new Date(AHORA).toISOString();
  J(d, "operacion.json", { actividad: "Armo el plan de gráficos", fase: "graficos", nivel: "info", espera_usuario: false, desde: ahora, actualizado: ahora });
  let o = derivar(d, "p", AHORA + 60_000);
  assert.equal(fase(o, "graficos").estado, "en-curso"); assert.equal(o.actividad?.texto, "Armo el plan de gráficos");
  o = derivar(d, "p", AHORA + 3 * 3600_000); assert.equal(fase(o, "graficos").estado, "pendiente", "una actividad vieja no cuenta como en curso");
  J(d, "operacion.json", { actividad: "¿Apruebas los gráficos?", fase: "graficos", nivel: "alerta", espera_usuario: true, desde: ahora, actualizado: ahora });
  o = derivar(d, "p", AHORA + 3 * 3600_000); assert.equal(fase(o, "graficos").estado, "espera-usuario");
  const av = (nivel: string, fase: string, texto: string, id: string) => appendFileSync(resolve(d, "avisos.jsonl"), JSON.stringify({ id, t: ahora, nivel, fase, texto, espera_usuario: false }) + "\n");
  av("error", "graficos", "Modal no respondió", "1");
  o = derivar(d, "p", AHORA); assert.equal(fase(o, "graficos").estado, "error"); assert.equal(fase(o, "graficos").subs[0].detalle, "Modal no respondió");
  av("info", "render", "Otra fase no limpia el error", "2");
  assert.equal(fase(derivar(d, "p", AHORA), "graficos").estado, "error");
  av("ok", "graficos", "Reintento ok", "3");
  assert.notEqual(fase(derivar(d, "p", AHORA), "graficos").estado, "error");
});

test("leerAvisos ignora líneas rotas, devuelve las últimas y no lanza sin archivo", () => {
  const d = nuevo(); assert.deepEqual(leerAvisos(d), []);
  const l = (i: number) => JSON.stringify({ id: `i${i}`, t: "2026-12-20T20:00:00Z", nivel: "info", fase: "general", texto: `a${i}`, espera_usuario: false });
  writeFileSync(resolve(d, "avisos.jsonl"), Array.from({ length: 60 }, (_, i) => l(i)).join("\n") + "\n{roto\n" + JSON.stringify({ sin: "id" }) + "\n");
  const a = leerAvisos(d); assert.equal(a.length, 50); assert.equal(a[49].id, "i59"); assert.equal(a[0].id, "i10");
});

test("publicación: plan, aprobación vigente, subida y rotación se reflejan", () => {
  const d = nuevo(); hasta(d, "transcripcion.json", "silencios.json", "descartes.json", "cortes.json", "final.mp4");
  for (const s of ["miniaturas/finales", "clips"]) mkdirSync(resolve(d, s), { recursive: true });
  writeFileSync(resolve(d, "miniaturas/finales/a-1.png"), "x"); writeFileSync(resolve(d, "miniaturas/finales/a-2.png"), "x");
  J(d, "miniaturas/ganadores.json", { bocetos: [], finales: ["finales/a-1.png", "finales/a-2.png"] });
  J(d, "proyecto.json", { titulo_elegido: "T1", titulos_ab: ["T1", "T2"] }); J(d, "paquete.md", "## Descripción\nTexto\n");
  const P = new Date(Date.now() + 5 * 86400000).toISOString();
  let o = derivar(d, "p"); assert.equal(fase(o, "publicacion").subs[0].estado, "pendiente");
  const plan = pub.proponerPlan(d, new Date(), { publishAt: P });
  o = derivar(d, "p"); assert.equal(fase(o, "publicacion").subs[0].estado, "hecho");
  const f1 = fase(o, "publicacion"); assert.equal(f1.subs[1].estado, "pendiente", "aún no puede aprobar: faltan paquete y miniaturas");
  pub.aprobar(d, pub.hashPlan(plan), new Date());
  o = derivar(d, "p"); assert.equal(fase(o, "publicacion").subs[1].estado, "hecho");
  const rot = plan.acciones.filter((a) => (a.tipo === "miniatura" || a.tipo === "titulo") && a.cuando);
  assert.ok(rot.length > 0); assert.equal(fase(o, "publicacion").subs[4].detalle, `0/${rot.length}`);
  J(d, "publicacion/estado.json", { videoId: "vid1", shorts: {}, items: Object.fromEntries(rot.map((a) => [a.id, { estado: "hecho" }])) });
  o = derivar(d, "p"); const f = fase(o, "publicacion");
  assert.equal(f.subs[2].estado, "hecho"); assert.equal(f.subs[3].estado, "hecho"); assert.equal(f.subs[4].estado, "hecho");
});

test("derivarTodos ordena por actividad reciente, salta carpetas sin meta.json y no se cae por JSON roto", () => {
  const raiz = mkdtempSync(resolve(tmpdir(), "ops-"));
  const a = resolve(raiz, "viejo"), b = resolve(raiz, "nuevo"), roto = resolve(raiz, "roto"), sinmeta = resolve(raiz, "sin-meta");
  for (const d of [a, b, roto, sinmeta]) mkdirSync(d, { recursive: true });
  J(a, "meta.json", {}); J(roto, "meta.json", {}); J(roto, "estado.json", "{no es json"); J(roto, "avisos.jsonl", "basura\n");
  const t = Date.now() / 1000; require("node:fs").utimesSync(resolve(a, "meta.json"), t - 1000, t - 1000);
  J(b, "meta.json", {}); J(b, "avisos.jsonl", JSON.stringify({ id: "1", t: "2026-12-20T20:00:00Z", nivel: "ok", fase: "render", texto: "hola", espera_usuario: false }) + "\n");
  const lista = derivarTodos(raiz);
  assert.deepEqual(lista.map((x) => x.slug).filter((s) => s !== "roto"), ["nuevo", "viejo"]); assert.ok(lista.some((x) => x.slug === "roto")); assert.ok(!lista.some((x) => x.slug === "sin-meta"));
  assert.deepEqual(derivarTodos(resolve(raiz, "no-existe")), []);
});
