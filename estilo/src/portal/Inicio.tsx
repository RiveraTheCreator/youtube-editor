import React, { useState } from "react";
import { mmss, nombreDe, post, useProyectos, type Datos } from "./datos";
import { hrefProyecto } from "./router";

function Tarjeta({ d, recargar }: { d: Datos; recargar: () => void }) {
  const [editando, setEditando] = useState(false);
  const [nombre, setNombre] = useState(nombreDe(d));
  const hechos = d.pasos.filter((p) => p.hecho).length;
  const final = d.archivos["final_graficos.mp4"] && d.pasos.find((p) => p.paso === "graficos")?.hecho ? "Final con gráficos" : d.archivos["final.mp4"] ? "Final con cortes" : "Sin render";
  const aprobados = Object.values(d.clipsEstado ?? {}).filter((c) => c.estado === "aprobado").length;
  return (
    <article className="tarjeta-proyecto">
      <a href={hrefProyecto(d.slug)} className="portada" style={{ backgroundImage: `url(/media/${d.slug}/poster.jpg)` }}>
        <span className="duracion">{d.meta ? mmss(d.meta.duracion) : "—"}</span>
        <span className="insignia">{final}</span>
      </a>
      <div className="cuerpo">
        {editando ? (
          <form onSubmit={async (e) => { e.preventDefault(); await post(`/api/trabajos/${d.slug}/proyecto`, { nombre }); setEditando(false); recargar(); }}>
            <input autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} onBlur={() => setEditando(false)} />
          </form>
        ) : <h3 onDoubleClick={() => setEditando(true)} title="Doble clic para renombrar"><a href={hrefProyecto(d.slug)}>{nombreDe(d)}</a></h3>}
        <small className="slug">{d.slug}</small>
        <div className="fichas">
          {d.pasos.map((p) => <span key={p.paso} className={`ficha ${p.hecho ? "ok" : ""}`} title={p.quien}>{p.hecho ? "✓ " : ""}{p.paso}</span>)}
        </div>
        <div className="datos-fila">
          <span>{hechos}/{d.pasos.length} etapas</span>
          <span>{d.clips?.length ?? 0} Shorts propuestos{aprobados ? ` · ${aprobados} aprobados` : ""}</span>
          {d.drive && <span>☁ en Drive</span>}
        </div>
      </div>
    </article>
  );
}

export function Inicio() {
  const { lista, recargar } = useProyectos();
  return (
    <section className="inicio">
      <div className="titulo-seccion">
        <h1>Tus proyectos</h1>
        <p>Cada video es un proyecto. Ábrelo para ver el avance, la transcripción, los títulos y los Shorts.</p>
      </div>
      {!lista ? <div className="vacio">Cargando…</div> : !lista.length ? (
        <div className="vacio grande"><h3>Aún no hay proyectos</h3><p>Pon tu grabación en <code>videos/</code> y pídeme la ingesta; aparecerá aquí.</p></div>
      ) : <div className="cuadricula">{lista.map((d) => <Tarjeta key={d.slug} d={d} recargar={recargar} />)}</div>}
    </section>
  );
}
