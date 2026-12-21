import React, { useMemo, useState } from "react";
import { copiar, post, type Datos, type Disp, type TituloIA } from "./datos";

export const DISP: { id: Disp; letra: string; nombre: string; linea: string }[] = [
  { id: "curiosity", letra: "C", nombre: "Curiosity", linea: "Intriga y novedad: un loop abierto que obliga a saber." },
  { id: "longing", letra: "L", nombre: "Longing", linea: "Deseo: te acerca a la meta de quien mira." },
  { id: "insecurity", letra: "I", nombre: "Insecurity", linea: "Dolor: te saca de un problema, duda o error." },
  { id: "connection", letra: "C", nombre: "Connection", linea: "«Yo lo viví»: historia personal y verdad cruda." },
  { id: "knowledge", letra: "K", nombre: "Knowledge", linea: "Autoridad: método probado, cifras, experiencia." },
];

export function Copiable({ texto, etiqueta }: { texto: string; etiqueta?: string }) {
  const [ok, setOk] = useState(false);
  return <button className="mini" onClick={() => { void copiar(texto); setOk(true); setTimeout(() => setOk(false), 1400); }}>{ok ? "✓ Copiado" : etiqueta ?? "Copiar"}</button>;
}

function FilaTitulo({ t, ab, principal, lleno, onAb, onPrincipal }: { t: TituloIA; ab: boolean; principal: boolean; lleno: boolean; onAb: () => void; onPrincipal: () => void }) {
  return (
    <li className={`titulo-ia ${ab ? "elegido" : ""}`}>
      <div className="texto">
        <b>{t.titulo}</b>
        <small>{t.por_que} · plantilla nº {t.plantilla}</small>
        <span className="chips">{t.disparadores.map((x) => <i key={x} className={`disp ${x}`}>{DISP.find((d) => d.id === x)?.nombre}</i>)}</span>
      </div>
      <div className="acciones">
        <Copiable texto={t.titulo} />
        <button className={`mini ${ab ? "sel" : ""}`} disabled={!ab && lleno} title={!ab && lleno ? "Ya tienes 3 títulos para el A/B" : "Candidato para el A/B (2–3)"} onClick={onAb}>{ab ? "✓ A/B" : "+ A/B"}</button>
        {ab && <button className={`mini ${principal ? "sel" : ""}`} onClick={onPrincipal} title="Da el nombre al proyecto y alimenta el brief de miniaturas">{principal ? "★ Principal" : "☆ Hacer principal"}</button>}
      </div>
    </li>
  );
}

