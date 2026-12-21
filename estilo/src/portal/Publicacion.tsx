import React, { useEffect, useState } from "react";
import { Copiable } from "./Titulos";
import { post, type AccionPub, type Datos, type PlanPub } from "./datos";
import { SelectorFecha, type Marca } from "./SelectorFecha";
import { Leyenda, Semaforo, type Luz } from "./Semaforo";
import { claveDia } from "../../fechas";
import { Hashtags } from "./Hashtags";

const cuando = (iso: string | null) => (iso ? new Date(iso).toLocaleString("es", { dateStyle: "medium", timeStyle: "short" }) : "al ejecutar");
const miniUrl = (d: Datos, ruta: string) => `/media/${d.slug}/miniaturas/${ruta}`;
const partir = (combo: string) => { const i = combo.indexOf("||"); return { miniatura: combo.slice(0, i), titulo: combo.slice(i + 2) }; };
const describir = (a: AccionPub) => a.tipo === "subir_video" ? "Subir el video (privado, programado)" : a.tipo === "subir_short" ? `Subir Short «${a.clip}» (privado, programado)` : a.tipo === "miniatura" ? `Poner miniatura ${a.archivo?.split("/")[1]}` : `Cambiar título a «${a.titulo}»`;

/** Estado de una acción del plan como semáforo: verde hecho · azul en curso · ámbar atrasada/por ejecutar · rojo error · gris pendiente. */
export function luzDe(a: AccionPub, st: { estado: string } | undefined, aprobado: boolean, ejecutando: boolean, ahora = Date.now()): [Luz, string] {
  if (st?.estado === "hecho") return ["verde", "Hecho"];
  if (st?.estado === "omitido") return ["omitido", "Omitido"];
  if (st?.estado === "error") return ["rojo", "Error"];
  if (st?.estado === "atrasado") return ["ambar", "Atrasado"];
  if (st?.estado === "en-curso") return ejecutando ? ["azul", "En curso"] : ["ambar", "Interrumpido"];
  if (!aprobado) return ["gris", "Sin aprobar"];
  if (a.cuando && Date.parse(a.cuando) > ahora) return ["gris", "Programado"];
  return ["ambar", "Por ejecutar"];
}

