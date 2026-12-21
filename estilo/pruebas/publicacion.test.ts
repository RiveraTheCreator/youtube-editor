import "./_entorno";
import assert from "node:assert/strict";
import { createServer, type IncomingMessage } from "node:http";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { after, before, test } from "node:test";
import * as pub from "../publicacion";
import { leerAvisos } from "../operacion";

const RAIZ = resolve(process.cwd(), ".."); process.env.VA_RAIZ = RAIZ;
let srv: ReturnType<typeof createServer>;
const llamadas: { m: string; u: string; cuerpo: any }[] = [];
const f = { fallaMiniaturas: 0, cortar: false, procesando: false, ignorarTitulo: false, fallaAnalytics: false };
const sesiones = new Map<string, { total: number; recibido: number }>();
let png: Buffer;

const leerCuerpo = (req: IncomingMessage) => new Promise<Buffer>((ok) => { const c: Buffer[] = []; req.on("data", (x) => c.push(x)); req.on("end", () => ok(Buffer.concat(c))); });
const P = "2026-12-22T16:00:00.000Z", MS = Date.parse(P);
const en = (dias: number, horas = 0) => new Date(MS + dias * 86400000 + horas * 3600000);

before(async () => {
  png = execFileSync(resolve(RAIZ, ".venv/bin/python"), ["-c", "from ejecucion import media;print(media.ffmpeg_bin())"], { cwd: RAIZ, encoding: "utf8" }).trim()
    .split("\n").map((ff) => execFileSync(ff, ["-v", "error", "-f", "lavfi", "-i", "color=c=blue:s=640x360", "-frames:v", "1", "-f", "image2", "-c:v", "png", "-"], { maxBuffer: 1 << 26 }))[0];
  srv = createServer(async (req, res) => {
    const url = new URL(req.url!, "http://x"), cuerpoBuf = await leerCuerpo(req);
    const texto = cuerpoBuf.length < 5000 ? cuerpoBuf.toString() : "";
    const base = `http://127.0.0.1:${(srv.address() as any).port}`;
    const j = (o: unknown, s = 200) => { res.statusCode = s; res.setHeader("content-type", "application/json"); res.end(JSON.stringify(o)); };
    const rec = (cuerpo?: any) => llamadas.push({ m: req.method!, u: url.pathname + url.search, cuerpo });
    if (url.pathname === "/token") return j({ access_token: "ya29.token-de-acceso" });
    if (url.pathname.startsWith("/sesion/")) {
      const s = sesiones.get(url.pathname)!, cr = req.headers["content-range"] as string;
      if (cr.startsWith("bytes */")) { res.statusCode = 308; if (s.recibido) res.setHeader("range", `bytes=0-${s.recibido - 1}`); return res.end(); }
      if (f.cortar && s.recibido > 0) { f.cortar = false; return req.socket.destroy(); }
      s.recibido += cuerpoBuf.length;
      if (s.recibido >= s.total) { rec({ subida: "completa", bytes: s.recibido }); return j({ id: `vid-${llamadas.length}` }); }
      res.statusCode = 308; res.setHeader("range", `bytes=0-${s.recibido - 1}`); return res.end();
    }
    if (url.pathname === "/upload/youtube/v3/videos") { rec(JSON.parse(texto)); const id = `/sesion/${sesiones.size + 1}`; sesiones.set(id, { total: Number(req.headers["x-upload-content-length"]), recibido: 0 }); res.setHeader("location", base + id); res.statusCode = 200; return res.end(); }
    if (url.pathname === "/upload/youtube/v3/thumbnails/set") { rec({ bytes: cuerpoBuf.length, tipo: req.headers["content-type"] }); if (f.fallaMiniaturas > 0) { f.fallaMiniaturas--; return j({ error: "boom" }, 500); } return j({}); }
    if (url.pathname === "/youtube/v3/videos" && req.method === "GET") return j({ items: [{ snippet: { title: "viejo", description: "desc", categoryId: "22" }, status: { privacyStatus: "private", publishAt: P }, ...(f.procesando ? { processingDetails: { processingStatus: "processing" } } : {}) }] });
    if (url.pathname === "/youtube/v3/videos" && req.method === "PUT") { const c = JSON.parse(texto); rec(c); return j(f.ignorarTitulo && c.snippet ? { snippet: { title: "viejo" } } : {}); }
    if (url.pathname === "/youtube/v3/channels") return j({ items: [{ snippet: { title: "Mi canal" } }] });
    if (url.pathname === "/v2/reports") {
      rec(null);
      if (f.fallaAnalytics) return j({ error: "boom" }, 500);
      if (url.searchParams.get("metrics")!.includes("videoThumbnail")) return j({ error: "The query is not supported." }, 400); // la API real no tiene impresiones/CTR
      const filas: any[] = []; const d0 = Date.parse(url.searchParams.get("startDate")!), d1 = Date.parse(url.searchParams.get("endDate")!);
      for (let t = d0; t <= d1; t += 86400000) filas.push([new Date(t).toISOString().slice(0, 10), 100, 50, 60]);
      return j({ columnHeaders: ["day", "views", "estimatedMinutesWatched", "averageViewDuration"].map((name) => ({ name })), rows: filas });
    }
    j({ error: "no" }, 404);
  });
  srv.keepAliveTimeout = 120000; // si no, el servidor cierra conexiones ociosas a los 5 s y el cliente reutiliza una ya cerrada («fetch failed») cuando la máquina va cargada
  await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", ok));
  const b = `http://127.0.0.1:${(srv.address() as any).port}`;
  Object.assign(process.env, { GOOGLE_TOKEN_URL: `${b}/token`, YOUTUBE_API_BASE: b, YOUTUBE_ANALYTICS_BASE: b });
});
after(() => srv.close());

