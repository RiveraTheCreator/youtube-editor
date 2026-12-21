import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { Aviso, Operacion } from "../../operacion";
import { hrefVivo } from "./router";

/** Estado compartido del panel «En vivo»: una sola consulta periódica que alimenta la página, la campana y los avisos emergentes. */
export type Ctx = { lista: Operacion[]; cargado: boolean };
export const OperacionCtx = createContext<Ctx>({ lista: [], cargado: false });
export const useOperacion = () => useContext(OperacionCtx);

export function useOperacionPoll(): Ctx {
  const [estado, setEstado] = useState<Ctx>({ lista: [], cargado: false });
  useEffect(() => {
    let vivo = true, t: ReturnType<typeof setTimeout>;
    const pedir = async () => {
      try { const l = await fetch("/api/operacion").then((r) => r.json()); if (vivo) setEstado({ lista: l, cargado: true }); } catch { /* el servidor se reinicia: se reintenta */ }
      if (vivo) t = setTimeout(pedir, document.hidden ? 8000 : 2500);
    };
    void pedir();
    return () => { vivo = false; clearTimeout(t); };
  }, []);
  return estado;
}

export const NIVEL: Record<Aviso["nivel"], string> = { info: "Info", ok: "Listo", alerta: "Atención", error: "Error" };
export const FASE: Record<string, string> = { general: "General", ingesta: "Ingesta", transcripcion: "Transcripción", cortes: "Cortes", render: "Render", graficos: "Gráficos", paquete: "Paquete", miniaturas: "Miniaturas", shorts: "Shorts", publicacion: "Publicación" };
export const hora = (iso: string) => new Date(iso).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit", hour12: false });
export const hace = (iso: string, ahora = Date.now()) => { const s = Math.max(0, (ahora - Date.parse(iso)) / 1000); return s < 90 ? "hace un momento" : s < 5400 ? `hace ${Math.round(s / 60)} min` : s < 129600 ? `hace ${Math.round(s / 3600)} h` : `hace ${Math.round(s / 86400)} d`; };

type ConSlug = Aviso & { slug: string; nombre: string };
const LEIDO = "ce.avisos.leidoHasta";
const importante = (a: Aviso) => a.nivel !== "info" || a.espera_usuario;

/** Campana de la cabecera + avisos emergentes + notificaciones del navegador (solo para avisos nuevos que importan). */
export function Campana() {
  const { lista, cargado } = useOperacion();
  const [abierto, setAbierto] = useState(false);
  const [leidoHasta, setLeidoHasta] = useState<number>(() => Number(localStorage.getItem(LEIDO)) || 0);
  const [toasts, setToasts] = useState<ConSlug[]>([]);
  const [permiso, setPermiso] = useState<NotificationPermission | "no">(typeof Notification === "undefined" ? "no" : Notification.permission);
  const vistos = useRef<Set<string> | null>(null), raiz = useRef<HTMLDivElement>(null);
  const todos: ConSlug[] = lista.flatMap((o) => o.avisos.map((a) => ({ ...a, slug: o.slug, nombre: o.nombre }))).sort((a, b) => Date.parse(b.t) - Date.parse(a.t));

  useEffect(() => { if (!localStorage.getItem(LEIDO)) { const ahora = Date.now(); localStorage.setItem(LEIDO, String(ahora)); setLeidoHasta(ahora); } }, []);
  useEffect(() => {
    if (!cargado) return;
    if (!vistos.current) { vistos.current = new Set(todos.map((a) => a.id)); return; } // lo que ya existía al abrir no avisa
    const nuevos = todos.filter((a) => !vistos.current!.has(a.id));
    if (!nuevos.length) return;
    nuevos.forEach((a) => vistos.current!.add(a.id));
    const importantes = nuevos.filter(importante);
    if (!importantes.length) return;
    setToasts((t) => [...t, ...importantes].slice(-4));
    if (permiso === "granted" && document.hidden) importantes.slice(-3).forEach((a) => { try { new Notification(`CabinaEdits · ${FASE[a.fase] ?? a.fase}`, { body: a.texto, tag: a.id }); } catch { /* sin permiso real */ } });
    for (const a of importantes) setTimeout(() => setToasts((t) => t.filter((x) => x.id !== a.id)), a.nivel === "error" ? 20000 : 9000);
  });
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (raiz.current && !raiz.current.contains(e.target as Node)) setAbierto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") setAbierto(false); };
    document.addEventListener("mousedown", fuera); document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("mousedown", fuera); document.removeEventListener("keydown", tecla); };
  }, [abierto]);

  const noLeidos = todos.filter((a) => importante(a) && Date.parse(a.t) > leidoHasta).length;
  const marcarLeidos = useCallback(() => { const ahora = Date.now(); localStorage.setItem(LEIDO, String(ahora)); setLeidoHasta(ahora); }, []);
  const activar = async () => { if (typeof Notification === "undefined") return; setPermiso(await Notification.requestPermission()); };

  return (
    <div className="campana" ref={raiz}>
      <button type="button" className="campana-boton" aria-label={`Avisos${noLeidos ? `: ${noLeidos} sin leer` : ""}`} aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
        <svg aria-hidden width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 20a2 2 0 0 0 3.4 0"/></svg>{noLeidos > 0 && <b className="campana-n">{noLeidos > 9 ? "9+" : noLeidos}</b>}
      </button>
      {abierto && (
        <div className="campana-pop" role="dialog" aria-label="Avisos">
          <div className="campana-cab"><b>Avisos</b><button type="button" className="mini" onClick={marcarLeidos} disabled={!noLeidos}>Marcar leídos</button></div>
          {!todos.length ? <p className="nota">Aún no hay avisos. Cuando opere un video los verás aquí.</p> : (
            <ul className="campana-lista">{todos.slice(0, 14).map((a) => (
              <li key={a.id} className={`aviso-fila ${a.nivel}${Date.parse(a.t) > leidoHasta && importante(a) ? " nuevo" : ""}`}>
                <i aria-hidden /><div><span>{a.texto}</span><small>{FASE[a.fase] ?? a.fase} · {hora(a.t)} · {a.nombre}</small></div>
              </li>))}
            </ul>)}
          <div className="campana-pie">
            <a href={hrefVivo()} onClick={() => setAbierto(false)}>Abrir «En vivo»</a>
            {permiso === "default" && <button type="button" className="mini" onClick={() => void activar()}>Avisos del navegador</button>}
            {permiso === "granted" && <small className="nota">Avisos del navegador activados</small>}
            {permiso === "denied" && <small className="nota">El navegador los bloqueó</small>}
          </div>
        </div>
      )}
      <div className="toasts" aria-live="polite">
        {toasts.map((a) => (
          <a key={a.id} className={`toast ${a.nivel}`} href={hrefVivo(a.slug)} onClick={() => setToasts((t) => t.filter((x) => x.id !== a.id))}>
            <i aria-hidden /><div><b>{a.espera_usuario ? "Te toca" : NIVEL[a.nivel]} · {FASE[a.fase] ?? a.fase}</b><span>{a.texto}</span></div>
          </a>))}
      </div>
    </div>
  );
}
