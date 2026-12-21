import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Tramo = { inicio: number; fin: number };
type Datos = {
  slug: string; meta: { duracion: number; secciones: { archivo: string; duracion: number }[] } | null;
  pasos: { paso: string; quien: string; hecho: boolean; segundos?: number; donde?: string; cuando?: string }[];
  descartes: (Tramo & { motivo?: string })[] | null; cortes: Tramo[] | null; silencios: Tramo[] | null;
  graficos: (Tramo & { plantilla: string; datos: Record<string, unknown> })[] | null;
  clips: (Tramo & { nombre: string })[] | null; transcripcion: (Tramo & { texto: string })[];
  archivos: Record<string, { size: number; mtime: number } | null>; paquete: string | null;
};
type Fuente = "final_graficos.mp4" | "final.mp4" | "original.mp4";
const NOMBRES: Record<Fuente, string> = { "final_graficos.mp4": "Final con gráficos", "final.mp4": "Final (solo cortes)", "original.mp4": "Original (con descartes)" };

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const mb = (n?: number) => (n ? `${(n / 1e6).toFixed(0)} MB` : "—");
const aFinal = (t: number, cortes: Tramo[]) => cortes.reduce((a, c) => a + Math.max(0, Math.min(t, c.fin) - c.inicio), 0);