function proyecto(opc: { grande?: boolean } = {}) {
  const d = mkdtempSync(resolve(tmpdir(), "pub-"));
  for (const s of ["miniaturas/finales", "clips"]) mkdirSync(resolve(d, s), { recursive: true });
  writeFileSync(resolve(d, "miniaturas/finales/a-1.png"), png); writeFileSync(resolve(d, "miniaturas/finales/a-2.png"), png);
  writeFileSync(resolve(d, "miniaturas/ganadores.json"), JSON.stringify({ bocetos: [], finales: ["finales/a-1.png", "finales/a-2.png"] }));
  writeFileSync(resolve(d, "proyecto.json"), JSON.stringify({ titulo_elegido: "T1", titulos_ab: ["T1", "T2"] }));
  writeFileSync(resolve(d, "final.mp4"), opc.grande ? Buffer.alloc(9 * 1024 * 1024, 7) : Buffer.alloc(300, 7));
  writeFileSync(resolve(d, "clips/corto.mp4"), Buffer.alloc(200, 1));
  writeFileSync(resolve(d, "clips.json"), JSON.stringify([{ nombre: "corto", gancho: "Un gancho.", promesa: "Una promesa." }]));
  writeFileSync(resolve(d, "clips_estado.json"), JSON.stringify({ corto: { estado: "aprobado", fecha: "x" }, otro: "propuesto" }));
  writeFileSync(resolve(d, "paquete.md"), "# Paquete\n\n## Descripción\nTexto de la descripción.\n\nCapítulos:\n00:00 inicio\n\n## Post de LinkedIn\nno va\n");
  return d;
}
const aprobado = (d: string) => { const p = pub.proponerPlan(d, en(-1), { publishAt: P }); return pub.aprobar(d, pub.hashPlan(p), en(-1)); };

