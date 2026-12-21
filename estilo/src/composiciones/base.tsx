import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { loadFont as cargarNewsreader } from "@remotion/google-fonts/Newsreader";
import { loadFont as cargarManrope } from "@remotion/google-fonts/Manrope";
import { loadFont as cargarFraunces } from "@remotion/google-fonts/Fraunces";
import { loadFont as cargarInter } from "@remotion/google-fonts/Inter";
import { loadFont as cargarInstrument } from "@remotion/google-fonts/InstrumentSerif";
import { loadFont as cargarDMSans } from "@remotion/google-fonts/DMSans";
import { loadFont as cargarPlayfair } from "@remotion/google-fonts/PlayfairDisplay";
import { loadFont as cargarWork } from "@remotion/google-fonts/WorkSans";
import { loadFont as cargarGrotesk } from "@remotion/google-fonts/SpaceGrotesk";
import { loadFont as cargarDMSerif } from "@remotion/google-fonts/DMSerifDisplay";
import { loadFont as cargarOutfit } from "@remotion/google-fonts/Outfit";
import { MOVIMIENTOS, PALETAS, PARES, type Marca } from "../tipos";

type Cargador = (estilo?: any, opciones?: any) => { fontFamily: string };
const CARGADORES: Record<string, Cargador> = {
  Newsreader: cargarNewsreader, Manrope: cargarManrope, Fraunces: cargarFraunces, Inter: cargarInter,
  InstrumentSerif: cargarInstrument, DMSans: cargarDMSans, PlayfairDisplay: cargarPlayfair,
  WorkSans: cargarWork, SpaceGrotesk: cargarGrotesk, DMSerifDisplay: cargarDMSerif, Outfit: cargarOutfit,
};
const cargar = (nombre: string) => CARGADORES[nombre]("normal", { weights: ["400", "500", "600"], subsets: ["latin"] }).fontFamily;

export type Tema = ReturnType<typeof useTema>;
export function useTema(marca: Marca) {
  const p = PALETAS.find((x) => x.id === marca.paleta) ?? PALETAS[0];
  const par = PARES.find((x) => x.id === marca.fuentes) ?? PARES[0];
  const mov = (MOVIMIENTOS.find((x) => x.id === marca.movimiento) ?? MOVIMIENTOS[1]).config;
  return { ...p, serif: `${cargar(par.titulo)}, serif`, sans: `${cargar(par.cuerpo)}, sans-serif`, mov, marca };
}

/** Progreso 0→1 con el resorte de la marca; `retraso` en frames. */
export function useEntrada(t: Tema, retraso = 0) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - retraso, fps, config: t.mov });
}

export const Entra: React.FC<{ t: Tema; retraso?: number; dy?: number; style?: React.CSSProperties; children: React.ReactNode }> =
  ({ t, retraso = 0, dy = 24, style, children }) => {
    const p = useEntrada(t, retraso);
    return <div style={{ opacity: Math.min(1, p * 1.4), transform: `translateY(${(1 - p) * dy}px)`, ...style }}>{children}</div>;
  };

export const Lienzo: React.FC<{ t: Tema; transparente?: boolean; children?: React.ReactNode }> = ({ t, transparente, children }) => {
  const f = t.marca.fondo;
  const fondo = transparente ? "transparent"
    : f === "vineta" ? `radial-gradient(ellipse at 50% 45%, color-mix(in srgb, ${t.tarjeta} 70%, ${t.fondo}), ${t.fondo} 75%)`
    : f === "degradado" ? `linear-gradient(160deg, ${t.fondo} 35%, color-mix(in srgb, ${t.acento} 14%, ${t.fondo}))`
    : t.fondo;
  return (
    <AbsoluteFill style={{ background: fondo, color: t.texto, fontFamily: t.sans, lineHeight: 1.25 }}>
      {f === "grano" && !transparente && (
        <svg width="100%" height="100%" style={{ position: "absolute", inset: 0, opacity: 0.09, mixBlendMode: "overlay" }}>
          <filter id="g"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" stitchTiles="stitch" /></filter>
          <rect width="100%" height="100%" filter="url(#g)" />
        </svg>
      )}
      {children}
    </AbsoluteFill>
  );
};

export const Tarjeta: React.FC<{ t: Tema; style?: React.CSSProperties; children?: React.ReactNode }> = ({ t, style, children }) => {
  const e = t.marca.tarjeta;
  return (
    <div style={{
      background: t.tarjeta, borderRadius: 22, padding: 56,
      border: e === "contorno" ? `2px solid ${t.suave}55` : `1px solid ${t.borde}`,
      boxShadow: e === "elevada" ? "0 40px 90px rgba(0,0,0,0.38)" : "none", ...style,
    }}>{children}</div>
  );
};

/** Encabezado típico: título serif y leyenda gris debajo. */
export const Encabezado: React.FC<{ t: Tema; titulo: string; leyenda?: string; retraso?: number }> = ({ t, titulo, leyenda, retraso = 0 }) => (
  <Entra t={t} retraso={retraso} dy={14}>
    <div style={{ fontFamily: t.serif, fontSize: 64, lineHeight: 1.05, letterSpacing: -1 }}>{titulo}</div>
    {leyenda && <div style={{ fontSize: 26, color: t.suave, marginTop: 10 }}>{leyenda}</div>}
  </Entra>
);

export { interpolate, useCurrentFrame, useVideoConfig };

export const FPS = 30;
const tieneCues = (datos?: Record<string, any>) => Array.isArray(datos?.cues);
export { tieneCues };
/** Frame en que entra el ítem i: el `cue` (segundos desde que empieza el gráfico) si existe; si no, el ritmo de siempre. */
export function cuesFrames(datos: Record<string, any> | undefined, n: number, defecto: (i: number) => number): number[] {
  const c: number[] | undefined = tieneCues(datos) ? datos!.cues : undefined;
  return Array.from({ length: n }, (_, i) => (c && c[i] != null ? Math.round(c[i] * FPS) : defecto(i)));
}
/** Cuántos ítems ya entraron en este frame. */
export const hasta = (frames: number[], frame: number) => frames.filter((f) => f <= frame).length;
