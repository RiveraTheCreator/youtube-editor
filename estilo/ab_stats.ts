/** Estadística del A/B por ventanas: CTR agregado, intervalo de Wilson y ganador solo si la diferencia es clara. */
export type Grupo = { id: string; impresiones: number; clics: number };
export type Resultado = Grupo & { ctr: number; bajo: number; alto: number; suficiente: boolean };
export const MIN_IMPRESIONES = 1000;

/** El CTR se captura en porcentaje (4.5 = 4,5 %), como lo muestra Studio. */
export const ctrAFraccion = (v: number, escala: "porcentaje" | "fraccion" = "porcentaje") => (escala === "porcentaje" ? v / 100 : v);

export function wilson(clics: number, n: number, z = 1.96): { bajo: number; alto: number } {
  if (n <= 0) return { bajo: 0, alto: 1 };
  const p = clics / n, z2 = z * z, d = 1 + z2 / n;
  const c = (p + z2 / (2 * n)) / d, h = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / d;
  return { bajo: Math.max(0, c - h), alto: Math.min(1, c + h) };
}

export function compararCtr(grupos: Grupo[]): { resultados: Resultado[]; ganador: string | null; motivo: string } {
  const resultados = grupos.map((g) => ({ ...g, ctr: g.impresiones > 0 ? g.clics / g.impresiones : 0, ...wilson(g.clics, g.impresiones), suficiente: g.impresiones >= MIN_IMPRESIONES }))
    .sort((a, b) => b.ctr - a.ctr);
  if (resultados.length < 2) return { resultados, ganador: null, motivo: "Hace falta al menos otra combinación para comparar." };
  const poca = resultados.filter((r) => !r.suficiente);
  if (poca.length) return { resultados, ganador: null, motivo: `Poca muestra: ${poca.map((r) => r.id).join(", ")} no llega a ${MIN_IMPRESIONES} impresiones.` };
  const [a, b] = resultados;
  if (a.bajo > b.alto) return { resultados, ganador: a.id, motivo: "Diferencia clara: los intervalos de confianza (95 %) no se traslapan." };
  return { resultados, ganador: null, motivo: "Empate técnico: los intervalos de confianza se traslapan; alarga las ventanas o repite." };
}

/** Días de Analytics (zona Pacífico) que caen completos dentro de [inicio, fin): los días de transición se descartan. */
export function diasCompletos(inicio: Date, fin: Date): string[] {
  const zona = "America/Los_Angeles";
  const desfase = (y: number, m: number, d: number) => {
    const t = new Date(Date.UTC(y, m, d, 12)).toLocaleString("en-US", { timeZone: zona, timeZoneName: "shortOffset" });
    return Number(/GMT([+-]\d+)/.exec(t)?.[1] ?? -8);
  };
  const dias: string[] = [];
  for (let t = Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth(), inicio.getUTCDate() - 1); t <= fin.getTime() + 86400000; t += 86400000) {
    const f = new Date(t), y = f.getUTCFullYear(), m = f.getUTCMonth(), d = f.getUTCDate();
    const ini = Date.UTC(y, m, d) - desfase(y, m, d) * 3600000;
    if (ini >= inicio.getTime() && ini + 86400000 <= fin.getTime()) dias.push(`${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  }
  return dias;
}