test("proponerPlan arma video, Shorts escalonados y rotación por ventanas", () => {
  const d = proyecto(); const p = pub.proponerPlan(d, en(-1), { publishAt: P });
  assert.equal(p.video.titulo, "T1"); assert.equal(p.video.descripcion.split("\n")[0], "Texto de la descripción."); assert.ok(!p.video.descripcion.includes("LinkedIn"));
  assert.equal(p.video.miniatura, "finales/a-1.png");
  assert.deepEqual(p.shorts.map((s) => [s.clip, s.publishAt]), [["corto", en(1).toISOString()]]); assert.match(p.shorts[0].titulo, /#Shorts$/);
  assert.deepEqual(p.ventanas.map((v) => [v.id, v.desde, v.hasta]), [["r1-0", P, en(3).toISOString()], ["r1-1", en(3).toISOString(), en(6).toISOString()]]);
  assert.deepEqual(p.acciones.map((a) => [a.id, a.cuando]), [["subir-video", null], ["subir-corto", null], ["r1-0-miniatura", null], ["r1-0-titulo", null], ["r1-1-miniatura", en(3).toISOString()]]);
  assert.equal(p.aprobado_hash, null);
});

test("sin aprobación no se ejecuta nada; un cambio al plan invalida la aprobación", async () => {
  const d = proyecto(); const p = pub.proponerPlan(d, en(-1), { publishAt: P });
  const llamadasAntes = llamadas.length;
  assert.equal((await pub.ejecutarVencidos(d, en(10)))[0].resultado, "sin-aprobar"); assert.equal(llamadas.length, llamadasAntes);
  assert.throws(() => pub.aprobar(d, "huella-vieja", en(-1)), /cambió/);
  pub.aprobar(d, pub.hashPlan(p), en(-1));
  assert.equal(pub.resumen(d).vigente, true);
  pub.editarPlan(d, { video: { titulo: "Otro título" } });
  assert.equal(pub.resumen(d).vigente, false);
  assert.equal((await pub.ejecutarVencidos(d, en(10)))[0].resultado, "sin-aprobar");
});

test("no se aprueba un plan con fechas de publicación ya vencidas", () => {
  const d = proyecto(); const p = pub.proponerPlan(d, en(-1), { publishAt: P });
  assert.throws(() => pub.aprobar(d, pub.hashPlan(p), en(0, 1)), /ya pasó/);
});

test("el candado evita que dos ejecuciones suban lo mismo a la vez", async () => {
  const d = proyecto(); aprobado(d);
  writeFileSync(resolve(d, "publicacion/.ejecutando"), JSON.stringify({ pid: process.pid })); // otra ejecución viva (este mismo proceso)
  assert.deepEqual((await pub.ejecutarVencidos(d, en(-1))).map((x) => x.resultado), ["espera"]);
  assert.equal(pub.leerEstado(d).videoId, undefined);
  writeFileSync(resolve(d, "publicacion/.ejecutando"), JSON.stringify({ pid: 999999 })); // proceso muerto: candado obsoleto
  assert.equal((await pub.ejecutarVencidos(d, en(-1)))[0].resultado, "hecho");
});

test("simulacro: lista lo que haría sin llamar a YouTube", async () => {
  const d = proyecto(); aprobado(d); llamadas.length = 0;
  const r = await pub.ejecutarVencidos(d, en(-1), { simulacro: true });
  assert.ok(r.length > 0 && r.every((x) => x.resultado === "simulado" || x.resultado === "espera")); assert.equal(llamadas.length, 0);
  assert.equal(pub.leerEstado(d).videoId, undefined);
});

test("ejecuta lo aprobado: sube privado con publishAt, pone miniatura y título; la rotación espera su fecha", async () => {
  const d = proyecto(); aprobado(d); llamadas.length = 0;
  const r = await pub.ejecutarVencidos(d, en(-1));
  assert.deepEqual(r.map((x) => [x.id, x.resultado]), [["subir-video", "hecho"], ["subir-corto", "hecho"], ["r1-0-miniatura", "hecho"], ["r1-0-titulo", "hecho"]]);
  const inicio = llamadas.filter((l) => l.u.startsWith("/upload/youtube/v3/videos"));
  assert.equal(inicio[0].cuerpo.status.privacyStatus, "private"); assert.equal(inicio[0].cuerpo.status.publishAt, P); assert.equal(inicio[0].cuerpo.snippet.title, "T1");
  assert.equal(inicio[1].cuerpo.status.publishAt, en(1).toISOString());
  const mini = llamadas.find((l) => l.u.startsWith("/upload/youtube/v3/thumbnails"))!;
  assert.equal(mini.cuerpo.tipo, "image/jpeg"); assert.ok(mini.cuerpo.bytes > 0 && mini.cuerpo.bytes < 2 * 1024 * 1024);
  const titulo = llamadas.find((l) => l.m === "PUT" && l.cuerpo.snippet)!;
  assert.equal(titulo.cuerpo.snippet.title, "T1"); assert.equal(titulo.cuerpo.snippet.description, "desc"); // conserva el resto del snippet
  assert.ok(pub.leerEstado(d).videoId && pub.leerEstado(d).shorts.corto);
  // La rotación a la miniatura B vence a los 3 días.
  assert.deepEqual(await pub.ejecutarVencidos(d, en(2)), []);
  llamadas.length = 0;
  assert.deepEqual((await pub.ejecutarVencidos(d, en(3, 1))).map((x) => [x.id, x.resultado]), [["r1-1-miniatura", "hecho"]]);
  assert.equal(llamadas.filter((l) => l.u.includes("thumbnails")).length, 1);
  assert.deepEqual(await pub.ejecutarVencidos(d, en(4)), []); // idempotente
  // cada acción hecha dejó su aviso para el panel «En vivo», en el mismo formato que la bitácora de Python
  const avisos = leerAvisos(d);
  assert.deepEqual(avisos.map((a) => a.nivel), ["ok", "ok", "ok", "ok", "ok"]);
  assert.match(avisos[0].texto, /^Video subido a YouTube \(privado, programado para/); assert.match(avisos[1].texto, /^Short «corto» subido/); assert.match(avisos[4].texto, /^Miniatura puesta en YouTube: a-2\.png \(ronda 1\)/);
  for (const a of avisos) { assert.equal(a.fase, "publicacion"); assert.equal(a.espera_usuario, false); assert.match(a.t, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/); assert.ok(a.id); }
  const op = JSON.parse(readFileSync(resolve(d, "operacion.json"), "utf8"));
  assert.deepEqual(Object.keys(op).sort(), ["actividad", "actualizado", "desde", "espera_usuario", "fase", "nivel"]); assert.equal(op.fase, "publicacion");
});

test("una rotación con más de 6 h de retraso queda atrasada hasta «Ejecutar ahora»; reprogramar exige aprobar de nuevo", async () => {
  const d = proyecto(); aprobado(d); await pub.ejecutarVencidos(d, en(-1));
  const r = await pub.ejecutarVencidos(d, en(3, 8));
  assert.deepEqual(r.map((x) => [x.id, x.resultado]), [["r1-1-miniatura", "atrasado"]]);
  await pub.ejecutarVencidos(d, en(3, 9)); // otra pasada del planificador: no repite la alerta
  const alertas = leerAvisos(d).filter((a) => a.nivel === "alerta");
  assert.equal(alertas.length, 1); assert.equal(alertas[0].espera_usuario, true); assert.match(alertas[0].texto, /Se pasó la hora de cambiar la miniatura a-2\.png/);
  llamadas.length = 0;
  assert.equal((await pub.ejecutarAhora(d, "r1-1-miniatura", en(3, 8)))[0].resultado, "hecho");
  assert.equal(llamadas.filter((l) => l.u.includes("thumbnails")).length, 1);
  const d2 = proyecto(); aprobado(d2); await pub.ejecutarVencidos(d2, en(-1)); await pub.ejecutarVencidos(d2, en(3, 8));
  const nuevo = pub.reprogramar(d2, en(3, 8));
  assert.equal(nuevo.aprobado_hash, null); assert.ok(Date.parse(nuevo.acciones.find((a) => a.id === "r1-1-miniatura")!.cuando!) > en(3, 8).getTime());
  assert.equal((await pub.ejecutarVencidos(d2, en(4)))[0].resultado, "sin-aprobar");
});

test("un error se reintenta en la siguiente pasada y se detiene tras 3 intentos", async () => {
  const d = proyecto(); aprobado(d);
  f.fallaMiniaturas = 1;
  let r = await pub.ejecutarVencidos(d, en(-1));
  assert.equal(r.find((x) => x.id === "r1-0-miniatura")!.resultado, "error"); assert.match(pub.leerEstado(d).ultimo_error!, /500/);
  r = await pub.ejecutarVencidos(d, en(-1));
  assert.equal(r.find((x) => x.id === "r1-0-miniatura")!.resultado, "hecho");
  const e = proyecto(); aprobado(e); f.fallaMiniaturas = 9;
  for (let i = 0; i < 4; i++) await pub.ejecutarVencidos(e, en(-1));
  assert.equal(pub.leerEstado(e).items["r1-0-miniatura"].intentos, 3); f.fallaMiniaturas = 0;
  const errores = leerAvisos(e).filter((a) => a.nivel === "error");
  assert.equal(errores.length, 3); assert.ok(errores.every((a) => a.espera_usuario)); assert.match(errores[2].texto, /3 intentos; ya no reintento solo/); assert.ok(!/ya29|Bearer/.test(JSON.stringify(errores)));
});

test("la subida grande se reanuda tras un corte de red y el registro no guarda tokens", async () => {
  const d = proyecto({ grande: true }); aprobado(d); llamadas.length = 0; f.cortar = true;
  const r = await pub.ejecutarVencidos(d, en(-1));
  assert.equal(r[0].resultado, "hecho"); assert.equal(llamadas.find((l) => l.cuerpo?.subida === "completa")!.cuerpo.bytes, 9 * 1024 * 1024);
  const log = readFileSync(resolve(d, "publicacion/registro.jsonl"), "utf8");
  assert.ok(log.includes("subir_video")); assert.ok(!/ya29|refresco-secreto|Bearer/.test(log));
});

test("resultados: vistas de Analytics + impresiones/CTR copiados de Studio; sugiere ganador solo con las cifras completas", async () => {
  const d = proyecto(); aprobado(d); await pub.ejecutarVencidos(d, en(-1));
  assert.equal((await pub.recogerResultados(d, en(2))).ventanas.length, 0);
  const sin: any = await pub.recogerResultados(d, en(6, 1));
  assert.deepEqual(sin.ventanas.map((v: any) => [v.id, v.dias, v.vistas, v.sinImpresiones]), [["r1-0", ["2026-12-23", "2026-12-24"], 200, true], ["r1-1", ["2026-12-26", "2026-12-27"], 200, true]]);
  assert.equal(sin.sugerencias["1"].ganador, null); assert.match(sin.sugerencias["1"].motivo, /Faltan las impresiones y el CTR de Studio de 2/);
  assert.ok(sin.ventanas.every((v: any) => v.vistasProvisionales === false || v.id === "r1-1"));
  pub.guardarManual(d, "r1-0", 2000, 4); pub.guardarManual(d, "r1-1", 2000, 8);
  const r: any = await pub.recogerResultados(d, en(9, 1));
  assert.deepEqual(r.ventanas.map((v: any) => [v.id, v.impresiones, v.clics, Math.round(v.ctr * 1000)]), [["r1-0", 2000, 80, 40], ["r1-1", 2000, 160, 80]]);
  assert.equal(r.sugerencias["1"].ganador, "finales/a-2.png||T1");
  assert.equal(JSON.parse(readFileSync(resolve(d, "publicacion/ab_resultados.json"), "utf8")).ventanas.length, 2);
  f.fallaAnalytics = true; const s: any = await pub.recogerResultados(d, en(9, 1)); f.fallaAnalytics = false;
  assert.match(s.errorAnalytics, /500/); assert.equal(s.sugerencias["1"].ganador, "finales/a-2.png||T1"); // sin vistas, las cifras de Studio bastan
  assert.throws(() => pub.guardarManual(d, "nope", 1, 1), /no está en el plan/);
  assert.throws(() => pub.guardarManual(d, "r1-0", 1.5, 1), /entero/);
  assert.throws(() => pub.guardarManual(d, "r1-0", 10, 150), /entre 0 y 100/);
});

test("mientras YouTube procesa el video, miniatura y título esperan; si ignora un cambio, falla en vez de fingir éxito", async () => {
  const d = proyecto(); aprobado(d);
  f.procesando = true;
  const r1 = await pub.ejecutarVencidos(d, en(-1));
  assert.deepEqual(r1.map((x) => [x.id, x.resultado]), [["subir-video", "hecho"], ["subir-corto", "hecho"], ["r1-0-miniatura", "espera"], ["r1-0-titulo", "espera"]]);
  f.procesando = false;
  assert.deepEqual((await pub.ejecutarVencidos(d, en(-1))).map((x) => x.resultado), ["hecho", "hecho"]);
  f.ignorarTitulo = true; await assert.rejects(pub.aplicarGanador(d, "finales/a-2.png||T1", en(10)), /no aplicó el cambio de título/); f.ignorarTitulo = false;
});

test("aplicar ganador cambia miniatura y título y lo anota en el plan de rondas", async () => {
  const d = proyecto(); aprobado(d); await pub.ejecutarVencidos(d, en(-1)); llamadas.length = 0;
  await pub.aplicarGanador(d, "finales/a-2.png||T1", en(10));
  assert.equal(llamadas.filter((l) => l.u.includes("thumbnails")).length, 1);
  assert.equal(JSON.parse(readFileSync(resolve(d, "miniaturas/plan_ab.json"), "utf8")).resultados["1"].ganadora, "finales/a-2.png||T1");
  await assert.rejects(pub.aplicarGanador(d, "finales/a-1.png||Inventado", en(10)), /no está en el plan/);
});
