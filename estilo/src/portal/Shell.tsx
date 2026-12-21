import React, { useEffect } from "react";
import { Progreso } from "../panel/Progreso";
import { Campana, OperacionCtx, useOperacionPoll } from "./Avisos";
import { hrefProyecto, VISTAS, type Ruta } from "./router";

const NAV = [
  { v: "inicio", href: "#/", icono: "◧", nombre: "Inicio" },
  { v: "vivo", href: "#/vivo", icono: "◉", nombre: "En vivo" },
  { v: "estilos", href: "#/estilos", icono: "◐", nombre: "Estilos" },
  { v: "ajustes", href: "#/ajustes", icono: "⚙", nombre: "Ajustes" },
] as const;

export function Shell({ ruta, titulo, children }: { ruta: Ruta; titulo?: string; children: React.ReactNode }) {
  const op = useOperacionPoll();
  const activo = op.lista.some((o) => o.corriendo), pendiente = op.lista.some((o) => o.requiere.length > 0), atorado = op.lista.some((o) => o.fases.some((f) => f.estado === "error"));
  const luz = atorado ? "rojo" : activo ? "azul" : pendiente ? "ambar" : "";
  // al abrir el portal sin ruta, si hay algo en marcha o esperándote, se aterriza en «En vivo»
  useEffect(() => {
    if (!op.cargado || sessionStorage.getItem("ce.vivo.entrada")) return;
    sessionStorage.setItem("ce.vivo.entrada", "1");
    if (!location.hash.replace("#", "").replace("/", "") && (activo || atorado)) location.hash = "#/vivo";
  }, [op.cargado]);
  return (
    <OperacionCtx.Provider value={op}>
    <div className="portal">
      <aside className="barra-lateral">
        <a className="marca-portal" href="#/"><span className="logo">◉</span><span><b>CabinaEdits</b><small>del take al publicar</small></span></a>
        <nav>
          {NAV.map((n) => (
            <a key={n.v} href={n.href} className={ruta.v === n.v || (n.v === "inicio" && ruta.v === "proyecto") ? "activo" : ""}>
              <i>{n.icono}</i>{n.nombre}{n.v === "vivo" && luz && <span className={`punto-vivo ${luz}`} aria-label="Hay actividad" />}
            </a>
          ))}
        </nav>
        {ruta.v === "proyecto" && (
          <div className="sub">
            <small>Proyecto</small>
            {VISTAS.map((v) => <a key={v.id} href={hrefProyecto(ruta.slug, v.id)} className={ruta.vista === v.id ? "activo" : ""}>{v.nombre}</a>)}
          </div>
        )}
        <footer>Local · 127.0.0.1</footer>
      </aside>
      <main className="contenido">
        <header className="cabecera">
          <nav className="migas">
            <a href="#/">Inicio</a>
            {ruta.v === "proyecto" && <><span>/</span><span className="actual">{titulo ?? ruta.slug}</span><span>/</span><span>{VISTAS.find((v) => v.id === ruta.vista)?.nombre}</span></>}
            {ruta.v === "estilos" && <><span>/</span><span className="actual">Estilos</span></>}
            {ruta.v === "ajustes" && <><span>/</span><span className="actual">Ajustes</span></>}
            {ruta.v === "vivo" && <><span>/</span><span className="actual">En vivo</span></>}
          </nav>
          <Campana />
        </header>
        <Progreso />
        <div className="vista-activa">{children}</div>
      </main>
    </div>
    </OperacionCtx.Provider>
  );
}
