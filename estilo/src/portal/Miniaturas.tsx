import React, { useEffect, useState } from "react";
import { Copiable } from "./Titulos";
import { post, type ConceptoMini, type Datos } from "./datos";

const REGLAS = [
  "Texto de 6 palabras o menos, que no repita el título.",
  "No más de 3 elementos que destaquen; se entiende en 1 segundo.",
  "Usa al menos 2 de los 5 disparadores C.L.I.C.K. (título + miniatura).",
  "Cara con ojos visibles, color contrastante y regla de tercios.",
  "Se lee bien con la imagen reducida.",
];
const usd = (n: number) => `US$${n.toFixed(n < 0.1 ? 3 : 2)}`;
/** Imagen que se amplía a pantalla completa con un clic; se cierra con la cruz, Esc o tocando el fondo. */
function Ampliable({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [abierta, setAbierta] = useState(false);
  useEffect(() => {
    if (!abierta) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") setAbierta(false); };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [abierta]);
  return (
    <>
      <img className={`${className ?? ""} ampliable`} src={src} alt={alt} onClick={() => setAbierta(true)} />
      {abierta && (
        <div className="visor" role="dialog" aria-label={alt} onClick={() => setAbierta(false)}>
          <button className="visor-cerrar" aria-label="Cerrar" onClick={() => setAbierta(false)}>✕</button>
          <img src={src} alt={alt} onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </>
  );
}

const img = (d: Datos, sub: string, f: string) => `/media/${d.slug}/miniaturas/${sub}/${f}`;

function Medidor({ d }: { d: Datos }) {
  const g = d.miniaturas.gasto;
  return (
    <div className="medidor-gasto" title="Gasto en imágenes de este proyecto">
      <span>Gasto en imágenes <b>{usd(g.total)}</b> de {usd(g.tope)}</span>
      <progress max={g.tope} value={Math.min(g.total, g.tope)} />
    </div>
  );
}

const archivoDe = (d: Datos, ruta: string) => img(d, ruta.split("/")[0], ruta.split("/")[1]);
const titulosAb = (d: Datos) => d.proyecto?.titulos_ab ?? (d.proyecto?.titulo_elegido ? [d.proyecto.titulo_elegido] : []);
const idCombo = (c: { titulo: string; miniatura: string | null }) => `${c.miniatura ?? "?"}||${c.titulo}`;

/** Tarjeta tipo YouTube para ver cómo se ve el par título + miniatura en el feed. */
function VistaYoutube({ d, titulo, miniatura, movil }: { d: Datos; titulo: string; miniatura: string | null; movil: boolean }) {
  return (
    <div className={`yt ${movil ? "movil" : ""}`}>
      {miniatura ? <Ampliable src={archivoDe(d, miniatura)} alt={titulo} className="yt-mini" /> : <div className="yt-mini vacia">ganadora de la ronda anterior</div>}
      <div className="yt-info"><span className="yt-avatar" /><div><b>{titulo}</b><small>Tu canal · 12 K vistas · hace 2 días</small></div></div>
    </div>
  );
}

function Combinaciones({ d, recargar }: { d: Datos; recargar: () => void }) {
  const m = d.miniaturas, g = m.ganadores;
  const titulos = titulosAb(d);
  const [movil, setMovil] = useState(false);
  const [error, setError] = useState("");
  const guardar = async (plan: typeof m.planAb) => { try { setError(""); await post(`/api/trabajos/${d.slug}/miniaturas/ab`, plan); recargar(); } catch (e) { setError((e as Error).message); } };
  if (!g.finales.length || !titulos.length) return <p className="suave">Marca al menos una miniatura final ganadora (y 2–3 títulos en «Títulos y paquete») para ver las combinaciones.</p>;
  const marcada = (id: string) => m.planAb.marcadas.includes(id);
  const alternar = (id: string) => void guardar({ ...m.planAb, marcadas: marcada(id) ? m.planAb.marcadas.filter((x) => x !== id) : [...m.planAb.marcadas, id] });
  const nombreRonda = (r: typeof m.rondas[number]) => `Ronda ${r.n} · ${r.nombre}`;
  const textoPlan = m.rondas.map((r) => [nombreRonda(r), ...r.combinaciones.map((c) => `  - ${c.titulo}  |  ${c.miniatura ? c.miniatura.split("/")[1] : "ganadora de la ronda anterior"}`), r.nota ? `  Resultado: ${r.nota}` : ""].filter(Boolean).join("\n")).join("\n\n");
  return (
    <>
      <div className="fila-acciones"><b>Combinaciones título × miniatura</b>
        <button className="mini" onClick={() => setMovil(!movil)}>{movil ? "Ver como escritorio" : "Ver como móvil"}</button><small>Marca «Probar» en las que quieras incluir.</small>{error && <small className="error">{error}</small>}</div>
      <div className="matriz">
        {titulos.map((t) => g.finales.map((f) => { const id = idCombo({ titulo: t, miniatura: f }); return (
          <label key={id} className={`combo ${marcada(id) ? "on" : ""}`}>
            <VistaYoutube d={d} titulo={t} miniatura={f} movil={movil} />
            <span><input type="checkbox" checked={marcada(id)} onChange={() => alternar(id)} /> Probar {t === d.proyecto?.titulo_elegido && titulos.length > 1 ? "(título principal)" : ""}</span>
          </label>
        ); }))}
      </div>
      <h4>Plan de pruebas por rondas</h4>
      <div className="rondas">
        {m.rondas.map((r) => (
          <div key={r.n} className="ronda">
            <h5>{nombreRonda(r)}</h5>
            <div className="matriz chica">{r.combinaciones.map((c) => { const id = idCombo(c); const decidible = c.miniatura !== null; return (
              <div key={id} className={`combo ${r.ganadora === id ? "gano" : ""}`}>
                <VistaYoutube d={d} titulo={c.titulo} miniatura={c.miniatura} movil={movil} />
                {decidible && r.combinaciones.length > 1 && <button className="mini" onClick={() => void guardar({ ...m.planAb, resultados: { ...m.planAb.resultados, [r.n]: { ...m.planAb.resultados[r.n], ganadora: r.ganadora === id ? undefined : id } } })}>{r.ganadora === id ? "🏆 Ganó · quitar" : "Marcar que ganó"}</button>}
              </div>
            ); })}</div>
            <input className="instr" defaultValue={r.nota ?? ""} placeholder="Resultado o nota (p. ej. «CTR 6.1 % vs 4.8 %, 3 días»)" onBlur={(e) => { if (e.target.value !== (r.nota ?? "")) void guardar({ ...m.planAb, resultados: { ...m.planAb.resultados, [r.n]: { ...m.planAb.resultados[r.n], nota: e.target.value } } }); }} />
          </div>
        ))}
      </div>
      <div className="fila-acciones"><Copiable texto={textoPlan} etiqueta="Copiar plan de pruebas" /></div>
    </>
  );
}

function Ganadores({ d, recargar }: { d: Datos; recargar: () => void }) {
  const g = d.miniaturas.ganadores;
  const t = titulosAb(d);
  if (!g.bocetos.length && !g.finales.length && t.length < 2) return null;
  const fig = (et: string, archivo: string, i: number) => <figure key={archivo}><Ampliable src={archivoDe(d, archivo)} alt={et} /><figcaption>{et} {i + 1} · {archivo.split("/")[1]}</figcaption></figure>;
  return (
    <div className="panel-tarjeta ganadores">
      <h3>Ganadores y A/B</h3>
      <p className="suave">Hasta 3 miniaturas finales y 3 títulos. Ganadoras: {g.finales.length}/3 miniaturas · {t.length}/3 títulos{t.length > 1 ? ` (principal: «${d.proyecto?.titulo_elegido}»)` : ""}.</p>
      <div className="resultados">{g.finales.map((f, i) => fig("🏆 Final", f, i))}{g.bocetos.map((f, i) => fig("★ Boceto", f, i))}</div>
      <Combinaciones d={d} recargar={recargar} />
      <p className="suave">La miniatura la subes tú a YouTube; aquí quedan elegidas y ordenadas para probarlas.</p>
    </div>
  );
}

function Brief({ d, recargar }: { d: Datos; recargar: () => void }) {
  const b = d.miniaturas.brief;
  const titulo = d.proyecto?.titulo_elegido ?? "";
  const [f, setF] = useState({ premisa: b?.premisa ?? "", payoff: b?.payoff ?? "", audiencia: b?.audiencia ?? "", contexto_canal: b?.contexto_canal ?? "", restricciones: b?.restricciones ?? "" });
  const [estado, setEstado] = useState("");
  const correr = async (cuerpo: unknown, ok: string, sug = false) => {
    try {
      setEstado(sug ? "Pensando…" : "Guardando…");
      const r = await post(`/api/trabajos/${d.slug}/miniaturas/brief`, cuerpo);
      if (sug) setF({ premisa: r.premisa, payoff: r.payoff, audiencia: r.audiencia ?? "", contexto_canal: r.contexto_canal ?? "", restricciones: f.restricciones });
      setEstado(ok); recargar();
    } catch (e) { setEstado((e as Error).message); }
  };
  const campo = (k: keyof typeof f, et: string) => (
    <label>{et}<textarea rows={k === "premisa" || k === "payoff" ? 3 : 2} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
  );
  return (
    <div className="panel-tarjeta">
      <h3>1 · Brief</h3>
      <p className="suave">Título elegido: <b>{titulo || "— elígelo en «Títulos y paquete» —"}</b></p>
      <div className="form-mini">{campo("premisa", "Premisa")}{campo("payoff", "Payoff real (lo que el video entrega)")}{campo("audiencia", "Audiencia")}{campo("contexto_canal", "Contexto del canal")}{campo("restricciones", "Restricciones")}</div>
      <div className="fila-acciones">
        <button disabled={!titulo} onClick={() => void correr({ sugerir: true }, "Sugerido: revísalo y guarda.", true)}>Sugerir con IA (solo texto, centavos)</button>
        <button className="primario" disabled={!titulo} onClick={() => void correr({ brief: { titulo, ...f } }, "Brief guardado ✓")}>Guardar brief</button>
        <small>{estado}</small>
      </div>
    </div>
  );
}

function Investigacion({ d }: { d: Datos }) {
  const inv = d.miniaturas.investigacion;
  return (
    <div className="panel-tarjeta">
      <h3>2 · Investigación de videos reales</h3>
      {!inv ? <p className="suave">Aún no hay investigación. Pídemela en la sesión («investiga miniaturas de este video») y la guardo aquí; no cuesta créditos de imagen.</p> : (
        <>
          <ul className="inv">{inv.videos.map((v) => (
            <li key={v.url}><a href={v.url} target="_blank" rel="noreferrer"><b>{v.titulo}</b></a><small>{v.canal} · {v.vistas} vistas · {v.antiguedad}</small><span>{v.patron}</span></li>
          ))}</ul>
          <h4>Patrones</h4>
          <ul className="lista-check">{inv.patrones.map((p) => <li key={p}><i>◇</i>{p}</li>)}</ul>
        </>
      )}
    </div>
  );
}

/** Guarda varias fotos/capturas como referencias (locales); con varias, la etiqueta lleva el nombre del archivo. */
async function subirArchivos(d: Datos, etiqueta: string, archivos: FileList | null, estado: (t: string) => void, recargar: () => void) {
  const lista = Array.from(archivos ?? []);
  if (!lista.length) return;
  let hechas = 0;
  try {
    for (const file of lista) {
      estado(`Guardando ${hechas + 1} de ${lista.length} en tu equipo…`);
      const url = await new Promise<string>((ok, mal) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => mal(new Error("No pude leer el archivo")); r.readAsDataURL(file); });
      await post(`/api/trabajos/${d.slug}/miniaturas/ref`, { etiqueta: lista.length > 1 ? `${etiqueta} · ${file.name.replace(/\.[^.]+$/, "")}` : etiqueta, imagen: url });
      hechas++;
    }
    estado(`${hechas} imagen(es) guardada(s); solo viajan a OpenRouter cuando apruebes generar.`);
  } catch (e) { estado(`${hechas ? `Se guardaron ${hechas}. ` : ""}${(e as Error).message}`); }
  recargar();
}

function Referencias({ d, recargar }: { d: Datos; recargar: () => void }) {
  const [et, setEt] = useState("mi cara");
  const [estado, setEstado] = useState("");
  return (
    <div className="panel-tarjeta">
      <h3>3 · Fotos y medios de referencia</h3>
      <p className="suave">Sube las fotos tuyas (PNG o JPG, máx. 8 MB, con buena luz y ojos visibles) y, cuando quieras, más imágenes: una captura con marcas, un ejemplo de estilo, un objeto. Se quedan en tu equipo; solo viajan al generar, y solo las que marques. Puedes agregar más en cualquier momento, también dentro de cada concepto.</p>
      <div className="fila-acciones">
        <input value={et} onChange={(e) => setEt(e.target.value)} placeholder="Etiqueta (mi cara, ejemplo de estilo…)" />
        <input type="file" multiple accept="image/png,image/jpeg" onChange={(e) => { void subirArchivos(d, et, e.target.files, setEstado, recargar); e.target.value = ""; }} />
        <small>{estado}</small>
      </div>
      <div className="refs">{d.miniaturas.refs.map((r) => <figure key={r.id}><Ampliable src={img(d, "refs", r.archivo)} alt={r.etiqueta} /><figcaption>{r.id} · {r.etiqueta}</figcaption></figure>)}</div>
    </div>
  );
}

function Concepto({ c, d, recargar }: { c: ConceptoMini; d: Datos; recargar: () => void }) {
  const m = d.miniaturas;
  const [refs, setRefs] = useState<string[]>([]); // nada se envía por defecto: eliges tú qué viaja en cada iteración
  const [notas, setNotas] = useState<Record<string, string>>({});
  const [base, setBase] = useState("");
  const [instruccion, setInstruccion] = useState("");
  const [estado, setEstado] = useState("");
  const [estadoSubida, setEstadoSubida] = useState("");
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { setBase(""); setInstruccion(""); setNotas({}); }, [c.id]);
  const bocetos = m.bocetos.filter((f) => f.startsWith(`${c.id}-`));
  const finales = m.finales.filter((f) => f.startsWith(`${c.id}-`));
  const restante = m.gasto.tope - m.gasto.total;
  const alternar = (id: string) => setRefs(refs.includes(id) ? refs.filter((x) => x !== id) : [...refs, id]);
  const generar = async (etapa: "boceto" | "final") => {
    setOcupado(true); setEstado(`Generando ${etapa}… (≈10–25 s)`);
    try {
      const r = await post(`/api/trabajos/${d.slug}/miniaturas/generar`, { concepto: c.id, etapa, refs, notas: Object.fromEntries(refs.map((id) => [id, notas[id] ?? ""]).filter(([, v]) => v)), base: base || undefined, instruccion, aprobado: true });
      setEstado(`Listo · ${usd(r.usd)}`); setBase(""); setInstruccion(""); setNotas({}); recargar(); // cada iteración parte limpia: la corrección y la base ya se usaron
    } catch (e) { setEstado((e as Error).message); } finally { setOcupado(false); }
  };
  const verbo = base ? "regenerar" : "generar";
  const g = m.ganadores;
  const ganador = async (etapa: "boceto" | "final", archivo: string) => {
    try { await post(`/api/trabajos/${d.slug}/miniaturas/ganador`, { etapa, archivo }); recargar(); } catch (e) { setEstado((e as Error).message); }
  };
  const viaja = [...(base ? [{ id: "base", etiqueta: "Imagen a corregir (base)", src: img(d, base.split("/")[0], base.split("/")[1]) }] : []),
    ...refs.map((id) => m.refs.find((r) => r.id === id)).filter((r): r is NonNullable<typeof r> => Boolean(r)).map((r) => ({ id: r.id, etiqueta: `${r.id} · ${r.etiqueta}`, src: img(d, "refs", r.archivo) }))];
  const todas = [...bocetos.map((f) => ["bocetos", f, "Boceto"]), ...finales.map((f) => ["finales", f, "Final"])];
  return (
    <article className="concepto">
      <header><h4>{c.nombre}</h4><span className="chips">{c.disparadores.map((x) => <i key={x} className={`disp ${x}`}>{x}</i>)}</span></header>
      <p>{c.idea}</p>
      <dl><dt>Por qué funciona</dt><dd>{c.por_que}</dd><dt>Composición</dt><dd>{c.composicion}</dd><dt>Texto</dt><dd><b>{c.texto || "(sin texto)"}</b></dd></dl>

      <h5>Elige qué imágenes usar en esta iteración</h5>
      {c.refs_sugeridas.length > 0 && <small className="suave">La IA sugiere: {c.refs_sugeridas.join(", ")} <button className="mini" onClick={() => setRefs(c.refs_sugeridas)}>Marcar sugeridas</button></small>}
      <div className="refs-sel">{m.refs.map((r) => (
        <div key={r.id} className={`ref-fila ${refs.includes(r.id) ? "on" : ""}`}>
          <label><input type="checkbox" checked={refs.includes(r.id)} onChange={() => alternar(r.id)} /><img src={img(d, "refs", r.archivo)} alt={r.etiqueta} /><span>{r.id} · {r.etiqueta}</span></label>
          {refs.includes(r.id) && <input className="nota" value={notas[r.id] ?? ""} onChange={(e) => setNotas({ ...notas, [r.id]: e.target.value })} placeholder="Qué es o qué corregir con esta imagen (p. ej. «el círculo rojo marca dónde va la vela»)" />}
        </div>
      ))}</div>
      <div className="fila-acciones">
        <label className="subir-mas">+ Agregar más imágenes<input type="file" multiple accept="image/png,image/jpeg" hidden onChange={(e) => { void subirArchivos(d, "referencia extra", e.target.files, setEstadoSubida, recargar); e.target.value = ""; }} /></label>
        <small>{estadoSubida}</small>
      </div>

      <div className="viaja"><b>Se enviará a OpenRouter:</b>
        {viaja.length ? viaja.map((v) => <figure key={v.id}><img src={v.src} alt={v.etiqueta} /><figcaption>{v.etiqueta}{v.id === "base" ? <button className="mini" onClick={() => setBase("")}>✕</button> : <button className="mini" onClick={() => alternar(v.id)}>✕</button>}</figcaption></figure>) : <span> solo el texto del concepto (ninguna imagen).</span>}
      </div>

      <h5>Corrección {base && <span className="base-sel">sobre <b>{base}</b> <button className="mini" onClick={() => setBase("")}>✕ partir de cero</button></span>}</h5>
      <textarea className="instr" rows={3} value={instruccion} onChange={(e) => setInstruccion(e.target.value)} placeholder="Qué corregir, cómo y dónde. P. ej.: «Mueve la vela a la esquina inferior derecha, haz el texto más grande y arregla el parecido de la cara con la foto 1»" />
      {!base && todas.length > 0 && <small className="suave">Para corregir una imagen ya generada, pulsa «Trabajar sobre esta» debajo de ella. Un boceto se corrige desde otro boceto; el final puede partir de un boceto aprobado.</small>}
      <div className="fila-acciones">
        <button disabled={ocupado || restante < m.costoEstimado || base.startsWith("finales/")} title={base.startsWith("finales/") ? "Un boceto no se corrige desde una final: quita la base o trabaja sobre un boceto" : ""} onClick={() => void generar("boceto")}>Aprobar y {verbo} boceto (≈{usd(m.costoEstimado)})</button>
        <button className="primario" disabled={ocupado || restante < m.costoEstimado} onClick={() => void generar("final")}>Aprobar y {verbo} final (≈{usd(m.costoEstimado)})</button>
        <small>{refs.length ? `Enviará ${refs.length} imagen(es) de referencia${base ? " + la imagen a corregir" : ""} a OpenRouter.` : base ? "Enviará la imagen a corregir a OpenRouter." : "Sin fotos tuyas."} {estado}</small>
      </div>
      <div className="resultados">
        {todas.map(([sub, f, et]) => (
          <figure key={f} className={`${base === `${sub}/${f}` ? "es-base" : ""} ${(sub === "bocetos" ? g.bocetos : g.finales).includes(`${sub}/${f}`) ? "ganadora" : ""}`}><Ampliable src={img(d, sub, f)} alt={f} />
            <figcaption>{et} · {f}{sub === "finales" && <img className="peque" src={img(d, sub, f)} alt="vista reducida 168×94" />}
              <span className="acciones-fig">
                <button className="mini" onClick={() => { setBase(base === `${sub}/${f}` ? "" : `${sub}/${f}`); setEstado(""); }}>{base === `${sub}/${f}` ? "✓ Es la base · quitar" : "✎ Trabajar sobre esta"}</button>
                <button className="mini" onClick={() => void ganador(sub === "bocetos" ? "boceto" : "final", `${sub}/${f}`)}>{(() => { const lista = sub === "bocetos" ? g.bocetos : g.finales; const i = lista.indexOf(`${sub}/${f}`); return i >= 0 ? `${sub === "bocetos" ? "★ Boceto" : "🏆 Final"} ganador ${i + 1}/${lista.length} · quitar` : `☆ Marcar ${sub === "bocetos" ? "boceto" : "final"} ganador (${lista.length}/3)`; })()}</button>
              </span></figcaption></figure>
        ))}
      </div>
    </article>
  );
}

function Conceptos({ d, recargar }: { d: Datos; recargar: () => void }) {
  const [estado, setEstado] = useState("");
  const c = d.miniaturas.conceptos;
  const pedir = async () => {
    try { setEstado("Pensando 3 conceptos… (texto, centavos)"); await post(`/api/trabajos/${d.slug}/miniaturas/conceptos`); setEstado(""); recargar(); }
    catch (e) { setEstado((e as Error).message); }
  };
  return (
    <div className="panel-tarjeta">
      <h3>4 · Conceptos, bocetos y finales</h3>
      <p className="suave">El modelo de texto propone 3 conceptos distintos con el marco C.L.I.C.K. y la investigación. No se genera ninguna imagen hasta que pulses «Aprobar y generar».</p>
      <div className="fila-acciones"><button className="primario" disabled={!d.miniaturas.brief || !d.miniaturas.investigacion} onClick={() => void pedir()}>{c ? "Proponer otros 3 conceptos" : "Proponer 3 conceptos"}</button><small>{estado}{!d.miniaturas.brief ? " Guarda el brief primero." : ""}</small></div>
      {c && <div className="conceptos">{c.conceptos.map((x) => <Concepto key={x.id} c={x} d={d} recargar={recargar} />)}</div>}
    </div>
  );
}

export function Miniaturas({ d, recargar }: { d: Datos; recargar: () => void }) {
  return (
    <section className="miniaturas">
      <div className="titulo-seccion"><h2>Miniaturas</h2><Medidor d={d} /></div>
      <p className="suave">Flujo en 6 pasos con OpenRouter. La miniatura final la eliges y retocas tú; aquí solo se proponen y generan borradores.</p>
      <Ganadores d={d} recargar={recargar} />
      <Brief d={d} recargar={recargar} />
      <Investigacion d={d} />
      <Referencias d={d} recargar={recargar} />
      <Conceptos d={d} recargar={recargar} />
      <div className="panel-tarjeta"><h3>Checklist del marco</h3><ul className="lista-check">{REGLAS.map((r) => <li key={r}><i>○</i>{r}</li>)}</ul></div>
    </section>
  );
}
