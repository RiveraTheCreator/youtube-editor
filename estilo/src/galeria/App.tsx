import { Player, type PlayerRef } from "@remotion/player";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { GRUPOS, REGISTRO, type Entrada, type Grupo } from "../registro";
import { FONDOS, MARCA_INICIAL, MOVIMIENTOS, PALETAS, PARES, TARJETAS, type Marca } from "../tipos";

const TODAS = REGISTRO.map((r) => r.id);

const PARAMS = new URLSearchParams(window.location.search);

/** Miniatura en un fotograma representativo; se anima al pasar el cursor (o siempre, si `grande`). */
function Vista({ e, marca, grande }: { e: Entrada; marca: Marca; grande?: boolean }) {
  const ref = useRef<PlayerRef>(null);
  const poster = Math.min(e.frames - 1, PARAMS.has("f") ? Number(PARAMS.get("f")) : Math.round(e.frames * 0.72));
  const mostrarCara = marca.recuadroCara && !e.transparente && e.id !== "plano";
  const entrar = () => { if (!grande) { ref.current?.seekTo(0); ref.current?.play(); } };
  const salir = () => { if (!grande) { ref.current?.pause(); ref.current?.seekTo(poster); } };
  return (
    <div className={`vista ${e.transparente ? "damero" : ""}`} onMouseEnter={entrar} onMouseLeave={salir}>
      <Player
        ref={ref} component={e.componente} inputProps={{ marca }} durationInFrames={e.frames} fps={30}
        compositionWidth={1920} compositionHeight={1080} style={{ width: "100%" }}
        initialFrame={grande && !PARAMS.has("f") ? 0 : poster} loop autoPlay={!!grande && !PARAMS.has("f")} controls={grande} acknowledgeRemotionLicense
      />
      {mostrarCara && <div className="cara" title="Recuadro de cara (marcador de posición)" />}
    </div>
  );
}

type Tarjeta = { id: string; nombre: string; tier: string; proposito: string; archivo: string; slots: string[]; alfa: boolean };

/** Tarjeta HyperFrames: el HTML real (1920×1080, GSAP) en un iframe escalado, con tus tokens de marca. */
function VistaHf({ c, grande }: { c: Tarjeta; grande?: boolean }) {
  const caja = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0.2);
  const [n, setN] = useState(0);
  useEffect(() => {
    const f = () => caja.current && setK(caja.current.clientWidth / 1920);
    f(); const o = new ResizeObserver(f); if (caja.current) o.observe(caja.current); return () => o.disconnect();
  }, []);
  return (
    <div className={`vista ${c.alfa ? "damero" : ""}`} ref={caja} style={{ aspectRatio: "16/9", overflow: "hidden", position: "relative" }} onMouseEnter={() => setN((x) => x + 1)}>
      <iframe key={n} title={c.id} src={`/hf/t/${c.archivo}`} loading="lazy" style={{ width: 1920, height: 1080, border: 0, transform: `scale(${k})`, transformOrigin: "0 0", pointerEvents: "none", background: "transparent" }} />
      {grande && <span className="sello-hf">HyperFrames · render en Modal</span>}
    </div>
  );
}

