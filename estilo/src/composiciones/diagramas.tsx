import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { con, type Props } from "../tipos";
import { cuesFrames, Encabezado, Entra, hasta, Lienzo, Tarjeta, tieneCues, useEntrada, useTema } from "./base";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export const Pasos: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const frame = useCurrentFrame();
  const d = con({ titulo: "Los cinco pasos", leyenda: "Método", items: ["Encontrar el cuello de botella", "Definir la meta", "Construir el sistema", "Ponerlo en marcha", "Iterar con evaluaciones"] }, datos);
  const items: string[] = d.items;
  const entradas = cuesFrames(datos, items.length, (i) => 8 + i * 5);
  const activar = cuesFrames(datos, items.length, (i) => 20 + i * 28);
  const activo = Math.min(items.length - 1, Math.max(0, hasta(activar, frame) - 1));
  return (
    <Lienzo t={t}>
      <div style={{ position: "absolute", left: 160, top: 120 }}><Encabezado t={t} titulo={d.titulo} leyenda={d.leyenda} /></div>
      <div style={{ position: "absolute", left: 160, top: 380, display: "grid", gap: 20, width: 1000 }}>
        {items.map((n, i) => (
          <Entra key={n} t={t} retraso={entradas[i]} dy={18}>
            <div style={{
              fontSize: 46, padding: "20px 34px", borderRadius: 14, transition: "none",
              background: i === activo ? t.acento : t.tarjeta, color: i === activo ? t.fondo : t.texto,
              opacity: i === activo ? 1 : 0.5, border: `1px solid ${t.borde}`,
            }}>{i + 1}. {n}</div>
          </Entra>
        ))}
      </div>
    </Lienzo>
  );
};

export const Arbol: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const frame = useCurrentFrame();
  const d = con({ raiz: "Meta: más reservas directas", hijos: ["Responder más rápido", "Pedir más reseñas", "Mejorar el check-in", "Enviar campañas"], activo: 2, pie: "¿Cómo? → un asistente que responde por WhatsApp" }, datos);
  const lista: string[] = d.hijos;
  const paso = lista.length > 1 ? 1140 / (lista.length - 1) : 0;
  const raiz = { x: 270 + (lista.length > 1 ? 570 : 0), y: 250, n: d.raiz as string };
  const hijos = lista.map((n, i) => ({ n, x: 270 + i * paso, y: 600 }));
  const ent = cuesFrames(datos, lista.length + 1, (k) => (k === 0 ? 0 : 20 + (k - 1) * 8));
  const iluminar = tieneCues(datos) && datos!.cues[lista.length + 1] != null ? Math.round(datos!.cues[lista.length + 1] * 30) : 90;
  const activo = frame > iluminar ? Number(d.activo) : -1;
  const trazo = (x1: number, y1: number, x2: number, y2: number, ini: number) => {
    const p = interpolate(frame, [ini, ini + 18], [0, 1], clamp);
    const ym = (y1 + y2) / 2;
    return <path d={`M${x1},${y1} V${ym} H${x2} V${y2}`} fill="none" stroke={t.suave} strokeWidth={3} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />;
  };
  const Nodo: React.FC<{ n: string; x: number; y: number; i: number; resaltado?: boolean }> = ({ n, x, y, i, resaltado }) => (
    <Entra t={t} retraso={i} dy={12} style={{ position: "absolute", left: x - 170, top: y - 44, width: 340 }}>
      <div style={{ textAlign: "center", fontSize: 34, padding: "22px 12px", borderRadius: 12, border: `1px solid ${t.borde}`,
        background: resaltado ? t.acento : t.tarjeta, color: resaltado ? t.fondo : t.texto, opacity: activo >= 0 && !resaltado ? 0.4 : 1 }}>{n}</div>
    </Entra>
  );
  return (
    <Lienzo t={t}>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {hijos.map((h, i) => <React.Fragment key={h.n}>{trazo(raiz.x, raiz.y + 44, h.x, h.y - 44, ent[i + 1] + 4)}</React.Fragment>)}
      </svg>
      <Nodo n={raiz.n} x={raiz.x} y={raiz.y} i={ent[0]} />
      {hijos.map((h, i) => <Nodo key={h.n} n={h.n} x={h.x} y={h.y} i={ent[i + 1]} resaltado={i === activo} />)}
      <Entra t={t} retraso={iluminar + 20} style={{ position: "absolute", left: 430, top: 800, width: 800 }}>
        <div style={{ textAlign: "center", fontSize: 30, color: t.suave }}>{d.pie}</div>
      </Entra>
    </Lienzo>
  );
};

