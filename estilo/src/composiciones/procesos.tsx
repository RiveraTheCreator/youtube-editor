import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { con, type Props } from "../tipos";
import { cuesFrames, Encabezado, Entra, hasta, Lienzo, Tarjeta, useEntrada, useTema } from "./base";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
type Paso = string | { n: string; detalle?: string };
const nombre = (p: Paso) => (typeof p === "string" ? p : p.n);
const detalle = (p: Paso) => (typeof p === "string" ? "" : p.detalle ?? "");

/** Flujo de cajas unidas por flechas que se dibujan; la caja activa sigue lo que dices. */
export const Proceso: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const frame = useCurrentFrame();
  const d = con({ titulo: "Cómo funciona", leyenda: "", pasos: ["Llega el mensaje", "La IA lo entiende", "Responde", "Tú revisas"] }, datos);
  const pasos: Paso[] = d.pasos;
  const n = pasos.length;
  const ent = cuesFrames(datos, n, (i) => 12 + i * 28);
  const activo = Math.max(0, hasta(ent, frame) - 1);
  const ANCHO = 1480, X0 = 130, W = Math.min(300, (ANCHO - (n - 1) * 70) / n), GAP = n > 1 ? (ANCHO - n * W) / (n - 1) : 0, Y = 470;
  const x = (i: number) => X0 + i * (W + GAP);
  return (
    <Lienzo t={t}>
      <div style={{ position: "absolute", left: 130, top: 100 }}><Encabezado t={t} titulo={d.titulo} leyenda={d.leyenda || undefined} /></div>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {pasos.slice(1).map((_, i) => {
          const p = interpolate(frame, [ent[i + 1] - 14, ent[i + 1]], [0, 1], clamp);
          const x1 = x(i) + W, x2 = x(i + 1);
          return <g key={i}><line x1={x1 + 8} y1={Y} x2={x2 - 12} y2={Y} stroke={t.suave} strokeWidth={3} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
            <path d={`M${x2 - 24},${Y - 12} L${x2 - 8},${Y} L${x2 - 24},${Y + 12}`} fill="none" stroke={t.suave} strokeWidth={3} opacity={p > 0.95 ? 1 : 0} /></g>;
        })}
      </svg>
      {pasos.map((p, i) => (
        <Entra key={i} t={t} retraso={ent[i]} dy={20} style={{ position: "absolute", left: x(i), top: Y - 90, width: W }}>
          <div style={{ borderRadius: 18, padding: "26px 20px", minHeight: 180, textAlign: "center", border: `1px solid ${t.borde}`,
            background: i === activo ? t.acento : t.tarjeta, color: i === activo ? t.fondo : t.texto, opacity: i === activo ? 1 : 0.7,
            boxShadow: t.marca.tarjeta === "elevada" ? "0 24px 50px rgba(0,0,0,0.35)" : "none" }}>
            <div style={{ fontSize: 24, opacity: 0.7 }}>{i + 1}</div>
            <div style={{ fontFamily: t.serif, fontSize: 40, lineHeight: 1.1, marginTop: 6 }}>{nombre(p)}</div>
            {detalle(p) && <div style={{ fontSize: 22, marginTop: 10, opacity: 0.8 }}>{detalle(p)}</div>}
          </div>
        </Entra>
      ))}
    </Lienzo>
  );
};

/** Barra de etapas con chevrones: las pasadas quedan marcadas, la actual se rellena. */
export const Etapas: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const frame = useCurrentFrame();
  const d = con({ titulo: "Las etapas", leyenda: "", etapas: [{ n: "Entender", detalle: "El problema real" }, { n: "Construir", detalle: "Una primera versión" }, { n: "Probar", detalle: "Con casos reales" }, { n: "Mejorar", detalle: "Repetir" }] }, datos);
  const etapas: Paso[] = d.etapas;
  const n = etapas.length;
  const ent = cuesFrames(datos, n, (i) => 14 + i * 30);
  const activa = Math.max(0, hasta(ent, frame) - 1);
  const W = 1480 / n;
  return (
    <Lienzo t={t}>
      <div style={{ position: "absolute", left: 130, top: 100 }}><Encabezado t={t} titulo={d.titulo} leyenda={d.leyenda || undefined} /></div>
      {etapas.map((e, i) => {
        const p = interpolate(frame, [ent[i] - 8, ent[i] + 6], [0, 1], clamp);
        const hecha = i < activa, actual = i === activa;
        return (
          <div key={i} style={{ position: "absolute", left: 130 + i * W, top: 420, width: W + 30, opacity: Math.min(1, p * 2) }}>
            <div style={{ height: 130, clipPath: "polygon(0 0, calc(100% - 40px) 0, 100% 50%, calc(100% - 40px) 100%, 0 100%, 40px 50%)", background: actual ? t.acento : hecha ? `${t.acento}55` : t.tarjeta,
              color: actual ? t.fondo : t.texto, display: "flex", alignItems: "center", justifyContent: "center", gap: 14, fontFamily: t.serif, fontSize: 42 }}>
              {hecha ? "✓" : i + 1} {nombre(e)}
            </div>
            <div style={{ padding: "22px 50px 0 50px", fontSize: 26, color: actual ? t.texto : t.suave, opacity: actual ? 1 : 0.7 }}>{detalle(e)}</div>
          </div>
        );
      })}
    </Lienzo>
  );
};