export function Titulos({ d, recargar }: { d: Datos; recargar: () => void }) {
  const [sel, setSel] = useState<Disp[]>(d.pedido?.disparadores ?? []);
  const [estado, setEstado] = useState<"" | "generando" | string>("");
  const lotes = d.titulos?.lotes ?? [];
  const elegido = d.proyecto?.titulo_elegido;
  const abLista = d.proyecto?.titulos_ab ?? (elegido ? [elegido] : []);
  const [errorAb, setErrorAb] = useState("");
  const guardarAb = async (titulos: string[], principal: string) => {
    setErrorAb("");
    try {
      if (titulos.length >= 2) await post(`/api/trabajos/${d.slug}/titulos-ab`, { titulos, principal });
      else { await post(`/api/trabajos/${d.slug}/titulos-ab`, { titulos: [] }); if (titulos[0]) await post(`/api/trabajos/${d.slug}/titulo-elegido`, { titulo: titulos[0] }); }
      recargar();
    } catch (e) { setErrorAb((e as Error).message); }
  };
  const alternarAb = (t: string) => {
    if (abLista.includes(t)) { if (abLista.length > 1) void guardarAb(abLista.filter((x) => x !== t), elegido && elegido !== t ? elegido : abLista.find((x) => x !== t)!); return; }
    void guardarAb([...abLista, t].slice(0, 3), elegido ?? t);
  };
  const seccion = useMemo(() => Object.fromEntries((d.paquete ?? "").split(/^## /m).slice(1).map((s) => { const [t, ...c] = s.split("\n"); return [t.trim(), c.join("\n").trim()]; })), [d.paquete]);
  const alternar = async (id: Disp) => {
    const n = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id];
    setSel(n); await post(`/api/trabajos/${d.slug}/pedido`, { disparadores: n });
  };
  const generar = async () => {
    setEstado("generando");
    try { await post(`/api/trabajos/${d.slug}/titulos/generar`, { disparadores: sel }); setEstado(""); recargar(); }
    catch (e) { setEstado((e as Error).message); }
  };
  const peticion = `Genera 3 títulos nuevos para ${d.slug} con el marco C.L.I.C.K. (directivas/marcos/). Disparadores: ${sel.length ? sel.join(", ") : "elige tú"}. Cita el número de plantilla y guarda el lote en trabajo/${d.slug}/titulos.json (tipo "pedido").`;
  const descripcion = Object.entries(seccion).find(([k]) => k.startsWith("Descripción"))?.[1];
  const linkedin = Object.entries(seccion).find(([k]) => k.startsWith("Post de LinkedIn"))?.[1];
  const notas = Object.entries(seccion).find(([k]) => k.startsWith("Notas"))?.[1];

  return (
    <div className="titulos">
      <section className="panel-tarjeta">
        <h2>Títulos</h2>
        <p className="nota">Tres propuestas con el marco C.L.I.C.K. (cada una cita su plantilla). Elige de 2 a 3 para el A/B ({abLista.length}/3) y marca uno como principal: ese da el nombre al proyecto y alimenta el brief de miniaturas. Luego combínalos con las miniaturas en la pestaña Miniaturas.</p>
        {errorAb && <div className="aviso">{errorAb}</div>}
        {!lotes.length && <p className="nota">Aún no hay títulos con el marco. Pídelos en el chat o genéralos abajo.</p>}
        {lotes.map((l, i) => (
          <div key={i} className="lote">
            <h4>{l.tipo === "default" ? "Sugerencias de Claude" : `Pedido · ${(l.disparadores ?? []).map((x) => DISP.find((d) => d.id === x)?.nombre).join(" + ") || "libre"}`}{l.modelo && <small> · {l.modelo}</small>}</h4>
            <ul>{l.titulos.map((t) => <FilaTitulo key={t.titulo} t={t} ab={abLista.includes(t.titulo)} principal={elegido === t.titulo} lleno={abLista.length >= 3}
              onAb={() => alternarAb(t.titulo)} onPrincipal={() => { if (abLista.length >= 2) void guardarAb(abLista, t.titulo); }} />)}</ul>
          </div>
        ))}
      </section>

      <section className="panel-tarjeta">
        <h2>Generar otros 3 por disparador</h2>
        <p className="nota">Elige qué debe activar el clic; se generan 3 títulos nuevos con esos disparadores.</p>
        <div className="disparadores">
          {DISP.map((x) => (
            <button key={x.id} className={`disparador ${x.id} ${sel.includes(x.id) ? "sel" : ""}`} onClick={() => void alternar(x.id)} aria-pressed={sel.includes(x.id)}>
              <b>{x.letra}</b><span><strong>{x.nombre}</strong><small>{x.linea}</small></span>
            </button>
          ))}
        </div>
        <div className="fila-acciones">
          <button className="primario" disabled={estado === "generando"} onClick={() => void generar()}>{estado === "generando" ? "Generando…" : "Generar 3 títulos"}</button>
          <Copiable texto={peticion} etiqueta="Copiar petición (para Claude)" />
          <small className="nota">Usa OpenRouter (Ajustes). Solo se envía texto.</small>
        </div>
        {estado && estado !== "generando" && <div className="aviso">{estado}</div>}
      </section>

      <div className="dos-col">
        <section className="panel-tarjeta">
          <h2>Descripción <Copiable texto={descripcion ?? ""} /></h2>
          {descripcion ? <pre className="bloque">{descripcion}</pre> : <p className="nota">Aún no hay descripción.</p>}
        </section>
        <section className="panel-tarjeta">
          <h2>Post de LinkedIn <Copiable texto={(linkedin ?? "")} /></h2>
          {linkedin ? <pre className="bloque">{linkedin}</pre> : <p className="nota">Aún no hay borrador.</p>}
        </section>
      </div>
      {notas && <section className="panel-tarjeta"><h2>Notas</h2><pre className="bloque suave">{notas}</pre></section>}
    </div>
  );
}
