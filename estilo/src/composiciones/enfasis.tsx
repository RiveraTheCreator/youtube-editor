import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { con, type Props } from "../tipos";
import { cuesFrames, Entra, hasta, Lienzo, useEntrada, useTema } from "./base";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const sombra = "0 4px 30px rgba(0,0,0,0.65)";

/** Palabra o frase corta resaltada, con subrayado que se dibuja. Transparente: va sobre tu cara. */
export const Clave: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const d = con({ texto: "cuello de botella", detalle: "", lado: "izquierda" }, datos);
  const [ini] = cuesFrames(datos, 1, () => 6);
  const p = useEntrada(t, ini);
  const raya = useEntrada(t, ini + 10);
  const izq = d.lado !== "derecha";
  return (
    <Lienzo t={t} transparente>
      <div style={{ position: "absolute", bottom: 130, [izq ? "left" : "right"]: 90, transform: `translateY(${(1 - p) * 30}px)`, opacity: Math.min(1, p * 2) }}>
        <div style={{ background: `${t.tarjeta}ee`, border: `1px solid ${t.borde}`, borderRadius: 16, padding: "22px 44px 26px", boxShadow: "0 20px 50px rgba(0,0,0,0.4)" }}>
          <div style={{ fontFamily: t.serif, fontSize: 92, letterSpacing: -2, lineHeight: 1.05 }}>{d.texto}</div>
          <div style={{ height: 8, marginTop: 10, borderRadius: 4, background: t.acento, width: `${raya * 100}%`, opacity: 0.85 }} />
          {d.detalle && <div style={{ fontSize: 30, color: t.suave, marginTop: 14 }}>{d.detalle}</div>}
        </div>
      </div>
    </Lienzo>
  );
};

/** Frase memorable, palabra por palabra al ritmo de lo que dices (`cues`, uno por palabra o grupo). */
export const Frase: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const frame = useCurrentFrame();
  const d = con({ texto: "La claridad siempre va a venir con la acción.", autor: "" }, datos);
  const palabras = String(d.texto).split(" ");
  const ent = cuesFrames(datos, palabras.length, (i) => 6 + i * 5);
  const fondo = interpolate(frame, [0, 14], [0, 1], clamp);
  return (
    <Lienzo t={t} transparente>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 520, opacity: fondo, background: "linear-gradient(to top, rgba(0,0,0,0.78), rgba(0,0,0,0))" }} />
      <div style={{ position: "absolute", left: 160, right: 160, bottom: 110, textAlign: "center" }}>
        <div style={{ fontFamily: t.serif, fontSize: 84, lineHeight: 1.12, letterSpacing: -1.5, textShadow: sombra }}>
          {palabras.map((w, i) => {
            const k = Math.min(1, Math.max(0, (frame - ent[i]) / 8));
            return <span key={i} style={{ display: "inline-block", marginRight: 22, opacity: k, transform: `translateY(${(1 - k) * 18}px)`, color: i >= hasta(ent, frame) - 1 && hasta(ent, frame) < palabras.length ? t.texto : t.texto }}>{w}</span>;
          })}
        </div>
        {d.autor && <Entra t={t} retraso={ent[palabras.length - 1] + 10}><div style={{ fontSize: 30, color: "#d6d6d6", marginTop: 18, textShadow: sombra }}>{d.autor}</div></Entra>}
      </div>
    </Lienzo>
  );
};

/** Un número con etiqueta en la esquina superior derecha. */
export const CifraMini: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const d = con({ valor: "13 %", etiqueta: "de conversión" }, datos);
  const [ini] = cuesFrames(datos, 1, () => 6);
  const p = useEntrada(t, ini);
  return (
    <Lienzo t={t} transparente>
      <div style={{ position: "absolute", top: 80, right: 90, transform: `scale(${0.85 + 0.15 * p})`, transformOrigin: "top right", opacity: Math.min(1, p * 2) }}>
        <div style={{ background: `${t.tarjeta}ee`, border: `1px solid ${t.borde}`, borderRadius: 18, padding: "24px 44px", textAlign: "right", boxShadow: "0 20px 50px rgba(0,0,0,0.4)" }}>
          <div style={{ fontFamily: t.serif, fontSize: 130, letterSpacing: -3, lineHeight: 1, color: t.acento === t.texto ? t.texto : t.acento }}>{d.valor}</div>
          <div style={{ fontSize: 30, color: t.suave, marginTop: 6 }}>{d.etiqueta}</div>
        </div>
      </div>
    </Lienzo>
  );
};

/** 2 a 4 palabras que aparecen en una columna a la derecha mientras las dices. */
export const ListaViva: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const d = con({ items: ["Un rol", "Una meta", "Contexto"] }, datos);
  const items: string[] = d.items;
  const ent = cuesFrames(datos, items.length, (i) => 6 + i * 22);
  return (
    <Lienzo t={t} transparente>
      <div style={{ position: "absolute", right: 90, top: 250, display: "grid", gap: 18, justifyItems: "end" }}>
        {items.map((x, i) => (
          <Entra key={i} t={t} retraso={ent[i]} dy={0} style={{ }}>
            <div style={{ background: `${t.tarjeta}ee`, border: `1px solid ${t.borde}`, borderRight: `8px solid ${t.acento}`, borderRadius: 14, padding: "16px 36px", fontFamily: t.serif, fontSize: 58, boxShadow: "0 16px 40px rgba(0,0,0,0.35)" }}>{x}</div>
          </Entra>
        ))}
      </div>
    </Lienzo>
  );
};
