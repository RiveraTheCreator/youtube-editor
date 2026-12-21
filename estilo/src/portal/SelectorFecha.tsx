import React, { useEffect, useId, useRef, useState } from "react";
import { DIAS_CORTOS, MESES, aLocal, claveDia, cuadriculaMes, deLocal, moverMes, opcionesHoraCon, textoFecha } from "../../fechas";

export type Marca = "video" | "short" | "ab";
const ETIQUETA: Record<Marca, string> = { video: "Video", short: "Short", ab: "Rotación A/B" };

/** Botón con la fecha elegida; al pulsarlo se despliega un calendario de mes y un desplegable de hora (cada 30 min). */
export function SelectorFecha({ valor, onChange, marcas = {}, minimo, etiqueta }: {
  valor: string; onChange: (iso: string) => void; marcas?: Record<string, Marca[]>; minimo?: Date; etiqueta: string;
}) {
  const { fecha, hora } = aLocal(valor);
  const [abierto, setAbierto] = useState(false);
  const [vista, setVista] = useState(() => { const [a, m] = fecha.split("-").map(Number); return { anio: a, mes: m - 1 }; });
  const raiz = useRef<HTMLDivElement>(null), id = useId();
  const hoy = claveDia(new Date()), tope = minimo ? claveDia(minimo) : null;

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (raiz.current && !raiz.current.contains(e.target as Node)) setAbierto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") setAbierto(false); };
    document.addEventListener("mousedown", fuera); document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("mousedown", fuera); document.removeEventListener("keydown", tecla); };
  }, [abierto]);

  const abrir = () => { const [a, m] = fecha.split("-").map(Number); setVista({ anio: a, mes: m - 1 }); setAbierto(!abierto); };
  const elegirDia = (clave: string) => { const iso = deLocal(clave, hora); if (iso) onChange(iso); };
  const elegirHora = (h: string) => { const iso = deLocal(fecha, h); if (iso) onChange(iso); };
  const celdas = cuadriculaMes(vista.anio, vista.mes);

  return (
    <div className="selector-fecha" ref={raiz}>
      <button type="button" className="sf-boton" aria-haspopup="dialog" aria-expanded={abierto} aria-label={`${etiqueta}: ${textoFecha(valor)}. Cambiar`} onClick={abrir}>
        <span className="sf-icono" aria-hidden>▦</span><span>{textoFecha(valor)}</span><span className="sf-flecha" aria-hidden>▾</span>
      </button>
      {abierto && (
        <div className="sf-pop" role="dialog" aria-label={`Elegir fecha y hora: ${etiqueta}`}>
          <div className="sf-cab">
            <button type="button" aria-label="Mes anterior" onClick={() => setVista(moverMes(vista.anio, vista.mes, -1))}>‹</button>
            <b>{MESES[vista.mes]} {vista.anio}</b>
            <button type="button" aria-label="Mes siguiente" onClick={() => setVista(moverMes(vista.anio, vista.mes, 1))}>›</button>
          </div>
          <div className="sf-rejilla" role="grid">
            {DIAS_CORTOS.map((d) => <span key={d} className="sf-sem" role="columnheader">{d}</span>)}
            {celdas.map((c) => {
              const pasado = tope ? c.clave < tope : false, m = marcas[c.clave] ?? [];
              return (
                <button key={c.clave} type="button" disabled={pasado}
                  className={`sf-dia${c.delMes ? "" : " fuera"}${c.clave === hoy ? " hoy" : ""}${c.clave === fecha ? " sel" : ""}`}
                  aria-label={`${c.dia} de ${MESES[Number(c.clave.slice(5, 7)) - 1]} de ${c.clave.slice(0, 4)}${m.length ? `. Ya hay: ${m.map((x) => ETIQUETA[x]).join(", ")}` : ""}`}
                  aria-pressed={c.clave === fecha} aria-current={c.clave === hoy ? "date" : undefined}
                  title={m.length ? m.map((x) => ETIQUETA[x]).join(" · ") : undefined}
                  onClick={() => elegirDia(c.clave)}>
                  {c.dia}
                  {m.length > 0 && <span className="sf-puntos">{[...new Set(m)].map((x) => <i key={x} className={`m-${x}`} />)}</span>}
                </button>
              );
            })}
          </div>
          <div className="sf-pie">
            <label htmlFor={`${id}-h`}>Hora</label>
            <select id={`${id}-h`} value={hora} onChange={(e) => elegirHora(e.target.value)}>
              {opcionesHoraCon(hora).map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
            <button type="button" className="mini" onClick={() => { const ahora = new Date(); setVista({ anio: ahora.getFullYear(), mes: ahora.getMonth() }); }}>Ir a hoy</button>
            <button type="button" className="mini primario" onClick={() => setAbierto(false)}>Listo</button>
          </div>
          <div className="sf-leyenda"><span><i className="m-video" />Video</span><span><i className="m-short" />Short</span><span><i className="m-ab" />Rotación A/B</span></div>
        </div>
      )}
    </div>
  );
}
