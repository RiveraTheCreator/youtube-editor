import React from "react";

/** Un solo lenguaje de colores para todo el portal: verde hecho, azul en curso, ámbar espera, rojo error, gris pendiente. */
export type Luz = "verde" | "azul" | "ambar" | "rojo" | "gris" | "omitido";
export const NOMBRE_LUZ: Record<Luz, string> = { verde: "Hecho", azul: "En curso", ambar: "Espera o atrasado", rojo: "Error", gris: "Pendiente", omitido: "Omitido" };

export function Semaforo({ luz, texto, pulso }: { luz: Luz; texto?: string; pulso?: boolean }) {
  return <span className={`luz ${luz}${pulso ?? luz === "azul" ? " pulso" : ""}`} role="status"><i aria-hidden />{texto ?? NOMBRE_LUZ[luz]}</span>;
}

export function Leyenda({ cuentas }: { cuentas?: Partial<Record<Luz, number>> }) {
  return (
    <div className="leyenda-luces" aria-label="Significado de los colores">
      {(["verde", "azul", "ambar", "rojo", "gris"] as Luz[]).map((l) => <Semaforo key={l} luz={l} pulso={false} texto={`${NOMBRE_LUZ[l]}${cuentas?.[l] != null ? ` · ${cuentas[l]}` : ""}`} />)}
    </div>
  );
}
