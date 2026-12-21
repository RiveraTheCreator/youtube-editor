import React, { useEffect, useState } from "react";
import type { Aviso, Fase, Operacion, Sub } from "../../operacion";
import { FASE, NIVEL, hace, hora, useOperacion } from "./Avisos";
import { Semaforo, type Luz } from "./Semaforo";
import { hrefProyecto, type Vista } from "./router";

const LUZ: Record<Sub["estado"], Luz> = { hecho: "verde", "en-curso": "azul", "espera-usuario": "ambar", error: "rojo", pendiente: "gris" };
const TXT: Record<Sub["estado"], string> = { hecho: "Hecho", "en-curso": "En curso", "espera-usuario": "Te toca", error: "Atorado", pendiente: "Pendiente" };
const QUIEN = { script: "Script", claude: "Claude", tu: "Tú" } as const;
const dur = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : s >= 90 ? `${Math.round(s / 60)} min` : `${Math.max(1, Math.round(s))} s`);

function Anillo({ fraccion, etiqueta, estado }: { fraccion: number; etiqueta: string; estado: "ok" | "curso" | "espera" | "error" }) {
  const r = 46, c = 2 * Math.PI * r;
  return (
    <div className={`anillo ${estado}`} role="img" aria-label={`${Math.round(fraccion * 100)} % completado`}>
      <svg viewBox="0 0 112 112"><circle cx="56" cy="56" r={r} className="pista" /><circle cx="56" cy="56" r={r} className="avance" strokeDasharray={`${c * fraccion} ${c}`} transform="rotate(-90 56 56)" /></svg>
      <div><b>{Math.round(fraccion * 100)}<small>%</small></b><span>{etiqueta}</span></div>
    </div>
  );
}

function Estacion({ f, previa, elegida, alElegir }: { f: Fase; previa?: Fase; elegida: boolean; alElegir: () => void }) {
  const marca = f.estado === "hecho" ? "✓" : f.estado === "error" ? "✕" : f.estado === "espera-usuario" ? "!" : "";
  return (
    <button type="button" className={`estacion ${f.estado}${previa?.estado === "hecho" ? " previa-hecha" : ""}${elegida ? " elegida" : ""}`} aria-pressed={elegida} onClick={alElegir}
      aria-label={`${f.nombre}: ${TXT[f.estado]}, ${f.hechas} de ${f.total}`}>
      <span className="nodo"><span className="icono" aria-hidden>{f.icono}</span>{marca && <em className="insignia" aria-hidden>{marca}</em>}</span>
      <b>{f.nombre}</b>
      <small>{f.hechas}/{f.total}</small>
    </button>
  );
}

function Detalle({ o, f }: { o: Operacion; f: Fase }) {
  return (
    <section className="panel-tarjeta detalle-fase">
      <h3>{f.icono} {f.nombre} <Semaforo luz={LUZ[f.estado]} texto={TXT[f.estado]} /></h3>
      <p className="nota">{f.resumen}</p>
      <ul className="subs">
        {f.subs.map((s) => (
          <li key={s.id} className={s.estado}>
            <Semaforo luz={LUZ[s.estado]} texto={TXT[s.estado]} />
            <div className="sub-texto"><span>{s.nombre}</span>{(s.detalle || s.pide) && <small>{s.estado === "espera-usuario" && s.pide ? s.pide : s.detalle}{s.estado === "espera-usuario" && s.pide && s.detalle ? ` · ${s.detalle}` : ""}</small>}</div>
            <span className={`quien ${s.quien}`}>{QUIEN[s.quien]}</span>
            {s.segundos != null && <span className="tiempo">{dur(s.segundos)}</span>}
            {s.estado === "espera-usuario" && <a className="boton-enlace" href={hrefProyecto(o.slug, f.vista as Vista)}>Ir a {f.vista === "resumen" ? "el resumen" : f.nombre.toLowerCase()} →</a>}
          </li>))}
      </ul>
    </section>
  );
}

function Feed({ avisos, nombre }: { avisos: Aviso[]; nombre: string }) {
  const [ahora, setAhora] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setAhora(Date.now()), 30000); return () => clearInterval(i); }, []);
  return (
    <section className="panel-tarjeta feed">
      <h3>Actividad</h3>
      {!avisos.length ? <p className="nota">Aún no hay avisos de {nombre}. Cuando empiece a operarlo, cada fase y cada bloqueo aparecerán aquí.</p> : (
        <ol>{[...avisos].reverse().slice(0, 30).map((a) => (
          <li key={a.id} className={`aviso-fila ${a.nivel}`} title={`${NIVEL[a.nivel]} · ${new Date(a.t).toLocaleString("es")}`}>
            <i aria-hidden /><div><span>{a.texto}</span><small>{FASE[a.fase] ?? a.fase} · {hora(a.t)} · {hace(a.t, ahora)}</small></div>
          </li>))}
        </ol>)}
    </section>
  );
}

