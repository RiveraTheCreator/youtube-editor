/** Utilidades de calendario del portal: sin dependencias, en hora local del navegador (puras y probadas). */
export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
/** Lunes primero, como en México. */
export const DIAS_CORTOS = ["lu", "ma", "mi", "ju", "vi", "sá", "do"];

const p2 = (n: number) => String(n).padStart(2, "0");

/** «2026-12-20» en hora local. */
export const claveDia = (t: Date) => `${t.getFullYear()}-${p2(t.getMonth() + 1)}-${p2(t.getDate())}`;
/** «10:30» en hora local. */
export const claveHora = (t: Date) => `${p2(t.getHours())}:${p2(t.getMinutes())}`;
export const mismoDia = (a: Date, b: Date) => claveDia(a) === claveDia(b);

export type Celda = { clave: string; dia: number; delMes: boolean };

/** Cuadrícula de 6 semanas (42 celdas) del mes; `mes` es 0–11. Las celdas de relleno son de los meses vecinos. */
export function cuadriculaMes(anio: number, mes: number): Celda[] {
  const primero = new Date(anio, mes, 1);
  const desfase = (primero.getDay() + 6) % 7; // lunes = 0
  const celdas: Celda[] = [];
  for (let i = 0; i < 42; i++) {
    const t = new Date(anio, mes, 1 - desfase + i);
    celdas.push({ clave: claveDia(t), dia: t.getDate(), delMes: t.getMonth() === ((mes % 12) + 12) % 12 });
  }
  return celdas;
}

/** Opciones de hora cada `paso` minutos («00:00» … «23:30»). */
export function opcionesHora(paso = 30): string[] {
  const l: string[] = [];
  for (let m = 0; m < 24 * 60; m += paso) l.push(`${p2(Math.floor(m / 60))}:${p2(m % 60)}`);
  return l;
}

/** Las opciones de hora más, si hace falta, la hora actual del plan (p. ej. 10:07) para que el desplegable no la pierda. */
export function opcionesHoraCon(actual: string, paso = 30): string[] {
  const base = opcionesHora(paso);
  return base.includes(actual) ? base : [...base, actual].sort();
}

/** ISO (UTC) → fecha y hora locales. */
export const aLocal = (iso: string) => { const t = new Date(iso); return { fecha: claveDia(t), hora: claveHora(t) }; };

/** Fecha «AAAA-MM-DD» y hora «HH:MM» locales → ISO (UTC), o null si no son válidas. */
export function deLocal(fecha: string, hora: string): string | null {
  const f = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha), h = /^(\d{2}):(\d{2})$/.exec(hora);
  if (!f || !h) return null;
  const t = new Date(Number(f[1]), Number(f[2]) - 1, Number(f[3]), Number(h[1]), Number(h[2]));
  if (Number.isNaN(t.getTime()) || claveDia(t) !== fecha || claveHora(t) !== hora) return null; // p. ej. 31 de abril o la hora que no existe por cambio de horario
  return t.toISOString();
}

/** Mes anterior/siguiente de (año, mes 0–11). */
export const moverMes = (anio: number, mes: number, delta: number) => { const t = new Date(anio, mes + delta, 1); return { anio: t.getFullYear(), mes: t.getMonth() }; };

/** «domingo 20 de diciembre de 2026, 10:00» para mostrar en el botón del selector. */
export const textoFecha = (iso: string) => new Date(iso).toLocaleString("es", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
