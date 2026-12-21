import { useEffect, useState } from "react";

export type Ruta =
  | { v: "inicio" } | { v: "vivo"; slug?: string } | { v: "estilos" } | { v: "ajustes"; q: URLSearchParams }
  | { v: "proyecto"; slug: string; vista: Vista };
export type Vista = "resumen" | "transcripcion" | "titulos" | "shorts" | "miniaturas" | "publicacion";
export const VISTAS: { id: Vista; nombre: string }[] = [
  { id: "resumen", nombre: "Resumen" }, { id: "transcripcion", nombre: "Transcripción" },
  { id: "titulos", nombre: "Títulos y paquete" }, { id: "shorts", nombre: "Shorts" }, { id: "miniaturas", nombre: "Miniaturas" }, { id: "publicacion", nombre: "Publicación" },
];

export function leerRuta(h = location.hash): Ruta {
  const [camino, q = ""] = h.replace(/^#\/?/, "").split("?");
  const [a, b, c] = camino.split("/");
  if (a === "estilos") return { v: "estilos" };
  if (a === "vivo") return { v: "vivo", slug: b };
  if (a === "ajustes") return { v: "ajustes", q: new URLSearchParams(q) };
  if (a === "proyecto" && b) return { v: "proyecto", slug: b, vista: (VISTAS.some((x) => x.id === c) ? c : "resumen") as Vista };
  return { v: "inicio" };
}
export const hrefVivo = (slug?: string) => (slug ? `#/vivo/${slug}` : "#/vivo");
export const hrefProyecto = (slug: string, vista: Vista = "resumen") => `#/proyecto/${slug}/${vista}`;

export function useRuta(): Ruta {
  const [r, setR] = useState<Ruta>(leerRuta());
  useEffect(() => { const f = () => setR(leerRuta()); window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); }, []);
  return r;
}
