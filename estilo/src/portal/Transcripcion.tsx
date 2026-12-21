import React, { useMemo, useState } from "react";
import { copiar, mmss, type Datos } from "./datos";

export function Transcripcion({ d }: { d: Datos }) {
  const [tiempos, setTiempos] = useState(true);
  const [q, setQ] = useState("");
  const [copiado, setCopiado] = useState(false);
  const segs = useMemo(() => d.transcripcion.filter((s) => !q || s.texto.toLowerCase().includes(q.toLowerCase())), [d.transcripcion, q]);
  const texto = (lista = segs) => lista.map((s) => (tiempos ? `[${mmss(s.inicio)}] ` : "") + s.texto.trim()).join(tiempos ? "\n" : " ");
  const palabras = d.transcripcion.reduce((a, s) => a + s.texto.split(/\s+/).filter(Boolean).length, 0);
  const descargar = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([texto(d.transcripcion)], { type: "text/plain;charset=utf-8" }));
    a.download = `${d.slug}${tiempos ? "-con-tiempos" : ""}.txt`; a.click(); URL.revokeObjectURL(a.href);
  };
  return (
    <section className="transcripcion">
      <div className="barra-herramientas">
        <div className="segmentado">
          <button className={tiempos ? "sel" : ""} onClick={() => setTiempos(true)}>Con tiempos</button>
          <button className={!tiempos ? "sel" : ""} onClick={() => setTiempos(false)}>Sin tiempos</button>
        </div>
        <input type="search" placeholder="Buscar en la transcripción…" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="espacio" />
        <small>{d.transcripcion.length} segmentos · {palabras.toLocaleString("es")} palabras</small>
        <button className="primario" onClick={() => { void copiar(texto()); setCopiado(true); setTimeout(() => setCopiado(false), 1600); }}>{copiado ? "✓ Copiado" : "Copiar"}</button>
        <button onClick={descargar}>Descargar .txt</button>
      </div>
      <div className={`lectura ${tiempos ? "" : "corrido"}`}>
        {!segs.length && <p className="nota">{d.transcripcion.length ? "Sin coincidencias." : "Aún no hay transcripción."}</p>}
        {tiempos ? segs.map((s, i) => <p key={i}><time>{mmss(s.inicio)}</time>{s.texto.trim()}</p>) : <p>{texto()}</p>}
      </div>
    </section>
  );
}