export function Vivo({ slug }: { slug?: string }) {
  const { lista, cargado } = useOperacion();
  const [elegida, setElegida] = useState<string | null>(null);
  const o = lista.find((x) => x.slug === slug) ?? lista[0];
  useEffect(() => { setElegida(null); }, [o?.slug]);
  if (!cargado) return <div className="vacio">Cargando…</div>;
  if (!o) return <div className="vacio grande"><h3>Aún no hay videos en proceso</h3><p>Deja tus grabaciones de OBS (<code>INTRO</code> y <code>CONTENIDO</code>) en <code>videos/</code> y dime «ya subí el video»: aquí verás cada fase y subproceso.</p></div>;
  const actual = o.fases.find((f) => f.id === (elegida ?? o.actual ?? "publicacion")) ?? o.fases[0];
  const global = o.terminado ? "ok" : o.fases.some((f) => f.estado === "error") ? "error" : o.requiere.length && !o.corriendo ? "espera" : "curso";
  const ahora = Date.now();
  const falta = o.fases.filter((f) => f.estado !== "hecho").length;
  const etiqueta = o.terminado ? "listo" : o.fases.some((f) => f.estado === "error") ? "atorado" : o.corriendo ? "corriendo" : o.requiere.length ? "te toca" : "en marcha";
  const act = o.corriendo ? `Corriendo ${o.corriendo.etapa}${o.corriendo.fraccion != null ? ` · ${Math.round(o.corriendo.fraccion * 100)} %` : ""}` : o.actividad?.texto;
  return (
    <div className="vivo">
      {lista.length > 1 && <div className="selector-videos" role="tablist">{lista.map((x) => <a key={x.slug} role="tab" aria-selected={x.slug === o.slug} className={x.slug === o.slug ? "activo" : ""} href={`#/vivo/${x.slug}`}>{x.nombre}<small>{x.hechas}/{x.total}</small></a>)}</div>}
      <section className="panel-tarjeta vivo-cab">
        <Anillo fraccion={o.fraccion} etiqueta={etiqueta} estado={global} />
        <div className="vivo-info">
          <h1>{o.nombre}</h1>
          <p className="nota">{o.slug} · {o.hechas} de {o.total} subprocesos · {o.terminado ? "todo listo" : `${falta} fase${falta === 1 ? "" : "s"} por cerrar`}</p>
          <div className={`actividad ${o.corriendo ? "info" : o.actividad?.nivel ?? "info"}`}>
            <i aria-hidden className={o.corriendo || (o.actividad && ahora - Date.parse(o.actividad.actualizado) < 20 * 60_000 && o.actividad.nivel !== "ok") ? "pulso" : ""} />
            <div><b>{o.corriendo ? "Ahora" : o.actividad ? FASE[o.actividad.fase] ?? "Ahora" : "Ahora"}</b><span>{act ?? (o.terminado ? "Todo el pipeline está completo." : "Esperando instrucciones.")}</span>
              {o.actividad && !o.corriendo && <small>{hace(o.actividad.actualizado, ahora)}</small>}</div>
          </div>
          {o.corriendo && o.actividad && <div className={`ultimo-aviso ${o.actividad.nivel}`}><i aria-hidden /><span><b>{o.actividad.esperaUsuario ? "Te toca" : "Último aviso"}:</b> {o.actividad.texto} · {hace(o.actividad.actualizado, ahora)}</span></div>}
        </div>
      </section>

      {o.requiere.length > 0 && <section className="requiere" aria-label="Requiere tu acción">
        <h3>Te toca a ti</h3>
        <ul>{o.requiere.map((r) => <li key={r.fase + r.texto}><span>{r.texto}</span><a className="boton-enlace" href={hrefProyecto(o.slug, r.vista as Vista)}>{FASE[r.fase]} →</a></li>)}</ul>
      </section>}

      <section className="panel-tarjeta pipeline" aria-label="Fases del pipeline">
        <div className="linea-pipeline">
          {o.fases.map((f, i) => <Estacion key={f.id} f={f} previa={o.fases[i - 1]} elegida={f.id === actual.id} alElegir={() => setElegida(f.id)} />)}
        </div>
        <div className="leyenda-luces">{(["verde", "azul", "ambar", "rojo", "gris"] as Luz[]).map((l) => <Semaforo key={l} luz={l} pulso={false} texto={({ verde: "Hecho", azul: "En curso", ambar: "Te toca", rojo: "Atorado", gris: "Pendiente" } as Record<string, string>)[l]} />)}</div>
      </section>

      <div className="vivo-dos">
        <Detalle o={o} f={actual} />
        <Feed avisos={o.avisos} nombre={o.nombre} />
      </div>
    </div>
  );
}