export function Publicacion({ d, recargar }: { d: Datos; recargar: () => void }) {
  const p = d.publicacion, plan = p.plan;
  const [yt, setYt] = useState<{ verificado: boolean; canal: string } | null>(null);
  const [aviso, setAviso] = useState(""); const [ocupado, setOcupado] = useState(false);
  const [borrador, setBorrador] = useState<PlanPub | null>(null);
  const [manual, setManual] = useState("");
  useEffect(() => { fetch("/api/ajustes").then((r) => r.json()).then((x) => setYt(x.youtube)).catch(() => {}); }, []);
  useEffect(() => { setBorrador(plan ? structuredClone(plan) : null); }, [plan?.aprobado_hash, plan?.video.publishAt, plan?.acciones.length, d.slug, p.hash]);
  const hacer = async (f: () => Promise<unknown>, ok = "") => { setOcupado(true); setAviso(""); try { await f(); if (ok) setAviso(ok); recargar(); } catch (e) { setAviso((e as Error).message); } finally { setOcupado(false); } };
  const u = (accion: string, cuerpo: unknown = {}) => post(`/api/trabajos/${d.slug}/publicacion/${accion}`, cuerpo);

  const aprobadosShorts = Object.entries(d.clipsEstado ?? {}).filter(([, v]) => (typeof v === "string" ? v : v?.estado) === "aprobado").map(([k]) => k);
  const g = d.miniaturas.ganadores;
  const lista: [string, boolean, string][] = [
    ["Video final", Boolean(d.archivos["final_graficos.mp4"] || d.archivos["final.mp4"]), "Renderiza el video"],
    ["Título principal", Boolean(d.proyecto?.titulo_elegido), "Elígelo en Títulos y paquete"],
    ["Descripción", Boolean(d.paquete?.includes("## Descripción")), "Falta en paquete.md"],
    ["Miniatura final ganadora", g.finales.length > 0, "Marca una en Miniaturas"],
    [`Shorts aprobados (${aprobadosShorts.length})`, aprobadosShorts.length > 0, "Opcional: aprueba Shorts"],
  ];
  const sinCambios = borrador && plan && JSON.stringify({ v: borrador.video, s: borrador.shorts, n: borrador.ventana_dias }) === JSON.stringify({ v: plan.video, s: plan.shorts, n: plan.ventana_dias });
  const items = p.estado.items;
  const problemas = plan?.acciones.filter((a) => items[a.id]?.estado === "atrasado" || items[a.id]?.estado === "error") ?? [];
  const res = p.resultados;
  const marcas: Record<string, Marca[]> = {};
  const marca = (iso: string | null | undefined, m: Marca) => { if (iso) (marcas[claveDia(new Date(iso))] ??= []).push(m); };
  if (plan) { marca(plan.video.publishAt, "video"); plan.shorts.forEach((x) => marca(x.publishAt, "short")); plan.acciones.forEach((a) => { if (a.tipo === "miniatura" || a.tipo === "titulo") marca(a.cuando, "ab"); }); }
  const cuentas: Partial<Record<Luz, number>> = {};
  for (const a of plan?.acciones ?? []) { const l = luzDe(a, items[a.id], p.vigente, p.ejecutando)[0]; cuentas[l] = (cuentas[l] ?? 0) + 1; }

  return (
    <div className="publicacion">
      <section className="panel-tarjeta">
        <h2>Publicación en YouTube</h2>
        <p className="nota">Armas un calendario, lo apruebas una vez y solo se ejecuta lo que aparece en él. Todo se sube como <b>privado</b> y YouTube lo publica en la fecha programada. Cualquier cambio al plan pide aprobar de nuevo.</p>
        <p>{yt?.verificado ? <span className="palomita ok">✓ YouTube verificado · {yt.canal}</span> : <span className="palomita">○ YouTube sin verificar — <a href="#/ajustes">conéctalo en Ajustes</a></span>}</p>
        <ul className="lista-verif">{lista.map(([n, ok, ayuda]) => <li key={n} className={ok ? "ok" : ""}>{ok ? "✓" : "○"} {n}{!ok && <small> · {ayuda}</small>}</li>)}</ul>
        {aviso && <div className={aviso.startsWith("✓") ? "aviso ok" : "aviso"}>{aviso}</div>}
      </section>

      <section className="panel-tarjeta">
        <h2>1 · Calendario</h2>
        {!plan || !borrador ? (
          <div className="fila-acciones"><button className="primario" disabled={ocupado || !lista.slice(0, 4).every(([, ok]) => ok)} onClick={() => void hacer(() => u("plan"))}>Armar plan desde el paquete</button><small className="nota">Toma el título principal, la descripción, la miniatura ganadora, los Shorts aprobados y el plan de rondas A/B.</small></div>
        ) : (<>
          <div className="plan-video">
            <label>Título del video<input value={borrador.video.titulo} maxLength={100} onChange={(e) => setBorrador({ ...borrador, video: { ...borrador.video, titulo: e.target.value } })} /></label>
            <div className="campo"><span>Publicación (hora local)</span><SelectorFecha etiqueta="Publicación del video" valor={borrador.video.publishAt} marcas={marcas} minimo={new Date()} onChange={(iso) => setBorrador({ ...borrador, video: { ...borrador.video, publishAt: iso } })} /></div>
            <label>Cada ventana del A/B dura<select value={borrador.ventana_dias} onChange={(e) => setBorrador({ ...borrador, ventana_dias: Number(e.target.value) })}>{[2, 3, 4, 5, 7].map((n) => <option key={n} value={n}>{n} días</option>)}</select></label>
            <label className="ancho">Descripción<textarea rows={5} value={borrador.video.descripcion} onChange={(e) => setBorrador({ ...borrador, video: { ...borrador.video, descripcion: e.target.value } })} /></label>
            <div className="miniatura-plan"><img src={miniUrl(d, borrador.video.miniatura)} alt="Miniatura inicial" /><small>Miniatura inicial · {borrador.video.miniatura.split("/")[1]}</small></div>
          </div>
          {borrador.shorts.length > 0 && <><h4>Shorts (uno por fecha)</h4>{borrador.shorts.map((s, i) => (
            <div key={s.clip} className="plan-short">
              <b>{s.clip}</b>
              <input value={s.titulo} maxLength={100} onChange={(e) => setBorrador({ ...borrador, shorts: borrador.shorts.map((x, j) => (j === i ? { ...x, titulo: e.target.value } : x)) })} />
              <SelectorFecha etiqueta={`Publicación del Short ${s.clip}`} valor={s.publishAt} marcas={marcas} minimo={new Date()} onChange={(iso) => setBorrador({ ...borrador, shorts: borrador.shorts.map((x, j) => (j === i ? { ...x, publishAt: iso } : x)) })} />
            </div>))}</>}
          <div className="fila-acciones">
            <button disabled={ocupado || Boolean(sinCambios)} onClick={() => void hacer(() => u("editar", borrador), "Guardado. Revisa el calendario y apruébalo de nuevo.")}>Guardar cambios</button>
            <button disabled={ocupado} onClick={() => void hacer(() => u("plan"), "Calendario regenerado con lo último de títulos, miniaturas y Shorts; aprueba de nuevo.")}>Regenerar desde el paquete</button>
          </div>
          <Leyenda cuentas={cuentas} />
          <table className="calendario"><thead><tr><th>Cuándo</th><th>Qué pasa</th><th>Estado</th></tr></thead><tbody>
            {[...plan.acciones].sort((a, b) => (a.cuando ? Date.parse(a.cuando) : 0) - (b.cuando ? Date.parse(b.cuando) : 0)).map((a) => (
              <tr key={a.id} className={items[a.id]?.estado ?? ""}><td>{cuando(a.cuando)}</td><td>{describir(a)}</td><td>{(() => { const [luz, texto] = luzDe(a, items[a.id], p.vigente, p.ejecutando); return <Semaforo luz={luz} texto={texto} />; })()}{items[a.id]?.error && <small> · {items[a.id]!.error}</small>}</td></tr>))}
            <tr><td>{cuando(plan.video.publishAt)}</td><td>YouTube publica el video (lo ejecuta YouTube, no esta máquina)</td><td><Semaforo luz={Date.parse(plan.video.publishAt) <= Date.now() && p.estado.videoId ? "verde" : "gris"} texto={Date.parse(plan.video.publishAt) <= Date.now() && p.estado.videoId ? "Publicado por YouTube" : "Programado"} pulso={false} /></td></tr>
          </tbody></table>
        </>)}
      </section>

      {plan && <Hashtags slug={d.slug} plan={plan} p={p} listoParaAplicar={Boolean(sinCambios)} ocupado={ocupado} hacer={hacer} u={u} hayBrief={Boolean(d.miniaturas.brief)} />}

      {plan && <section className="panel-tarjeta">
        <h2>3 · Aprobar y ejecutar</h2>
        {p.vigente ? <div className="aviso ok">✓ Plan aprobado ({plan.aprobado_en ? new Date(plan.aprobado_en).toLocaleString("es") : ""}). Se ejecuta exactamente lo del calendario.</div>
          : <p className="nota">Al aprobar autorizas <b>solo</b> las {plan.acciones.length} acciones del calendario de arriba{sinCambios ? "" : " (guarda los cambios primero)"}.</p>}
        <div className="fila-acciones">
          <button className="primario" disabled={ocupado || p.vigente || !sinCambios || !yt?.verificado} onClick={() => { if (confirm(`¿Aprobar el plan? Se subirá a YouTube como privado y programado para ${cuando(plan.video.publishAt)}, con ${plan.shorts.length} Short(s) y ${plan.acciones.filter((a) => a.cuando).length} cambio(s) de miniatura/título programados.`)) void hacer(() => u("aprobar", { hash: p.hash }), "✓ Plan aprobado."); }}>Aprobar plan</button>
          <button disabled={ocupado || !p.vigente || !yt?.verificado} onClick={() => void hacer(() => u("ejecutar"), "Ejecutando… mira la barra de progreso arriba.")}>Subir y ejecutar lo vencido ahora</button>
          <small className="nota">La rotación a fechas futuras la hace el planificador: en una terminal, <code>cd estilo && npm run planificador</code> (déjalo abierto).</small>
        </div>
        {problemas.length > 0 && <div className="aviso">
          <b>Requieren tu atención</b>
          {problemas.map((a) => <div key={a.id} className="fila-acciones"><span>{describir(a)} · {items[a.id]!.estado}{items[a.id]!.error ? ` · ${items[a.id]!.error}` : ""}</span>
            <button className="mini" disabled={ocupado} onClick={() => void hacer(() => u("ejecutarid", { id: a.id }), "Ejecutando…")}>Ejecutar ahora</button></div>)}
          {problemas.some((a) => items[a.id]!.estado === "atrasado") && <button className="mini" disabled={ocupado} onClick={() => { if (confirm("Reprogramar corre las rotaciones pendientes y exige aprobar de nuevo. ¿Seguir?")) void hacer(() => u("reprogramar"), "Reprogramado. Aprueba el plan de nuevo."); }}>Reprogramar rotaciones pendientes</button>}
        </div>}
        <details><summary>Ya subí el video a mano en Studio</summary>
          <div className="fila-acciones"><input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="ID del video (los ~11 caracteres de la URL)" /><button disabled={ocupado || !manual} onClick={() => void hacer(() => u("videoexistente", { videoId: manual }), "✓ Video vinculado. El módulo gestionará su miniatura, título y monitoreo.")}>Usar este video</button></div>
        </details>
        {p.estado.videoId && <p className="nota">Video en YouTube: <code>{p.estado.videoId}</code> <Copiable texto={`https://youtu.be/${p.estado.videoId}`} etiqueta="Copiar enlace" /></p>}
      </section>}

      {plan && p.estado.videoId && <Monitoreo d={d} plan={plan} ocupado={ocupado} hacer={hacer} u={u} />}
    </div>
  );
}

