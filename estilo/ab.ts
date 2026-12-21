/** Lógica pura del A/B: títulos candidatos, combinaciones con miniaturas y rondas de prueba. */
export type Combo = { titulo: string; miniatura: string | null }; // null = «ganadora de la ronda anterior», aún sin decidir
export type Ronda = { n: number; nombre: string; combinaciones: Combo[]; ganadora?: string; nota?: string };
export type Resultados = Record<string, { ganadora?: string; nota?: string }>;
export type PlanAb = { marcadas: string[]; resultados: Resultados };

export const MAX_AB = 3;
export const comboId = (c: Combo) => `${c.miniatura ?? "?"}||${c.titulo}`;
export const partirId = (id: string): Combo => { const i = id.indexOf("||"); const m = id.slice(0, i); return { miniatura: m === "?" ? null : m, titulo: id.slice(i + 2) }; };

/** 2–3 títulos distintos, todos conocidos, con el principal dentro de la lista. */
export function validarTitulosAb(lista: unknown, principal: unknown, conocidos: string[]): { titulos: string[]; principal: string } {
  if (!Array.isArray(lista) || lista.some((t) => typeof t !== "string")) throw new Error("Lista de títulos inválida.");
  const titulos = [...new Set(lista as string[])];
  if (titulos.length < 2 || titulos.length > MAX_AB) throw new Error("Elige entre 2 y 3 títulos para el A/B.");
  const raro = titulos.find((t) => !conocidos.includes(t));
  if (raro) throw new Error(`Ese título no está en las propuestas: ${raro.slice(0, 60)}`);
  const p = typeof principal === "string" && titulos.includes(principal) ? principal : titulos[0];
  return { titulos, principal: p };
}

/** Rondas sugeridas. Con una miniatura única se prueban títulos; con varias, primero miniaturas (la prueba nativa de YouTube admite 3). */
export function construirRondas(o: { titulos: string[]; finales: string[]; principal: string; resultados?: Resultados }): Ronda[] {
  const { titulos, finales, principal } = o;
  const res = o.resultados ?? {};
  const rondas: Ronda[] = [];
  const principalOk = titulos.includes(principal) ? principal : titulos[0];
  const ganadoraDe = (n: number) => (res[String(n)]?.ganadora ? partirId(res[String(n)]!.ganadora!) : null);
  const con = (n: number, r: Omit<Ronda, "n" | "ganadora" | "nota">): Ronda => ({ n, ...r, ganadora: res[String(n)]?.ganadora, nota: res[String(n)]?.nota });
  if (finales.length >= 2 && principalOk) {
    rondas.push(con(rondas.length + 1, { nombre: "Miniaturas", combinaciones: finales.map((m) => ({ titulo: principalOk, miniatura: m })) }));
  }
  if (titulos.length >= 2) {
    const prev = rondas.length ? ganadoraDe(rondas.length)?.miniatura ?? null : finales[0] ?? null;
    rondas.push(con(rondas.length + 1, { nombre: "Títulos", combinaciones: titulos.map((t) => ({ titulo: t, miniatura: prev })) }));
  }
  if (rondas.length === 2) {
    const m = ganadoraDe(1)?.miniatura ?? null, t = ganadoraDe(2)?.titulo ?? null;
    if (m && t) rondas.push(con(3, { nombre: "Combinación final", combinaciones: [{ titulo: t, miniatura: m }] }));
    else rondas.push(con(3, { nombre: "Combinación final (mejor título × mejor miniatura)", combinaciones: [{ titulo: t ?? "ganador de la ronda 2", miniatura: m }] }));
  }
  return rondas;
}

export function validarPlanAb(d: unknown): PlanAb {
  const o = (d ?? {}) as any;
  if (!Array.isArray(o.marcadas) || o.marcadas.some((x: unknown) => typeof x !== "string" || !x.includes("||") || x.length > 400)) throw new Error("Combinaciones inválidas.");
  const resultados: Resultados = {};
  for (const [k, v] of Object.entries(o.resultados ?? {})) {
    if (!/^[1-3]$/.test(k)) throw new Error("Ronda inválida.");
    const r = v as any;
    resultados[k] = { ...(typeof r?.ganadora === "string" && r.ganadora.includes("||") ? { ganadora: r.ganadora } : {}), ...(typeof r?.nota === "string" ? { nota: r.nota.slice(0, 500) } : {}) };
  }
  return { marcadas: [...new Set<string>(o.marcadas)].slice(0, 12), resultados };
}
