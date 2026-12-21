import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { con, type Props } from "../tipos";
import { cuesFrames, Encabezado, Entra, hasta, Lienzo, Tarjeta, tieneCues, useEntrada, useTema } from "./base";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export const Cifra: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const frame = useCurrentFrame();
  const d = con({ valor: 17, contexto: "De cada 100 hoteles", texto: "responde a sus huéspedes en menos de una hora" }, datos);
  const ini = cuesFrames(datos, 1, () => 10)[0];
  const valor = Math.round(interpolate(frame, [ini, ini + 70], [0, Math.min(100, Number(d.valor))], clamp));
  return (
    <Lienzo t={t}>
      <div style={{ position: "absolute", left: 170, top: 110, display: "grid", gridTemplateColumns: "repeat(10, 58px)", gap: 14 }}>
        <div style={{ gridColumn: "1 / -1", fontSize: 26, color: t.suave, marginBottom: 12 }}>{d.contexto}</div>
        {Array.from({ length: 100 }).map((_, i) => {
          const activo = i < valor;
          return <div key={i} style={{ width: 58, height: 58, borderRadius: 10, background: activo ? t.acento : t.tarjeta, border: `1px solid ${t.borde}`, opacity: activo ? 1 : 0.7 }} />;
        })}
      </div>
      <div style={{ position: "absolute", left: 1010, top: 330 }}>
        <div style={{ fontFamily: t.serif, fontSize: 250, letterSpacing: -6, lineHeight: 1 }}>{valor}%</div>
        <Entra t={t} retraso={ini + 40}><div style={{ fontSize: 38, color: t.suave, marginTop: 14, maxWidth: 640 }}>{d.texto}</div></Entra>
      </div>
    </Lienzo>
  );
};

export const Barras: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const d = con({ titulo: "Reservas directas al mes", leyenda: "Qué aporta cada módulo", barras: [{ n: "Antes", v: 100, base: 0 }, { n: "Reseñas", v: 14, base: 100 }, { n: "WhatsApp", v: 11, base: 114 }, { n: "Check-in", v: 16, base: 125 }, { n: "Campañas", v: 9, base: 141 }, { n: "Después", v: 150, base: 0 }] }, datos);
  const lista: { n: string; v: number; base: number }[] = d.barras.map((x: any) => ({ base: 0, ...x }));
  const tope = Math.max(...lista.map((x) => x.base + x.v)) * 1.07;
  const ent = cuesFrames(datos, lista.length, (i) => 14 + i * 9);
  const ALTO = 560;
  return (
    <Lienzo t={t}>
      <Tarjeta t={t} style={{ position: "absolute", left: 160, top: 120, width: 1440, height: 840 }}>
        <Encabezado t={t} titulo={d.titulo} leyenda={d.leyenda} />
        <div style={{ display: "flex", alignItems: "flex-end", gap: 36, height: ALTO, marginTop: 40 }}>
          {lista.map((b, i) => <Barra key={b.n + i} t={t} d={b} retraso={ent[i]} alto={ALTO} tope={tope} />)}
        </div>
      </Tarjeta>
    </Lienzo>
  );
};
const Barra: React.FC<{ t: ReturnType<typeof useTema>; d: { n: string; v: number; base: number }; retraso: number; alto: number; tope: number }> = ({ t, d, retraso, alto, tope }) => {
  const p = useEntrada(t, retraso);
  const total = d.base === 0 ? d.v : d.v;
  const esTotal = d.base === 0;
  return (
    <div style={{ flex: 1, height: alto, position: "relative" }}>
      <div style={{ position: "absolute", bottom: (d.base / tope) * alto * p, left: 0, right: 0, height: (total / tope) * alto * p, background: esTotal ? t.acento : t.suave, borderRadius: 8, opacity: esTotal ? 1 : 0.55 }} />
      <div style={{ position: "absolute", bottom: ((d.base + d.v) / tope) * alto * p + 14, width: "100%", textAlign: "center", fontFamily: t.serif, fontSize: 40, opacity: p }}>{esTotal ? d.v : `+${d.v}`}</div>
      <div style={{ position: "absolute", bottom: -48, width: "100%", textAlign: "center", fontSize: 24, color: t.suave }}>{d.n}</div>
    </div>
  );
};

