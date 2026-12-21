import React, { useEffect, useState } from "react";
import { mmss, post, type Clip, type Datos } from "./datos";

type Pista = { id: string; vibe: string; archivo: string | null; bpm: number; nota: string };
const ESTADOS: Record<string, string> = { propuesto: "Propuesto", aprobado: "Aprobado · listo para renderizar", descartado: "Descartado" };

function Musica({ c, d, pistas, recargar }: { c: Clip; d: Datos; pistas: Pista[]; recargar: () => void }) {
  const [error, setError] = useState("");
  const plan = d.shorts?.[c.nombre];
  if (!plan) return null; // sin plan del Short aún no hay qué mezclar
  const actual = plan.musica?.archivo ?? "";
  const db = plan.musica?.db ?? -18;
  const guardar = async (archivo: string, nuevo: number) => {
    try { setError(""); await post(`/api/trabajos/${d.slug}/short-plan`, { nombre: c.nombre, archivo, db: nuevo }); recargar(); } catch (e) { setError((e as Error).message); }
  };
  const pista = pistas.find((p) => p.archivo === actual);
  return (
    <div className="musica">
      <label>Música (vibe)
        <select value={actual} onChange={(e) => void guardar(e.target.value, db)}>
          {!actual && <option value="">Sin elegir</option>}
          {pistas.map((p) => <option key={p.id} value={p.archivo ?? ""} disabled={!p.archivo}>{p.vibe} · {p.bpm} bpm{p.archivo ? "" : " (pendiente de generar)"}</option>)}
        </select>
      </label>
      <label>Bajo la voz: {Math.abs(db)} dB
        <input type="range" min={-30} max={-8} value={db} onChange={(e) => void guardar(actual, Number(e.target.value))} disabled={!actual} />
      </label>
      {actual && <audio controls preload="none" src={`/${actual}`} />}
      <small>{pista?.nota ?? "Elige una pista del catálogo."} Un vibe nuevo lo genera Kie.ai (cuesta créditos): pídemelo y confirmo el gasto contigo antes.</small>
      {error && <small className="error">{error}</small>}
    </div>
  );
}

function Tarjeta({ c, d, recargar, pistas }: { c: Clip; d: Datos; recargar: () => void; pistas: Pista[] }) {
  const estado = d.clipsEstado?.[c.nombre]?.estado ?? c.estado ?? "propuesto";
  const archivo = `clips/${c.nombre}.mp4`;
  const hecho = Boolean(d.archivos[archivo]);
  const fuente = d.archivos["original.mp4"] ? `/media/${d.slug}/original.mp4#t=${c.inicio},${c.fin}` : "";
  const texto = d.transcripcion.filter((s) => s.fin > c.inicio && s.inicio < c.fin).map((s) => s.texto.trim()).join(" ");
  const poner = async (e: string) => { await post(`/api/trabajos/${d.slug}/clips-estado`, { nombre: c.nombre, estado: e }); recargar(); };
  return (
    <article className={`short ${estado}`}>
      <header>
        <div><h3>{c.nombre}</h3><small>{mmss(c.inicio)}–{mmss(c.fin)} · {(c.fin - c.inicio).toFixed(0)} s</small></div>
        <span className={`estado ${estado}`}>{hecho ? "Renderizado" : ESTADOS[estado]}</span>
      </header>
      {c.gancho && <p className="gancho">“{c.gancho}”</p>}
      <dl>
        {c.promesa && <><dt>Promesa</dt><dd>{c.promesa}</dd></>}
        {c.cierre && <><dt>Cierre</dt><dd>{c.cierre}</dd></>}
        {c.razon && <><dt>Por qué funciona</dt><dd>{c.razon}</dd></>}
      </dl>
      {!c.gancho && <p className="cita">“{texto.slice(0, 180)}…”</p>}
      {hecho ? <video className="corto" src={`/media/${d.slug}/${archivo}`} controls preload="metadata" />
        : fuente && <video className="previo" src={fuente} controls preload="none" />}
      <Musica c={c} d={d} pistas={pistas} recargar={recargar} />
      <footer>
        {estado !== "aprobado" && <button className="primario" onClick={() => void poner("aprobado")}>Dar banderazo</button>}
        {estado === "aprobado" && <button onClick={() => void poner("propuesto")}>Quitar aprobación</button>}
        {estado !== "descartado" ? <button onClick={() => void poner("descartado")}>Descartar</button> : <button onClick={() => void poner("propuesto")}>Recuperar</button>}
      </footer>
    </article>
  );
}

export function Shorts({ d, recargar }: { d: Datos; recargar: () => void }) {
  const lista = d.clips ?? [];
  const [pistas, setPistas] = useState<Pista[]>([]);
  useEffect(() => { fetch("/musica/catalogo.json").then((r) => (r.ok ? r.json() : [])).then(setPistas).catch(() => setPistas([])); }, []);
  const aprobados = lista.filter((c) => (d.clipsEstado?.[c.nombre]?.estado ?? c.estado) === "aprobado");
  return (
    <section className="shorts">
      <div className="titulo-seccion">
        <h2>Shorts propuestos <small>{lista.length}</small></h2>
        <p>Nada se renderiza hasta que des el banderazo. {aprobados.length ? <b>{aprobados.length} aprobado(s): pídeme renderizar.</b> : "Aprueba los que quieras y dime “renderiza los aprobados”."}</p>
      </div>
      {!lista.length ? <div className="vacio">Aún no hay propuesta de Shorts.</div> : <div className="cuadricula shorts-grid">{lista.map((c) => <Tarjeta key={c.nombre} c={c} d={d} recargar={recargar} pistas={pistas} />)}</div>}
    </section>
  );
}
