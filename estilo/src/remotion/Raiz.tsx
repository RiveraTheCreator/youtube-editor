import React from "react";
import { Composition } from "remotion";
import { REGISTRO } from "../registro";
import { MARCA_INICIAL, type Marca } from "../tipos";

const FPS = 30;

/** Una composición por plantilla. `duracion` (segundos) llega en las props y fija la longitud del segmento. */
export const Raiz: React.FC = () => (
  <>
    {REGISTRO.map((e) => (
      <Composition
        key={e.id} id={e.id} component={e.componente as React.FC<any>} width={1920} height={1080} fps={FPS}
        durationInFrames={e.frames}
        defaultProps={{ marca: MARCA_INICIAL as Marca, datos: {}, real: true, duracion: e.frames / FPS }}
        calculateMetadata={({ props }) => ({ durationInFrames: Math.max(1, Math.round(((props as any).duracion ?? e.frames / FPS) * FPS)) })}
      />
    ))}
  </>
);
