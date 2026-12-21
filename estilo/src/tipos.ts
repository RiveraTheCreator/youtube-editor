export type Paleta = { id: string; nombre: string; fondo: string; tarjeta: string; texto: string; suave: string; acento: string; borde: string };
export type Par = { id: string; nombre: string; titulo: string; cuerpo: string };
export type Marca = {
  paleta: string; fuentes: string; fondo: "liso" | "vineta" | "grano" | "degradado";
  tarjeta: "elevada" | "contorno" | "plana"; movimiento: "rapido" | "suave" | "elastico";
  recuadroCara: boolean; categorias: string[];
};

export const PALETAS: Paleta[] = [
  { id: "grafito", nombre: "Grafito (referencia)", fondo: "#131313", tarjeta: "#1b1b1b", texto: "#f5f5f5", suave: "#8c8c8c", acento: "#ffffff", borde: "rgba(255,255,255,0.07)" },
  { id: "papel", nombre: "Papel", fondo: "#f1ede3", tarjeta: "#fffdf8", texto: "#1c1b19", suave: "#7a7568", acento: "#1c1b19", borde: "rgba(0,0,0,0.09)" },
  { id: "ambar", nombre: "Ámbar", fondo: "#14110d", tarjeta: "#1d1812", texto: "#f6efe4", suave: "#9a8f7d", acento: "#f2a93b", borde: "rgba(242,169,59,0.16)" },
  { id: "menta", nombre: "Menta", fondo: "#0d1513", tarjeta: "#142220", texto: "#eaf7f3", suave: "#7fa39b", acento: "#5eead4", borde: "rgba(94,234,212,0.16)" },
  { id: "oceano", nombre: "Océano", fondo: "#0b1220", tarjeta: "#121b2e", texto: "#eaf0fb", suave: "#8093b3", acento: "#60a5fa", borde: "rgba(96,165,250,0.16)" },
  { id: "coral", nombre: "Coral", fondo: "#170f0e", tarjeta: "#221615", texto: "#fbeeea", suave: "#a98a84", acento: "#ff6b57", borde: "rgba(255,107,87,0.16)" },
];

export const PARES: Par[] = [
  { id: "newsreader", nombre: "Newsreader + Manrope (referencia)", titulo: "Newsreader", cuerpo: "Manrope" },
  { id: "fraunces", nombre: "Fraunces + Inter", titulo: "Fraunces", cuerpo: "Inter" },
  { id: "instrument", nombre: "Instrument Serif + DM Sans", titulo: "InstrumentSerif", cuerpo: "DMSans" },
  { id: "playfair", nombre: "Playfair Display + Work Sans", titulo: "PlayfairDisplay", cuerpo: "WorkSans" },
  { id: "grotesk", nombre: "Space Grotesk + Inter (sin serif)", titulo: "SpaceGrotesk", cuerpo: "Inter" },
  { id: "dmserif", nombre: "DM Serif Display + Outfit", titulo: "DMSerifDisplay", cuerpo: "Outfit" },
];

export const FONDOS: { id: Marca["fondo"]; nombre: string }[] = [
  { id: "liso", nombre: "Liso" }, { id: "vineta", nombre: "Viñeta" },
  { id: "grano", nombre: "Grano" }, { id: "degradado", nombre: "Degradado" },
];
export const TARJETAS: { id: Marca["tarjeta"]; nombre: string }[] = [
  { id: "elevada", nombre: "Elevada" }, { id: "contorno", nombre: "Contorno" }, { id: "plana", nombre: "Plana" },
];
export const MOVIMIENTOS: { id: Marca["movimiento"]; nombre: string; config: { damping: number; stiffness: number; mass: number } }[] = [
  { id: "rapido", nombre: "Rápido", config: { damping: 200, stiffness: 260, mass: 0.6 } },
  { id: "suave", nombre: "Suave", config: { damping: 30, stiffness: 80, mass: 1 } },
  { id: "elastico", nombre: "Elástico", config: { damping: 9, stiffness: 140, mass: 0.8 } },
];

export const MARCA_INICIAL: Marca = {
  paleta: "grafito", fuentes: "newsreader", fondo: "vineta", tarjeta: "elevada",
  movimiento: "suave", recuadroCara: true, categorias: [],
};

/** Props de toda composición: la marca elegida, los datos del gráfico y si es la versión real (no la de la galería). */
export type Props = { marca: Marca; datos?: Record<string, any>; real?: boolean };
export const con = <T extends Record<string, any>>(defecto: T, datos?: Record<string, any>): T => ({ ...defecto, ...(datos ?? {}) });
