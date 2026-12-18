// =====================================================================
//  TORNEO DE PÁDEL — aplicación
//  Lee los datos de Supabase, dibuja la página y, si entras como
//  organizador, permite editar parejas, partidos y semifinales.
//  Los cambios llegan en vivo a todos los móviles (Supabase Realtime).
// =====================================================================
(function () {
  "use strict";

  const CFG = window.CONFIG || {};
  const root = document.getElementById("root");
  const toastEl = document.getElementById("toast");

  // ---------- Textos y utilidades ----------
  const DIAS = { viernes: "Vie", sabado: "Sáb", domingo: "Dom" };
  const ESTADOS = { pendiente: "Pendiente", en_juego: "En juego", finalizado: "Finalizado" };
  const FASES = { semi1: "Semifinal 1", semi2: "Semifinal 2", final: "Final" };

  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const soloNumeros = (v) => String(v || "").replace(/\D/g, "").slice(0, 2);
  const conSigno = (n) => (n > 0 ? "+" + n : String(n));
  const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
  const leer = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };

  let toastTimer;
  function toast(msg, largo) {
    toastEl.textContent = msg;
    toastEl.style.display = "block";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toastEl.style.display = "none"), largo ? 7000 : 3000);
  }

  // ---------- Comprobar configuración ----------
  const configOk =
    CFG.SUPABASE_URL && !CFG.SUPABASE_URL.includes("TU-PROYECTO") &&
    CFG.SUPABASE_ANON_KEY && !CFG.SUPABASE_ANON_KEY.includes("PEGA-AQUI");

  if (!window.supabase || !configOk) {
    root.innerHTML =
      '<header class="top"><div class="wrap"><h1>Torneo de pádel</h1><p class="sub">Falta un paso de configuración</p></div></header>' +
      '<main class="wrap"><div class="setup"><h2>Casi listo 👋</h2>' +
      (!window.supabase
        ? "<p>No se pudo cargar la librería de Supabase. Revisa tu conexión a internet y recarga la página.</p>"
        : "<p>Abre el archivo <code>js/config.js</code> y pega la <strong>Project URL</strong> y la clave <strong>anon public</strong> de tu proyecto de Supabase. Los pasos están en <code>LEEME.md</code>.</p>") +
      "</div></main>";
    return;
  }

  const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);

  // ---------- Estado de la aplicación ----------
  const datos = { torneo: { nombre: "Torneo de pádel" }, categorias: [], parejas: [], partidos: [] };
  let cargado = false;
  let conectado = true;
  let esAdmin = false;
  let pestaña = leer("pestana") || "";
  let filtroDia = "";       // "", "viernes", "sabado" o "domingo"
  let filtroPareja = "";    // id de la pareja elegida
  let panel = null;        // panel abierto: {tipo:'login'|'partido'|'parejas'|'semis', ...}
  let errorLogin = "";
  let pendienteRedibujar = false;

  // ---------- Cargar datos de Supabase ----------
  async function cargar() {
    const [t, c, p, m] = await Promise.all([
      sb.from("torneo").select("*").eq("id", 1).maybeSingle(),
      sb.from("categorias").select("*").order("orden"),
      sb.from("parejas").select("*").order("categoria").order("grupo").order("posicion"),
      sb.from("partidos").select("*").order("orden"),
    ]);
    const error = t.error || c.error || p.error || m.error;
    if (error) {
      conectado = false;
      if (!cargado) {
        root.innerHTML =
          '<header class="top"><div class="wrap"><h1>Torneo de pádel</h1></div></header><main class="wrap"><div class="setup"><h2>No se pudieron cargar los datos</h2><p>' +
          esc(error.message) + "</p><p>Revisa que ejecutaste <code>supabase/1-crear-tablas.sql</code> y que la URL y la clave de <code>js/config.js</code> son correctas.</p></div></main>";
      }
      return;
    }
    conectado = true;
    if (t.data) datos.torneo = t.data;
    datos.categorias = c.data || [];
    datos.parejas = p.data || [];
    datos.partidos = m.data || [];
    if (!datos.categorias.some((x) => x.id === pestaña)) pestaña = datos.categorias[0] ? datos.categorias[0].id : "";
    cargado = true;
    dibujar();
  }

  // Si hay un panel abierto no redibujamos (para no borrar lo que estás escribiendo)
  function dibujar() {
    if (panel && panel.tipo !== "login") { pendienteRedibujar = true; return; }
    render();
  }

  // ---------- Consultas sobre los datos ----------
  const categoria = (id) => datos.categorias.find((c) => c.id === id);
  const pareja = (id) => datos.parejas.find((p) => p.id === id);
  const partido = (id) => datos.partidos.find((m) => m.id === id);
  const grupos = (cat) => [...new Set(datos.parejas.filter((p) => p.categoria === cat).map((p) => p.grupo))].sort();
  const parejasDe = (cat, g) => datos.parejas.filter((p) => p.categoria === cat && p.grupo === g).sort((a, b) => a.posicion - b.posicion);
  const partidosDe = (cat, g) => datos.partidos.filter((m) => m.categoria === cat && m.fase === "grupo" && m.grupo === g);
  const sets = (m) => (Array.isArray(m.sets) ? m.sets : []).concat([["", ""], ["", ""], ["", ""]]).slice(0, 3);

  // Sets y games ganados. Un set con más de 7 puntos es súper tie-break (cuenta como 1 game).
  function resultado(m) {
    let sa = 0, sb_ = 0, ga = 0, gb = 0;
    for (const s of sets(m)) {
      if (s[0] === "" || s[1] === "" || s[0] == null || s[1] == null) continue;
      const x = +s[0], y = +s[1];
      if (x === y) continue;
      if (x > y) sa++; else sb_++;
      if (Math.max(x, y) > 7) { if (x > y) ga++; else gb++; } else { ga += x; gb += y; }
    }
    return { sa, sb: sb_, ga, gb };
  }
  // 0 = gana pareja A, 1 = gana pareja B, -1 = sin ganador
  function ganador(m) {
    if (!m || m.estado !== "finalizado") return -1;
    const r = resultado(m);
    return r.sa > r.sb ? 0 : r.sb > r.sa ? 1 : -1;
  }
  // Las dos parejas de un partido (la final sale de los ganadores de las semis)
  function equipos(m) {
    if (m.fase === "final") return [ganadorId(partido(m.categoria + "-semi1")), ganadorId(partido(m.categoria + "-semi2"))];
    return [m.pareja_a || "", m.pareja_b || ""];
  }
  function ganadorId(m) { const g = ganador(m); return g < 0 ? "" : equipos(m)[g]; }
  function nombre(m, id, i) {
    const p = pareja(id);
    if (p) return p.nombre;
    return m.fase === "final" ? "Ganador semifinal " + (i + 1) : "Por definir";
  }

  // ---------- Clasificación ----------
  const comparar = (x, y) => (y.pg - x.pg) || ((y.sf - y.sc) - (x.sf - x.sc)) || ((y.gf - y.gc) - (x.gf - x.gc));

  function clasificacion(cat, g) {
    const filas = parejasDe(cat, g).map((p) => ({ id: p.id, grupo: g, pos: p.posicion, nombre: p.nombre, pj: 0, pg: 0, sf: 0, sc: 0, gf: 0, gc: 0 }));
    const fila = (id) => filas.find((f) => f.id === id);
    const jugados = partidosDe(cat, g).filter((m) => m.estado === "finalizado");
    for (const m of jugados) {
      const A = fila(m.pareja_a), B = fila(m.pareja_b);
      if (!A || !B) continue;
      const r = resultado(m);
      A.pj++; B.pj++;
      A.sf += r.sa; A.sc += r.sb; B.sf += r.sb; B.sc += r.sa;
      A.gf += r.ga; A.gc += r.gb; B.gf += r.gb; B.gc += r.ga;
      if (r.sa > r.sb) A.pg++; else if (r.sb > r.sa) B.pg++;
    }
    // Desempate final: enfrentamiento directo
    const directo = (x, y) => {
      const m = jugados.find((m) => (m.pareja_a === x.id && m.pareja_b === y.id) || (m.pareja_a === y.id && m.pareja_b === x.id));
      const w = ganador(m);
      if (w < 0) return 0;
      return (w === 0 ? m.pareja_a : m.pareja_b) === x.id ? -1 : 1;
    };
    return filas.sort((x, y) => comparar(x, y) || directo(x, y) || x.pos - y.pos);
  }

  // Cruces de semifinales según el formato de la categoría
  function cruces(cat) {
    const c = categoria(cat);
    const tablas = grupos(cat).map((g) => clasificacion(cat, g));
    if (c.formato === "mejor_segundo") {
      const orden = (x, y) => comparar(x, y) || x.grupo.localeCompare(y.grupo);
      const primeros = tablas.map((t) => t[0]).sort(orden);
      const mejor2 = tablas.map((t) => t[1]).sort(orden)[0];
      // El mejor primero juega contra el mejor segundo, salvo que sean del mismo grupo
      return mejor2.grupo === primeros[0].grupo
        ? [[primeros[0], primeros[2]], [primeros[1], mejor2]]
        : [[primeros[0], mejor2], [primeros[1], primeros[2]]];
    }
    // dos_primeros: 1ºA vs 2ºB y 1ºB vs 2ºA
    return [[tablas[0][0], tablas[1][1]], [tablas[1][0], tablas[0][1]]];
  }

  // ---------- Piezas de la página ----------
  const orden = (m) => ({ viernes: "0", sabado: "1", domingo: "2" }[m.dia] || "3") + (m.hora || "99:99") + String(m.orden).padStart(3, "0");
  const porHora = (a, b) => orden(a).localeCompare(orden(b));
  const titulo = (m) => (m.fase === "grupo" ? "Grupo " + m.grupo : FASES[m.fase] || m.fase);
  const cuando = (m) => [DIAS[m.dia], m.hora ? String(m.hora).slice(0, 5) : ""].filter(Boolean).join(" ");

  function filasMarcador(m) {
    const [a, b] = equipos(m), w = ganador(m);
    const jugados = sets(m).filter((s) => s[0] !== "" && s[1] !== "" && s[0] != null && s[1] != null);
    const fila = (id, i) =>
      '<div class="tr' + (w === i ? " win" : "") + '"><span class="tn">' + esc(nombre(m, id, i)) + "</span>" +
      jugados.map((s) => "<b>" + esc(s[i]) + "</b>").join("") + "</div>";
    return fila(a, 0) + fila(b, 1);
  }

  function tarjetaPartido(m) {
    const info = [cuando(m), m.cancha ? "Cancha " + m.cancha : ""].filter(Boolean).join(" · ");
    return '<div class="m st-' + (m.estado === "en_juego" ? "live" : m.estado) + '"><div class="mh"><span>' + esc(titulo(m)) + "</span>" +
      (info ? "<span>" + esc(info) + "</span>" : "") +
      '<span class="bd ' + (m.estado === "en_juego" ? "live" : m.estado === "finalizado" ? "done" : "") + '">' + esc(ESTADOS[m.estado] || m.estado) + "</span></div>" +
      filasMarcador(m) +
      (esAdmin ? '<button type="button" class="edit alt" data-abrir="partido" data-id="' + esc(m.id) + '">Editar partido</button>' : "") +
      "</div>";
  }

  // Tarjeta de cada cancha: el partido en juego o, si no hay, el próximo
  function tarjetaCancha(n) {
    const enCancha = datos.partidos.filter((m) => Number(m.cancha) === n);
    const ahora = enCancha.find((m) => m.estado === "en_juego");
    const proximo = enCancha.filter((m) => m.estado === "pendiente").sort(porHora)[0];
    const etiqueta = (m) => esc((categoria(m.categoria) || {}).nombre + " · " + titulo(m));
    let cuerpo;
    if (ahora) {
      cuerpo = '<span class="tag">En juego · ' + etiqueta(ahora) + '</span><div class="sb">' + filasMarcador(ahora) + "</div>";
    } else if (proximo) {
      cuerpo = '<span class="tag prox">Próximo' + (cuando(proximo) ? " · " + esc(cuando(proximo)) : "") + " · " + etiqueta(proximo) + '</span><div class="sb">' + filasMarcador(proximo) + "</div>";
    } else {
      cuerpo = '<p class="free">Sin partidos asignados</p>';
    }
    return '<article class="court"><h2>Cancha ' + n + "</h2>" + cuerpo + "</article>";
  }

  // ---------- Filtros (día y pareja) ----------
  const DIAS_FILTRO = [["", "Todos"], ["viernes", "Vie"], ["sabado", "Sáb"], ["domingo", "Dom"]];
  function pasaFiltro(m) {
    if (filtroDia && m.dia !== filtroDia) return false;
    if (filtroPareja) { const [a, b] = equipos(m); if (a !== filtroPareja && b !== filtroPareja) return false; }
    return true;
  }
  function htmlFiltros(cat) {
    const ops = grupos(cat).map((g) => '<optgroup label="Grupo ' + esc(g) + '">' +
      parejasDe(cat, g).map((p) => '<option value="' + esc(p.id) + '"' + (p.id === filtroPareja ? " selected" : "") + ">" + esc(p.nombre) + "</option>").join("") +
      "</optgroup>").join("");
    return '<div class="filtros"><div class="chips" role="group" aria-label="Filtrar por día">' +
      DIAS_FILTRO.map(([v, t]) => '<button type="button" class="chip" data-dia="' + v + '" aria-pressed="' + (v === filtroDia) + '">' + t + "</button>").join("") +
      '</div><select class="fpareja" data-filtro-pareja aria-label="Filtrar por pareja"><option value="">👥 Todas las parejas</option>' + ops + "</select>" +
      (filtroDia || filtroPareja ? '<button type="button" class="limpiar" data-limpiar>✕ Quitar filtros</button>' : "") + "</div>";
  }
  const sinPartidos = '<p class="vacio">No hay partidos con este filtro.</p>';

  function vistaCategoria(cat) {
    const c = categoria(cat);
    const hayResultados = datos.partidos.some((m) => m.categoria === cat && m.fase === "grupo" && m.estado === "finalizado");
    const clasificados = new Set(hayResultados ? cruces(cat).flat().map((f) => f.id) : []);
    const grupoPareja = filtroPareja && pareja(filtroPareja) ? pareja(filtroPareja).grupo : "";

    let h = htmlFiltros(cat) + '<h2>Fase de grupos</h2><div class="grps">' + grupos(cat).filter((g) => !grupoPareja || g === grupoPareja).map((g) => {
      const tabla = clasificacion(cat, g);
      const todos = partidosDe(cat, g);
      const ms = todos.filter(pasaFiltro).sort(porHora);
      const terminado = todos.length && todos.every((m) => m.estado === "finalizado");
      const clase = (f) => [clasificados.has(f.id) ? "q" : "", f.id === filtroPareja ? "sel" : ""].filter(Boolean).join(" ");
      return '<section class="grp"><h3>Grupo ' + esc(g) + (terminado ? '<span class="ok">Terminado</span>' : "") + "</h3>" +
        '<table><thead><tr><th>#</th><th>Pareja</th><th title="Partidos jugados">PJ</th><th title="Partidos ganados">PG</th><th title="Diferencia de sets">Sets</th><th title="Diferencia de games">Gm</th></tr></thead><tbody>' +
        tabla.map((f, i) => "<tr" + (clase(f) ? ' class="' + clase(f) + '"' : "") + "><td>" + (i + 1) + "</td><td>" + esc(f.nombre) + "</td><td>" + f.pj + "</td><td>" + f.pg + "</td><td>" + conSigno(f.sf - f.sc) + "</td><td>" + conSigno(f.gf - f.gc) + "</td></tr>").join("") +
        '</tbody></table><div class="ms">' + (ms.length ? ms.map(tarjetaPartido).join("") : sinPartidos) + "</div></section>";
    }).join("") + "</div>" +
      '<p class="note">' + (c.formato === "mejor_segundo" ? "Clasifican el primero de cada grupo y el mejor segundo." : "Clasifican los dos primeros de cada grupo.") +
      " La barra amarilla marca quién clasifica ahora mismo (provisional hasta que termine el grupo). Desempate: partidos ganados, diferencia de sets, diferencia de games y enfrentamiento directo.</p>";

    const s1 = partido(cat + "-semi1"), s2 = partido(cat + "-semi2"), fin = partido(cat + "-final");
    if (s1 && s2 && fin) {
      const campeon = ganadorId(fin);
      const semis = [s1, s2].filter(pasaFiltro), finalOk = pasaFiltro(fin);
      h += "<h2>Semifinales y final</h2>" +
        (esAdmin ? '<p><button type="button" data-abrir="semis" data-cat="' + esc(cat) + '">Definir cruces de semifinales</button></p>' : "") +
        (semis.length || finalOk
          ? '<div class="br"><div class="ms">' + semis.map(tarjetaPartido).join("") + '</div><div class="ms">' + (finalOk ? tarjetaPartido(fin) : "") +
            (campeon ? '<div class="champ"><span>Campeones de ' + esc(c.nombre) + '</span><div class="big">' + esc(nombre(fin, campeon, 0)) + "</div></div>" : "") +
            "</div></div>"
          : sinPartidos);
    }
    return h;
  }

  // ---------- Paneles (se abren desde abajo en el móvil) ----------
  const botones = (name, opciones, valor) =>
    '<div class="seg" role="radiogroup">' + opciones.map(([v, t]) =>
      '<label><input type="radio" name="' + name + '" value="' + esc(v) + '"' + (String(v) === String(valor ?? "") ? " checked" : "") + "><span>" + esc(t) + "</span></label>").join("") + "</div>";
  const desplegable = (name, opciones, valor) =>
    '<select name="' + name + '">' + opciones.map(([v, t]) => '<option value="' + esc(v) + '"' + (String(v) === String(valor ?? "") ? " selected" : "") + ">" + esc(t) + "</option>").join("") + "</select>";
  const cabecera = (t) => '<div class="shd"><h3>' + t + '</h3><button type="button" class="x" data-cerrar aria-label="Cerrar">×</button></div>';
  const acciones = (txt) => '<div class="acts"><button type="button" class="alt" data-cerrar>Cancelar</button><button>' + txt + "</button></div>";

  function htmlPanel() {
    if (!panel) return "";
    let f = "";
    if (panel.tipo === "login") {
      f = '<form class="sheet" data-form="login">' + cabecera("Acceso organizador") +
        '<label>Usuario<input id="lg-u" name="usuario" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required></label>' +
        '<label>Clave<input name="clave" type="password" autocomplete="current-password" required></label>' +
        (errorLogin ? '<p class="err">' + esc(errorLogin) + "</p>" : "") + acciones("Entrar") + "</form>";
    } else if (panel.tipo === "partido") {
      const m = partido(panel.id), [a, b] = equipos(m), na = nombre(m, a, 0), nb = nombre(m, b, 1), s = sets(m);
      f = '<form class="sheet" data-form="partido" data-id="' + esc(m.id) + '">' + cabecera(esc((categoria(m.categoria) || {}).nombre + " · " + titulo(m))) +
        '<div class="vs">' + esc(na) + ' <span style="color:var(--mut)">vs</span> ' + esc(nb) + "</div>" +
        "<label>Estado</label>" + botones("estado", [["pendiente", "Pendiente"], ["en_juego", "En juego"], ["finalizado", "Finalizado"]], m.estado) +
        "<label>Cancha</label>" + botones("cancha", [["", "Sin cancha"], ["1", "Cancha 1"], ["2", "Cancha 2"]], m.cancha) +
        '<div class="f2"><label>Día' + desplegable("dia", [["", "—"], ["viernes", "Viernes"], ["sabado", "Sábado"], ["domingo", "Domingo"]], m.dia) + "</label>" +
        '<label>Hora<input type="time" name="hora" value="' + esc(m.hora ? String(m.hora).slice(0, 5) : "") + '"></label></div>' +
        '<div class="sets"><span>Marcador</span><span>Set 1</span><span>Set 2</span><span>Set 3</span>' +
        [na, nb].map((n, i) => '<span class="pn">' + esc(n) + "</span>" + [0, 1, 2].map((j) =>
          '<input name="s' + j + i + '" inputmode="numeric" pattern="[0-9]*" maxlength="2" value="' + esc(s[j][i]) + '" aria-label="Set ' + (j + 1) + " " + esc(n) + '">').join("")).join("") +
        '</div><p class="note" style="margin:0">El tercer set puede ser súper tie-break (por ejemplo 10-8). Deja vacíos los sets que no se jueguen.</p>' +
        acciones("Guardar") + "</form>";
    } else if (panel.tipo === "parejas") {
      f = '<form class="sheet" data-form="parejas">' + cabecera("Nombres de las parejas") +
        datos.categorias.map((c) => '<h3 style="font-size:24px">' + esc(c.nombre) + "</h3>" + grupos(c.id).map((g) =>
          "<fieldset><legend>Grupo " + esc(g) + "</legend>" + parejasDe(c.id, g).map((p) =>
            '<input name="p:' + esc(p.id) + '" value="' + esc(p.nombre) + '" placeholder="Ej.: García / López" aria-label="' + esc(c.nombre + " grupo " + g + " pareja " + p.posicion) + '">').join("") +
          "</fieldset>").join("")).join("") +
        acciones("Guardar parejas") + "</form>";
    } else if (panel.tipo === "nombre") {
      f = '<form class="sheet" data-form="nombre">' + cabecera("Nombre del torneo") +
        '<label>Nombre<input id="nm-t" name="torneo" value="' + esc(datos.torneo.nombre) + '" maxlength="80" required></label>' +
        acciones("Guardar nombre") + "</form>";
    } else if (panel.tipo === "semis") {
      const cat = panel.cat, c = categoria(cat), s1 = partido(cat + "-semi1"), s2 = partido(cat + "-semi2");
      const ops = [["", "Por definir"]].concat(datos.parejas.filter((p) => p.categoria === cat).map((p) => [p.id, p.nombre + " (Grupo " + p.grupo + ")"]));
      f = '<form class="sheet" data-form="semis" data-cat="' + esc(cat) + '">' + cabecera("Semifinales · " + esc(c.nombre)) +
        '<button type="button" class="alt" data-auto="' + esc(cat) + '">Rellenar con la clasificación actual</button>' +
        "<fieldset><legend>Semifinal 1</legend>" + desplegable("s1a", ops, s1.pareja_a) + desplegable("s1b", ops, s1.pareja_b) + "</fieldset>" +
        "<fieldset><legend>Semifinal 2</legend>" + desplegable("s2a", ops, s2.pareja_a) + desplegable("s2b", ops, s2.pareja_b) + "</fieldset>" +
        '<p class="note" style="margin:0">La final se rellena sola con los ganadores de las semifinales.</p>' +
        acciones("Guardar cruces") + "</form>";
    }
    return '<div class="ov" data-fondo>' + f + "</div>";
  }

  // ---------- Dibujar toda la página ----------
  function render() {
    pendienteRedibujar = false;
    if (!cargado) return;
    const cat = pestaña;
    root.innerHTML =
      (esAdmin ? '<div class="abar"><div class="wrap"><strong>Modo organizador</strong><button type="button" data-abrir="parejas">Parejas</button><button type="button" data-abrir="nombre">Nombre del torneo</button><button type="button" data-salir>Salir</button></div></div>' : "") +
      '<header class="top"><div class="wrap"><h1>' + esc(datos.torneo.nombre) +
      (esAdmin ? ' <button type="button" class="lapiz" data-abrir="nombre" aria-label="Editar nombre del torneo">✏️</button>' : "") + "</h1>" +
      '<div class="subrow"><p class="sub">' + esc(CFG.SUBTITULO || "Resultados en directo") + '</p><button type="button" class="refresh" data-recargar>↻ Actualizar resultados</button></div>' +
      (conectado ? "" : '<p class="conn off">Sin conexión. Reintentando…</p>') +
      '<div class="courts">' + tarjetaCancha(1) + tarjetaCancha(2) + "</div></div></header>" +
      '<main class="wrap' + (esAdmin ? " has-abar" : "") + '"><nav class="tabs">' +
      datos.categorias.map((c) => '<button class="tab" data-pestana="' + esc(c.id) + '" aria-selected="' + (c.id === cat) + '">' + esc(c.nombre) + "</button>").join("") +
      "</nav>" + (cat ? vistaCategoria(cat) : "") + "</main>" +
      '<footer class="wrap">Los resultados se actualizan solos, no hace falta recargar.' +
      (esAdmin ? "" : '<br><button type="button" class="alt" data-abrir="login">Acceso organizador</button>') + "</footer>" +
      htmlPanel();
    document.body.classList.toggle("lock", !!panel);
    ajustarBarra();
  }
  function ajustarBarra() {
    const barra = root.querySelector(".abar");
    if (barra) document.documentElement.style.setProperty("--abh", barra.offsetHeight + "px");
  }

  function abrir(p) {
    panel = p;
    render();
    if (p.tipo === "login") { const u = document.getElementById("lg-u"); if (u) u.focus(); }
    if (p.tipo === "nombre") { const t = document.getElementById("nm-t"); if (t) { t.focus(); t.select(); } }
  }
  function cerrar() { panel = null; errorLogin = ""; render(); }

  // ---------- Guardar en Supabase ----------
  async function ejecutar(promesas, ok) {
    toast("Guardando…");
    const res = await Promise.all(promesas);
    const err = res.find((r) => r.error);
    if (err) {
      toast("No se pudo guardar: " + err.error.message, true);
    } else {
      toast(ok || "Guardado ✓");
    }
    await cargar(); // por si el aviso en vivo tarda
  }

  // ---------- Iniciar sesión ----------
  async function comprobarAdmin(session) {
    if (!session) { esAdmin = false; return; }
    const { data, error } = await sb.rpc("es_admin");
    esAdmin = !error && data === true;
  }

  // ---------- Eventos ----------
  root.addEventListener("click", async (e) => {
    if (e.target.matches("[data-fondo]")) { cerrar(); return; }
    const b = e.target.closest("[data-pestana],[data-abrir],[data-cerrar],[data-salir],[data-auto],[data-recargar],[data-dia],[data-limpiar]");
    if (!b) return;
    if ("recargar" in b.dataset) {
      b.disabled = true; b.textContent = "Actualizando…";
      await cargar();
      toast(conectado ? "Resultados actualizados ✓" : "Sin conexión, inténtalo de nuevo", !conectado);
      return;
    }
    if (b.dataset.pestana) { pestaña = b.dataset.pestana; filtroPareja = ""; guardar("pestana", pestaña); render(); return; }
    if ("dia" in b.dataset) { filtroDia = b.dataset.dia; render(); return; }
    if ("limpiar" in b.dataset) { filtroDia = ""; filtroPareja = ""; render(); return; }
    if ("cerrar" in b.dataset) { cerrar(); return; }
    if ("salir" in b.dataset) { await sb.auth.signOut(); esAdmin = false; panel = null; render(); toast("Has salido del modo organizador"); return; }
    if (b.dataset.abrir) { abrir({ tipo: b.dataset.abrir, id: b.dataset.id, cat: b.dataset.cat }); return; }
    if (b.dataset.auto) {
      const [x, y] = cruces(b.dataset.auto), f = b.closest("form").elements;
      f.s1a.value = x[0].id; f.s1b.value = x[1].id; f.s2a.value = y[0].id; f.s2b.value = y[1].id;
      toast("Cruces rellenados. Revísalos y pulsa Guardar cruces.");
    }
  });

  root.addEventListener("change", (e) => {
    if (e.target.matches("[data-filtro-pareja]")) { filtroPareja = e.target.value; render(); }
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && panel) cerrar(); });
  addEventListener("resize", ajustarBarra);

  root.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, d = new FormData(f), tipo = f.dataset.form;

    if (tipo === "login") {
      const usuario = String(d.get("usuario") || "").trim().toLowerCase();
      const email = usuario.includes("@") ? usuario : (CFG.USUARIOS || {})[usuario];
      if (!email) { errorLogin = "Usuario o clave incorrectos."; render(); return; }
      toast("Entrando…");
      const { data, error } = await sb.auth.signInWithPassword({ email, password: String(d.get("clave") || "") });
      if (error) { errorLogin = "Usuario o clave incorrectos."; render(); toastEl.style.display = "none"; return; }
      await comprobarAdmin(data.session);
      if (!esAdmin) { await sb.auth.signOut(); errorLogin = "Este usuario no tiene permiso de organizador (revisa el paso 2-agregar-organizador.sql)."; render(); return; }
      panel = null; errorLogin = ""; render(); toast("Modo organizador activado");
      return;
    }

    const cambios = [];
    if (tipo === "partido") {
      const id = f.dataset.id;
      cambios.push(sb.from("partidos").update({
        estado: d.get("estado") || "pendiente",
        cancha: d.get("cancha") ? Number(d.get("cancha")) : null,
        dia: d.get("dia") || null,
        hora: d.get("hora") || null,
        sets: [0, 1, 2].map((j) => [soloNumeros(d.get("s" + j + "0")), soloNumeros(d.get("s" + j + "1"))]),
      }).eq("id", id));
    } else if (tipo === "parejas") {
      for (const p of datos.parejas) {
        const v = String(d.get("p:" + p.id) || "").trim().slice(0, 60);
        if (v && v !== p.nombre) cambios.push(sb.from("parejas").update({ nombre: v }).eq("id", p.id));
      }
    } else if (tipo === "nombre") {
      const t = String(d.get("torneo") || "").trim().slice(0, 80);
      if (t && t !== datos.torneo.nombre) cambios.push(sb.from("torneo").update({ nombre: t }).eq("id", 1));
    } else if (tipo === "semis") {
      const cat = f.dataset.cat;
      cambios.push(sb.from("partidos").update({ pareja_a: d.get("s1a") || null, pareja_b: d.get("s1b") || null }).eq("id", cat + "-semi1"));
      cambios.push(sb.from("partidos").update({ pareja_a: d.get("s2a") || null, pareja_b: d.get("s2b") || null }).eq("id", cat + "-semi2"));
    }
    panel = null;
    render();
    if (cambios.length) await ejecutar(cambios); else toast("No había cambios");
  });

  // ---------- Tiempo real: cuando alguien guarda, todos se actualizan ----------
  let espera;
  const refrescar = () => { clearTimeout(espera); espera = setTimeout(cargar, 300); };
  sb.channel("torneo-en-vivo")
    .on("postgres_changes", { event: "*", schema: "public", table: "partidos" }, refrescar)
    .on("postgres_changes", { event: "*", schema: "public", table: "parejas" }, refrescar)
    .on("postgres_changes", { event: "*", schema: "public", table: "torneo" }, refrescar)
    .subscribe();

  // Red de seguridad: recargar al volver a la pestaña y cada minuto
  document.addEventListener("visibilitychange", () => { if (!document.hidden) cargar(); });
  setInterval(cargar, 60000);

  // ---------- Arranque ----------
  (async () => {
    const { data } = await sb.auth.getSession();
    await comprobarAdmin(data.session);
    await cargar();
  })();
})();
