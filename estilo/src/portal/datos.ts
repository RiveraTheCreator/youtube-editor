import { useCallback, useEffect, useState } from "react";

export type Tramo = { inicio: number; fin: number };
export type Disp = "curiosity" | "longing" | "insecurity" | "connection" | "knowledge";
export type TituloIA = { titulo: string; plantilla: number; disparadores: Disp[]; por_que: string };
export type Lote = { tipo: "default" | "pedido"; disparadores?: Disp[]; modelo?: string; fecha?: string; titulos: TituloIA[] };
export type Clip = Tramo & { nombre: string; gancho?: string; promesa?: string; cierre?: string; razon?: string; estado?: string };
export type ConceptoMini = { id: string; nombre: string; idea: string; por_que: string; composicion: string; texto: string; disparadores: Disp[]; prompt_imagen: string; refs_sugeridas: string[] };
export type Miniaturas = {
  brief: { titulo: string; premisa: string; payoff: string; audiencia?: string; contexto_canal?: string; restricciones?: string } | null;
  investigacion: { videos: { titulo: string; canal: string; url: string; vistas: string; antiguedad: string; patron: string }[]; patrones: string[]; nota?: string } | null;
  conceptos: { modelo: string; conceptos: ConceptoMini[] } | null;
  refs: { id: string; etiqueta: string; archivo: string }[]; bocetos: string[]; finales: string[];
  gasto: { total: number; tope: number; items: { etapa: string; concepto: string; usd: number; archivo: string }[] }; costoEstimado: number; ganadores: { bocetos: string[]; finales: string[] }; planAb: { marcadas: string[]; resultados: Record<string, { ganadora?: string; nota?: string }> }; rondas: { n: number; nombre: string; combinaciones: { titulo: string; miniatura: string | null }[]; ganadora?: string; nota?: string }[];
};
export type AccionPub = { id: string; tipo: "subir_video" | "subir_short" | "miniatura" | "titulo"; cuando: string | null; clip?: string; archivo?: string; titulo?: string; ronda?: number };
export type PlanPub = {
  video: { titulo: string; descripcion: string; archivo: string; miniatura: string; publishAt: string };
  shorts: { clip: string; titulo: string; descripcion: string; publishAt: string }[];
  ventana_dias: number; ventanas: { id: string; ronda: number; combo: string; desde: string; hasta: string }[]; acciones: AccionPub[];
  aprobado_hash: string | null; aprobado_en?: string;
};
export type VentanaRes = { id: string; ronda: number; combo: string; desde: string; hasta: string; dias: string[]; impresiones: number; clics: number; ctr: number; vistas: number; duracionMedia: number; sinImpresiones: boolean; vistasProvisionales?: boolean };
export type Publicacion = {
  plan: PlanPub | null; hash: string | null; vigente: boolean; ejecutando: boolean;
  estado: { videoId?: string; shorts: Record<string, string>; items: Record<string, { estado: "hecho" | "error" | "atrasado" | "omitido" | "en-curso"; error?: string; en?: string; intentos?: number }>; ultimo_error?: string };
  resultados: { ventanas: VentanaRes[]; sugerencias: Record<string, { ganador: string | null; motivo: string; resultados: { id: string; impresiones: number; clics: number; ctr: number; bajo: number; alto: number }[] }>; actualizado: string; nota?: string; errorAnalytics?: string } | null;
  manual: Record<string, { impresiones: number; ctr: number }>;
  hashtags: { sugeridos: { tag: string; motivo: string }[]; elegidos: string[]; en_titulo: string[]; modelo?: string; generado_en?: string };
};
export type Datos = {
  publicacion: Publicacion;
  miniaturas: Miniaturas;
  slug: string; meta: { duracion: number; secciones: { archivo: string; duracion: number }[] } | null;
  pasos: { paso: string; quien: string; hecho: boolean; segundos?: number; donde?: string; cuando?: string }[];
  descartes: (Tramo & { motivo?: string })[] | null; cortes: Tramo[] | null; silencios: Tramo[] | null;
  graficos: (Tramo & { plantilla: string; datos: Record<string, unknown> })[] | null;
  clips: Clip[] | null; transcripcion: (Tramo & { texto: string })[];
  archivos: Record<string, { size: number; mtime: number } | null>; paquete: string | null;
  titulos: { lotes: Lote[] } | null; pedido: { disparadores: Disp[] } | null;
  proyecto: { nombre?: string; titulo_elegido?: string; titulos_ab?: string[] } | null;
  shorts: Record<string, { musica?: { archivo: string; db: number; vibe?: string } } | null>;
  clipsEstado: Record<string, { estado: string }> | null; drive: { carpeta: string; fecha: string } | null;
};

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export const mb = (n?: number) => (n ? `${(n / 1e6).toFixed(0)} MB` : "—");
export const nombreDe = (d: Datos) => d.proyecto?.nombre || d.proyecto?.titulo_elegido || d.titulos?.lotes[0]?.titulos[0]?.titulo || d.slug;

export async function post(url: string, cuerpo: unknown = {}) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? `Error ${r.status}`);
  return d;
}

export function useProyecto(slug: string, cada = 6000) {
  const [d, setD] = useState<Datos | null>(null);
  const cargar = useCallback(() => { fetch(`/api/trabajos/${slug}`).then((r) => r.json()).then(setD).catch(() => {}); }, [slug]);
  useEffect(() => { setD(null); cargar(); const i = setInterval(cargar, cada); return () => clearInterval(i); }, [cargar, cada]);
  return { d, recargar: cargar };
}

export function useProyectos() {
  const [lista, setLista] = useState<Datos[] | null>(null);
  const cargar = useCallback(async () => {
    const slugs: string[] = await fetch("/api/trabajos").then((r) => r.json());
    setLista(await Promise.all(slugs.map((s) => fetch(`/api/trabajos/${s}`).then((r) => r.json()))));
  }, []);
  useEffect(() => { void cargar(); const i = setInterval(() => void cargar(), 8000); return () => clearInterval(i); }, [cargar]);
  return { lista, recargar: cargar };
}

export const copiar = (t: string) => navigator.clipboard?.writeText(t);
