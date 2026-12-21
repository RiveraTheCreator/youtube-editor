import type React from "react";
import type { Props } from "./tipos";
import { Barras, Cifra, Dona, Linea } from "./composiciones/datos";
import { Arbol, Ciclo, Pasos, Tiempo } from "./composiciones/diagramas";
import { Cita, Tablero, TercioInferior, Titulo } from "./composiciones/texto";
import { CambioDePlano, Captura } from "./composiciones/ui";
import { Clave, CifraMini, Frase, ListaViva } from "./composiciones/enfasis";
import { Balanza, Comparativa, Definicion, Embudo, Etapas, Proceso } from "./composiciones/procesos";

export type Grupo = "Énfasis" | "Procesos y comparativas" | "Texto" | "Datos" | "Diagramas" | "Capturas y layout";
export type Entrada = {
  id: string; nombre: string; grupo: Grupo; descripcion: string; frames: number; transparente?: boolean;
  componente: React.FC<Props>;
};

export const GRUPOS: Grupo[] = ["Énfasis", "Procesos y comparativas", "Texto", "Datos", "Diagramas", "Capturas y layout"];

export const REGISTRO: Entrada[] = [
  { id: "titulo", nombre: "Título grande", grupo: "Texto", descripcion: "Frase serif enorme con línea fina. Abre una idea.", frames: 120, componente: Titulo },
  { id: "tablero", nombre: "Tablero de letras", grupo: "Texto", descripcion: "Casillas que giran una a una. Para el tema del video.", frames: 120, componente: Tablero },
  { id: "cita", nombre: "Cita", grupo: "Texto", descripcion: "Frase que se escribe sola, con comillas.", frames: 170, componente: Cita },
  { id: "tercio", nombre: "Tercio inferior", grupo: "Texto", descripcion: "Nombre y cargo. Se renderiza con fondo transparente.", frames: 120, transparente: true, componente: TercioInferior },
  { id: "cifra", nombre: "Cifra y proporción", grupo: "Datos", descripcion: "Contador grande y 100 casillas que se llenan.", frames: 150, componente: Cifra },
  { id: "barras", nombre: "Barras en cascada", grupo: "Datos", descripcion: "Antes, aportes y después.", frames: 150, componente: Barras },
  { id: "linea", nombre: "Línea con anotación", grupo: "Datos", descripcion: "Curva que se dibuja y una nota a mano.", frames: 150, componente: Linea },
  { id: "dona", nombre: "Dona de progreso", grupo: "Datos", descripcion: "“1 de 6” con leyenda que resalta el activo.", frames: 170, componente: Dona },
  { id: "pasos", nombre: "Pasos con selección", grupo: "Diagramas", descripcion: "Lista donde uno se rellena y los demás se atenúan.", frames: 180, componente: Pasos },
  { id: "arbol", nombre: "Árbol de decisión", grupo: "Diagramas", descripcion: "Meta, ramas que se dibujan y un nodo que se ilumina.", frames: 160, componente: Arbol },
  { id: "ciclo", nombre: "Ciclo", grupo: "Diagramas", descripcion: "Aro que se completa con pasos y “Repetir” al centro.", frames: 150, componente: Ciclo },
  { id: "tiempo", nombre: "Línea de tiempo", grupo: "Diagramas", descripcion: "Hitos verticales con año y título.", frames: 150, componente: Tiempo },
  { id: "captura", nombre: "Captura de página", grupo: "Capturas y layout", descripcion: "Navegador con una frase subrayada que se barre.", frames: 130, componente: Captura },
  { id: "plano", nombre: "Cambio de plano", grupo: "Capturas y layout", descripcion: "Cámara completa → gráfico con recuadro de cara.", frames: 130, componente: CambioDePlano },
  { id: "clave", nombre: "Palabra clave", grupo: "Énfasis", descripcion: "Palabra o frase corta con subrayado que se dibuja. Transparente: va sobre tu cara.", frames: 120, transparente: true, componente: Clave },
  { id: "frase", nombre: "Frase memorable", grupo: "Énfasis", descripcion: "Frase grande palabra por palabra, al ritmo de lo que dices. Transparente.", frames: 150, transparente: true, componente: Frase },
  { id: "cifra-mini", nombre: "Cifra en la esquina", grupo: "Énfasis", descripcion: "Un número con etiqueta arriba a la derecha. Transparente.", frames: 100, transparente: true, componente: CifraMini },
  { id: "lista-viva", nombre: "Lista que aparece", grupo: "Énfasis", descripcion: "Dos a cuatro palabras que van entrando al lado mientras las dices. Transparente.", frames: 150, transparente: true, componente: ListaViva },
  { id: "proceso", nombre: "Proceso", grupo: "Procesos y comparativas", descripcion: "Cajas unidas por flechas; la activa sigue tu explicación.", frames: 170, componente: Proceso },
  { id: "etapas", nombre: "Etapas", grupo: "Procesos y comparativas", descripcion: "Chevrones: las etapas pasadas quedan marcadas y la actual se rellena.", frames: 170, componente: Etapas },
  { id: "comparativa", nombre: "Comparativa", grupo: "Procesos y comparativas", descripcion: "Dos columnas (antes/después, A/B) con filas que entran al decirlas y un veredicto.", frames: 160, componente: Comparativa },
  { id: "embudo", nombre: "Embudo", grupo: "Procesos y comparativas", descripcion: "Etapas que se estrechan con una cifra cada una.", frames: 150, componente: Embudo },
  { id: "definicion", nombre: "Definición", grupo: "Texto", descripcion: "Tarjeta de diccionario para un término nuevo.", frames: 140, componente: Definicion },
  { id: "balanza", nombre: "Balanza", grupo: "Datos", descripcion: "Dos valores que se pesan: costo contra beneficio.", frames: 130, componente: Balanza },
];