export const Linea: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const frame = useCurrentFrame();
  const d = con({ titulo: "Consultas atendidas por semana", leyenda: "Hotel piloto · 10 semanas", serie: [22, 18, 23, 20, 21, 24, 32, 38, 45, 50], nota: "aquí entra el sistema ↘", notaEn: 6 }, datos);
  const y: number[] = d.serie;
  const maximo = Math.max(...y) * 1.1;
  const X0 = 170, W = 1060, Y0 = 760, H = 460;
  const pts = y.map((v, i) => [X0 + (i / (y.length - 1)) * W, Y0 - (v / maximo) * H] as const);
  const trazo = pts.map(([x, yy], i) => `${i ? "L" : "M"}${x},${yy}`).join(" ");
  const prog = interpolate(frame, [12, 95], [0, 1], clamp);
  const n = Math.min(pts.length - 1, Math.floor(prog * (pts.length - 1)));
  return (
    <Lienzo t={t}>
      <Tarjeta t={t} style={{ position: "absolute", left: 110, top: 100, width: 1480, height: 880 }}>
        <Encabezado t={t} titulo={d.titulo} leyenda={d.leyenda} />
      </Tarjeta>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {[0, 0.5, 1].map((f) => f * maximo).map((v) => <line key={v} x1={X0} x2={X0 + W} y1={Y0 - (v / maximo) * H} y2={Y0 - (v / maximo) * H} stroke={t.suave} strokeOpacity={0.25} />)}
        <path d={trazo} fill="none" stroke={t.acento} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - prog} />
        {pts.slice(0, n + 1).map(([x, yy], i) => <circle key={i} cx={x} cy={yy} r={i === d.notaEn ? 11 : 6} fill={t.acento} />)}
      </svg>
      <div style={{ position: "absolute", left: 1010, top: 440, opacity: interpolate(frame, [70, 90], [0, 1], clamp), fontFamily: t.serif, fontStyle: "italic", fontSize: 38, color: t.suave }}>{d.nota}</div>
    </Lienzo>
  );
};

export const Dona: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const frame = useCurrentFrame();
  const d = con({ titulo: "Los seis módulos", leyenda: "Qué se automatiza primero", pasos: ["Reseñas", "WhatsApp", "Check-in", "Campañas", "Reportes", "Equipo"] }, datos);
  const pasos: string[] = d.pasos;
  const activar = cuesFrames(datos, pasos.length, (i) => i * 26);
  const activo = Math.min(pasos.length - 1, Math.max(0, hasta(activar, frame) - 1));
  const R = 250, r = 150, CX = 600, CY = 540;
  const arco = (a0: number, a1: number) => {
    const p = (a: number, rad: number) => [CX + rad * Math.cos(a), CY + rad * Math.sin(a)];
    const [x0, y0] = p(a0, R), [x1, y1] = p(a1, R), [x2, y2] = p(a1, r), [x3, y3] = p(a0, r);
    return `M${x0},${y0} A${R},${R} 0 0 1 ${x1},${y1} L${x2},${y2} A${r},${r} 0 0 0 ${x3},${y3} Z`;
  };
  const p = useEntrada(t);
  return (
    <Lienzo t={t}>
      <div style={{ position: "absolute", left: 140, top: 100 }}><Encabezado t={t} titulo={d.titulo} leyenda={d.leyenda} /></div>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {pasos.map((_, i) => {
          const a0 = -Math.PI / 2 + (i / pasos.length) * Math.PI * 2 + 0.03, a1 = -Math.PI / 2 + ((i + 1) / pasos.length) * Math.PI * 2 - 0.03;
          return <path key={i} d={arco(a0, a1)} fill={i === activo ? t.acento : t.suave} opacity={(i === activo ? 1 : 0.28) * p} />;
        })}
        <text x={CX} y={CY + 30} textAnchor="middle" fontFamily={t.serif} fontSize={96} fill={t.texto}>{activo + 1} de {pasos.length}</text>
      </svg>
      <div style={{ position: "absolute", left: 1120, top: 330, display: "grid", gap: 22 }}>
        {pasos.map((n, i) => (
          <div key={n} style={{ fontSize: 40, display: "flex", alignItems: "center", gap: 22, color: i === activo ? t.texto : t.suave, opacity: i === activo ? 1 : 0.55 }}>
            <div style={{ width: 22, height: 22, borderRadius: 6, background: i === activo ? t.acento : t.suave }} />{n}
          </div>
        ))}
      </div>
    </Lienzo>
  );
};
