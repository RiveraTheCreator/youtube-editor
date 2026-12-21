import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { con, type Props } from "../tipos";
import { Entra, Lienzo, useEntrada, useTema } from "./base";

export const Titulo: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const d = con({ titulo: "Exactamente cómo", subtitulo: "Consultoría con IA para hoteles independientes" }, datos);
  const palabras = String(d.titulo).split(" ");
  const linea = useEntrada(t, 28);
  return (
    <Lienzo t={t}>
      <div style={{ position: "absolute", left: 140, top: 330 }}>
        <div style={{ display: "flex", gap: 36, fontFamily: t.serif, fontSize: 168, letterSpacing: -3, lineHeight: 1, flexWrap: "wrap" }}>
          {palabras.map((p, i) => <Entra key={p} t={t} retraso={i * 8} dy={40}>{p}</Entra>)}
        </div>
        <div style={{ height: 2, background: t.suave, marginTop: 36, width: 900 * linea, opacity: 0.6 }} />
        <Entra t={t} retraso={40}><div style={{ fontSize: 34, color: t.suave, marginTop: 28 }}>{d.subtitulo}</div></Entra>
      </div>
    </Lienzo>
  );
};

export const Cita: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const frame = useCurrentFrame();
  const d = con({ texto: "Mis huéspedes escriben a las once de la noche y nadie les contesta.", autor: "Recepcionista · Hotel independiente, Oaxaca" }, datos);
  const texto = String(d.texto);
  const n = Math.round(interpolate(frame, [12, 95], [0, texto.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  return (
    <Lienzo t={t}>
      <div style={{ position: "absolute", left: 200, top: 250, width: 1400 }}>
        <Entra t={t}><div style={{ fontFamily: t.serif, fontSize: 260, lineHeight: 0.7, color: t.acento, opacity: 0.9 }}>“</div></Entra>
        <div style={{ fontFamily: t.serif, fontSize: 96, lineHeight: 1.15, letterSpacing: -1.5, minHeight: 330 }}>{texto.slice(0, n)}</div>
        <Entra t={t} retraso={100}><div style={{ fontSize: 30, color: t.suave, marginTop: 36 }}>{d.autor}</div></Entra>
      </div>
    </Lienzo>
  );
};

export const Tablero: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const frame = useCurrentFrame();
  const d = con({ filas: ["IA PARA HOTELES", "EN 2027"] }, datos);
  const filas: string[] = d.filas.map((x: string) => x.toUpperCase());
  const COLS = 15;
  return (
    <Lienzo t={t}>
      <div style={{ position: "absolute", left: 150, top: 360, display: "grid", gap: 14 }}>
        {filas.map((fila, r) => (
          <div key={r} style={{ display: "flex", gap: 10 }}>
            {Array.from({ length: COLS }).map((_, c) => {
              const letra = fila[c] ?? "";
              const inicio = r * 24 + c * 2.5;
              const giro = interpolate(frame, [inicio, inicio + 12], [-90, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
              return (
                <div key={c} style={{
                  width: 92, height: 134, borderRadius: 12, background: t.tarjeta, border: `1px solid ${t.borde}`,
                  display: "flex", alignItems: "center", justifyContent: "center", fontSize: 80, fontWeight: 500,
                  fontFamily: t.sans, color: t.texto, transform: `rotateX(${giro}deg)`, opacity: giro === -90 ? 0 : 1,
                  boxShadow: t.marca.tarjeta === "elevada" ? "0 10px 24px rgba(0,0,0,0.3)" : "none",
                }}>{letra === " " ? "" : letra}</div>
              );
            })}
          </div>
        ))}
      </div>
    </Lienzo>
  );
};

export const TercioInferior: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const d = con({ nombre: "Alex Rivera", cargo: "Automatización con IA para hoteles" }, datos);
  const p = useEntrada(t, 6);
  return (
    <Lienzo t={t} transparente>
      <div style={{ position: "absolute", left: 90, bottom: 120, transform: `translateX(${(1 - p) * -520}px)`, opacity: Math.min(1, p * 2) }}>
        <div style={{ background: t.tarjeta, border: `1px solid ${t.borde}`, borderLeft: `8px solid ${t.acento}`, borderRadius: 14, padding: "26px 48px 26px 36px", boxShadow: "0 20px 50px rgba(0,0,0,0.35)" }}>
          <div style={{ fontFamily: t.serif, fontSize: 60, letterSpacing: -1 }}>{d.nombre}</div>
          <div style={{ fontSize: 28, color: t.suave, marginTop: 4 }}>{d.cargo}</div>
        </div>
      </div>
    </Lienzo>
  );
};
