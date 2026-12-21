import React, { useEffect, useState } from "react";

type P = {
  slug: string; etapa: string; estado: "corriendo" | "listo" | "error" | "interrumpido"; fase: string; fraccion: number | null;
  inicio: number; estimado: number | null; aproximado?: boolean; mensaje?: string; fin?: number;
};

const dur = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : s >= 90 ? `${Math.round(s / 60)} min` : `${Math.max(1, Math.round(s))} s`);

/** Tiempo que falta: por avance medido si hay (y ya es confiable); si no, por la estimación de la etapa. */
function restante(p: P, ahora: number): { texto: string; origen: string } | null {
  const t = ahora - p.inicio;
  if (p.fraccion != null && p.fraccion > 0.03 && p.fraccion < 1) return { texto: dur((t * (1 - p.fraccion)) / p.fraccion), origen: "por el avance" };
  if (p.estimado) return t < p.estimado ? { texto: dur(p.estimado - t), origen: "estimado" } : { texto: "casi", origen: "pasó del estimado" };
  return null;
}

export function Progreso() {
  const [lista, setLista] = useState<P[]>([]);
  const [ahora, setAhora] = useState(Date.now() / 1000);
  useEffect(() => {
    let vivo = true;
    const pedir = () => fetch("/api/progreso").then((r) => r.json()).then((l) => vivo && setLista(l)).catch(() => {});
    pedir();
    const a = setInterval(pedir, 2000), b = setInterval(() => setAhora(Date.now() / 1000), 1000);
    return () => { vivo = false; clearInterval(a); clearInterval(b); };
  }, []);
  if (!lista.length) return null;
  return (
    <div className="progresos">
      {lista.map((p) => {
        const corriendo = p.estado === "corriendo";
        const f = p.estado === "listo" ? 1 : p.fraccion;
        const falta = corriendo ? restante(p, ahora) : null;
        return (
          <div key={p.slug} className={`progreso ${p.estado}`}>
            <div className="cab">
              <b>{p.etapa}</b><span>{p.slug}</span>
              <span className="fase">{p.estado === "listo" ? "Terminado ✓" : p.estado === "error" ? `Falló: ${p.mensaje ?? ""}` : p.estado === "interrumpido" ? "Se interrumpió" : p.fase}</span>
              <span className="tiempo">
                {corriendo ? `${dur(ahora - p.inicio)} transcurridos` : p.fin ? `en ${dur(p.fin - p.inicio)}` : ""}
                {falta ? ` · faltan ~${falta.texto} (${falta.origen})` : ""}
                {f != null && corriendo ? ` · ${Math.round(f * 100)} %${p.aproximado ? " aprox." : ""}` : ""}
              </span>
            </div>
            <div className="riel"><div className={`relleno ${corriendo && f == null ? "indet" : ""}`} style={{ width: f == null ? "35%" : `${Math.round(f * 1000) / 10}%` }} /></div>
          </div>
        );
      })}
    </div>
  );
}
