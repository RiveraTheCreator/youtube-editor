import React, { useState } from "react";
import { Miniaturas } from "./Miniaturas";
import { Publicacion } from "./Publicacion";
import { Resumen } from "./Resumen";
import { Shorts } from "./Shorts";
import { Titulos } from "./Titulos";
import { Transcripcion } from "./Transcripcion";
import { nombreDe, post, useProyecto } from "./datos";
import type { Vista } from "./router";

const ARCHIVOS = [
  ["final_graficos.mp4", "Final con gráficos"], ["final.mp4", "Final (solo cortes)"], ["paquete.md", "Paquete (títulos, descripción, LinkedIn)"], ["titulos.json", "Títulos con el marco"],
];

export function SubirDrive({ slug, d }: { slug: string; d: NonNullable<ReturnType<typeof useProyecto>["d"]> }) {
  const [abierto, setAbierto] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const clips = Object.keys(d.archivos).filter((k) => /^clips\/[a-z0-9-]+\.mp4$/.test(k) && d.archivos[k]);
  const opciones = [...ARCHIVOS.filter(([f]) => d.archivos[f] || f === "paquete.md" && d.paquete || f === "titulos.json" && d.titulos), ...clips.map((c) => [c, `Short: ${c.replace("clips/", "")}`])];
  const listo = (f: string) => f !== "final_graficos.mp4" || d.pasos.find((p) => p.paso === "graficos")?.hecho;
  const subir = async () => {
    setMsg("");
    try { await post(`/api/trabajos/${slug}/drive/subir`, { archivos: sel }); setAbierto(false); setMsg("Subiendo… mira la barra de progreso arriba."); }
    catch (e) { setMsg((e as Error).message); }
  };
  return (
    <div className="drive-acciones">
      <button className="primario" onClick={() => { setAbierto(!abierto); setSel(opciones.map(([f]) => f).filter(listo).slice(0, 2)); }}>☁ Subir a Google Drive</button>
      {d.drive && <small>Última subida: {d.drive.carpeta} · {new Date(d.drive.fecha).toLocaleString("es")}</small>}
      {msg && <small className="aviso-linea">{msg}</small>}
      {abierto && (
        <div className="popover">
          <b>¿Qué subo a CabinaEdits/{slug}?</b>
          {opciones.map(([f, n]) => <label key={f}><input type="checkbox" disabled={!listo(f)} checked={sel.includes(f)} onChange={(e) => setSel(e.target.checked ? [...sel, f] : sel.filter((x) => x !== f))} />{n}{!listo(f) && <small> (aún se genera)</small>}</label>)}
          <div className="fila-acciones"><button className="primario" disabled={!sel.length} onClick={() => void subir()}>Subir {sel.length} archivo(s)</button><button onClick={() => setAbierto(false)}>Cancelar</button></div>
          <small className="nota">Necesita Drive verificado en <a href="#/ajustes">Ajustes</a>.</small>
        </div>
      )}
    </div>
  );
}

export function Proyecto({ slug, vista, alNombre }: { slug: string; vista: Vista; alNombre: (n: string) => void }) {
  const { d, recargar } = useProyecto(slug);
  React.useEffect(() => { if (d) alNombre(nombreDe(d)); }, [d, alNombre]);
  if (!d) return <div className="vacio">Cargando…</div>;
  return (
    <div className="proyecto">
      <div className="encabezado-proyecto">
        <div><h1>{nombreDe(d)}</h1><small className="slug">{d.slug}{d.proyecto?.titulo_elegido ? ` · título elegido: ${d.proyecto.titulo_elegido}` : ""}</small></div>
        <SubirDrive slug={slug} d={d} />
      </div>
      {vista === "resumen" && <Resumen d={d} slug={slug} />}
      {vista === "transcripcion" && <Transcripcion d={d} />}
      {vista === "titulos" && <Titulos d={d} recargar={recargar} />}
      {vista === "shorts" && <Shorts d={d} recargar={recargar} />}
      {vista === "miniaturas" && <Miniaturas d={d} recargar={recargar} />}
      {vista === "publicacion" && <Publicacion d={d} recargar={recargar} />}
    </div>
  );
}