function Monitoreo({ d, plan, ocupado, hacer, u }: { d: Datos; plan: PlanPub; ocupado: boolean; hacer: (f: () => Promise<unknown>, ok?: string) => Promise<void>; u: (a: string, c?: unknown) => Promise<any> }) {
  const p = d.publicacion, res = p.resultados;
  const cerradas = plan.ventanas.filter((v) => Date.parse(v.hasta) <= Date.now());
  const [campos, setCampos] = useState<Record<string, { i: string; c: string }>>({});
  const valor = (id: string) => campos[id] ?? { i: p.manual[id] ? String(p.manual[id].impresiones) : "", c: p.manual[id] ? String(p.manual[id].ctr) : "" };
  return (
    <section className="panel-tarjeta">
      <h2>4 · Monitoreo del A/B</h2>
      <p className="nota"><b>YouTube no entrega impresiones ni CTR de miniatura por su API.</b> Cuando cierre cada ventana, abre Studio → Analytics → Alcance de este video, pon el rango de fechas de la ventana y copia <b>Impresiones</b> y <b>CTR de las impresiones</b> aquí. Las vistas sí se leen solas (con 2–3 días de retraso). Las ventanas comparan días distintos (distinto tráfico): es una guía, no una prueba definitiva.</p>
      <div className="fila-acciones"><button disabled={ocupado} onClick={() => void hacer(() => u("resultados"), "Resultados actualizados.")}>Leer vistas y calcular</button>{res && <small>Actualizado: {new Date(res.actualizado).toLocaleString("es")}</small>}</div>
      {res?.errorAnalytics && <p className="aviso">No pude leer las vistas de Analytics ({res.errorAnalytics}); las cifras de Studio bastan para comparar.</p>}
      {!cerradas.length && <p className="nota">Aún no se cierra ninguna ventana. La primera termina el {plan.ventanas[0] ? new Date(plan.ventanas[0].hasta).toLocaleString("es", { dateStyle: "medium", timeStyle: "short" }) : "—"}.</p>}
      {cerradas.length > 0 && <table className="calendario"><thead><tr><th>Ventana (rango para Studio)</th><th>Combinación</th><th>Vistas</th><th>Impresiones</th><th>CTR %</th><th></th></tr></thead><tbody>
        {cerradas.map((v) => { const c = partir(v.combo), r = res?.ventanas.find((x) => x.id === v.id), val = valor(v.id); return (
          <tr key={v.id}><td>R{v.ronda} · {new Date(v.desde).toLocaleDateString("es")} → {new Date(v.hasta).toLocaleDateString("es")}</td>
            <td className="celda-combo"><img src={miniUrl(d, c.miniatura)} alt="" /><span>{c.titulo}</span></td>
            <td>{r ? `${r.vistas.toLocaleString("es")}${r.vistasProvisionales ? " (provisional)" : ""}` : "—"}</td>
            <td><input className="num" inputMode="numeric" value={val.i} onChange={(e) => setCampos({ ...campos, [v.id]: { ...val, i: e.target.value } })} placeholder="p. ej. 2400" /></td>
            <td><input className="num" inputMode="decimal" value={val.c} onChange={(e) => setCampos({ ...campos, [v.id]: { ...val, c: e.target.value.replace(",", ".") } })} placeholder="p. ej. 4.5" /></td>
            <td><button className="mini" disabled={ocupado || !val.i || !val.c} onClick={() => void hacer(() => u("manual", { ventana: v.id, impresiones: Number(val.i), ctr: Number(val.c) }), "✓ Guardado. Pulsa «Leer vistas y calcular» para actualizar el ranking.")}>Guardar</button></td></tr>); })}
      </tbody></table>}
      {res && Object.entries(res.sugerencias).map(([ronda, s]) => (
        <div key={ronda} className="sugerencia"><b>Ronda {ronda}:</b> {s.ganador ? <>Ganador sugerido <b>{partir(s.ganador).titulo}</b> con {partir(s.ganador).miniatura.split("/")[1]}. </> : "Sin ganador claro. "}<small>{s.motivo}</small>
          {s.resultados.length > 0 && <div className="fila-acciones">{s.resultados.map((r) => <button key={r.id} className="mini" disabled={ocupado} onClick={() => { if (confirm(`¿Aplicar esta combinación al video?\n\n${partir(r.id).titulo}\nMiniatura ${partir(r.id).miniatura.split("/")[1]}`)) void hacer(() => u("ganador", { combo: r.id }), "✓ Ganador aplicado en YouTube."); }}>Aplicar: {partir(r.id).miniatura.split("/")[1]} ({(r.ctr * 100).toFixed(1)} %)</button>)}</div>}</div>
      ))}
    </section>
  );
}
