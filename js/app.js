// =====================================================================
//  TORNEO DE PÁDEL — aplicación
//  Lee los datos de Supabase, dibuja la página y, si entras como
//  organizador, permite anotar parejas, crear el calendario y cargar puntos.
//  Los cambios llegan en vivo a todos los móviles (Supabase Realtime).
// =====================================================================
(function () {
  "use strict";

  const CFG = window.CONFIG || {};
  const root = document.getElementById("root");
  const toastEl = document.getElementById("toast");

  // ---------- Textos y utilidades ----------
  const PUNTOS = 21; // los puntos de las dos parejas suman siempre 21
  const { opcionesPorPareja, crearCalendario, clasificar, jugado } = window.Americano;

  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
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
  const PESTANAS = [["tabla", "Clasificación"], ["partidos", "Partidos"], ["parejas", "Parejas"]];
  const datos = { torneo: { nombre: "Torneo de pádel", canchas: 2 }, parejas: [], partidos: [] };
  let cargado = false;
  let conectado = true;
  let esAdmin = false;
  let pestana = PESTANAS.some(([v]) => v === leer("pestana")) ? leer("pestana") : "tabla";
  let filtroPareja = 0;    // id de la pareja elegida
  let panel = null;        // panel abierto: {tipo:'login'|'nombre'|'pareja'|'calendario'|'puntos'|'confirmar', ...}

  // ---------- Cargar datos de Supabase ----------
  async function cargar() {
    const [t, p, m] = await Promise.all([
      sb.from("torneo").select("*").eq("id", 1).maybeSingle(),
      sb.from("americano_parejas").select("*").order("id"),
      sb.from("americano_partidos").select("*").order("turno").order("cancha"),
    ]);
    const error = t.error || p.error || m.error;
    if (error) {
      conectado = false;
      if (!cargado) {
        root.innerHTML =
          '<header class="top"><div class="wrap"><h1>Torneo de pádel</h1></div></header><main class="wrap"><div class="setup"><h2>No se pudieron cargar los datos</h2><p>' +
          esc(error.message) + "</p><p>Revisa que ejecutaste <code>supabase/3-americano.sql</code> y que la URL y la clave de <code>js/config.js</code> son correctas.</p></div></main>";
      } else dibujar();
      return;
    }
    conectado = true;
    if (t.data) datos.torneo = t.data;
    datos.parejas = p.data;
    datos.partidos = m.data;
    if (!pareja(filtroPareja)) filtroPareja = 0;
    cargado = true;
    dibujar();
  }

  // Si hay un panel abierto no redibujamos (para no borrar lo que estás escribiendo).
  // Al cerrarlo se dibuja con los datos nuevos.
  function dibujar() { if (!panel) render(); }

  // ---------- Consultas sobre los datos ----------
  const pareja = (id) => datos.parejas.find((p) => p.id === id);
  const partido = (id) => datos.partidos.find((m) => m.id === id);
  const nombre = (id) => { const p = pareja(id); return p ? p.jugador1 + " / " + p.jugador2 : "—"; };
  const hayCalendario = () => datos.partidos.length > 0;

  // ---------- Piezas de la página ----------
  function filasMarcador(m) {
    const ok = jugado(m);
    const fila = (id, puntos, rival) =>
      '<div class="tr' + (ok && puntos > rival ? " win" : "") + '"><span class="tn">' + esc(nombre(id)) + "</span>" +
      (ok ? "<b>" + puntos + "</b>" : "") + "</div>";
    return fila(m.pareja_a, m.puntos_a, m.puntos_b) + fila(m.pareja_b, m.puntos_b, m.puntos_a);
  }

  function tarjetaPartido(m) {
    return '<div class="m"><div class="mh"><span>Cancha ' + m.cancha + '</span><span class="bd' + (jugado(m) ? " done" : "") + '">' + (jugado(m) ? "Jugado" : "Pendiente") + "</span></div>" +
      filasMarcador(m) +
      (esAdmin ? '<button type="button" class="edit alt" data-abrir="puntos" data-id="' + m.id + '">' + (jugado(m) ? "Corregir puntos" : "Cargar puntos") + "</button>" : "") +
      "</div>";
  }

  // Cada cancha muestra su primer partido sin puntos
  function tarjetaCancha(n) {
    const m = datos.partidos.find((x) => x.cancha === n && !jugado(x));
    return '<article class="court"><h2>Cancha ' + n + "</h2>" + (m
      ? '<span class="tag prox">Turno ' + m.turno + '</span><div class="sb">' + filasMarcador(m) + "</div>" +
        (esAdmin ? '<button type="button" class="cargar" data-abrir="puntos" data-id="' + m.id + '">Cargar puntos</button>' : "")
      : '<p class="free">No quedan partidos</p>') + "</article>";
  }

  function vistaTabla() {
    if (!datos.parejas.length) return '<h2>Clasificación</h2><p class="vacio">Todavía no hay parejas anotadas.</p>';
    const filas = clasificar(datos.parejas, datos.partidos);
    const hechos = datos.partidos.filter(jugado).length;
    const terminado = hayCalendario() && hechos === datos.partidos.length;
    return "<h2>Clasificación</h2>" +
      (terminado ? '<div class="champ"><span>Primer puesto</span><div class="big">' + esc(nombre(filas[0].id)) + "</div></div>" : "") +
      (hayCalendario() ? '<p class="note">' + hechos + " de " + datos.partidos.length + " partidos jugados</p>" : "") +
      '<div class="grp"><table class="tabla"><thead><tr><th>#</th><th>Pareja</th><th title="Partidos jugados">PJ</th><th title="Partidos ganados">PG</th><th title="Partidos perdidos">PP</th><th title="Diferencia de puntos">Dif</th><th title="Puntos a favor">Pts</th></tr></thead><tbody>' +
      filas.map((f, i) => '<tr class="' + (i === 0 && hechos ? "q" : "") + '"><td>' + (i + 1) + "</td><td>" + esc(nombre(f.id)) + "</td><td>" + f.pj + "</td><td>" + f.pg + "</td><td>" + f.pp + "</td><td>" + conSigno(f.pf - f.pc) + "</td><td><strong>" + f.pf + "</strong></td></tr>").join("") +
      "</tbody></table></div>" +
      '<p class="note">Cada partido reparte ' + PUNTOS + " puntos y cada pareja suma los que gana. Desempate: partidos ganados y, si empatan dos parejas, el partido entre ellas.</p>";
  }

  function vistaPartidos() {
    if (!hayCalendario()) {
      return '<h2>Partidos</h2><p class="vacio">El calendario todavía no está creado.</p>' +
        (esAdmin ? '<p><button type="button" data-abrir="calendario"' + (datos.parejas.length < 2 ? " disabled" : "") + ">Crear calendario</button></p>" : "");
    }
    const ops = datos.parejas.map((p) => '<option value="' + p.id + '"' + (p.id === filtroPareja ? " selected" : "") + ">" + esc(nombre(p.id)) + "</option>").join("");
    let h = "<h2>Partidos</h2>" + '<select class="fpareja" data-filtro-pareja aria-label="Filtrar por pareja"><option value="0">Todas las parejas</option>' + ops + "</select>";
    for (const turno of [...new Set(datos.partidos.map((m) => m.turno))]) {
      const todos = datos.partidos.filter((m) => m.turno === turno);
      const ms = todos.filter((m) => !filtroPareja || m.pareja_a === filtroPareja || m.pareja_b === filtroPareja);
      if (ms.length) h += '<h3 class="turno">Turno ' + turno + '</h3><div class="grps">' + ms.map(tarjetaPartido).join("") + "</div>";
    }
    return h + (esAdmin ? '<p><button type="button" class="alt" data-abrir="confirmar" data-accion="calendario">Borrar calendario</button></p>' : "");
  }

  function vistaParejas() {
    const editable = esAdmin && !hayCalendario();
    return "<h2>Parejas (" + datos.parejas.length + ")</h2>" +
      (editable
        ? '<form class="alta" data-form="alta"><label>Jugador 1<input id="alta-1" name="j1" maxlength="30" autocomplete="off" required></label><label>Jugador 2<input name="j2" maxlength="30" autocomplete="off" required></label><button>Anotar pareja</button></form>'
        : "") +
      (datos.parejas.length
        ? '<ol class="lista">' + datos.parejas.map((p, i) => "<li><span>" + (i + 1) + ". " + esc(nombre(p.id)) + "</span>" +
            (esAdmin ? '<button type="button" class="alt" data-abrir="pareja" data-id="' + p.id + '">Editar</button>' : "") + "</li>").join("") + "</ol>"
        : '<p class="vacio">Todavía no hay parejas anotadas.</p>') +
      (editable && datos.parejas.length > 1 ? '<p><button type="button" data-abrir="calendario">Crear calendario</button></p>' : "") +
      (esAdmin && hayCalendario() ? '<p class="note">Para añadir o quitar parejas, borra antes el calendario en la pestaña Partidos.</p>' : "");
  }

  // ---------- Paneles (se abren desde abajo en el móvil) ----------
  const cabecera = (t) => '<div class="shd"><h3>' + t + '</h3><button type="button" class="x" data-cerrar aria-label="Cerrar">×</button></div>';
  const acciones = (txt) => '<p class="err" data-error role="alert"></p><div class="acts"><button type="button" class="alt" data-cerrar>Cancelar</button><button>' + txt + "</button></div>";
  const opciones = (lista, valor) => lista.map(([v, t]) => '<option value="' + v + '"' + (v === valor ? " selected" : "") + ">" + esc(t) + "</option>").join("");

  function resumenCalendario(canchas, porPareja) {
    const ms = crearCalendario(datos.parejas.map((p) => p.id), canchas, porPareja);
    return ms.length + " partidos en " + ms[ms.length - 1].turno + " turnos.";
  }

  function htmlPanel() {
    if (!panel) return "";
    let f = "";
    if (panel.tipo === "login") {
      f = cabecera("Acceso organizador") +
        '<label>Usuario<input name="usuario" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required data-foco></label>' +
        '<label>Clave<input name="clave" type="password" autocomplete="current-password" required></label>' + acciones("Entrar");
    } else if (panel.tipo === "nombre") {
      f = cabecera("Nombre del torneo") +
        '<label>Nombre<input name="torneo" value="' + esc(datos.torneo.nombre) + '" maxlength="80" required data-foco></label>' + acciones("Guardar nombre");
    } else if (panel.tipo === "pareja") {
      const p = pareja(panel.id);
      f = cabecera("Editar pareja") +
        '<label>Jugador 1<input name="j1" value="' + esc(p.jugador1) + '" maxlength="30" autocomplete="off" required></label>' +
        '<label>Jugador 2<input name="j2" value="' + esc(p.jugador2) + '" maxlength="30" autocomplete="off" required></label>' +
        (hayCalendario() ? "" : '<button type="button" class="alt" data-abrir="confirmar" data-accion="pareja" data-id="' + p.id + '">Quitar pareja</button>') +
        acciones("Guardar");
    } else if (panel.tipo === "calendario") {
      const n = datos.parejas.length, ks = opcionesPorPareja(n), canchas = datos.torneo.canchas;
      f = cabecera("Crear calendario") + "<p class=\"vs\">" + n + " parejas anotadas</p>" +
        '<label>Canchas<select name="canchas">' + opciones(Array.from({ length: 12 }, (_, i) => [i + 1, String(i + 1)]), canchas) + "</select></label>" +
        '<label>Partidos por pareja<select name="porPareja">' + opciones(ks.map((k) => [k, k === n - 1 ? k + " (todas contra todas)" : String(k)]).reverse(), n - 1) + "</select></label>" +
        '<p class="note" data-resumen style="margin:0">' + resumenCalendario(canchas, n - 1) + "</p>" + acciones("Crear calendario");
    } else if (panel.tipo === "puntos") {
      const m = partido(panel.id);
      f = cabecera("Turno " + m.turno + " · Cancha " + m.cancha) +
        '<div class="puntos">' + [["a", m.pareja_a, m.puntos_a], ["b", m.pareja_b, m.puntos_b]].map(([k, id, v]) =>
          "<label><span>" + esc(nombre(id)) + '</span><input name="' + k + '" type="number" inputmode="numeric" min="0" max="' + PUNTOS + '" step="1" value="' + (v ?? "") + '" required></label>').join("") + "</div>" +
        '<p class="note" style="margin:0">Escribe los puntos de una pareja y los de la otra se completan hasta ' + PUNTOS + ".</p>" +
        (jugado(m) ? '<button type="button" class="alt" data-abrir="confirmar" data-accion="puntos" data-id="' + m.id + '">Borrar resultado</button>' : "") +
        acciones("Guardar puntos");
    } else if (panel.tipo === "confirmar") {
      const [t, txt, boton] = {
        calendario: ["Borrar calendario", "Se borran todos los partidos y los puntos cargados. Las parejas se quedan.", "Borrar calendario"],
        pareja: ["Quitar pareja", nombre(panel.id) + " deja de estar en el torneo.", "Quitar pareja"],
        puntos: ["Borrar resultado", "El partido vuelve a quedar pendiente.", "Borrar resultado"],
      }[panel.accion];
      f = cabecera(t) + '<p class="vs">' + esc(txt) + "</p>" + acciones(boton);
    }
    return '<div class="ov" data-fondo><form class="sheet" data-form="' + panel.tipo + '">' + f + "</form></div>";
  }

  // ---------- Dibujar toda la página ----------
  function render() {
    if (!cargado) return;
    // Conserva lo escrito en el alta de parejas si llega una actualización en vivo
    const alta = root.querySelector('[data-form="alta"]');
    const escrito = alta && [alta.elements.j1.value, alta.elements.j2.value];
    const foco = alta && alta.contains(document.activeElement) ? document.activeElement.name : "";
    const canchas = [...new Set(datos.partidos.map((m) => m.cancha))].sort((a, b) => a - b);
    root.innerHTML =
      (esAdmin ? '<div class="abar"><div class="wrap"><strong>Modo organizador</strong><button type="button" data-abrir="nombre">Nombre del torneo</button><button type="button" data-salir>Salir</button></div></div>' : "") +
      '<header class="top"><div class="wrap"><h1>' + esc(datos.torneo.nombre) + "</h1>" +
      '<div class="subrow"><p class="sub">' + esc(CFG.SUBTITULO || "Resultados en directo") + '</p><button type="button" class="refresh" data-recargar>↻ Actualizar resultados</button></div>' +
      (conectado ? "" : '<p class="conn off">Sin conexión. Reintentando…</p>') +
      (canchas.length ? '<div class="courts">' + canchas.map(tarjetaCancha).join("") + "</div>" : "") + "</div></header>" +
      '<main class="wrap' + (esAdmin ? " has-abar" : "") + '"><nav class="tabs">' +
      PESTANAS.map(([v, t]) => '<button class="tab" data-pestana="' + v + '" aria-selected="' + (v === pestana) + '">' + t + "</button>").join("") + "</nav>" +
      { tabla: vistaTabla, partidos: vistaPartidos, parejas: vistaParejas }[pestana]() + "</main>" +
      '<footer class="wrap">Los resultados se actualizan solos, no hace falta recargar.' +
      (esAdmin ? "" : '<br><button type="button" class="alt" data-abrir="login">Acceso organizador</button>') + "</footer>" +
      htmlPanel();
    const nueva = root.querySelector('[data-form="alta"]');
    if (nueva && escrito) {
      [nueva.elements.j1.value, nueva.elements.j2.value] = escrito;
      if (foco) nueva.elements[foco].focus();
    }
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
    const foco = root.querySelector("[data-foco]");
    if (foco) foco.focus();
  }
  function cerrar() { panel = null; render(); }

  // ---------- Guardar en Supabase ----------
  const SIN_SESION = "No se guardó. Vuelve a entrar como organizador e inténtalo otra vez.";
  const TEXTO_ERROR = { 42501: SIN_SESION, PGRST301: SIN_SESION, PGRST303: SIN_SESION, 23505: "Esa pareja ya está anotada.", 23514: "Revisa los datos: hay un valor no permitido.", 23503: "Esa pareja tiene partidos. Borra antes el calendario." };

  // Hace el cambio y devuelve el texto del error, o "" si se guardó.
  // Supabase no da error si la sesión caducó: simplemente no cambia ninguna fila. Por eso se cuentan.
  async function escribir(consulta) {
    const { data, error } = await consulta;
    if (error) return TEXTO_ERROR[error.code] || "No se pudo guardar: " + error.message;
    if (Array.isArray(data) && !data.length) return SIN_SESION;
    return "";
  }

  // ---------- Iniciar sesión ----------
  async function comprobarAdmin(session) {
    if (!session) { esAdmin = false; return; }
    const { data, error } = await sb.rpc("es_admin");
    esAdmin = !error && data === true;
  }
  async function entrar(d) {
    const usuario = String(d.get("usuario") || "").trim().toLowerCase();
    const email = usuario.includes("@") ? usuario : (CFG.USUARIOS || {})[usuario];
    if (!email) return "Usuario o clave incorrectos.";
    const { data, error } = await sb.auth.signInWithPassword({ email, password: String(d.get("clave") || "") });
    if (error) return "Usuario o clave incorrectos.";
    await comprobarAdmin(data.session);
    if (esAdmin) return "";
    await sb.auth.signOut();
    return "Este usuario no tiene permiso de organizador (revisa el paso 2-agregar-organizador.sql).";
  }

  // ---------- Eventos ----------
  root.addEventListener("click", async (e) => {
    if (e.target.matches("[data-fondo]")) { cerrar(); return; }
    const b = e.target.closest("[data-pestana],[data-abrir],[data-cerrar],[data-salir],[data-recargar]");
    if (!b) return;
    if ("recargar" in b.dataset) {
      b.disabled = true; b.textContent = "Actualizando…";
      await cargar();
      toast(conectado ? "Resultados actualizados ✓" : "Sin conexión, inténtalo de nuevo", !conectado);
    } else if (b.dataset.pestana) {
      pestana = b.dataset.pestana; guardar("pestana", pestana); render();
    } else if ("cerrar" in b.dataset) {
      cerrar();
    } else if ("salir" in b.dataset) {
      await sb.auth.signOut();
      esAdmin = false; cerrar(); toast("Has salido del modo organizador");
    } else {
      abrir({ tipo: b.dataset.abrir, id: Number(b.dataset.id), accion: b.dataset.accion });
    }
  });

  root.addEventListener("change", (e) => {
    if (e.target.matches("[data-filtro-pareja]")) { filtroPareja = Number(e.target.value); render(); }
    const f = e.target.closest('[data-form="calendario"]');
    if (f) f.querySelector("[data-resumen]").textContent = resumenCalendario(Number(f.elements.canchas.value), Number(f.elements.porPareja.value));
  });
  // Al escribir los puntos de una pareja se completan los de la otra
  root.addEventListener("input", (e) => {
    const f = e.target.closest('[data-form="puntos"]');
    if (!f) return;
    const otro = f.elements[e.target.name === "a" ? "b" : "a"], v = e.target.value;
    otro.value = /^\d+$/.test(v) && Number(v) <= PUNTOS ? PUNTOS - Number(v) : "";
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && panel) cerrar(); });
  addEventListener("resize", ajustarBarra);

  let guardando = false;
  root.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (guardando) return;
    const f = e.target, d = new FormData(f), tipo = f.dataset.form, abierto = panel;
    const texto = (k) => String(d.get(k) || "").trim();
    const jugadores = { jugador1: texto("j1"), jugador2: texto("j2") };
    let error = "", ok = "Guardado ✓";
    guardando = true;
    toast(tipo === "login" ? "Entrando…" : "Guardando…");
    try {
      if ((tipo === "alta" || tipo === "pareja") && (!jugadores.jugador1 || !jugadores.jugador2)) {
        error = "Escribe los dos nombres.";
      } else if (tipo === "login") {
        error = await entrar(d); ok = "Modo organizador activado";
      } else if (tipo === "nombre") {
        error = texto("torneo") ? await escribir(sb.from("torneo").update({ nombre: texto("torneo") }).eq("id", 1).select()) : "Escribe un nombre.";
      } else if (tipo === "alta") {
        error = await escribir(sb.from("americano_parejas").insert(jugadores).select()); ok = "Pareja anotada ✓";
      } else if (tipo === "pareja") {
        error = await escribir(sb.from("americano_parejas").update(jugadores).eq("id", abierto.id).select());
      } else if (tipo === "calendario") {
        const canchas = Number(d.get("canchas"));
        error = await escribir(sb.rpc("guardar_calendario", {
          p_partidos: crearCalendario(datos.parejas.map((p) => p.id), canchas, Number(d.get("porPareja"))), p_canchas: canchas,
        }));
        ok = "Calendario creado ✓";
        if (!error) pestana = "partidos";
      } else if (tipo === "puntos") {
        error = await escribir(sb.from("americano_partidos").update({ puntos_a: Number(d.get("a")), puntos_b: Number(d.get("b")) }).eq("id", abierto.id).select());
      } else if (tipo === "confirmar") {
        const tabla = sb.from(abierto.accion === "pareja" ? "americano_parejas" : "americano_partidos");
        error = await escribir(
          abierto.accion === "calendario" ? tabla.delete().gt("id", 0).select()
            : abierto.accion === "pareja" ? tabla.delete().eq("id", abierto.id).select()
            : tabla.update({ puntos_a: null, puntos_b: null }).eq("id", abierto.id).select());
      }
    } catch (err) {
      error = "No se pudo guardar: " + err.message;
    } finally {
      guardando = false;
    }
    if (error) {
      // El panel sigue abierto con lo que habías escrito
      const hueco = f.isConnected && f.querySelector("[data-error]");
      if (hueco) { hueco.textContent = error; toastEl.style.display = "none"; } else toast(error, true);
      return;
    }
    toast(ok);
    if (tipo === "alta") f.reset();
    if (panel === abierto) panel = null;
    await cargar(); // por si el aviso en vivo tarda
    if (tipo === "alta") { const j = document.getElementById("alta-1"); if (j) { j.form.reset(); j.focus(); } }
  });

  // Si la sesión caduca, se sale del modo organizador
  sb.auth.onAuthStateChange((evento) => { if (evento === "SIGNED_OUT" && esAdmin) { esAdmin = false; dibujar(); } });

  // ---------- Tiempo real: cuando alguien guarda, todos se actualizan ----------
  let espera;
  const refrescar = () => { clearTimeout(espera); espera = setTimeout(cargar, 300); };
  sb.channel("torneo-en-vivo")
    .on("postgres_changes", { event: "*", schema: "public", table: "americano_partidos" }, refrescar)
    .on("postgres_changes", { event: "*", schema: "public", table: "americano_parejas" }, refrescar)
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
