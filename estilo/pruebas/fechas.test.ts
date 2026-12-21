import assert from "node:assert/strict";
import { test } from "node:test";
import { aLocal, claveDia, cuadriculaMes, deLocal, mismoDia, moverMes, opcionesHora, opcionesHoraCon } from "../fechas";

test("la cuadrícula del mes empieza en lunes, tiene 42 celdas y marca los días del mes", () => {
  // diciembre de 2026 empieza en martes: la primera celda es el lunes 30 de noviembre
  const c = cuadriculaMes(2026, 11);
  assert.equal(c.length, 42);
  assert.deepEqual(c[0], { clave: "2026-11-30", dia: 30, delMes: false });
  assert.deepEqual(c[1], { clave: "2026-12-01", dia: 1, delMes: true });
  assert.equal(c.filter((x) => x.delMes).length, 31);
  assert.equal(c[41].clave, "2027-01-10");
});

test("febrero tiene 28 o 29 días y un mes que empieza en lunes no lleva relleno al inicio", () => {
  assert.equal(cuadriculaMes(2027, 1).filter((x) => x.delMes).length, 28);
  assert.equal(cuadriculaMes(2028, 1).filter((x) => x.delMes).length, 29);
  const ago = cuadriculaMes(2026, 5); // junio de 2026 empieza en lunes
  assert.equal(ago[0].clave, "2026-06-01"); assert.equal(ago[0].delMes, true);
  assert.equal(cuadriculaMes(2026, 3).filter((x) => x.delMes).length, 30);
});

test("las claves de las celdas son consecutivas (sin saltos por el cambio de horario)", () => {
  for (const [a, m] of [[2026, 2], [2026, 9], [2026, 10], [2027, 2]]) {
    const c = cuadriculaMes(a, m);
    for (let i = 1; i < c.length; i++) assert.equal(claveDia(new Date(Date.parse(`${c[i - 1].clave}T12:00:00Z`) + 86400000)), claveDia(new Date(Date.parse(`${c[i].clave}T12:00:00Z`))));
  }
});

test("opciones de hora cada 30 minutos y la hora rara del plan no se pierde", () => {
  const h = opcionesHora();
  assert.equal(h.length, 48); assert.equal(h[0], "00:00"); assert.equal(h[20], "10:00"); assert.equal(h[47], "23:30");
  assert.equal(opcionesHora(60).length, 24);
  assert.ok(opcionesHoraCon("10:07").includes("10:07")); assert.equal(opcionesHoraCon("10:07").length, 49);
  assert.equal(opcionesHoraCon("10:30").length, 48);
  assert.deepEqual([...opcionesHoraCon("10:07")], [...opcionesHoraCon("10:07")].sort());
});

test("local ↔ ISO: ida y vuelta, y se rechaza lo inexistente", () => {
  const iso = deLocal("2026-12-21", "10:00")!;
  assert.deepEqual(aLocal(iso), { fecha: "2026-12-21", hora: "10:00" });
  assert.equal(deLocal("2026-04-31", "10:00"), null);
  assert.equal(deLocal("2026-12-21", "25:00"), null);
  assert.equal(deLocal("21/12/2026", "10:00"), null);
  assert.equal(deLocal("2026-12-21", "9:00"), null);
});

test("mover de mes cruza el año y mismoDia compara en hora local", () => {
  assert.deepEqual(moverMes(2026, 11, 1), { anio: 2027, mes: 0 });
  assert.deepEqual(moverMes(2027, 0, -1), { anio: 2026, mes: 11 });
  assert.deepEqual(moverMes(2026, 5, 14), { anio: 2027, mes: 7 });
  assert.equal(mismoDia(new Date(2026, 11, 20, 0, 5), new Date(2026, 11, 20, 23, 55)), true);
  assert.equal(mismoDia(new Date(2026, 11, 20, 23, 55), new Date(2026, 11, 21, 0, 5)), false);
});