export function Panel() {
  const [slugs, setSlugs] = useState<string[]>([]);
  const [slug, setSlug] = useState("");
  const [d, setD] = useState<Datos | null>(null);
  const [fuente, setFuente] = useState<Fuente>("final.mp4");
  const [error, setError] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const pendiente = useRef<number | null>(null);

  useEffect(() => { fetch("/api/trabajos").then((r) => r.json()).then((l: string[]) => { setSlugs(l); setSlug((s) => s || l[0] || ""); }); }, []);
  const cargar = useCallback(() => { if (slug) fetch(`/api/trabajos/${slug}`).then((r) => r.json()).then(setD); }, [slug]);
  useEffect(() => { cargar(); const i = setInterval(cargar, 6000); return () => clearInterval(i); }, [cargar]);
  useEffect(() => { if (d && !d.archivos["final.mp4"] && fuente !== "original.mp4") setFuente("original.mp4"); }, [d, fuente]);

  const ir = (f: Fuente, t: number) => {
    setError("");
    if (f !== fuente) { pendiente.current = t; setFuente(f); }
    else if (video.current) { video.current.currentTime = t; void video.current.play().catch(() => {}); }
  };
  const alCargar = () => { if (pendiente.current != null && video.current) { video.current.currentTime = pendiente.current; void video.current.play().catch(() => {}); pendiente.current = null; } };

  const cortes = d?.cortes ?? [];
  const quitado = (d?.meta?.duracion ?? 0) - cortes.reduce((a, c) => a + c.fin - c.inicio, 0);
  const capitulos = useMemo(() => [...(d?.paquete ?? "").matchAll(/^(\d{1,2}):(\d{2}) (.+)$/gm)].map((m) => ({ t: Number(m[1]) * 60 + Number(m[2]), n: m[3] })), [d?.paquete]);
  const texto = (t: Tramo) => d?.transcripcion.filter((s) => s.fin > t.inicio && s.inicio < t.fin).map((s) => s.texto).join(" ") ?? "";
  if (!slugs.length) return <div className="vacio">Aún no hay videos en trabajo/. Corre la ingesta primero.</div>;
  if (!d) return <div className="vacio">Cargando…</div>;

  // marcas de la línea de tiempo, en el tiempo de la fuente que se está viendo
  const original = fuente === "original.mp4";
  const total = original ? d.meta?.duracion ?? 1 : aFinal(d.meta?.duracion ?? 0, cortes) || 1;
  const marcas: { a: number; b: number; clase: string; titulo: string; clic: () => void }[] = [];
  if (original) {
    d.silencios?.forEach((s) => marcas.push({ a: s.inicio, b: s.fin, clase: "sil", titulo: "silencio", clic: () => ir(fuente, s.inicio) }));
    d.descartes?.forEach((s) => marcas.push({ a: s.inicio, b: s.fin, clase: "des", titulo: s.motivo ?? "descarte", clic: () => ir(fuente, s.inicio - 2) }));
    d.clips?.forEach((s) => marcas.push({ a: s.inicio, b: s.fin, clase: "cli", titulo: `clip: ${s.nombre}`, clic: () => ir(fuente, s.inicio) }));
  }
  d.graficos?.forEach((g) => {
    const [a, b] = original ? [g.inicio, g.fin] : [aFinal(g.inicio, cortes), aFinal(g.fin, cortes)];
    marcas.push({ a, b, clase: "gra", titulo: `gráfico: ${g.plantilla}`, clic: () => ir(fuente, a) });
  });
  const aprobable = (f: string) => (f === "final_graficos.mp4" && !d.pasos.find((p) => p.paso === "graficos")?.hecho ? 0 : d.archivos[f]?.size);

  return (
    <div className="panel">
      <div className="barra">
        <select value={slug} onChange={(e) => { setSlug(e.target.value); setD(null); }}>{slugs.map((s) => <option key={s}>{s}</option>)}</select>
        <span className="cuenta">{d.meta ? `${mmss(d.meta.duracion)} original · ${mmss(aFinal(d.meta.duracion, cortes))} final · se quitó ${quitado.toFixed(0)} s (${((quitado / d.meta.duracion) * 100).toFixed(0)} %)` : ""}</span>
      </div>

      <section className="pasos">
        {d.pasos.map((p) => (
          <div key={p.paso} className={`paso ${p.hecho ? "ok" : ""}`} title={p.cuando}>
            <b>{p.hecho ? "✓" : "·"} {p.paso}</b>
            <small>{p.quien}{p.segundos != null ? ` · ${p.segundos.toFixed(0)} s · ${p.donde}` : ""}</small>
          </div>
        ))}
      </section>

      <div className="doble">
        <section className="reproductor">
          <div className="fila">
            {(Object.keys(NOMBRES) as Fuente[]).map((f) => (
              <button key={f} className={fuente === f ? "sel" : ""} disabled={!aprobable(f)} onClick={() => { pendiente.current = null; setFuente(f); setError(""); }}>
                {NOMBRES[f]} <small>{f === "final_graficos.mp4" && d.archivos[f] && !aprobable(f) ? "generándose…" : mb(d.archivos[f]?.size)}</small>
              </button>
            ))}
          </div>
          <video key={`${slug}-${fuente}`} ref={video} src={`/media/${slug}/${fuente}`} controls preload="metadata" onLoadedMetadata={alCargar}
            onError={() => setError(fuente === "final_graficos.mp4" ? "Este archivo aún se está generando; vuelve en unos minutos." : "No se pudo reproducir este archivo.")} />
          {error && <div className="aviso">{error}</div>}
          <div className="linea">
            {marcas.map((m, i) => <i key={i} className={m.clase} title={m.titulo} onClick={m.clic}
              style={{ left: `${(m.a / total) * 100}%`, width: `${Math.max(0.3, ((m.b - m.a) / total) * 100)}%` }} />)}
            {capitulos.length > 0 && !original && capitulos.map((c) => <b key={c.t} title={c.n} style={{ left: `${(c.t / total) * 100}%` }} onClick={() => ir(fuente, c.t)} />)}
          </div>
          <div className="leyenda"><span className="sil">silencio</span><span className="des">descarte</span><span className="gra">gráfico</span><span className="cli">clip</span><span className="cap">capítulo</span></div>
        </section>

        <aside className="listas">
          <h3>Descartes <small>{d.descartes?.length ?? 0} · {(d.descartes ?? []).reduce((a, x) => a + x.fin - x.inicio, 0).toFixed(0)} s</small></h3>
          {(d.descartes ?? []).map((x, i) => (
            <div key={i} className="item">
              <button onClick={() => ir("original.mp4", Math.max(0, x.inicio - 2))}>▶ {mmss(x.inicio)}–{mmss(x.fin)}</button>
              <small> {(x.fin - x.inicio).toFixed(1)} s</small>
              <p className="motivo">{x.motivo}</p>
              {texto(x) && <p className="cita">“{texto(x)}”</p>}
            </div>
          ))}
          {!d.descartes && <p className="nota">Aún no hay descartes.</p>}
        </aside>
      </div>

      <div className="doble tres">
        <section className="listas">
          <h3>Gráficos propuestos <small>{d.graficos?.length ?? 0}</small></h3>
          {(d.graficos ?? []).map((g, i) => {
            const f = Object.keys(d.archivos).find((k) => k.startsWith(`graficos/${String(i).padStart(2, "0")}-`) && k.endsWith(".mp4"));
            return (
              <div key={i} className="item">
                <b>{g.plantilla}</b> <small>{mmss(g.inicio)}–{mmss(g.fin)} del original</small>
                <p className="motivo">{Object.entries(g.datos).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(" · ") : String(v)}`).join(" | ")}</p>
                <div className="fila">
                  <button onClick={() => ir("original.mp4", g.inicio)}>Original</button>
                  <button disabled={!aprobable("final_graficos.mp4")} onClick={() => ir("final_graficos.mp4", aFinal(g.inicio, cortes))}>Con gráfico</button>
                  {f && <a href={`/media/${slug}/${f}`} target="_blank" rel="noreferrer">solo el gráfico</a>}
                </div>
              </div>
            );
          })}
          {!d.graficos && <p className="nota">Aún no hay propuesta.</p>}
        </section>

        <section className="listas">
          <h3>Clips para Shorts <small>{d.clips?.length ?? 0}</small></h3>
          {(d.clips ?? []).map((c) => {
            const f = `clips/${c.nombre}.mp4`;
            return (
              <div key={c.nombre} className="item">
                <b>{c.nombre}</b> <small>{mmss(c.inicio)}–{mmss(c.fin)} · {(c.fin - c.inicio).toFixed(0)} s</small>
                <p className="cita">“{texto(c).slice(0, 160)}…”</p>
                {d.archivos[f] ? <video className="corto" src={`/media/${slug}/${f}`} controls preload="metadata" /> : <div className="fila"><button onClick={() => ir("original.mp4", c.inicio)}>Ver en original</button><small>sin renderizar</small></div>}
              </div>
            );
          })}
          {!d.clips && <p className="nota">Aún no hay propuesta.</p>}
        </section>

        <section className="listas">
          <h3>Paquete de publicación</h3>
          {d.paquete ? d.paquete.split(/^## /m).slice(1).map((sec) => {
            const [titulo, ...cuerpo] = sec.split("\n");
            return (
              <div key={titulo} className="item"><b>{titulo}</b>
                <pre>{cuerpo.join("\n").trim().split("\n").map((l, i) => {
                  const m = /^(\d{1,2}):(\d{2}) /.exec(l);
                  return m ? <a key={i} onClick={() => ir(aprobable("final.mp4") ? "final.mp4" : "original.mp4", Number(m[1]) * 60 + Number(m[2]))}>{l}{"\n"}</a> : l + "\n";
                })}</pre>
              </div>
            );
          }) : <p className="nota">Aún no hay paquete.</p>}
        </section>
      </div>
    </div>
  );
}