export function App() {
  const [marca, setMarca] = useState<Marca>({
    ...MARCA_INICIAL, categorias: TODAS,
    ...(Object.fromEntries(["paleta", "fuentes", "fondo", "tarjeta", "movimiento"].filter((k) => PARAMS.has(k)).map((k) => [k, PARAMS.get(k)])) as Partial<Marca>),
  });
  const [grupo, setGrupo] = useState<Grupo | "HyperFrames" | "Todas">("Todas");
  const [abierta, setAbierta] = useState<Entrada | null>(REGISTRO.find((r) => r.id === PARAMS.get("abrir")) ?? null);
  const [estado, setEstado] = useState("");
  const [busca, setBusca] = useState("");
  const [hf, setHf] = useState<Tarjeta[]>([]);
  const [abiertaHf, setAbiertaHf] = useState<Tarjeta | null>(null);
  useEffect(() => { fetch("/hf/catalogo.json").then((r) => r.json()).then(setHf).catch(() => {}); }, []);

  useEffect(() => {
    if (PARAMS.size) return; // con parámetros en la URL (pruebas) no se carga lo guardado
    fetch("/api/marca").then((r) => r.json()).then((m) => { if (m) setMarca({ ...MARCA_INICIAL, ...m }); }).catch(() => {});
  }, []);

  const cambiar = <K extends keyof Marca>(k: K, v: Marca[K]) => { setMarca((m) => ({ ...m, [k]: v })); setEstado(""); };
  const alternar = (id: string) => cambiar("categorias", marca.categorias.includes(id) ? marca.categorias.filter((x) => x !== id) : [...marca.categorias, id]);
  const q = busca.trim().toLowerCase();
  const visibles = useMemo(() => REGISTRO.filter((r) => (grupo === "Todas" || r.grupo === grupo) && (!q || `${r.nombre} ${r.descripcion} ${r.id}`.toLowerCase().includes(q))), [grupo, q]);
  const visiblesHf = useMemo(() => (grupo === "Todas" || grupo === "HyperFrames" ? hf.filter((c) => !q || `${c.nombre} ${c.proposito} ${c.id}`.toLowerCase().includes(q)) : []), [grupo, q, hf]);
  const paleta = PALETAS.find((p) => p.id === marca.paleta);

  async function guardar() {
    const r = await fetch("/api/marca", { method: "POST", body: JSON.stringify(marca) }).then((x) => x.json()).catch(() => ({ ok: false }));
    setEstado(r.ok ? `Guardado en estilo/marca.json · ${marca.categorias.length} categorías` : "No se pudo guardar");
  }

  return (
    <div className="estilos">
      <aside className="lateral">
        <h1>Tu estilo</h1>
        <p className="nota">Cada cambio se ve al instante en todas las animaciones (Remotion) y en las tarjetas HyperFrames.</p>
        <div className="resumen-marca" style={{ background: paleta?.fondo, color: paleta?.texto, borderColor: paleta?.borde }}>
          <b>Tu marca</b>
          <span>{paleta?.nombre} · {PARES.find((x) => x.id === marca.fuentes)?.nombre.split(" (")[0]}</span>
          <span>{marca.fondo} · tarjeta {marca.tarjeta} · movimiento {marca.movimiento}</span>
          <i style={{ background: paleta?.acento }} />
        </div>

        <h2>Paleta</h2>
        <div className="paletas">
          {PALETAS.map((p) => (
            <button key={p.id} className={marca.paleta === p.id ? "sel" : ""} title={p.nombre} onClick={() => cambiar("paleta", p.id)}>
              <span style={{ background: p.fondo }}><i style={{ background: p.tarjeta }} /><i style={{ background: p.acento }} /></span>{p.nombre}
            </button>
          ))}
        </div>

        <h2>Tipografías</h2>
        <select value={marca.fuentes} onChange={(e) => cambiar("fuentes", e.target.value)}>
          {PARES.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
        </select>

        <h2>Fondo</h2>
        <div className="fila">{FONDOS.map((f) => <button key={f.id} className={marca.fondo === f.id ? "sel" : ""} onClick={() => cambiar("fondo", f.id)}>{f.nombre}</button>)}</div>
        <h2>Tarjetas</h2>
        <div className="fila">{TARJETAS.map((f) => <button key={f.id} className={marca.tarjeta === f.id ? "sel" : ""} onClick={() => cambiar("tarjeta", f.id)}>{f.nombre}</button>)}</div>
        <h2>Movimiento</h2>
        <div className="fila">{MOVIMIENTOS.map((f) => <button key={f.id} className={marca.movimiento === f.id ? "sel" : ""} onClick={() => cambiar("movimiento", f.id)}>{f.nombre}</button>)}</div>

        <label className="chk"><input type="checkbox" checked={marca.recuadroCara} onChange={(e) => cambiar("recuadroCara", e.target.checked)} /> Recuadro de cara en los gráficos</label>

        <button className="guardar" onClick={guardar}>Guardar mi elección</button>
        <div className="estado">{estado}</div>
      </aside>

      <main>
        <div className="grupos">
          <input type="search" className="buscar" placeholder="Buscar animación…" value={busca} onChange={(e) => setBusca(e.target.value)} />
          {(["Todas", ...GRUPOS, "HyperFrames"] as const).map((g) => <button key={g} className={grupo === g ? "sel" : ""} onClick={() => setGrupo(g as never)}>{g}</button>)}
          <span className="cuenta">{marca.categorias.length} de {REGISTRO.length} elegidas</span>
        </div>
        <div className="rejilla">
          {visibles.map((e) => (
            <div key={e.id} className={`tarjeta ${marca.categorias.includes(e.id) ? "" : "off"}`}>
              <div onClick={() => setAbierta(e)} style={{ cursor: "zoom-in" }}><Vista e={e} marca={marca} /></div>
              <div className="pie">
                <label><input type="checkbox" checked={marca.categorias.includes(e.id)} onChange={() => alternar(e.id)} /> <b>{e.nombre}</b></label>
                <small>{e.grupo}</small>
                <p>{e.descripcion}</p>
              </div>
            </div>
          ))}
          {visiblesHf.map((c) => (
            <div key={c.id} className="tarjeta hf">
              <div onClick={() => setAbiertaHf(c)} style={{ cursor: "zoom-in" }}><VistaHf c={c} /></div>
              <div className="pie">
                <b>{c.nombre}</b><small>HyperFrames · {c.tier === "tier2" ? "sobre tu cara" : "pantalla completa"}</small>
                <p>Para Shorts. <code>{c.id}</code> · campos: {c.slots.join(", ")}</p>
              </div>
            </div>
          ))}
          {!visibles.length && !visiblesHf.length && <p className="nota">Nada coincide con la búsqueda.</p>}
        </div>
      </main>
      {abiertaHf && (
        <div className="modal" onClick={() => setAbiertaHf(null)}>
          <div onClick={(ev) => ev.stopPropagation()}>
            <VistaHf c={abiertaHf} grande />
            <p><b>{abiertaHf.nombre}</b> · pasa el cursor para repetir la animación <button onClick={() => setAbiertaHf(null)}>Cerrar</button></p>
          </div>
        </div>
      )}

      {abierta && (
        <div className="modal" onClick={() => setAbierta(null)}>
          <div onClick={(ev) => ev.stopPropagation()}>
            <Vista e={abierta} marca={marca} grande />
            <p><b>{abierta.nombre}</b> · {abierta.descripcion} <button onClick={() => setAbierta(null)}>Cerrar</button></p>
          </div>
        </div>
      )}
    </div>
  );
}
