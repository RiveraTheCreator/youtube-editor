import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { Ajustes } from "../portal/Ajustes";
import { Inicio } from "../portal/Inicio";
import { Proyecto } from "../portal/Proyecto";
import { Shell } from "../portal/Shell";
import { Vivo } from "../portal/Vivo";
import { useRuta } from "../portal/router";
import { App } from "./App";
import "./estilos.css";
import "../portal/portal.css";

function Raiz() {
  const ruta = useRuta();
  const [nombre, setNombre] = useState<string>();
  return (
    <Shell ruta={ruta} titulo={nombre}>
      {ruta.v === "inicio" && <Inicio />}
      {ruta.v === "vivo" && <Vivo slug={ruta.slug} />}
      {ruta.v === "proyecto" && <Proyecto key={ruta.slug} slug={ruta.slug} vista={ruta.vista} alNombre={setNombre} />}
      {ruta.v === "estilos" && <App />}
      {ruta.v === "ajustes" && <Ajustes q={ruta.q} />}
    </Shell>
  );
}

createRoot(document.getElementById("raiz")!).render(<Raiz />);
