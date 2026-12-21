import assert from "node:assert/strict";
import { test } from "node:test";
import { compararCtr, ctrAFraccion, diasCompletos, wilson } from "../ab_stats";

test("wilson: sin datos cubre todo y con datos se estrecha", () => {
  assert.deepEqual(wilson(0, 0), { bajo: 0, alto: 1 });
  const chico = wilson(5, 100), grande = wilson(500, 10000);
  assert.ok(grande.alto - grande.bajo < chico.alto - chico.bajo);
  assert.ok(grande.bajo < 0.05 && 0.05 < grande.alto);
});

test("compararCtr: poca muestra, diferencia clara y empate técnico", () => {
  const poca = compararCtr([{ id: "A", impresiones: 300, clics: 30 }, { id: "B", impresiones: 5000, clics: 200 }]);
  assert.equal(poca.ganador, null); assert.match(poca.motivo, /Poca muestra: A/);
  const clara = compararCtr([{ id: "A", impresiones: 5000, clics: 200 }, { id: "B", impresiones: 5000, clics: 400 }]);
  assert.equal(clara.ganador, "B"); assert.equal(clara.resultados[0].id, "B");
  const empate = compararCtr([{ id: "A", impresiones: 1500, clics: 90 }, { id: "B", impresiones: 1500, clics: 100 }]);
  assert.equal(empate.ganador, null); assert.match(empate.motivo, /Empate técnico/);
  assert.equal(compararCtr([{ id: "A", impresiones: 0, clics: 0 }]).ganador, null);
  assert.equal(compararCtr([{ id: "A", impresiones: 0, clics: 0 }, { id: "B", impresiones: 0, clics: 0 }]).resultados[0].ctr, 0); // sin división por cero
});

test("ctrAFraccion respeta la escala configurada", () => {
  assert.equal(ctrAFraccion(4.5), 0.045); assert.equal(ctrAFraccion(0.045, "fraccion"), 0.045);
});

test("diasCompletos: solo días de Analytics (hora del Pacífico) enteros dentro de la ventana", () => {
  // 22-dic 16:00Z a 25-dic 16:00Z: los días PT 23 y 24 caben enteros; 22 y 25 son de transición.
  assert.deepEqual(diasCompletos(new Date("2026-12-22T16:00:00Z"), new Date("2026-12-25T16:00:00Z")), ["2026-12-23", "2026-12-24"]);
  assert.deepEqual(diasCompletos(new Date("2026-12-22T16:00:00Z"), new Date("2026-12-23T16:00:00Z")), []); // 24 h no bastan si no están alineadas
  assert.deepEqual(diasCompletos(new Date("2026-12-22T08:00:00Z"), new Date("2026-12-23T08:00:00Z")), ["2026-12-22"]);
});
