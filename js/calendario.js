// =====================================================================
//  Cálculos del americano: calendario de todos contra todos y tabla.
//  No toca la página ni Supabase.
// =====================================================================
(function (global) {
  "use strict";

  // Rondas de todos contra todos (método del círculo)
  function rondas(ids) {
    const l = ids.slice();
    if (l.length % 2) l.push(null); // con número impar, una pareja descansa en cada ronda
    const n = l.length, salida = [];
    for (let r = 0; r < n - 1; r++) {
      const ronda = [];
      for (let i = 0; i < n / 2; i++) {
        const a = l[i], b = l[n - 1 - i];
        if (a !== null && b !== null) ronda.push([a, b]);
      }
      salida.push(ronda);
      l.splice(1, 0, l.pop());
    }
    return salida;
  }

  // Con cuántos partidos por pareja sale un calendario justo (todas juegan los mismos)
  function opcionesPorPareja(n) {
    const ops = [];
    for (let k = 1; k < n; k++) if ((n * k) % 2 === 0) ops.push(k);
    return ops;
  }

  // Cruces en los que cada pareja juega "porPareja" partidos contra rivales distintos
  function cruces(ids, porPareja) {
    const n = ids.length;
    if (!opcionesPorPareja(n).includes(porPareja)) throw new Error("Número de partidos por pareja no válido");
    if (porPareja === n - 1 || n % 2 === 0) return rondas(ids).slice(0, n % 2 ? n : porPareja).flat();
    // Número impar de parejas: cada una juega contra las más cercanas de la lista en círculo
    const salida = [];
    for (let d = 1; d <= porPareja / 2; d++) for (let i = 0; i < n; i++) salida.push([ids[i], ids[(i + d) % n]]);
    return salida;
  }

  // Reparte los partidos en turnos y canchas. En un turno nadie juega dos veces.
  // Tienen prioridad las parejas con más partidos pendientes y las que más han descansado.
  function crearCalendario(ids, canchas, porPareja) {
    const quedan = cruces(ids, porPareja);
    const faltan = new Map(ids.map((id) => [id, porPareja]));
    const ultimo = new Map(ids.map((id) => [id, 0]));
    const salida = [];
    for (let turno = 1; quedan.length; turno++) {
      const ocupadas = new Set();
      for (let cancha = 1; cancha <= canchas; cancha++) {
        let mejor = -1, nota = -Infinity;
        quedan.forEach(([a, b], i) => {
          if (ocupadas.has(a) || ocupadas.has(b)) return;
          const n = 2 * (faltan.get(a) + faltan.get(b)) + (turno - ultimo.get(a)) + (turno - ultimo.get(b));
          if (n > nota) { nota = n; mejor = i; }
        });
        if (mejor < 0) break;
        const [a, b] = quedan.splice(mejor, 1)[0];
        for (const id of [a, b]) { ocupadas.add(id); ultimo.set(id, turno); faltan.set(id, faltan.get(id) - 1); }
        salida.push({ turno, cancha, pareja_a: a, pareja_b: b });
      }
    }
    return salida;
  }

  const jugado = (m) => m.puntos_a != null && m.puntos_b != null;

  // Orden: puntos a favor, partidos ganados, enfrentamiento directo (si empatan dos), inscripción
  function clasificar(parejas, partidos) {
    const filas = parejas.map((p) => ({ id: p.id, pj: 0, pg: 0, pp: 0, pf: 0, pc: 0 }));
    const fila = new Map(filas.map((f) => [f.id, f]));
    const hechos = partidos.filter(jugado);
    const sumar = (f, favor, contra) => {
      f.pj++; f.pf += favor; f.pc += contra;
      if (favor > contra) f.pg++; else f.pp++;
    };
    for (const m of hechos) {
      sumar(fila.get(m.pareja_a), m.puntos_a, m.puntos_b);
      sumar(fila.get(m.pareja_b), m.puntos_b, m.puntos_a);
    }
    const base = (x, y) => y.pf - x.pf || y.pg - x.pg;
    filas.sort((x, y) => base(x, y) || x.id - y.id);
    for (let i = 0; i + 1 < filas.length; i++) {
      const x = filas[i], y = filas[i + 1];
      const soloDos = base(x, y) === 0 && !(filas[i - 1] && base(filas[i - 1], x) === 0) && !(filas[i + 2] && base(y, filas[i + 2]) === 0);
      if (!soloDos) continue;
      const m = hechos.find((h) => (h.pareja_a === x.id && h.pareja_b === y.id) || (h.pareja_a === y.id && h.pareja_b === x.id));
      if (m && (m.puntos_a > m.puntos_b ? m.pareja_a : m.pareja_b) === y.id) { filas[i] = y; filas[i + 1] = x; }
    }
    return filas;
  }

  const api = { opcionesPorPareja, crearCalendario, clasificar, jugado };
  if (typeof module !== "undefined") module.exports = api; else global.Americano = api;
})(this);