export const Ciclo: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const frame = useCurrentFrame();
  const d = con({ nodos: ["Encontrar el cuello", "Definir la meta", "Construir", "Poner en marcha", "Iterar", "Sincronizar"], centro: "Repetir" }, datos);
  const nodos: string[] = d.nodos;
  const CX = 960, CY = 560, R = 300;
  const ent = cuesFrames(datos, nodos.length, (i) => 10 + i * 12);
  const prog = tieneCues(datos) ? interpolate(frame, [ent[0] - 4, ent[nodos.length - 1] + 15], [0, 1], clamp) : interpolate(frame, [6, 100], [0, 1], clamp);
  const pos = (i: number) => { const a = -Math.PI / 2 + (i / nodos.length) * Math.PI * 2; return { a, x: CX + R * Math.cos(a), y: CY + R * Math.sin(a) }; };
  return (
    <Lienzo t={t}>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        <circle cx={CX} cy={CY} r={R} fill="none" stroke={t.suave} strokeOpacity={0.25} strokeWidth={14} />
        <circle cx={CX} cy={CY} r={R} fill="none" stroke={t.acento} strokeWidth={4} strokeLinecap="round" pathLength={1}
          strokeDasharray={1} strokeDashoffset={1 - prog} transform={`rotate(-90 ${CX} ${CY})`} />
        {nodos.map((_, i) => { const p = pos(i); return <circle key={i} cx={p.x} cy={p.y} r={i / nodos.length <= prog ? 14 : 8} fill={i / nodos.length <= prog ? t.acento : t.suave} />; })}
      </svg>
      {nodos.map((n, i) => {
        const p = pos(i), derecha = Math.cos(p.a) > 0.2, izquierda = Math.cos(p.a) < -0.2;
        return (
          <Entra key={n} t={t} retraso={ent[i]} dy={8} style={{ position: "absolute", top: p.y - 24 + (Math.sin(p.a) > 0.9 ? 50 : Math.sin(p.a) < -0.9 ? -50 : 0),
            left: derecha ? p.x + 36 : izquierda ? p.x - 436 : p.x - 200, width: 400, textAlign: derecha ? "left" : izquierda ? "right" : "center", fontSize: 34 }}>{n}</Entra>
        );
      })}
      <Entra t={t} retraso={tieneCues(datos) ? ent[nodos.length - 1] + 20 : 90} style={{ position: "absolute", left: CX - 250, top: CY - 40, width: 500, textAlign: "center" }}>
        <div style={{ fontFamily: t.serif, fontSize: 64 }}>{d.centro}</div>
      </Entra>
    </Lienzo>
  );
};

export const Tiempo: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const frame = useCurrentFrame();
  const d = con({ titulo: "Cómo llegamos aquí", leyenda: "Línea de tiempo", hitos: [{ a: "2019", n: "Primer cliente" }, { a: "2022", n: "Automatizo reseñas" }, { a: "2025", n: "Check-in digital" }, { a: "2027", n: "Un asistente por hotel" }] }, datos);
  const hitos: { a: string; n: string }[] = d.hitos;
  const ent = cuesFrames(datos, hitos.length, (i) => 14 + i * 26);
  const alto = tieneCues(datos) ? interpolate(frame, [ent[0] - 10, ent[hitos.length - 1] + 20], [0, 640], clamp) : interpolate(frame, [4, 110], [0, 640], clamp);
  return (
    <Lienzo t={t}>
      <div style={{ position: "absolute", left: 160, top: 110 }}><Encabezado t={t} titulo={d.titulo} leyenda={d.leyenda} /></div>
      <div style={{ position: "absolute", left: 640, top: 300, width: 2, height: alto, background: t.suave, opacity: 0.6 }} />
      {hitos.map((h, i) => (
        <Entra key={h.a} t={t} retraso={ent[i]} dy={14} style={{ position: "absolute", left: 0, top: 290 + i * 210, width: 1920 }}>
          <div style={{ position: "absolute", left: 420, width: 170, textAlign: "right", fontSize: 34, color: t.suave, top: 12 }}>{h.a}</div>
          <div style={{ position: "absolute", left: 631, top: 18, width: 20, height: 20, borderRadius: 20, background: t.acento }} />
          <div style={{ position: "absolute", left: 700, fontFamily: t.serif, fontSize: 60 }}>{h.n}</div>
        </Entra>
      ))}
    </Lienzo>
  );
};
