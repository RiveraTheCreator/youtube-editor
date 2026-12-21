import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { con, type Props } from "../tipos";
import { Entra, Lienzo, useEntrada, useTema, type Tema } from "./base";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export const Captura: React.FC<Props> = ({ marca, datos }) => {
  const t = useTema(marca);
  const frame = useCurrentFrame();
  const barrido = interpolate(frame, [40, 80], [0, 1], clamp);
  const d = con({ url: "ejemplo-noticias.com/hoteles-ia", titular: "Los hoteles independientes adoptan IA para atender huéspedes", frase: "El 70 % de las reservas directas se pierde por tardar en responder." }, datos);
  const lineas = [0.92, 0.8, 0.88, 0.6, 0.85, 0.7];
  return (
    <Lienzo t={t}>
      <Entra t={t} dy={40} style={{ position: "absolute", left: 130, top: 90, width: 1500, height: 900 }}>
        <div style={{ height: "100%", borderRadius: 18, overflow: "hidden", background: t.marca.paleta === "papel" ? "#ffffff" : "#e9e7e1", color: "#1d1d1d", boxShadow: "0 40px 90px rgba(0,0,0,0.4)" }}>
          <div style={{ height: 64, background: "#d8d6d0", display: "flex", alignItems: "center", gap: 10, padding: "0 24px" }}>
            {["#ff5f57", "#febc2e", "#28c840"].map((c) => <div key={c} style={{ width: 16, height: 16, borderRadius: 16, background: c }} />)}
            <div style={{ marginLeft: 24, flex: 1, height: 34, borderRadius: 17, background: "#f2f1ed", fontSize: 20, display: "flex", alignItems: "center", padding: "0 20px", color: "#6b6b6b" }}>{d.url}</div>
          </div>
          <div style={{ padding: "50px 80px" }}>
            <div style={{ fontFamily: t.serif, fontSize: 60, lineHeight: 1.1, marginBottom: 36 }}>{d.titular}</div>
            {lineas.map((w, i) => i === 2 ? (
              <div key={i} style={{ position: "relative", fontSize: 32, margin: "20px 0", width: `${w * 100}%` }}>
                <span style={{ position: "relative", zIndex: 1 }}>{d.frase}</span>
                <div style={{ position: "absolute", left: 0, bottom: 2, height: 12, width: `${barrido * 100}%`, background: t.acento, opacity: 0.55 }} />
              </div>
            ) : <div key={i} style={{ height: 18, margin: "26px 0", width: `${w * 100}%`, background: "#c9c7c1", borderRadius: 9 }} />)}
          </div>
        </div>
      </Entra>
    </Lienzo>
  );
};

/** Cámara completa → gráfico con recuadro de cara. `Camara` es solo un marcador de posición. */
export const Camara: React.FC<{ t: Tema; w: number; h: number; radio: number }> = ({ t, w, h, radio }) => (
  <div style={{ width: w, height: h, borderRadius: radio, overflow: "hidden", position: "relative", background: "linear-gradient(135deg,#9a949a,#4b4a4f)", border: `1px solid ${t.borde}` }}>
    <div style={{ position: "absolute", left: "50%", top: "30%", width: "34%", height: "40%", transform: "translateX(-50%)", borderRadius: "50%", background: "#d9b9a2" }} />
    <div style={{ position: "absolute", left: "50%", top: "74%", width: "70%", height: "60%", transform: "translateX(-50%)", borderRadius: "40% 40% 0 0", background: "#3a3a3e" }} />
  </div>
);

export const CambioDePlano: React.FC<Props> = ({ marca, datos, real }) => {
  const t = useTema(marca);
  const frame = useCurrentFrame();
  const d = con({ titulo: "El cuello de botella", subtitulo: "Plano de gráfico con recuadro de cara" }, datos);
  const p = useEntrada(t, real ? 0 : 55);
  const w = interpolate(p, [0, 1], [1920, 230]), h = interpolate(p, [0, 1], [1080, 310]);
  const x = interpolate(p, [0, 1], [0, 1920 - 230 - 28]), y = interpolate(p, [0, 1], [0, (1080 - 310) / 2]);
  const gráfico = real ? interpolate(frame, [4, 20], [0, 1], clamp) : interpolate(frame, [58, 78], [0, 1], clamp);
  return (
    <Lienzo t={t}>
      <div style={{ opacity: gráfico }}>
        <div style={{ position: "absolute", left: 150, top: 380, fontFamily: t.serif, fontSize: 150, letterSpacing: -3 }}>{d.titulo}</div>
        <div style={{ position: "absolute", left: 156, top: 570, fontSize: 36, color: t.suave }}>{d.subtitulo}</div>
      </div>
      {!real && <div style={{ position: "absolute", left: x, top: y, boxShadow: p > 0.5 ? "0 24px 60px rgba(0,0,0,0.45)" : "none" }}>
        <Camara t={t} w={w} h={h} radio={interpolate(p, [0, 1], [0, 22])} />
      </div>}
    </Lienzo>
  );
};