/** Dos columnas (antes/después, A contra B); cada fila entra cuando la dices y al final puede haber un veredicto. */
export const Comparativa: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const d = con({ titulo: "Antes y después", izquierda: "Antes", derecha: "Después", filas: [["Responde en horas", "Responde en segundos"], ["Revisión manual", "Revisión por excepción"], ["Se pierden reservas", "Se recuperan reservas"]], veredicto: "" }, datos);
  const filas: string[][] = d.filas;
  const ent = cuesFrames(datos, filas.length + 1, (i) => 20 + i * 30);
  return (
    <Lienzo t={t}>
      <div style={{ position: "absolute", left: 130, top: 100 }}><Encabezado t={t} titulo={d.titulo} /></div>
      <Tarjeta t={t} style={{ position: "absolute", left: 130, top: 300, width: 1500, padding: "30px 50px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 40 }}>
          {[d.izquierda, d.derecha].map((h, c) => <div key={c} style={{ fontSize: 28, color: c ? t.acento : t.suave, letterSpacing: 2, textTransform: "uppercase", paddingBottom: 14, borderBottom: `2px solid ${c ? t.acento : t.suave}55` }}>{h}</div>)}
          {filas.map((f, i) => f.map((txt, c) => (
            <Entra key={`${i}-${c}`} t={t} retraso={ent[i] + c * 6} dy={14}>
              <div style={{ fontFamily: t.serif, fontSize: 44, lineHeight: 1.15, color: c ? t.texto : t.suave }}>{txt}</div>
            </Entra>
          )))}
        </div>
      </Tarjeta>
      {d.veredicto && <Entra t={t} retraso={ent[filas.length]} style={{ position: "absolute", left: 130, top: 840, width: 1500 }}>
        <div style={{ fontFamily: t.serif, fontStyle: "italic", fontSize: 54, color: t.acento }}>{d.veredicto}</div></Entra>}
    </Lienzo>
  );
};

/** Embudo: etapas que se estrechan con una cifra por etapa. */
export const Embudo: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const d = con({ titulo: "Del contacto a la venta", etapas: [{ n: "Contactos", v: "100" }, { n: "Respuestas", v: "40" }, { n: "Llamadas", v: "12" }, { n: "Clientes", v: "4" }] }, datos);
  const etapas: { n: string; v: string }[] = d.etapas;
  const ent = cuesFrames(datos, etapas.length, (i) => 14 + i * 26);
  return (
    <Lienzo t={t}>
      <div style={{ position: "absolute", left: 130, top: 100 }}><Encabezado t={t} titulo={d.titulo} /></div>
      {etapas.map((e, i) => {
        const w = 1300 * (1 - i * (0.7 / Math.max(1, etapas.length - 1)));
        return (
          <Entra key={i} t={t} retraso={ent[i]} dy={16} style={{ position: "absolute", top: 290 + i * 150, left: 130 + (1300 - w) / 2, width: w }}>
            <div style={{ height: 124, borderRadius: 16, background: i === etapas.length - 1 ? t.acento : t.tarjeta, color: i === etapas.length - 1 ? t.fondo : t.texto, border: `1px solid ${t.borde}`,
              display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 44px", boxShadow: t.marca.tarjeta === "elevada" ? "0 18px 40px rgba(0,0,0,0.3)" : "none" }}>
              <span style={{ fontSize: 34, opacity: 0.85 }}>{e.n}</span><span style={{ fontFamily: t.serif, fontSize: 70 }}>{e.v}</span>
            </div>
          </Entra>
        );
      })}
    </Lienzo>
  );
};

/** Tarjeta de diccionario para definir un término. */
export const Definicion: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const d = con({ termino: "role engineering", tipo: "sustantivo", definicion: "Darle a una IA un rol, una meta, contexto y ejemplos, y dirigir su trabajo como el de un miembro del equipo.", nota: "" }, datos);
  const [a, b] = cuesFrames(datos, 2, (i) => 8 + i * 24);
  return (
    <Lienzo t={t}>
      <Entra t={t} retraso={a} dy={30} style={{ position: "absolute", left: 220, top: 230, width: 1280 }}>
        <div style={{ background: t.marca.paleta === "papel" ? "#fff" : "#efe9dc", color: "#1d1b17", borderRadius: 10, padding: "70px 90px", boxShadow: "0 40px 90px rgba(0,0,0,0.45)" }}>
          <div style={{ fontFamily: t.serif, fontSize: 130, letterSpacing: -3, lineHeight: 1 }}>{d.termino}</div>
          <div style={{ fontStyle: "italic", fontSize: 30, color: "#6d675b", margin: "14px 0 26px" }}>{d.tipo}</div>
          <Entra t={t} retraso={b} dy={10}><div style={{ fontFamily: t.serif, fontSize: 46, lineHeight: 1.3 }}>: {d.definicion}</div></Entra>
          {d.nota && <Entra t={t} retraso={b + 20} dy={6}><div style={{ fontStyle: "italic", fontSize: 26, color: "#6d675b", marginTop: 26 }}>{d.nota}</div></Entra>}
        </div>
      </Entra>
    </Lienzo>
  );
};

/** Balanza: dos valores que se pesan, para costo contra beneficio. */
export const Balanza: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const d = con({ titulo: "¿Vale la pena?", izquierda: { n: "Lo que cuesta", v: 310 }, derecha: { n: "Lo que devuelve", v: 898 }, simbolo: "$" }, datos);
  const [a, b] = cuesFrames(datos, 2, (i) => 12 + i * 30);
  const p = useEntrada(t, b);
  const L = Number(d.izquierda.v), R = Number(d.derecha.v);
  const giro = Math.max(-12, Math.min(12, ((R - L) / Math.max(L, R)) * 20)) * p; // positivo = baja la derecha
  const ca = useEntrada(t, a);
  const PX = 800, PY = 780, MEDIO = 400, rad = (giro * Math.PI) / 180;
  const extremo = (lado: number) => ({ x: PX + lado * MEDIO * Math.cos(rad), y: PY + lado * MEDIO * Math.sin(rad) });
  return (
    <Lienzo t={t}>
      <div style={{ position: "absolute", left: 130, top: 100 }}><Encabezado t={t} titulo={d.titulo} /></div>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        <polygon points={`${PX - 60},${PY + 130} ${PX},${PY} ${PX + 60},${PY + 130}`} fill={t.suave} opacity={0.5} />
        <line x1={extremo(-1).x} y1={extremo(-1).y} x2={extremo(1).x} y2={extremo(1).y} stroke={t.texto} strokeWidth={16} strokeLinecap="round" />
        <circle cx={PX} cy={PY} r={14} fill={t.acento} />
      </svg>
      {[{ lado: -1, o: d.izquierda, k: ca }, { lado: 1, o: d.derecha, k: p }].map((c, i) => {
        const e = extremo(c.lado);
        return (
          <div key={i} style={{ position: "absolute", left: e.x - 170, top: e.y - 178, width: 340, textAlign: "center", opacity: Math.min(1, c.k * 2) }}>
            <div style={{ background: i ? t.acento : t.tarjeta, color: i ? t.fondo : t.texto, borderRadius: 14, padding: "20px 10px", border: `1px solid ${t.borde}`, boxShadow: "0 20px 40px rgba(0,0,0,0.35)" }}>
              <div style={{ fontFamily: t.serif, fontSize: 84 }}>{d.simbolo}{c.o.v}</div>
              <div style={{ fontSize: 26, opacity: 0.8 }}>{c.o.n}</div>
            </div>
          </div>
        );
      })}
    </Lienzo>
  );
};
