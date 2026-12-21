import React, { useEffect, useState } from "react";
import { MAX_TOTAL, aplicarEnTitulo, aplicarHashtags, hashtagsDeShort, normalizarTag, validarHashtags } from "../../etiquetas";
import type { PlanPub, Publicacion } from "./datos";
import { hrefProyecto } from "./router";

type Hacer = (f: () => Promise<unknown>, ok?: string) => Promise<void>;

/** Hashtags del video y de los Shorts: la IA propone desde el brief de Miniaturas; el usuario elige; se aplican al plan. */
export function Hashtags({ plan, p, listoParaAplicar, ocupado, hacer, u, hayBrief, slug }: {
  slug: string; plan: PlanPub; p: Publicacion; listoParaAplicar: boolean; ocupado: boolean; hacer: Hacer; u: (a: string, c?: unknown) => Promise<any>; hayBrief: boolean;
}) {
  const h = p.hashtags;
  const [elegidos, setElegidos] = useState<string[]>(h.elegidos);
  const [enTitulo, setEnTitulo] = useState<string>(h.en_titulo[0] ?? "");
  const [propio, setPropio] = useState("");
  useEffect(() => { setElegidos(h.elegidos); setEnTitulo(h.en_titulo[0] ?? ""); }, [JSON.stringify(h.elegidos), JSON.stringify(h.en_titulo)]);

  const tiene = (t: string) => elegidos.some((x) => x.toLocaleLowerCase("es") === t.toLocaleLowerCase("es"));
  const alternar = (t: string) => { if (tiene(t)) { setElegidos(elegidos.filter((x) => x.toLocaleLowerCase("es") !== t.toLocaleLowerCase("es"))); if (enTitulo.toLocaleLowerCase("es") === t.toLocaleLowerCase("es")) setEnTitulo(""); } else setElegidos([...elegidos, t]); };
  const agregarPropio = () => { try { const [t] = validarHashtags([propio]); if (t && !tiene(t)) setElegidos([...elegidos, t]); setPropio(""); } catch (e) { alert((e as Error).message); } };
  const cambios = JSON.stringify(elegidos) !== JSON.stringify(h.elegidos) || (enTitulo ? [enTitulo] : []).join() !== h.en_titulo.join();
  const demas = elegidos.filter((t) => !h.sugeridos.some((s) => s.tag.toLocaleLowerCase("es") === t.toLocaleLowerCase("es")));
  const sobran = elegidos.length > MAX_TOTAL;

  const vistaTitulo = aplicarEnTitulo(plan.video.titulo, enTitulo ? [enTitulo] : []);
  const vistaDesc = aplicarHashtags(plan.video.descripcion, elegidos);
  const vistaShort = plan.shorts[0] ? aplicarHashtags(plan.shorts[0].descripcion, hashtagsDeShort(elegidos)) : "";
  const guardarYAplicar = () => hacer(async () => { await u("hashtags", { elegidos, en_titulo: enTitulo ? [enTitulo] : [] }); await u("hashtags-aplicar"); }, "✓ Hashtags aplicados al plan. Revisa el calendario y apruébalo de nuevo.");

  return (
    <section className="panel-tarjeta">
      <h2>2 · Hashtags</h2>
      <p className="nota">La IA propone a partir del brief de Miniaturas; <b>tú eliges</b>. YouTube muestra los <b>3 primeros</b> encima del título y ignora todos si pasas de {MAX_TOTAL}. Los Shorts llevan <code>#Shorts</code> y hasta 2 de los tuyos.</p>
      <div className="fila-acciones">
        <button disabled={ocupado || !hayBrief} onClick={() => void hacer(() => u("hashtags-proponer"), "✓ Propuestas listas: elige las que quieras.")}>{h.sugeridos.length ? "Proponer otras" : "Proponer con la IA"}</button>
        {!hayBrief && <small className="nota">Primero llena el brief en <a href={hrefProyecto(slug, "miniaturas")}>Miniaturas</a>.</small>}
        {h.generado_en && <small className="nota">Propuesto {new Date(h.generado_en).toLocaleString("es", { dateStyle: "medium", timeStyle: "short" })} · texto solamente, costo mínimo</small>}
      </div>
      {(h.sugeridos.length > 0 || demas.length > 0) && <div className="chips-tags" role="group" aria-label="Hashtags propuestos">
        {[...h.sugeridos.map((s) => ({ tag: s.tag, motivo: s.motivo })), ...demas.map((t) => ({ tag: t, motivo: "Añadido por ti" }))].map((s) => {
          const pos = elegidos.findIndex((x) => x.toLocaleLowerCase("es") === s.tag.toLocaleLowerCase("es"));
          return <button key={s.tag} type="button" className={`chip-tag${pos >= 0 ? " sel" : ""}`} aria-pressed={pos >= 0} title={s.motivo} onClick={() => alternar(s.tag)}>
            {pos >= 0 && <b className={pos < 3 ? "top" : ""}>{pos + 1}</b>}{s.tag}</button>;
        })}
      </div>}
      <div className="fila-acciones">
        <input className="propio" value={propio} placeholder="#TuHashtag" aria-label="Añadir un hashtag propio" onChange={(e) => setPropio(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); agregarPropio(); } }} />
        <button className="mini" disabled={!normalizarTag(propio)} onClick={agregarPropio}>Añadir</button>
        <label className="en-linea">Uno en el título
          <select value={enTitulo} onChange={(e) => setEnTitulo(e.target.value)}><option value="">Ninguno (recomendado)</option>{elegidos.map((t) => <option key={t} value={t}>{t}</option>)}</select>
        </label>
        <span className={`palomita${sobran ? "" : elegidos.length ? " ok" : ""}`}>{elegidos.length}/{MAX_TOTAL}</span>
      </div>
      {sobran && <div className="aviso">Tienes {elegidos.length}: quita {elegidos.length - MAX_TOTAL} o YouTube ignorará todos.</div>}
      {elegidos.length > 0 && <div className="vista-tags">
        <h4>Así quedará</h4>
        <p><small>Título</small><br /><b>{vistaTitulo}</b></p>
        <p><small>Final de la descripción del video</small></p><pre className="bloque">{vistaDesc.split("\n").slice(-4).join("\n")}</pre>
        {vistaShort && <><p><small>Final de la descripción de un Short</small></p><pre className="bloque">{vistaShort.split("\n").slice(-3).join("\n")}</pre></>}
      </div>}
      <div className="fila-acciones">
        <button className="primario" disabled={ocupado || sobran || !elegidos.length || !listoParaAplicar} onClick={() => void guardarYAplicar()}>Aplicar al plan</button>
        <button disabled={ocupado || sobran || !cambios} onClick={() => void hacer(() => u("hashtags", { elegidos, en_titulo: enTitulo ? [enTitulo] : [] }), "✓ Elección guardada (aún no está en el plan).")}>Solo guardar elección</button>
        {!listoParaAplicar && <small className="nota">Guarda primero los cambios del calendario de arriba.</small>}
        {h.elegidos.length > 0 && !cambios && <small className="nota">Aplicar cambia el plan y pide aprobarlo otra vez.</small>}
      </div>
    </section>
  );
}
