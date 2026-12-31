// Aplicación completa del diario. Todo va dentro de una función que se ejecuta sola
// (IIFE) para no ensuciar el espacio global del navegador.
(function () {
  // La configuración pública se carga desde js/config.js.
  // Conexión con Supabase (base de datos y cuentas de usuario).
  // url y key son los datos públicos del proyecto; google activa o no el acceso con Google.
  // Cliente de Supabase. Se queda en null si aún no se han puesto las claves.
  var sb = null;
  try {
    if (!/^PEGA/.test(CFG.url)) sb = supabase.createClient(CFG.url, CFG.key);
  } catch (e) {}
  // root: contenedor donde se dibuja toda la interfaz.
  // S: estado global (usuario, perfil, libros, libro abierto, sus páginas y si el libro es mío).
  var root = document.getElementById("root"),
    S = { user: null, p: null, B: [], bk: null, E: [], mine: false };
  // ---------- Idioma: español / inglés ----------
  // El código escribe todos los textos en español. Cuando el idioma es inglés, un observador
  // traduce lo que aparece en pantalla (textos, placeholders, títulos y avisos) con el
  // diccionario EN (frases exactas) y la lista PAT (frases con datos que cambian).
  // Lo que escribes tú (páginas, títulos, autores) nunca se traduce.
  const secureVault = crearCifrado(sb, CFG.url);
  let tour = null;
  let vault = secureVault;
  const sessionKey = sesionDeDiario();
  const drafts = new Map(), pendingWrites = new Map();
  const sensitive = k => /^pd(?:n|_history|_queue|_free)?:/.test(k);
  async function loadDrafts(uid) {
    for (const k of Object.keys(localStorage).filter(sensitive)) {
      const v = JSON.parse(localStorage.getItem(k));
      if (v?.owner && v.box) {
        if (v.owner===uid) drafts.set(k,await vault.readLocal(k,v.box));
        continue;
      }
      const bookId = v?.book || (k.startsWith("pd:n")?k.slice(4):k.startsWith("pdn:")?k.slice(4):null);
      if (!k.includes(":"+uid+":") && !S.B.some(b=>b.id===bookId)) continue;
      const box = await vault.saveLocal(k,v);
      localStorage.setItem(k,JSON.stringify({owner:uid,box}));
      drafts.set(k,v);
    }
  }
  async function storeDraft(k,v) {
    const token={}, uid=S.user.id;
    pendingWrites.set(k,token);
    try {
      if (v==null) {
        drafts.delete(k);
        localStorage.removeItem(k);
      } else {
        drafts.set(k,structuredClone(v));
        const box=await vault.saveLocal(k,v);
        if (pendingWrites.get(k)===token && S.user?.id===uid)
          localStorage.setItem(k,JSON.stringify({owner:uid,box}));
      }
    } catch {
      alert("No se pudo guardar la copia local cifrada. Mantén abierta la pestaña.");
    } finally {
      if (pendingWrites.get(k)===token) pendingWrites.delete(k);
    }
  }
  var LANG = (function () {
    var l = ld("pd_lang");
    if (l === "en" || l === "es") return l;
    return /^en/i.test(navigator.language || "") ? "en" : "es";
  })();
  EN["Ir al final"] = "Go to end";
  // Traduce un texto si el idioma es inglés (conserva los espacios de los extremos).
  function tr(s, language = LANG) {
    if (language !== "en" || typeof s !== "string") return s;
    var k = s.trim(),
      v = k ? EN[k] : undefined;
    if (v === undefined && k)
      for (var n = 0; n < PAT.length; n++) {
        var m = k.match(PAT[n][0]);
        if (m) {
          v = PAT[n][1](m);
          break;
        }
      }
    return v === undefined
      ? s
      : s.replace(k, function () {
          return v;
        });
  }
  // Los avisos del navegador también se traducen.
  var alert = function (m) {
    snd("err");
    window.alert(tr(String(m)));
  };
  var confirm = function (m) {
    return window.confirm(tr(String(m)));
  };
  // Zonas con texto del usuario (páginas, portadas, títulos, índice): no se traducen.
  var NOTR = ".raw,.tx,.idx,.bt,.ba,.by,.ct,.ca,.cy,textarea,script,style",
    ATTRS = ["placeholder", "title", "aria-label"],
    OPTS = {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS,
    },
    orig = new WeakMap(),
    oattr = new WeakMap();
  // Traduce (o devuelve al español) un nodo de texto, recordando el texto original.
  function trText(n) {
    var p = n.parentElement;
    if (!p || p.closest(NOTR)) return;
    var o = orig.get(n);
    if (o === undefined || (n.data !== o && n.data !== tr(o, "en"))) {
      o = n.data;
      orig.set(n, o);
    }
    var v = tr(o);
    if (n.data !== v) n.data = v;
  }
  // Lo mismo para placeholder, title y aria-label (menos el aria-label de los cuadros de escritura).
  function trAttrs(e) {
    ATTRS.forEach(function (a) {
      var v = e.getAttribute(a);
      if (v == null || (a === "aria-label" && e.tagName === "TEXTAREA")) return;
      var st = oattr.get(e);
      if (!st) oattr.set(e, (st = {}));
      var o = st[a];
      if (o === undefined || (v !== o && v !== tr(o, "en"))) o = st[a] = v;
      var nv = tr(o);
      if (nv !== v) e.setAttribute(a, nv);
    });
  }
  // Recorre un nodo y todo lo que contiene.
  function walk(n) {
    if (n.nodeType === 3) return trText(n);
    if (n.nodeType !== 1) return;
    trAttrs(n);
    var w = document.createTreeWalker(n, 5),
      x;
    while ((x = w.nextNode())) x.nodeType === 3 ? trText(x) : trAttrs(x);
  }
  var obs = new MutationObserver(function (recs) {
    recs.forEach(function (r) {
      if (r.type === "characterData") trText(r.target);
      else if (r.type === "attributes") trAttrs(r.target);
      else r.addedNodes.forEach(walk);
    });
  });
  // Botón «ES · EN» fijo arriba a la derecha (fuera de #root, para que no se borre al cambiar de pantalla).
  var lg = el("button", "lang");
  lg.type = "button";
  function paintLang() {
    document.getElementById("leaveQuiet").textContent = tr("Salir");
    lg.replaceChildren(
      el("span", LANG === "es" ? "on" : null, "ES"),
      document.createTextNode(" · "),
      el("span", LANG === "en" ? "on" : null, "EN"),
    );
    lg.setAttribute("aria-label", LANG === "es" ? "Cambiar idioma" : "Change language");
    document.documentElement.lang = LANG;
    document.title =
      LANG === "es" ? "Pensamientos · Diario personal" : "Pensamientos · Personal journal";
  }
  // Cambia de idioma, lo guarda en el dispositivo y vuelve a dibujar la pantalla actual (fechas incluidas).
  function setLang(l) {
    LANG = l;
    sd("pd_lang", l);
    if (l === "en") obs.observe(root, OPTS);
    else obs.disconnect();
    walk(root);
    paintLang();
    if (document.querySelector(".ov,dialog[open]")) return;
    if (FW && FW.isConnected) remount();
    else if (document.querySelector(".lib")) library();
  }
  lg.onclick = function () {
    snd("tap");
    setLang(LANG === "es" ? "en" : "es");
  };
  paintLang();
  document.body.appendChild(lg);
  if (LANG === "en") obs.observe(root, OPTS);

  // Tipografías disponibles y su tamaño de letra en px.
  var FONTS = {
    Caveat: 26,
    "Shadows Into Light": 23,
    "Patrick Hand": 22,
    Newsreader: 21,
  };
  // Nombre que se muestra en los ajustes para cada tipografía.
  var FNAMES = {
    Caveat: "Manuscrita",
    "Shadows Into Light": "Bolígrafo",
    "Patrick Hand": "Redondita",
    Newsreader: "Imprenta",
  };
  // Tipos de papel y su nombre visible.
  var PAPERS = {
    lined: "Rayado",
    grid: "Cuadriculado",
    dots: "Punteado",
    plain: "Liso",
    sepia: "Hueso",
    gris: "Gris",
  };
  // Colores de portada y de tinta que se pueden elegir.
  var COVERS = ["#0b0b0b", "#14213d", "#1b3a2d", "#4a1c24", "#3a3a3c"],
    INKS = ["#243044", "#111111", "#1f4d3a", "#6b2230"];
  // Estado del lector:
  //  MQ     -> detecta pantallas estrechas (móvil)
  //  single -> true = se ve una sola página; false = libro abierto con dos
  //  i      -> índice de la página (o hoja) que se está viendo
  //  busy   -> true mientras dura la animación de pasar página
  //  el resto -> referencias a elementos de la pantalla del lector
  var MQ = matchMedia("(max-width:760px)"),
    single = MQ.matches,
    i = 0,
    busy = false,
    stage,
    cover,
    spread,
    L,
    R,
    hint,
    bar,
    prev,
    cnt,
    next,
    coverEnd,
    readerEnd;
  // Crea un elemento HTML: etiqueta, clase (opcional) y texto (opcional).
  function el(t, c, x) {
    var e = document.createElement(t);
    if (c) e.className = c;
    if (x != null) e.textContent = x;
    return e;
  }
  // Crea un botón (type=button) con clase, texto y la función que se ejecuta al pulsarlo.
  function btn(c, x, f) {
    var b = el("button", c, x);
    if (c === "voiceNote") b.setAttribute("aria-label", "Ver contexto");
    b.type = "button";
    if (f) b.onclick = f;
    return b;
  }
  // Comprueba que una dirección sea segura: solo se aceptan fotos guardadas en tu propio
  // almacenamiento de Supabase (así nadie puede enlazar imágenes de otros servidores).
  function ok(u) {
    return vault.valid(u);
  }
  // Convierte «AAAA-MM-DD» en un texto como «Martes, 15 de diciembre».
  function fmt(d) {
    var s = new Date(d + "T12:00:00").toLocaleDateString(LANG === "en" ? "en" : "es", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  // Fecha de hoy en formato «AAAA-MM-DD», con la hora local del dispositivo.
  function today() {
    var t = new Date();
    return (
      t.getFullYear() +
      "-" +
      String(t.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(t.getDate()).padStart(2, "0")
    );
  }
  // Dirección de la página sin parámetros ni #.
  function base() {
    return location.origin + location.pathname;
  }
  // Cuántas páginas avanza cada giro: 1 en móvil, 2 con el libro abierto.
  function step() {
    return single ? 1 : 2;
  }
  // Ajusta un índice al comienzo de su hoja: con el libro abierto, a la página izquierda (par).
  function align(k) {
    return single ? k : k & ~1;
  }
  // Índice de la última hoja del libro.
  function last() {
    return align(Math.max(0, S.E.length - 1));
  }

  // Medir fuera de la transformación del libro. El navegador puede reducir el
  // alto de línea aunque ya se haya compensado el ancho de los caracteres.
  let textObserver;
  function checkBookText(frame) {
    textObserver?.disconnect();
    const probe = el("span", "readerProbe", "MMMMMMMMMM");
    const lines = el("div", "tx", "Hg\nHg\nHg\nHg");
    lines.style.cssText = "position:absolute;visibility:hidden;left:0;top:0;" +
      "width:200px;white-space:pre;line-height:var(--lh);pointer-events:none";
    for (const node of [probe, lines]) {
      node.setAttribute("aria-hidden", "true");
      frame.appendChild(node);
    }
    let fontReady = false;
    function calibrate() {
      if (!probe.isConnected || FW !== frame) return;
      // Diez emes de Caveat local a 25 px miden 180 px. La corrección es
      // relativa al tamaño del libro y nunca se guarda en su configuración.
      const width = fontReady ? probe.getBoundingClientRect().width : 0;
      const factor = width > 0 && width < 177 ? Math.min(1.5, 180 / width) : 1;
      root.style.setProperty("--reader-factor", factor);
      // El test usa el interlineado original, independiente del ya corregido.
      // No reducir ampliaciones de accesibilidad ni cambiar el papel de 32 px.
      const height = lines.getBoundingClientRect().height / 4;
      const line = height > 0 && height < 31.9 ? 32 * Math.min(1.5, 32 / height) : 32;
      root.style.setProperty("--reader-line", line + "px");
      measure();
    }
    calibrate();
    if (window.ResizeObserver) {
      textObserver = new ResizeObserver(calibrate);
      textObserver.observe(probe);
      textObserver.observe(lines);
    }
    if (document.fonts?.load) {
      document.fonts.load("25px CaveatDiario", "M").then(faces => {
        fontReady = faces.length > 0;
        calibrate();
      }, calibrate);
    }
  }

  /* medir dónde cae la línea base de la letra para que los renglones coincidan */
  function measure() {
    var p = el("div", "tx"),
      s = document.createElement("span");
    p.style.cssText = "position:absolute;visibility:hidden;left:0;top:0;width:200px";
    s.style.cssText = "display:inline-block;width:0;height:0";
    p.append("Hg", s);
    root.appendChild(p);
    var bl = Math.round(s.getBoundingClientRect().bottom - p.getBoundingClientRect().top);
    p.remove();
    root.style.setProperty("--bl", bl + "px");
  }
  // Aplica al libro su tipografía, tamaño de letra, tinta y color de portada
  // como variables CSS, y vuelve a medir cuando la fuente termina de cargar.
  function theme(p) {
    var f = FONTS[p.font] ? p.font : "Caveat";
    const local = { Caveat: "CaveatDiario", Newsreader: "Portada" };
    const family = local[f] || f;
    let fallback = f === "Newsreader" ? "Georgia,serif" : '"Segoe Script",cursive';
    if (!local[f]) fallback = "CaveatDiario," + fallback;
    root.style.setProperty("--hf", '"' + family + '",' + fallback);
    applyLook(f);
    root.style.setProperty("--pen", p.ink);
    root.style.setProperty("--cv", p.cover);
    measure();
    if (document.fonts && document.fonts.load)
      document.fonts.load(FONTS[f] + 'px "' + family + '"').then(measure, measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
    setTimeout(measure, 700);
  }

  // Pantalla sencilla con un mensaje y, si se pide, un enlace «Ir al inicio».
  function msgScreen(t, withLink) {
    root.replaceChildren();
    var p = el("p", "hint", t);
    root.appendChild(p);
    if (withLink) {
      var a = el("a", null, "Ir al inicio");
      a.href = base();
      var q = el("p", "hint");
      q.appendChild(a);
      root.appendChild(q);
    }
  }

  /* ---------- acceso ---------- */
  // true si el usuario llegó desde el enlace de «recuperar contraseña» del correo.
  var recovering = /type=recovery/.test(location.hash);
  // Traduce los errores de Supabase (acceso, registro, correo) a mensajes claros en español.
  function authErr(er) {
    var m = ((er && er.message) || "").toLowerCase(),
      c = (er && er.code) || "";
    if (c === "invalid_credentials" || m.indexOf("invalid login") > -1)
      return "Correo o contraseña incorrectos. Si aún no tienes cuenta, toca “Crear cuenta”.";
    if (c === "email_not_confirmed" || m.indexOf("not confirmed") > -1)
      return "Falta confirmar tu correo.";
    if (c === "user_already_exists" || m.indexOf("already registered") > -1)
      return "Ese correo ya tiene cuenta. Toca “Entrar”.";
    if (c === "weak_password" || m.indexOf("password should") > -1)
      return "La contraseña es muy débil. Prueba con una más larga.";
    if (c === "email_address_not_authorized" || m.indexOf("not authorized") > -1)
      return "Supabase solo envía correos a miembros de tu proyecto hasta que configures un servidor de correo propio (SMTP), o puedes desactivar “Confirm email”.";
    if (
      c === "over_email_send_rate_limit" ||
      c === "over_request_rate_limit" ||
      m.indexOf("rate limit") > -1
    )
      return "Se enviaron demasiados correos. Espera un rato e inténtalo de nuevo.";
    if (c === "email_address_invalid" || (m.indexOf("invalid") > -1 && m.indexOf("email") > -1))
      return "Ese correo no parece válido.";
    if (c === "signup_disabled" || m.indexOf("signups not allowed") > -1)
      return "El registro está desactivado en tu proyecto de Supabase.";
    if (m.indexOf("fetch") > -1 || m.indexOf("network") > -1)
      return "No hay conexión con el servidor.";
    return "No se pudo completar" + (er && er.message ? " (" + er.message + ")" : "") + ".";
  }
  // Crea un campo de texto: tipo, texto de ayuda (placeholder) y tipo de autocompletado.
  function field(type, ph, ac) {
    var x = el("input");
    x.type = type;
    x.placeholder = ph;
    x.setAttribute("aria-label", ph);
    x.autocomplete = ac;
    return x;
  }
  // Campo de contraseña con un botón «mostrar / ocultar». Devuelve el contenedor (w) y el campo (x).
  function pwField(ph, ac) {
    var w = el("div", "pwrap"),
      x = field("password", ph, ac),
      b = btn("eye", "mostrar", function () {
        var h = x.type === "password";
        x.type = h ? "text" : "password";
        b.textContent = h ? "ocultar" : "mostrar";
      });
    w.append(x, b);
    return { w: w, x: x };
  }
  // Envía un correo de Supabase según el tipo:
  //  signup -> reenvía la confirmación de cuenta
  //  reset  -> enlace para restablecer la contraseña
  //  otro   -> enlace mágico para entrar sin contraseña
  function sendMail(e, kind) {
    if (kind === "signup")
      return sb.auth.resend({
        type: "signup",
        email: e,
        options: { emailRedirectTo: base() },
      });
    if (kind === "reset") return sb.auth.resetPasswordForEmail(e, { redirectTo: base() });
    return sb.auth.signInWithOtp({
      email: e,
      options: { emailRedirectTo: base() },
    });
  }
  // Pantalla de acceso: pestañas «Entrar» / «Crear cuenta», correo, contraseña,
  // enlace por correo y recuperación. startReg abre en modo registro; notice es un aviso opcional.
  function renderAuth(startReg, notice) {
    root.replaceChildren();
    var reg = !!startReg,
      c = el("div", "auth"),
      seg = el("div", "segs"),
      bi = btn(null, "Entrar"),
      bc = btn(null, "Crear cuenta"),
      em = field("email", "Correo electrónico", "email"),
      pf = pwField("Contraseña", "current-password"),
      hint = el("small", "note", "Mínimo 8 caracteres"),
      go = btn("go"),
      fg = btn("lnk", "¿Olvidaste tu contraseña?"),
      lk = btn("lnk", "Entrar con un enlace al correo"),
      ms = el("p", "msg"),
      more = el("div", "more");
    hint.id = "password-hint";
    pf.x.setAttribute("aria-describedby", hint.id);
    em.inputMode = "email";
    em.autocapitalize = "off";
    seg.append(bi, bc);
    more.append(fg, lk);
    c.append(
      el("h1", null, "Pensamientos"),
      el("p", "sub", "Tu propio cuaderno, en cualquier dispositivo."),
      seg,
      em,
      pf.w,
      hint,
      go,
    );
    if (CFG.google)
      c.appendChild(
        btn("alt", "Continuar con Google", function () {
          sb.auth.signInWithOAuth({
            provider: "google",
            options: { redirectTo: base() },
          });
        }),
      );
    ms.setAttribute("role", "status");
    c.append(more, ms, btn("lnk", "Volver al inicio", renderLanding));
    [em, pf.x].forEach(function (input) {
      input.onkeydown = function (event) {
        if (event.key === "Enter" && !event.isComposing) go.click();
      };
    });
    root.appendChild(c);
    // Actualiza textos y estados de la pantalla según si se está entrando o registrando.
    function draw() {
      bi.setAttribute("aria-pressed", !reg);
      bc.setAttribute("aria-pressed", reg);
      go.textContent = reg ? "Crear mi cuenta" : "Entrar";
      hint.hidden = !reg;
      fg.hidden = reg;
      pf.x.autocomplete = reg ? "new-password" : "current-password";
      ms.textContent = "";
    }
    bi.onclick = function () {
      reg = false;
      draw();
    };
    bc.onclick = function () {
      reg = true;
      draw();
    };
    // Lee y valida el correo escrito; devuelve null (y avisa) si no tiene forma de correo.
    function mail() {
      var e = em.value.trim();
      if (!/^\S+@\S+\.\S+$/.test(e)) {
        ms.textContent = "Escribe un correo válido.";
        em.focus();
        return null;
      }
      return e;
    }
    // Botón principal: crea la cuenta o inicia sesión con correo y contraseña.
    go.onclick = async function () {
      var e = mail();
      if (!e) return;
      var p = pf.x.value;
      if (p.length < 8) {
        ms.textContent = "La contraseña necesita al menos 8 caracteres.";
        pf.x.focus();
        return;
      }
      go.disabled = true;
      ms.textContent = "Un momento…";
      try {
        if (reg) {
          var r = await sb.auth.signUp({
            email: e,
            password: p,
            options: { emailRedirectTo: base() },
          });
          if (r.error) ms.textContent = authErr(r.error);
          else if (r.data.session) ms.textContent = "¡Listo! Entrando…";
          else if (r.data.user && r.data.user.identities && r.data.user.identities.length === 0)
            ms.textContent = "Ese correo ya tiene cuenta. Toca “Entrar”.";
          else renderSent(e, "signup");
        } else {
          var r2 = await sb.auth.signInWithPassword({ email: e, password: p });
          if (r2.error) {
            if (
              r2.error.code === "email_not_confirmed" ||
              /not confirmed/i.test(r2.error.message || "")
            )
              renderSent(e, "signup", true);
            else ms.textContent = authErr(r2.error);
          } else ms.textContent = "¡Listo! Entrando…";
        }
      } catch (x) {
        ms.textContent = authErr(x);
      }
      go.disabled = false;
    };
    // «Entrar con un enlace al correo»: envía un enlace mágico.
    lk.onclick = async function () {
      var e = mail();
      if (!e) return;
      lk.disabled = true;
      ms.textContent = "Enviando…";
      var r = await sendMail(e, "link");
      lk.disabled = false;
      if (r.error) ms.textContent = authErr(r.error);
      else renderSent(e, "link");
    };
    // «¿Olvidaste tu contraseña?»: abre la pantalla de recuperación (conserva el correo escrito).
    fg.onclick = function () {
      renderForgot(em.value.trim());
    };
    draw();
    if (notice) ms.textContent = notice;
  }
  // Pantalla para recuperar la contraseña: solo pide el correo (si ya lo habías escrito, lo conserva).
  function renderForgot(prefill) {
    root.replaceChildren();
    var c = el("div", "auth"),
      em = field("email", "Correo electrónico", "email"),
      go = btn("go", "Enviar enlace"),
      back = btn("lnk", "Volver a entrar"),
      ms = el("p", "msg");
    em.inputMode = "email";
    em.autocapitalize = "off";
    em.value = prefill || "";
    c.append(
      el("h1", null, "Recuperar contraseña"),
      el(
        "p",
        "sub",
        "Escribe tu correo y te enviaremos un enlace para elegir una contraseña nueva.",
      ),
      em,
      go,
      back,
      ms,
    );
    root.appendChild(c);
    back.onclick = function () {
      renderAuth(false);
    };
    em.onkeydown = function (ev) {
      if (ev.key === "Enter") go.click();
    };
    go.onclick = async function () {
      var e = em.value.trim();
      if (!/^\S+@\S+\.\S+$/.test(e)) {
        ms.textContent = "Escribe un correo válido.";
        em.focus();
        return;
      }
      go.disabled = true;
      ms.textContent = "Enviando…";
      var r = await sendMail(e, "reset");
      go.disabled = false;
      if (r.error) ms.textContent = authErr(r.error);
      else renderSent(e, "reset");
    };
    em.focus();
  }
  // Pantalla que confirma que se envió un correo (confirmación, enlace o recuperación).
  function renderSent(e, kind, unconfirmed) {
    root.replaceChildren();
    var c = el("div", "auth"),
      ti = kind === "signup" ? "Confirma tu correo" : "Revisa tu correo",
      tx =
        kind === "reset"
          ? "Te enviamos un enlace para elegir una contraseña nueva."
          : kind === "link"
            ? "Te enviamos un enlace para entrar."
            : unconfirmed
              ? "Tu cuenta existe, pero falta confirmar el correo."
              : "Te enviamos un mensaje para confirmar tu cuenta.",
      ms = el("p", "msg"),
      again = btn("alt", "Reenviar correo"),
      back = btn("lnk", "Usar otro correo", function () {
        renderAuth(kind === "signup");
      });
    c.append(
      el("h1", null, ti),
      el("p", "sub", tx),
      el("p", "note", e),
      el("p", "note", "Ábrelo desde este dispositivo. Si no aparece, mira en la carpeta de spam."),
      again,
      back,
      ms,
    );
    root.appendChild(c);
    // Cuenta atrás para poder reenviar el correo (45 s la primera vez, 60 s después).
    var n = unconfirmed ? 0 : 45;
    // Cada segundo actualiza el botón «Reenviar» hasta que se pueda volver a usar.
    function tick() {
      again.disabled = n > 0;
      again.textContent = n > 0 ? "Reenviar en " + n + " s" : "Reenviar correo";
      if (n > 0) {
        n--;
        setTimeout(tick, 1000);
      }
    }
    again.onclick = async function () {
      ms.textContent = "Enviando…";
      var r = await sendMail(e, kind);
      if (r.error) {
        ms.textContent = authErr(r.error);
        return;
      }
      ms.textContent = "Enviado de nuevo.";
      n = 60;
      tick();
    };
    tick();
  }
  // Pantalla para elegir una contraseña nueva (se llega desde el enlace del correo).
  function renderRecovery() {
    root.replaceChildren();
    var c = el("div", "auth"),
      pf = pwField("Nueva contraseña (mínimo 8)", "new-password"),
      go = btn("go", "Guardar contraseña"),
      ms = el("p", "msg");
    c.append(
      el("h1", null, "Nueva contraseña"),
      el("p", "sub", "Elige una contraseña nueva para tu cuenta."),
      pf.w,
      go,
      ms,
    );
    root.appendChild(c);
    go.onclick = async function () {
      var p = pf.x.value;
      if (p.length < 8) {
        ms.textContent = "Usa al menos 8 caracteres.";
        return;
      }
      go.disabled = true;
      ms.textContent = "Guardando…";
      var r = await sb.auth.updateUser({ password: p });
      if (r.error) {
        ms.textContent = authErr(r.error);
        go.disabled = false;
        return;
      }
      // Por seguridad se cierran todas las sesiones y se pide entrar con la contraseña nueva.
      try {
        sessionKey.forget();
          await sb.auth.signOut({ scope: "global" });
      } catch (x) {}
      S.user = null;
      recovering = false;
      history.replaceState(null, "", base());
      renderAuth(false, "Contraseña cambiada. Entra con tu contraseña nueva.");
    };
  }

  /* ---------- utilidades ---------- */
  // Utilidades generales. YEAR: año actual. COV e INK2: paletas de portada y tinta
  // (más amplias que COVERS e INKS). AC: contexto de audio para los sonidos.
  var YEAR = new Date().getFullYear(),
    COV = [
      "#0b0b0b",
      "#14213d",
      "#1b3a2d",
      "#4a1c24",
      "#3a3a3c",
      "#5a4632",
      "#6b5b73",
      "#2f4b6b",
      "#d8d2c4",
    ],
    INK2 = ["#243044", "#111111", "#1f4d3a", "#6b2230", "#4a3b2a"],
    AC;
  // Espera «ms» milisegundos (se usa con await).
  function sleep(ms) {
    return new Promise(function (r) {
      setTimeout(r, ms);
    });
  }
  // Convierte un objeto Date en «AAAA-MM-DD».
  function dstr(t) {
    return (
      t.getFullYear() +
      "-" +
      String(t.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(t.getDate()).padStart(2, "0")
    );
  }
  // Devuelve el color v si es un hexadecimal válido (#rrggbb); si no, el color d por defecto.
  function hx(v, d) {
    return /^#[0-9a-f]{6}$/i.test(v || "") ? v : d;
  }
  // Elige texto claro u oscuro según lo claro que sea el color de fondo h (para que se lea).
  function tc(h) {
    var n = parseInt(h.slice(1), 16),
      l = ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000;
    return l > 150 ? "#1d1b18" : "#d9d6cf";
  }
  // Lee un valor guardado en el dispositivo (localStorage); null si no existe o falla.
  function ld(k) {
    if (tour && (sensitive(k) || k.startsWith('pd_last:') || k === 'pd_hide')) return structuredClone(tour.local.get(k) ?? null);
    if (sensitive(k)) return structuredClone(drafts.get(k) ?? null);
    try {
      return JSON.parse(localStorage.getItem(k));
    } catch (e) {
      return null;
    }
  }
  // Guarda un valor en el dispositivo (localStorage); si v es null, lo borra.
  function sd(k, v) {
    if (tour && k !== "pd_lang") { tour.local.set(k, structuredClone(v)); return; }
    if (sensitive(k)) { void storeDraft(k,v); return; }
    try {
      if (v == null) localStorage.removeItem(k);
      else localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {}
  }
  const {audio, noiseBuf, snd, soundOn} = crearSonidos();
  // Descarga el objeto o como archivo .json con el nombre n.
  function dl(n, o) {
    var a = el("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(o, null, 2)], { type: "application/json" }),
    );
    a.download = n;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  // Envuelve un control n dentro de una etiqueta con el texto t.
  function lab(t, n) {
    var l = el("label", null, t);
    l.appendChild(n);
    return l;
  }
  // Guarda el libro b como libro actual y lo actualiza también en la lista de libros.
  function setBk(b) {
    S.bk = b;
    S.B = S.B.map(function (x) {
      return x.id === b.id ? b : x;
    });
  }
  // Fecha que se pone a una página nueva (hoy).
  function nextDate() {
    return today();
  }
  // Fecha de la página que se está viendo (o de hoy si no hay).
  function pageDay() {
    var e = S.E[Math.min(i + (single ? 0 : 1), S.E.length - 1)];
    return e ? e.d : today();
  }

  /* ---------- Pensamientos (página pública) ---------- */
  // Página pública de presentación («Pensamientos») para quien aún no ha entrado.
  function landingIcon(name) {
    var paths = {
      lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3",
      feather: "M3 22 17 8M6 19C3 8 13 3 22 2c0 4-1 7-3 10l-5 1 3 1c-3 4-6 5-11 5Z",
      book: "M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15",
      journal: "M5 3h14v18H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM7 3v18m5-18v8l2-2 2 2V3",
      photo: "M3 3h18v18H3zM3 17l6-6 4 4 3-3 5 5M17 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0",
    };
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    var path = document.createElementNS(svg.namespaceURI, "path");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    path.setAttribute("d", paths[name]);
    svg.append(path);
    return svg;
  }

  function sampleJournal() {
    var dialog = el("dialog", "sample"),
      date = el("h2"),
      entry = el("p"),
      nav = el("div"),
      prev = btn(null, "←", function () {
        draw(0);
      }),
      next = btn(null, "→", function () {
        draw(1);
      }),
      count = el("span"),
      close = btn("dismiss", "×", function () {
        dialog.close();
      });
    function draw(page) {
      date.textContent = page ? "Lunes, 13 de abril" : "Domingo, 12 de abril";
      entry.textContent = page
        ? "Esta mañana encontré una hoja de pino en el bolsillo de la chaqueta. La guardé entre las páginas de este libro."
        : "Al llegar al lago, papá dejó los remos en el fondo de la barca. Nos quedamos allí un buen rato, viendo cómo se deshacía la niebla.";
      count.textContent = page + 1 + " / 2";
      prev.disabled = !page;
      next.disabled = !!page;
    }
    dialog.setAttribute("aria-labelledby", "sample-date");
    date.id = "sample-date";
    entry.setAttribute("aria-live", "polite");
    close.setAttribute("aria-label", "Cerrar");
    prev.setAttribute("aria-label", "Página anterior");
    next.setAttribute("aria-label", "Página siguiente");
    nav.append(prev, count, next);
    dialog.append(close, date, entry, nav);
    draw(0);
    dialog.onclose = function () {
      dialog.remove();
    };
    root.append(dialog);
    dialog.showModal();
  }

  function renderLanding() {
    const w = el("main", "land"),
      volume = el("div", "vol"),
      cover = btn("bkc", null, sampleJournal),
      actions = el("div", "welcomeActions");
    cover.setAttribute("aria-label", "Ver ejemplo");
    cover.append(
      landingIcon("feather"),
      el("h1", "bt", "Pensamientos"),
      el("span", "tagline", "Tu diario personal"),
      el("span", "by", new Date().getFullYear()),
    );
    volume.append(cover);
    actions.append(
      btn("enter", "Entrar", () => renderAuth(false)),
      btn(null, "Crear cuenta", () => renderAuth(true)),
    );
    w.append(
      volume,
      el("p", "invitation", "Un lugar para escribir a tu ritmo."),
      actions,
      btn("preview", "Ver ejemplo", sampleJournal),
    );
    root.replaceChildren(w);
  }

  // Cuadros nativos para mantener el foco en la guía y las opciones.
  function sheet(name, title) {
    const box = el("dialog", "sheet " + name);
    box.setAttribute("aria-label", title);
    box.onclose = () => box.remove();
    box.onclick = (ev) => {
      if (ev.target !== box) return;
      const r = box.getBoundingClientRect();
      if (
        ev.clientX < r.left ||
        ev.clientX > r.right ||
        ev.clientY < r.top ||
        ev.clientY > r.bottom
      )
        box.requestClose ? box.requestClose() : box.close();
    };
    root.append(box);
    return box;
  }
  function menuSheet(title, groups) {
    const box = sheet("tools", title),
      head = el("header"),
      label = el("h2"),
      list = el("div", "toolList"),
      close = btn("dismiss", "×", () => box.close()),
      back = btn("toolBack", "‹ Volver", () => draw());
    close.setAttribute("aria-label", "Cerrar");
    head.append(label, close);
    box.append(back, head, list);
    function draw(group) {
      label.textContent = group ? group[0] : title;
      back.hidden = !group;
      list.replaceChildren();
      const rows = group ? group[1] : groups;
      for (const [name, action] of rows) {
        if (!action) continue;
        const item = btn(null, name, (ev) => {
          if (Array.isArray(action)) {
            draw([name, action]);
            return;
          }
          box.close();
          action(ev);
        });
        if (Array.isArray(action)) item.className = "branch";
        list.append(item);
      }
      box.scrollTop = 0;
      if (box.open) list.firstElementChild?.focus();
    }
    draw();
    box.showModal();
    list.firstElementChild?.focus();
  }
  function bookOptions(b) {
    menuSheet("Opciones del libro", [
      ["editar", !b.closed && (() => openBookEd(b))],
      ["compartir", () => openShare(b)],
      ["pdf", () => exportPdf(b)],
      [b.closed ? "reabrir" : "cerrar", () => toggleClose(b)],
    ]);
  }
  let cleaning=false, draftsVerified=false;
  async function cleanMedia(manual=false) {
    if (!S.mine || !S.user || cleaning) return;
    const uid=S.user.id;
    cleaning=true;
    try {
      if (!draftsVerified || pendingWrites.size) throw Error();
      const protectedSet=new Set();
      function collect(value) {
        if (typeof value==="string") {
          const path=/^pd1:([a-f0-9-]{36}\/[a-f0-9-]{36}):/.exec(value)?.[1];
          if (path) protectedSet.add(path);
        } else if (value && typeof value==="object") {
          for (const child of Object.values(value)) collect(child);
        }
      }
      // Releer también los cambios de otras pestañas del mismo navegador.
      const keys=()=>Object.keys(localStorage).filter(sensitive).sort()
        .map(k=>[k,localStorage.getItem(k)]);
      const snapshot=keys();
      for (const [key,encoded] of snapshot) {
        const value=JSON.parse(encoded);
        if (value?.owner===uid) collect(await vault.readLocal(key,value.box));
        else if (!value?.owner) collect(value);
      }
      for (const draft of drafts.values()) collect(draft);
      const protectedPaths=()=>{
        if (S.user?.id!==uid || pendingWrites.size || !S.mine || S.bk ||
            JSON.stringify(keys())!==JSON.stringify(snapshot)) throw Error();
        return protectedSet;
      };
      if (manual) {
        const candidates=await secureVault.sweep(protectedPaths,true);
        if (!candidates.length) return alert("No hay adjuntos sin uso que hayan cumplido el plazo.");
        if (!confirm("Se eliminarán hasta "+candidates.length+" adjuntos sin uso. Comprueba los borradores de otros dispositivos y tus copias exportadas antes de continuar.")) return;
        const allowed=new Set(candidates);
        const result=await secureVault.sweep(protectedPaths,false,allowed);
        alert("Eliminados: "+result.removed+". Pendientes: "+result.pending+".");
      } else {
        await secureVault.sweep(protectedPaths);
      }
    } catch {
      if (manual) alert("Limpieza interrumpida. Revisa la conexión, los borradores y la instalación de cifrado.sql.");
    } finally { cleaning=false; }
  }
  function libraryOptions() {
    menuSheet("Preferencias", [
      [
        "sonido: " + (soundOn() ? "sí" : "no"),
        () => {
          const on = !soundOn();
          try {
            localStorage.setItem("pd_snd", on ? "1" : "0");
          } catch {}
          snd("tap");
          libraryOptions();
        },
      ],
      ["Bloquear diario", () => { sessionKey.forget(); location.reload(); }],
      ["Limpiar adjuntos sin uso", () => cleanMedia(true)],
      ["descargar todo", exportAll],
      ["importar copia", openImport],
      [
        "salir",
        async () => {
          sessionKey.forget();
          await sb.auth.signOut();
          location.href = base();
        },
      ],
    ]);
  }
  function currentBook() {
    const id = ld("pd_last:" + S.user.id);
    return S.B.find((b) => b.id === id && !b.closed) || S.B.find((b) => !b.closed);
  }
  async function writeToday(question, book = currentBook()) {
    if (!book) return openBookEd(null, { question });
    await openBook(book);
    if (!stage?.isConnected || S.bk !== book) return;
    const day = today();
    let k = S.E.length - 1;
    while (k >= 0 && S.E[k].d !== day) k--;
    if (k < 0) await newPage();
    else {
      jump(k);
      const page = stage.querySelector('textarea[aria-label="Página ' + (k + 1) + '"]');
      if (page) {
        page.focus();
        page.setSelectionRange(page.value.length, page.value.length);
      }
    }
    if (tour) readerCoach();
    if (question) suggest(true, question);
  }
  function dailyNote() {
    const box = el("section", "daily"),
      line = el("p"),
      actions = el("div");
    let n = Math.floor(Date.parse(today()) / 86400000) % prompts.length;
    const question = () => prompts[n];
    line.textContent = question();
    actions.append(
      btn(
        null,
        currentBook() ? "Escribir hoy" : S.B.length ? "+ nuevo libro" : "Crear mi primer libro",
        () => writeToday(question()),
      ),
      btn(null, "otra", () => {
        n = (n + 1) % prompts.length;
        line.textContent = question();
      }),
    );
    box.append(el("span", null, "Para hoy"), line, actions);
    return box;
  }

  /* ---------- carga ---------- */
  // Decide qué mostrar según la dirección y la sesión:
  //  ?b=...  -> un libro compartido (se abre directamente)
  //  Los enlaces anteriores sin clave ya no permiten leer el contenido.
  //  sin datos y con sesión -> tu propio diario (se crea tu perfil la primera vez)
  //  sin sesión -> la página de presentación
  async function unlockDiary(uid) {
    if (!window.isSecureContext || !crypto.subtle) {
      msgScreen("El cifrado requiere HTTPS o localhost.");
      return false;
    }
    const {data,error}=await sb.from("pd_vault").select("*").eq("id",uid).maybeSingle();
    if (error) {
      msgScreen("No se pudo abrir el diario. Revisa la conexión y la instalación de cifrado.sql.");
      return false;
    }
    if (data && await vault.restore(uid, data, sessionKey)) {
      msgScreen("Abriendo tu diario…");
      try {
        await vault.migrate(n => msgScreen("Cifrando registro " + n + "…"));
        return S.user?.id === uid;
      } catch {
        sessionKey.forget();
        msgScreen("No se pudo completar la conversión. Revisa la conexión y recarga.");
        return false;
      }
    }
    const card=el("div","auth"), pass=field("password","Frase de cifrado","off"),
      repeat=field("password","Repite la frase","off"), status=el("p","msg"),
      go=btn("go",data?"Desbloquear":"Cifrar mi diario");
    root.replaceChildren(card);
    card.append(el("h1",null,data?"Diario bloqueado":"Protege tu diario"),
      el("p","sub",data?"Introduce tu frase de cifrado.":"Elige una frase única de 16 caracteres o más, distinta de tu contraseña. Guárdala en un gestor de contraseñas."),
      pass);
    function reveal(field, name) {
      const row = el("div", "secretField");
      const toggle = btn(null, "Mostrar", () => {
        const visible = field.type === "password";
        field.type = visible ? "text" : "password";
        toggle.textContent = visible ? "Ocultar" : "Mostrar";
        toggle.setAttribute("aria-pressed", String(visible));
      });
      field.spellcheck = false;
      field.autocapitalize = "off";
      field.setAttribute("autocorrect", "off");
      field.setAttribute("aria-label", name);
      toggle.setAttribute("aria-label", "Mostrar u ocultar · " + name);
      toggle.setAttribute("aria-pressed", "false");
      row.append(field, toggle);
      field.addEventListener("blur", () => {
        if (document.hidden && field.type === "text") toggle.click();
      });
      return row;
    }
    const remember = input("checkbox");
    remember.checked = true;
    const choice = el("label", "rememberTab");
    choice.append(remember, document.createTextNode("Mantener el acceso al recargar esta pestaña"));
    card.append(reveal(pass, "Frase de cifrado"));
    if (!data) {
      card.append(
        reveal(repeat, "Repite la frase"),
        el("p", "keyWarning", "Si pierdes esta frase, perderás para siempre el acceso a tu diario cifrado. No podemos recuperarla, ni siquiera si restableces tu contraseña."),
        el("p","note","Se cifrarán tus libros y adjuntos. Conserva tu respaldo. Los enlaces anteriores dejarán de funcionar. Los originales seguirán en Storage. Sincroniza tus otros equipos antes de continuar.")
      );
    }
    card.append(choice,
      el("p","note","Tras 15 minutos de inactividad, la próxima recarga pedirá la frase. Desmarca esta opción en equipos compartidos."),
      go, status, btn("lnk","Salir", () => {
        sessionKey.forget();
        sb.auth.signOut();
      }));
    pass.focus();
    return new Promise(resolve=>{
      for (const x of [pass,repeat]) x.onkeydown=ev=>{if(ev.key==="Enter") go.click();};
      go.onclick=async()=>{
        if (!data && (pass.value.trim().length<16 || pass.value!==repeat.value)) {
          status.textContent="Usa al menos 16 caracteres y repite la misma frase.";
          return;
        }
        go.disabled=true;
        status.textContent="Verificando…";
        try {
          sessionKey.forget();
          await vault.unlock(uid, pass.value, data, remember.checked ? sessionKey : null);
        } catch {
          status.textContent=data?"Frase incorrecta o clave dañada.":"No se pudo crear la clave. Recarga e inténtalo de nuevo.";
          go.disabled=false;
          return;
        }
        pass.value=repeat.value="";
        for (const field of [pass, repeat]) field.type = "password";
        let position="";
        try {
          await vault.migrate((n,table,id)=>{
            position=table+" / "+id;
            status.textContent="Cifrando registro "+n+"…";
          });
          resolve(S.user?.id===uid);
        } catch {
          msgScreen("Conversión interrumpida. Revisa la conexión, el espacio y los adjuntos originales. Al recargar se reanudará con la misma frase.");
          root.append(el("p","hint",position),btn("lnk","Reintentar",()=>location.reload()));
          resolve(false);
        }
      };
    });
  }
  const pictures=new Map();
  async function displayPhoto(node,ref,background=false) {
    try {
      if (!pictures.has(ref)) pictures.set(ref,vault.convert(ref)
        .then(key=>vault.download(key,"image/jpeg")).then(blob=>URL.createObjectURL(blob)));
      const url=await pictures.get(ref);
      if (background) node.style.backgroundImage='url("'+url.replaceAll('"',"%22")+'")';
      else node.src=url;
    } catch {
      pictures.delete(ref);
      node.title="No se pudo verificar la fotografía.";
    }
  }

  async function route() {
    msgScreen("Cargando…");
    stopRoom();
    quiet(false);
    stage = null;
    FW = null;
    S.bk = null;
    S.E = [];
    S.B = [];
    S.mine = false;
    var params = new URLSearchParams(location.search),
      bid = params.get("b"),
      slug = params.get("u"),
      p = null,
      r;
    S.preview = params.get("preview") === "1";
    if (bid || slug) {
      S.p = null;
      const fragment=new URLSearchParams(location.hash.slice(1)).get("k");
      if (!bid || !fragment) return msgScreen("Pide al autor un enlace cifrado completo para este libro.",true);
      try { await vault.book(bid,fragment); }
      catch { return msgScreen("La clave del enlace no es válida.",true); }
      r = await sharedRead(bid, slug);
      if (r.error || !r.data?.length)
        return msgScreen(
          r.error ? "No se pudo abrir el enlace. Verifica la clave y la conexión." : "Este libro no existe o ya no está compartido.",
          true,
        );
      S.B = r.data;
      if (S.B.length === 1) return openBook(S.B[0]);
      return library();
    }
    try {
      if (S.user) {
        r = await sb.from("profiles").select("*").eq("id", S.user.id).maybeSingle();
        if (r.error) {
          msgScreen("No se pudo leer tu perfil (" + r.error.message + ").");
          return;
        }
        p = r.data;
        if (!p) {
          var ins = await sb
            .from("profiles")
            .insert({
              id: S.user.id,
              slug: "u" + Math.random().toString(36).slice(2, 10),
            })
            .select("*")
            .single();
          if (ins.error) {
            msgScreen("No se pudo crear tu perfil (" + ins.error.message + ").");
            return;
          }
          p = ins.data;
        }
      } else {
        renderLanding();
        return;
      }
    } catch (e) {
      msgScreen("No se pudo conectar. Revisa tu URL y tu clave de Supabase.");
      return;
    }
    if (!p) {
      msgScreen("Este diario no existe o es privado.", true);
      return;
    }
    // Carga los libros del dueño del diario.
    if (!(await unlockDiary(p.id))) return;
    var q = await vault.from("books").select("*").eq("user_id", p.id).order("created_at");
    if (q.error) {
      msgScreen(
        "No se pudieron cargar los libros (" +
          q.error.message +
          "). ¿Ejecutaste migration.sql en Supabase?",
      );
      return;
    }
    S.p = p;
    S.B = q.data || [];
    try { await loadDrafts(p.id); draftsVerified=true; }
    catch { alert("No se pudieron verificar todos los borradores locales. Conserva una copia del almacenamiento del navegador."); }
    S.mine = !!S.user && S.user.id === p.id;
    if (!S.mine && S.B.length === 1) {
      openBook(S.B[0]);
      return;
    }
    library();
    if (S.mine && !ld(tourKey())) openTour();
    if (S.mine && !tour) void cleanMedia();
  }
  // Descarga todas las páginas de un libro, de mil en mil (límite de Supabase),
  // ordenadas por fecha y por orden de creación.
  async function pages(bid) {
    if (!S.mine) {
      let r = await sharedRead(bid);
      return {
        data: r.data?.[0]?.pages,
        error: r.error || (!r.data?.length ? { message: tr("Acceso finalizado") } : null),
      };
    }
    var all = [],
      n = 0,
      r;
    do {
      r = await vault
        .from("entries")
        .select("id,d,ti,st,t,img,photos,cfg,updated_at")
        .eq("book_id", bid)
        .order("d")
        .order("created_at")
        .order("id")
        .range(n, n + 999);
      if (r.error) return r;
      all = all.concat(r.data);
      n += 1000;
    } while (r.data.length === 1000);
    return { data: Paginacion.order(all) };
  }
  // Abre un libro: carga sus páginas, dibuja el lector, aplica su tema y muestra la primera hoja.
  async function openBook(b) {
    msgScreen("Cargando…");
    if (!S.mine && (!b.pages || !new URLSearchParams(location.search).get("b"))) {
      let r = await sharedRead(b.id);
      if (!r.data?.length) return msgScreen("Este libro no existe o ya no está compartido.", true);
      b = r.data[0];
    }
    S.bk = b;
    if (S.mine && !b.look) {
      b.look = look();
      persistLook(b);
    }
    if (S.mine && S.user) sd("pd_last:" + S.user.id, b.id); // para «continuar» en la biblioteca
    var q = S.mine ? await pages(b.id) : { data: b.pages };
    if (q.error) {
      msgScreen("No se pudieron cargar las páginas (" + q.error.message + ").");
      return;
    }
    S.E = q.data;
    if (S.mine && !b.closed) restorePending();
    b.count = S.E.length;
    mount();
    theme(b);
    i = 0;
    slots();
  }
  // Recarga las páginas del libro desde el servidor y vuelve a la página fid (si existe).
  async function reload(fid) {
    let current = S.bk;
    var q = await pages(current.id);
    if (current !== S.bk) return;
    if (q.error) {
      slots();
      stt("Sin conexión");
      return;
    }
    S.E = q.data;
    S.bk.count = S.E.length;
    depth(stage, S.E.length);
    var k = -1;
    S.E.forEach(function (x, n) {
      if (x.id === fid) k = n;
    });
    i = k >= 0 ? align(k) : Math.min(i, last());
    slots();
  }

  /* ---------- biblioteca ---------- */
  // Biblioteca: estantería con los libros del diario (crear, abrir, ordenar, compartir).
  function library() {
    if (tour) return finishTour();
    stopRoom();
    quiet(false);
    stage = null;
    FW = null;
    S.bk = null;
    S.E = [];
    root.replaceChildren();
    var w = el("main", "lib"),
      h = el("header"),
      sh = el("div", "shelf"),
      ft = el("div", "bar");
    h.append(el("h1", null, S.mine ? "Mi biblioteca" : "Biblioteca"));
    // Fecha de hoy y número de libros; y, si hay un libro abierto antes, acceso directo para continuar.
    if (S.mine) {
      h.appendChild(
        el(
          "p",
          "sub",
          fmt(today()) + " · " + S.B.length + (S.B.length === 1 ? " libro" : " libros"),
        ),
      );
      var lastB = S.user ? ld("pd_last:" + S.user.id) : null;
      S.B.forEach(function (x) {
        if (x.id === lastB && !x.closed)
          h.appendChild(
            btn("acc cont", "continuar: «" + x.title + "»", function () {
              openBook(x);
            }),
          );
      });
    }
    // Cada portada agrupa sus acciones en un solo menú.
    S.B.forEach(function (b) {
      var v = el("div", "vol" + (b.closed ? " shut" : "")),
        cv = hx(b.cover, "#0b0b0b"),
        c = btn("bkc", null, function () {
          openBook(b);
        });
      depth(c, b.count ?? b.entries?.[0]?.count);
      c.style.backgroundColor = cv;
      c.style.color = tc(cv);
      c.setAttribute("aria-label", "Abrir «" + b.title + "»" + (b.closed ? " (cerrado)" : ""));
      var bt = el("span", "bt", b.title);
      bt.style.zoom = tfit(b.title);
      c.append(bt, el("span", "ba", b.author), el("span", "by", String(b.year)));
      if (b.closed) c.appendChild(el("span", "bs", "cerrado"));
      v.appendChild(c);
      if (S.mine) {
        const a = el("div", "acts");
        a.append(
          btn(null, "Opciones del libro", () => bookOptions(S.B.find((x) => x.id === b.id) || b)),
        );
        v.append(a);
      }
      sh.appendChild(v);
    });
    // Tarjeta «+ nuevo libro» (solo en tu propia biblioteca).
    if (S.mine) {
      var nv = el("div", "vol new");
      nv.appendChild(
        btn("bkc", "+ nuevo libro", function () {
          openBookEd(null);
        }),
      );
      sh.appendChild(nv);
    }
    if (S.mine)
      ft.append(
        btn(null, "Vocabulario", () => window.abrirVocabulario(S.user.id, sb)),
        btn(null, "Archivo", () => archive(true)),
        btn(null, "Guía", openTour),
        btn(null, "Preferencias", libraryOptions),
      );
    else {
      var a2 = el("a", "acc", S.user && !S.preview ? "ir a mi diario" : "crear mi propio diario");
      a2.href = base();
      ft.appendChild(a2);
    }
    const desk = el("section", "desk");
    desk.append(sh);
    if (S.mine) desk.append(dailyNote());
    if (S.mine) ft.append(privacyLine());
    w.append(h, desk, ft);
    root.appendChild(w);
    if (S.mine) {
      let corner = el("div", "whisper memories");
      h.append(corner);
      memories(corner);
    }
  }
  // Descarga todos tus libros y todas tus páginas en un archivo «mis-libros.json».
  async function exportAll() {
    if (!confirm("El JSON contendrá textos y claves de adjuntos sin cifrar. ¿Descargar?")) return;
    var all = [],
      n = 0,
      r;
    do {
      r = await vault
        .from("entries")
        .select("*")
        .eq("user_id", S.user.id)
        .order("created_at")
        .range(n, n + 999);
      if (r.error) {
        alert("No se pudo descargar.");
        return;
      }
      all = all.concat(r.data);
      n += 1000;
    } while (r.data.length === 1000);
    dl("mis-libros.json", { libros: S.B, paginas: all });
    snd("ok");
  }
  // Cierra o reabre un libro (un libro cerrado se conserva pero no se puede modificar).
  async function toggleClose(b) {
    if (
      !b.closed &&
      !confirm(
        "¿Cerrar «" +
          b.title +
          "»? Conservará todas sus páginas y fotografías, pero no podrás modificarlo hasta reabrirlo.",
      )
    )
      return;
    var r = await vault
      .from("books")
      .update({
        closed: !b.closed,
        closed_at: b.closed ? b.closed_at : new Date().toISOString(),
      })
      .eq("id", b.id)
      .select("*")
      .single();
    if (r.error) {
      alert("No se pudo completar.");
      return;
    }
    snd(b.closed ? "sealed" : "close");
    setBk(r.data);
    library();
  }

  // ---------- Apariencia (papel, letra y margen) ----------
  // La apariencia se guarda en el libro. El dueño importa una vez sus ajustes antiguos.
  var TONES = ["claro", "hueso", "noche"];
  // Lee la apariencia guardada: tono del papel ("" = el del libro), cambio de tamaño de letra (-4 a 4 px) y margen lateral (16 a 48 px; 0 = el original, 29).
  function look(book = S.bk) {
    var l = book?.look || (S.mine ? ld("pd_look") : null) || {};
    return {
      tone: TONES.indexOf(l.tone) > -1 ? l.tone : "",
      fs: l.fs ? cl(Math.round(+l.fs) || 0, -4, 4) : 0,
      mx: l.mx ? cl(Math.round(+l.mx) || 0, 16, 48) : 0,
    };
  }
  // Aplica la apariencia como variables CSS: tono del papel, tamaño de letra y margen.
  function applyLook(f) {
    var l = look();
    root.dataset.tone = l.tone;
    root.style.setProperty("--fs", FONTS[f] + l.fs + "px");
    if (l.mx) root.style.setProperty("--mx", l.mx + "px");
    else root.style.removeProperty("--mx");
  }
  // Ventana de apariencia, con botón para volver al original.
  function openLook() {
    var m = modal(),
      tone = el("select"),
      fs = el("input"),
      mx = el("input"),
      fv = el("span", "val"),
      mv = el("span", "val"),
      f = S.bk && FONTS[S.bk.font] ? S.bk.font : "Caveat",
      row = el("div", "row");
    [
      ["", "Del libro"],
      ["claro", "Claro"],
      ["hueso", "Hueso"],
      ["noche", "Noche"],
    ].forEach(function (o) {
      var op = el("option", null, o[1]);
      op.value = o[0];
      tone.appendChild(op);
    });
    fs.type = mx.type = "range";
    fs.min = -4;
    fs.max = 4;
    fs.step = 1;
    mx.min = 16;
    mx.max = 48;
    mx.step = 1;
    // Pone los controles según lo guardado.
    function sync() {
      var l = look();
      tone.value = l.tone;
      fs.value = l.fs;
      mx.value = l.mx || 29;
      fv.textContent = FONTS[f] + l.fs + " px";
      mv.textContent = (l.mx || 29) + " px";
    }
    // Guarda y aplica lo elegido; «redraw» vuelve a dibujar las páginas (al soltar el control).
    function change(redraw) {
      var mxv = +mx.value;
      S.bk.look = { tone: tone.value, fs: +fs.value, mx: mxv === 29 ? 0 : mxv };
      if (redraw) persistLook(S.bk);
      if (S.bk) {
        applyLook(f);
        measure();
        if (redraw) slots();
      }
      sync();
    }
    tone.onchange = function () {
      change(true);
    };
    fs.oninput = mx.oninput = function () {
      change(false);
    };
    fs.onchange = mx.onchange = function () {
      change(true);
    };
    row.append(
      btn(null, "Volver al original", function () {
        S.bk.look = {};
        persistLook(S.bk);
        if (S.bk) {
          applyLook(f);
          measure();
          slots();
        }
        sync();
      }),
      btn(null, "Cerrar", function () {
        m.ov.remove();
      }),
    );
    m.bx.append(
      el("h2", null, "Apariencia"),
      lab("Papel", tone),
      lab("Tamaño de letra", fs),
      fv,
      lab("Margen", mx),
      mv,
      el("p", "fmsg", "La apariencia se guarda en este libro y se comparte con sus lectores."),
      row,
    );
    sync();
  }

  // ---------- Importar una copia de seguridad ----------
  // Comprueba que una clave exista de verdad en un objeto (sin heredar propiedades).
  function has(o, k) {
    return Object.prototype.hasOwnProperty.call(o, k);
  }
  // Ventana para elegir el archivo «mis-libros.json» (el que crea «descargar todo»).
  // La importación SOLO AÑADE: no borra ni modifica nada de lo que ya tienes.
  function openImport() {
    var m = modal(),
      f = el("input"),
      fm = el("p", "fmsg"),
      row = el("div", "row"),
      changed = false,
      working = false,
      cx = btn(null, "Cerrar", function () {
        m.ov.remove();
        if (changed) library();
      });
    m.ov.nox = true;
    m.ov.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && !working) cx.click();
    });
    f.type = "file";
    f.accept = ".json,application/json";
    f.setAttribute("aria-label", "Archivo de copia de seguridad");
    f.onchange = async function () {
      var file = f.files[0];
      if (!file) return;
      working = true;
      f.disabled = cx.disabled = true;
      try {
        var r = await importBackup(file, function (s) {
          fm.textContent = s;
        });
        if (r.libros) changed = true;
        snd("ok");
        fm.textContent =
          "Listo: se añadieron " +
          r.libros +
          (r.libros === 1 ? " libro" : " libros") +
          " con " +
          r.paginas +
          (r.paginas === 1 ? " página" : " páginas") +
          "." +
          (r.omitidas ? " Se omitieron " + r.omitidas + " con datos no válidos." : "");
      } catch (x) {
        changed = true;
        fm.textContent = (x && x.message) || "No se pudo importar el archivo.";
      }
      f.value = "";
      working = false;
      f.disabled = cx.disabled = false;
    };
    row.append(cx);
    m.bx.append(
      el("h2", null, "Importar copia"),
      el(
        "p",
        "fmsg",
        "Elige el archivo «mis-libros.json» que descargaste con «descargar todo». Sus libros se añadirán como libros nuevos; no se borra ni se cambia nada de lo que ya tienes.",
      ),
      f,
      fm,
      row,
    );
  }
  // Lee la copia, valida cada dato y crea los libros y páginas en tu cuenta.
  // Devuelve cuántos libros y páginas se añadieron y cuántas páginas se omitieron.
  async function importBackup(file, say) {
    if (file.size > 25 * 1024 * 1024)
      throw new Error("El archivo es demasiado grande (máximo 25 MB).");
    var d;
    try {
      d = JSON.parse(await file.text());
    } catch (x) {
      throw new Error("Ese archivo no es una copia válida.");
    }
    if (!d || !Array.isArray(d.libros) || !Array.isArray(d.paginas))
      throw new Error("Ese archivo no parece una copia de Pensamientos.");
    if (d.libros.length > 200 || d.paginas.length > 20000)
      throw new Error("La copia es demasiado grande para importarla de una vez.");
    var DAY = /^\d{4}-\d{2}-\d{2}$/,
      made = { libros: 0, paginas: 0, omitidas: 0 },
      byBook = {},
      str = function (v, n) {
        return typeof v === "string" ? v.slice(0, n) : "";
      },
      when = function (v) {
        return typeof v === "string" && !isNaN(Date.parse(v));
      };
    // Agrupa las páginas por el libro al que pertenecen en el archivo.
    const ids = new Map(d.paginas.filter(p=>p?.id).map(p=>[p.id,crypto.randomUUID()]));
    d.paginas.forEach(function (p) {
      if (!p || typeof p !== "object" || p.book_id == null) {
        made.omitidas++;
        return;
      }
      (byBook[p.book_id] = byBook[p.book_id] || []).push(p);
    });
    for (var bi = 0; bi < d.libros.length; bi++) {
      var b = d.libros[bi];
      if (!b || typeof b !== "object" || typeof b.title !== "string") continue;
      var title = b.title.trim().slice(0, 120) || "Sin título";
      if (
        S.B.some(function (x) {
          return (x.title || "").toLowerCase() === title.toLowerCase();
        })
      )
        title += " (importado)";
      var y = parseInt(b.year, 10),
        closed = b.closed === true,
        brow = {
          user_id: S.user.id,
          title: title,
          author: str(b.author, 120),
          year: y >= 1900 && y <= 2200 ? y : YEAR,
          cover: hx(b.cover, "#0b0b0b"),
          paper: has(PAPERS, b.paper) ? b.paper : "lined",
          font: has(FONTS, b.font) ? b.font : "Caveat",
          ink: hx(b.ink, "#243044"),
          closed: false,
          shared: false,
          look: b.look || {},
          endings: b.endings || {},
          done_days: (Array.isArray(b.done_days) ? b.done_days : []).filter(function (x) {
            return typeof x === "string" && DAY.test(x);
          }),
        };
      if (b.bg && typeof b.bg === "object" && ok(b.bg.u)) brow.bg = b.bg;
      say("Creando «" + title + "»…");
      var rb = await vault.from("books").insert(brow).select("*").single();
      if (rb.error) throw new Error("No se pudo crear el libro «" + title + "».");
      var nb = rb.data;
      S.B.push(nb);
      made.libros++;
      // Páginas del libro, en el mismo orden en que se escribieron.
      var src = byBook[b.id] || [],
        rows = [],
        t0 = Date.now();
      delete byBook[b.id];
      src.forEach(function (p, n) {
        if (typeof p.d !== "string" || !DAY.test(p.d)) {
          made.omitidas++;
          return;
        }
        rows.push({
          user_id: S.user.id,
          book_id: nb.id,
          d: p.d,
          ti: str(p.ti, 200) || null,
          st: str(p.st, 200) || null,
          t: typeof p.t === "string" ? p.t : "",
          img: ok(p.img) ? p.img : null,
          photos: Array.isArray(p.photos) ? p.photos.filter((q) => ok(q?.u)).slice(0, 6) : [],
          id: ids.get(p.id) || crypto.randomUUID(),
          cfg: p.cfg && typeof p.cfg === "object" && !Array.isArray(p.cfg)
            ? {...p.cfg, after:ids.get(p.cfg.after)} : {},
          created_at: when(p.created_at) ? p.created_at : new Date(t0 + n).toISOString(),
        });
      });
      for (var j = 0; j < rows.length; j += 40) {
        var ch = rows.slice(j, j + 40),
          ins = await vault.from("entries").insert(ch);
        if (ins.error)
          throw new Error(
            "«" +
              title +
              "» se importó solo en parte. Revisa tu conexión e inténtalo de nuevo (se creará como un libro aparte).",
          );
        made.paginas += ch.length;
        say(
          "Importando «" +
            title +
            "»… " +
            Math.min(j + 40, rows.length) +
            " de " +
            rows.length +
            " páginas",
        );
      }
      // Si el libro estaba cerrado en la copia, se cierra al terminar de llenarlo.
      if (closed) {
        var rc = await vault
          .from("books")
          .update({
            closed: true,
            closed_at: when(b.closed_at) ? b.closed_at : new Date().toISOString(),
          })
          .eq("id", nb.id)
          .select("*")
          .single();
        if (!rc.error) setBk(rc.data);
      }
    }
    // Páginas de la copia que no pertenecían a ningún libro del archivo.
    Object.keys(byBook).forEach(function (k) {
      made.omitidas += byBook[k].length;
    });
    return made;
  }

  const buildPdf = crearPDF({hx,tc,tr,fmt});
  async function exportPdf(b, button) {
    if (!confirm("El PDF se guardará sin cifrar. ¿Descargar?")) return;
    var old = button ? button.textContent : "";
    if (button) {
      button.disabled = true;
      button.textContent = "preparando…";
    }
    try {
      await flushLive();
      var q = await pages(b.id);
      if (q.error) throw q.error;
      var url = URL.createObjectURL(
          new Blob([buildPdf(b, q.data, confirm("¿Incluir índice en el PDF?"))], {
            type: "application/pdf",
          }),
        ),
        a = el("a"),
        nm =
          (b.title || "libro")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "") || "libro";
      a.href = url;
      a.download = nm + ".pdf";
      document.body.appendChild(a);
      a.click();
      a.remove();
      snd("ok");
      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 5000);
    } catch (x) {
      alert("No se pudo crear el PDF.");
    }
    if (button) {
      button.disabled = false;
      button.textContent = old;
    }
  }

  function privacyLine() {
    const line = el("p", "privacyLine", tour
      ? "Solo en esta pestaña. Si conservas el libro, se cifrará de extremo a extremo."
      : "Tus escritos están cifrados de extremo a extremo.");
    line.prepend(landingIcon("lock"));
    return line;
  }

  function tourKey() {
    return "pd_onb:guiada4:" + S.user.id;
  }

  function openTour() {
    if (tour || !S.mine || S.bk) return;
    root.replaceChildren();
    tour = crearBorradorGuia();
    tour.library = S.B;
    tour.ambient = {scene, volume};
    S.B = [];
    vault = tour.vault;
    openBookEd(null, {tutorial:true});
  }

  function leaveTour(book) {
    const prev = tour;
    tour = null;
    vault = secureVault;
    S.B = prev.library;
    if (book) S.B.push(book);
    for (const ref of prev.blobs.keys()) {
      pictures.get(ref)?.then(url => URL.revokeObjectURL(url)).catch(() => {});
      pictures.delete(ref);
    }
    sd(tourKey(), 1);
    library();
    scene = prev.ambient.scene;
    volume = prev.ambient.volume;
  }

  async function finishTour() {
    if (!tour || tour.busy) return;
    if (!tour.tables.books.length) return leaveTour();
    if (!(await ready())) return;
    await savingLook;
    if (root.querySelector(".decision")) return;
    const box = sheet("tour decision", "Terminar guía");
    const count = tour.tables.entries.length;
    const status = el("p", "hint");
    const keep = btn("enter", "Conservar el libro", async () => {
      tour.busy = true;
      box.inert = true;
      status.textContent = "Cifrando y guardando…";
      try {
        const book = await tour.keep(secureVault);
        box.close();
        leaveTour(book);
      } catch {
        box.inert = false;
        tour.busy = false;
        status.textContent = "No se confirmó el guardado. Revisa la conexión y vuelve a pulsar Conservar. Mantén abierta esta pestaña.";
        if (!tour.attempted) {
          box.append(btn(null, "Rescatar texto en JSON", downloadTour));
        }
        tour.attempted = true;
        cancel.hidden = true;
        back.hidden = true;
      }
    });
    const cancel = btn(null, "Descartar cambios", () => {
      box.close();
      leaveTour();
    });
    const back = btn(null, "Seguir explorando", () => box.close());
    box.oncancel = e => { if (tour?.busy || tour?.attempted) e.preventDefault(); };
    box.onclick = null;
    box.append(
      el("h2", null, "¿Quieres conservar tus cambios?"),
      el("p","raw",tour.tables.books[0].title + " · " + count + (count === 1 ? " página" : " páginas")),
      el("p",null,"Se guardarán el libro, sus páginas y los adjuntos que añadiste. Los borradores de «No enviar» que no hayas pasado al libro se perderán. Tus otros libros permanecerán intactos."),
      status, keep, cancel, back
    );
    box.showModal();
  }

  const {coachAt, readerCoach} = crearGuia({
    root, S, el, btn, ready, openEd, readerTools, suggest, newPage,
    openIndex, openSearch, archive, scratch, collections, historyView,
    quiet, openLook, ambience, openShare, exportPdf, downloadTour, tourPreferences, finishTour,
    getTour: () => tour, getStage: () => stage, getIndex: () => i
  });

  function tourPreferences() {
    const m = panel("Preferencias");
    m.bx.append(el("p",null,"Después de la guía, abre Preferencias en la biblioteca para usar estas opciones con tu cuenta."),
      el("p",null,"Sonido · Bloquear diario · Limpiar adjuntos sin uso · Descargar todo · Importar copia · Salir"),m.close);
  }

  async function downloadTour() {
    if (!(await ready()) || !confirm("Se descargará una copia de texto sin cifrar de este libro, sin fotos ni audio. ¿Continuar?")) return;
    const libros = tour.tables.books.map(({bg,...book})=>book);
    const paginas = tour.tables.entries.map(row=>{
      const {voice,bg,...cfg} = row.cfg || {};
      return {...row,cfg,img:null,photos:[]};
    });
    dl("mi-libro-guia.json",{libros,paginas});
  }
  // FW: marco que contiene el libro abierto y lo escala para que quepa en pantalla.
  var FW = null;
  // Misma escala para autor y lector. Las barras del móvil cambian la altura
  // disponible, pero no deben alterar las proporciones de la página.
  function fitStage() {
    if (!FW) return;
    var one = MQ.matches,
      nw = (one ? 440 : 880) + 18,
      nh = 698,
      byWidth = one || matchMedia("(pointer: coarse)").matches,
      k = Math.min(1, (innerWidth - 24) / nw);
    if (!byWidth) k = Math.min(k, (innerHeight * 0.74) / nh);
    root.style.setProperty("--reader-top", Math.max(36, (innerHeight - nh * k - 158) / 2) + "px");
    FW.style.width = nw * k + "px";
    FW.style.height = nh * k + "px";
    FW.firstChild.style.cssText =
      "position:absolute;left:0;top:0;transform-origin:0 0;transform:scale(" +
      k +
      ");width:" +
      nw +
      "px";
  }
  addEventListener("resize", fitStage);
  // Ventana para compartir un libro: activa o desactiva el enlace público de solo lectura.
  async function openShare(b) {
    await savingLook;
    b =
      S.B.filter(function (x) {
        return x.id === b.id;
      })[0] || b;
    var m = modal(),
      u = tour ? "" : base() + "?b=" + b.id + await vault.link(b.id),
      lk = el("input"),
      fm = el("p", "fmsg"),
      on = el("input"),
      cp = btn(null, "Compartir enlace"),
      row = el("div", "row"),
      l = el("label", "chk");
    on.type = "checkbox";
    on.checked = !!b.shared;
    on.onchange = () => {
      cp.hidden = lk.hidden = true;
      fm.textContent = "Pulsa Guardar acceso para aplicar los cambios.";
    };
    lk.type = "text";
    lk.readOnly = true;
    lk.value = u;
    lk.hidden = cp.hidden = !b.shared;
    lk.onfocus = function () {
      lk.select();
    };
    l.append(
      on,
      document.createTextNode("Cualquier persona con el enlace puede leer este libro, sin cuenta"),
    );
    const from = input("date", b.share_from),
      to = input("date", b.share_to),
      until = input("datetime-local", b.expires_at ? localTime(new Date(b.expires_at)) : ""),
      allow = input("checkbox");
    allow.checked = b.allow_notes;
    let apply = btn("pri", "Guardar acceso", async () => {
      if (
        (on.checked || !b.shared) &&
        ((from.value && to.value && from.value > to.value) ||
          (until.value && new Date(until.value) <= new Date()))
      )
        return (fm.textContent = "Revisa las fechas.");
      apply.disabled = true;

      var r = await vault
        .from("books")
        .update({
          shared: on.checked,
          look: b.look || look(b),
          ...(on.checked || !b.shared
            ? {
                share_from: from.value || null,
                share_to: to.value || null,
                expires_at: until.value ? new Date(until.value).toISOString() : null,
                allow_notes: allow.checked,
              }
            : {}),
        })
        .eq("id", b.id)
        .select("*")
        .single();
      apply.disabled = false;
      if (r.error) {
        fm.textContent = "No se pudo guardar.";

        return;
      }
      b = r.data;
      if (!S.bk) b.count = S.B.find((x) => x.id === b.id)?.count;
      S.B = S.B.map((x) => (x.id === b.id ? b : x));
      if (S.bk?.id === b.id) S.bk = b;
      lk.hidden = cp.hidden = !b.shared;
      fm.textContent = b.shared
        ? "Compartido: solo pueden leerlo, nadie puede editarlo."
        : "Este libro volvió a ser privado.";
    });
    cp.onclick = async function () {
      try {
        if (navigator.share) await navigator.share({ title: b.title, url: u });
        else {
          await navigator.clipboard.writeText(u);
          fm.textContent = "Enlace copiado.";
          snd("ok");
        }
      } catch (x) {
        lk.select();
      }
    };
    if (tour) {
      m.bx.append(el("h2",null,"Compartir el libro"),
        el("p",null,"Puedes probar estos controles. La guía no genera enlaces ni permite publicar."),
        l, lab("Desde",from), lab("Hasta",to), lab("Caduca",until),
        lab("Permitir notas privadas",allow), btn(null,"Cerrar",()=>m.ov.remove()));
      return;
    }
    row.append(
      apply,
      btn(null, "Ver como invitado", () => {
        window.open(u.replace("#","&preview=1#"), "_blank", "noopener");
      }),
      cp,
      btn(null, "Cerrar", function () {
        m.ov.remove();
      }),
    );
    m.bx.append(
      el("h2", null, "Compartir «" + b.title + "»"),
      l,
      el("p", "cap", "Sin fechas se comparte todo el libro. Guarda antes de previsualizar."),
      lab("Desde", from),
      lab("Hasta", to),
      lab("Caduca", until),
      lab("Permitir notas privadas", allow),
      lk,
      fm,
      row,
    );
  }
  if (document.fonts && document.fonts.addEventListener)
    document.fonts.addEventListener("loadingdone", function () {
      measure();
    });
  addEventListener("load", function () {
    measure();
  });
  // Ejecuta fn (que redibuja páginas) y devuelve el cursor al mismo punto del texto donde estaba.
  function keepFocus(fn) {
    var a = document.activeElement,
      l = a && a.tagName === "TEXTAREA" ? a.getAttribute("aria-label") : null,
      q = l ? a.selectionStart : 0;
    fn();
    if (l) {
      var t = stage.querySelector('textarea[aria-label="' + l + '"]');
      if (t) {
        t.focus();
        t.setSelectionRange(q, q);
      }
    }
  }
  // Animación visual de la hoja que gira al pasar de página (dura menos de 1,3 s).
  function flipVis(o, n) {
    var lf = el("div", "leaf"),
      fr = el("div", "face"),
      bk = el("div", "face back");
    lf.style.pointerEvents = "none";
    if (single) {
      lf.classList.add("one");
      bk.appendChild(page(-1, "r"));
      fr.appendChild(page(o, "r"));
    } else {
      lf.classList.add("fw");
      fr.appendChild(page(o + 1, "r"));
      bk.appendChild(page(o + 2, "l"));
    }
    lf.append(fr, bk);
    lf.style.transform = "rotateY(0deg)";
    spread.appendChild(lf);
    var d = false;
    function fin() {
      if (d) return;
      d = true;
      lf.remove();
    }
    lf.addEventListener("transitionend", fin);
    setTimeout(fin, 1300);
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        lf.style.transform = "rotateY(-180deg)";
      });
    });
  }
  // Mide, con una página invisible, el ancho útil de texto y cuántos renglones (de 32 px) caben en una hoja.
  function geo() {
    var w = el("div"),
      pg = el("div", "page"),
      pb = el("div", "pb p-plain");
    w.style.cssText = "position:absolute;visibility:hidden;width:var(--pw);height:var(--ph)";
    pg.appendChild(pb);
    w.appendChild(pg);
    root.appendChild(w);
    var c = getComputedStyle(pb),
      o = {
        pw: w.offsetWidth,
        w: pb.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight),
        n: Math.floor(
          (pb.clientHeight - parseFloat(c.paddingTop) - parseFloat(c.paddingBottom)) / 32,
        ),
      };
    w.remove();
    return o;
  }
  // Factor de reducción para que un título largo quepa en la portada (entre 0,55 y 1).
  function tfit(t) {
    return Math.max(0.55, Math.min(1, 1 - ((t || "").length - 14) * 0.02));
  }
  // Muestra en la barra el estado de guardado («Guardando…», «Guardado», errores).
  function stt(t) {
    var n = document.getElementById("svs");
    if (n) n.textContent = tour && t === "Guardado" ? "En la guía · sin publicar" : t;
    queueStatus();
  }
  // Programa el guardado de una página 0,9 s después de la última pulsación
  // y, por seguridad, guarda una copia del texto en el dispositivo.
  // Las hojas sin id se distinguen incluso si se pegan varias estando sin conexión.
  function localId() {
    return crypto.randomUUID?.() || Date.now() + "-" + Math.random().toString(36).slice(2);
  }
  function pendingKey() {
    return "pd_queue:" + S.user.id + ":" + S.bk.id;
  }
  function checkpoint(e) {
    let draft = {
      ts: Date.now(),
      book: S.bk.id,
      base: e.updated_at,
      insertId: e.id || (e._insertId ||= crypto.randomUUID()),
      pageConfig: e.cfg,
      t: e.t,
      d: e.d,
      revision: localId(),
    };
    e._revision = draft.revision;
    if (e.id) sd("pd:" + e.id, draft);
    else {
      e._local ||= localId();
      let list = ld(pendingKey()) || {};
      list[e._local] = draft;
      sd(pendingKey(), list);
    }
  }
  function restorePending() {
    let list = ld(pendingKey()) || {},
      legacy = ld("pdn:" + S.bk.id);
    if (legacy) {
      list[localId()] = legacy;
      sd(pendingKey(), list);
      sd("pdn:" + S.bk.id, null);
    }
    for (let [id, draft] of Object.entries(list)) {
      let e = {
        _local: id,
        _insertId: draft.insertId,
        _d: true,
        t: draft.t || "",
        d: draft.d || today(),
        photos: [],
        cfg: draft.pageConfig || { nodate: true },
      };
      const saved = draft.insertId && S.E.find(row => row.id === draft.insertId);
      if (saved) {
        if (saved.t !== draft.t) {
          saved._conflict = true;
          sd("pd:" + saved.id, {...draft, base:saved.updated_at});
        }
        delete list[id];
        sd(pendingKey(), Object.keys(list).length ? list : null);
        continue;
      }
      S.E.push(e);
      queue(e);
    }
    S.E = Paginacion.order(S.E);
  }
  function queue(e) {
    e._d = true;
    clearTimeout(e._tm);
    e._tm = setTimeout(function () {
      e._tm = null;
      push(e);
    }, 900);
    stt("Sin guardar…");
    checkpoint(e);
  }
  // Guarda la página e en Supabase (actualiza si ya existe, la crea si es nueva).
  //  - Si otra pestaña o dispositivo la cambió antes, avisa del conflicto y no la pisa.
  //  - Si falla (sin conexión), reintenta a los 8 s; el texto sigue a salvo en el dispositivo.
  async function push(e) {
    if (e._conflict || !S.mine || !S.E.includes(e)) return;
    if (e._s) {
      e._again = true;
      return;
    }
    if (!e.id && !e._local) checkpoint(e);
    let localKey = pendingKey();
    e._s = true;
    e._d = false;
    stt("Guardando…");
    var row = { d: e.d, t: e.t || "", updated_at: new Date().toISOString() },
      r;
    try {
      if (e.id) {
        r = await vault
          .from("entries")
          .update(row)
          .eq("book_id", S.bk.id)
          .eq("id", e.id)
          .eq("updated_at", e.updated_at)
          .select("id,updated_at");
        if (r.error) throw r.error;
        if (!r.data.length) {
          e._s = false;
          e._conflict = true;
          e._d = false;
          checkpoint(e);
          if (S.E.includes(e) && stage) slots();
          stt("Conflicto. Revisa el historial local para elegir una versión.");
          return;
        }
        e.updated_at = r.data[0].updated_at;
      } else {
        r = await vault
          .from("entries")
          .insert(
            Object.assign(
              {
                user_id: S.user.id,
                book_id: S.bk.id,
                id: e._insertId ||= crypto.randomUUID(),
                ti: e.ti || null,
                st: e.st || null,
                photos: e.photos || [],
                cfg: e.cfg || {},
              },
              row,
            ),
          )
          .select("id,updated_at")
          .single();
        if (r.error) {
          // Si se perdió solo la respuesta, no crear una segunda copia.
          const found = await vault.from("entries").select("id,t,updated_at")
            .eq("book_id", S.bk.id).eq("id", e._insertId).single();
          if (!found.data || found.data.t !== row.t) throw r.error;
          r = found;
        }
        e.id = r.data.id;
        e.updated_at = r.data.updated_at;
        let list = ld(localKey) || {};
        delete list[e._local];
        sd(localKey, Object.keys(list).length ? list : null);
      }
      e._s = false;
      if (e._d || e._again) {
        checkpoint(e);
        e._again = false;
        push(e);
        return;
      }
      if (ld("pd:" + e.id)?.revision === e._revision) sd("pd:" + e.id, null);
      if (e._resolved) {
        snd("resolved");
        delete e._resolved;
      }
      stt("Guardado");
    } catch (x) {
      e._s = false;
      e._d = true;
      stt("Error al guardar. Tu texto está a salvo en este dispositivo.");
      setTimeout(function () {
        if (e._d) push(e);
      }, 8000);
    }
  }
  // Espera a que termine de guardarse todo lo pendiente (se usa antes de salir o cambiar de pantalla).
  async function flushLive() {
    for (var j = 0; j < S.E.length; j++) {
      var e = S.E[j];
      while (e._s) await sleep(60);
      if (e._tm) {
        clearTimeout(e._tm);
        e._tm = null;
      }
      if (e._d) await push(e);
    }
  }
  // Si hay cambios sin guardar, el navegador pide confirmación antes de cerrar la pestaña.
  addEventListener("beforeunload", function (ev) {
    if (
      tour || pendingWrites.size || S.E.some(function (e) {
        return e._d || e._s;
      })
    ) {
      ev.preventDefault();
      ev.returnValue = "";
    }
  });
  // Al volver la conexión, reintenta guardar las páginas pendientes.
  addEventListener("online", function () {
    S.E.forEach(function (e) {
      if (e._d && !e._s) push(e);
    });
  });
  // Alto libre (múltiplo de 32 px) que le queda a la zona de escritura dentro de la hoja.
  function roomOf(ta, e) {
    var pb = ta.parentNode,
      c = getComputedStyle(pb),
      ph = 0;
    return (
      Math.floor((pb.clientHeight - parseFloat(c.paddingBottom) - ph - ta.offsetTop) / 32) * 32
    );
  }
  // Ajusta la altura del cuadro de texto a su contenido, en renglones de 32 px. Devuelve la altura del contenido.
  function grow(ta, e) {
    ta.style.minHeight = "0";
    ta.style.height = "0";
    var h = ta.scrollHeight;
    ta.style.height = Math.max(32, Math.ceil(h / 32) * 32) + "px";
    ta.style.minHeight = Math.max(0, roomOf(ta, e)) + "px";
    return h;
  }
  // Crea el cuadro de escritura de la página k. Recupera un borrador guardado en el
  // dispositivo si es más reciente que el del servidor, y detecta si el texto ya desborda.
  function liveTa(k, e) {
    var ta = el("textarea", "tx live"),
      dr = e?.id ? ld("pd:" + e.id) : null;
    ta.value = e ? e.t || "" : "";
    // (sin texto guía «Escribe aquí…»: la página en blanco se queda vacía)
    ta.setAttribute("aria-label", "Página " + (k + 1));
    if (dr && e && (e._conflict || dr.photos || (dr.base && dr.base !== e.updated_at))) {
      ta.readOnly = true;
      ta.placeholder = "Revisa los cambios pendientes.";
      ta.onclick = historyView;
    } else if (
      dr &&
      (!e || (dr.ts > Date.parse(e.updated_at) && dr.t !== ta.value && !e._d && !e._s))
    ) {
      if (e) {
        remember(e, dr);
        e._resolved = true;
      }
      ta.value = dr.t || "";
      setTimeout(function () {
        if (ta.isConnected) ta.dispatchEvent(new Event("input"));
      }, 60);
    }
    ta._v = ta.value;
    setTimeout(function () {
      if (!ta.isConnected) return;
      // Abrir un libro nunca debe reescribir el contenido por diferencias de fuente.
      grow(ta, S.E[k]);
    }, 0);
    // Al escribir o pegar: ignora eventos de cuadros que ya no están en pantalla
    // (el navegador puede dispararlos tras redibujar la página) y reparte el texto.
    ta.oncompositionend = () => { if (ta.isConnected) ta.oninput(); };
    ta.oninput = function (event) {
      if (event?.isComposing) return;
      if (!ta.isConnected || ta.readOnly) return;
      if (S.E[k]?._conflict) {
        ta.value = S.E[k].t;
        historyView();
        return;
      }
      if (ta.value) root.querySelector(".suggest")?.replaceChildren();
      if (!S.E[k])
        S.E[k] = {
          id: null,
          d: today(),
          ti: "",
          st: "",
          t: "",
          img: null,
          photos: [],
          cfg: { nodate: true },
        };
      fitLive(k, ta);
    };
    return ta;
  }
  // Nunca mezclar el sobrante con el texto de otra hoja.
  function fitLive(k, ta) {
    if (!ta.isConnected) return;
    const e = S.E[k], pos = ta.selectionStart, text = ta.value;
    const room = roomOf(ta, e);
    e.t = text;
    if (grow(ta, e) <= room + 1 || room < 0) {
      ta._v = text;
      queue(e);
      return;
    }
    const lines = geo().n;
    ta.style.minHeight = "0";
    ta.style.height = "0";
    function fits(value, height) {
      ta.value = value;
      return ta.scrollHeight <= height + 1;
    }
    let chunks;
    try {
      chunks = Paginacion.split(text, s => fits(s, room), s => fits(s, lines * 32));
    } catch {
      ta.value = text;
      grow(ta, e);
      queue(e);
      stt("Amplía el espacio en la hoja para repartir el texto.");
      return;
    }
    e.t = ta.value = chunks[0];
    const rows = [e];
    let target = k, offset = pos, moved = false;
    for (let j = 1; j < chunks.length; j++) {
      const prior = rows[j - 1];
      const after = prior.id || (prior._insertId ||= crypto.randomUUID());
      rows.push({
        id: null, _insertId: crypto.randomUUID(), d: e.d,
        ti: "", st: "", t: chunks[j], img: null, photos: [],
        cfg: {nodate: true, after}
      });
      if (!moved && offset > prior.t.length) {
        target++;
        offset -= prior.t.length;
      } else moved = true;
    }
    S.E.splice(k + 1, 0, ...rows.slice(1));
    for (const row of rows) queue(row);
    const previous = i;
    i = align(target);
    slots();
    depth(stage, S.E.length);
    const active = stage.querySelector('textarea[aria-label="Página ' + (target + 1) + '"]');
    if (active) {
      active.focus();
      active.setSelectionRange(offset, offset);
    }
    if (i !== previous) {
      snd("page");
      flipVis(previous, i);
    }
    stt("Texto repartido en " + rows.length + " páginas · Guardando…");
  }
  // Añade una página en blanco al final y pone el cursor en ella.
  async function newPage() {
    if ((S.bk.done_days || []).includes(today()) && !(await finishDay(today()))) return;
    snd("new");
    var k = S.E.length;
    i = single ? k : align(k);
    if (!stage.classList.contains("open")) {
      stage.classList.add("open");
      bar.hidden = false;
      hint.hidden = true;
    }
    slots();
    var t = stage.querySelector('textarea[aria-label="Página ' + (k + 1) + '"]');
    if (t) t.focus();
  }
  async function upl(file) {
    return vault.upload(await shrink(file));
  }
  // Limita el valor v al rango entre a y b.
  function cl(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }
  // Dibuja una fotografía pegada en la página (posición, tamaño y giro en %, grados).
  function phEl(q) {
    let im = el("div", "ph"),
      frame = el("div", "crop"),
      pic = el("img");
    im.dataset.frame = +q.frame || 0;
    pic.alt = "";
    pic.draggable = false;
    if (ok(q.u)) displayPhoto(pic,q.u);
    pic.style.transform = "scale(" + cl(+q.zoom || 1, 1, 4) + ")";
    pic.style.transformOrigin = cl(q.cx ?? 50, 0, 100) + "% " + cl(q.cy ?? 50, 0, 100) + "%";
    frame.append(pic);
    im.append(frame);
    if (q.caption) im.append(el("span", "raw", q.caption));

    im.style.left = (+q.x || 0) + "%";
    im.style.top = (q.m ? +q.y || 0 : (384 + (+q.y || 0) * 2.56) / 6.8) + "%";
    im.style.width = (+q.w || 40) + "%";
    im.style.transform = "rotate(" + (+q.r || 0) + "deg)";
    return im;
  }
  // Dibuja la imagen de fondo de una página con su posición, opacidad y velo.
  function bgEl(c) {
    if (!c || !ok(c.u)) return null;
    var d = el("div", "bgl"),
      i1 = el("div", "bgi"),
      v = el("div", "bgv");
    displayPhoto(i1,c.u,true);
    i1.style.backgroundPosition = (+c.x || 0) + "% " + (+c.y || 0) + "%";
    i1.style.opacity = +c.o || 0.6;
    v.style.opacity = +c.v || 0;
    d.append(i1, v);
    return d;
  }
  /* ---------- lector ---------- */
  // Construye la página k del libro (lado izquierdo «l» o derecho «r»): fecha, título,
  // texto, fotos, número y, si es tuya y el libro está abierto, el cuadro para escribir.
  function page(k, side, ov) {
    var e = ov || S.E[k],
      ed0 =
        S.mine &&
        !S.bk.closed &&
        !ov &&
        k >= 0 &&
        (!!e || (k === S.E.length && !(S.bk.done_days || []).includes(today()))),
      pp = (e && e.cfg && e.cfg.paper) || S.bk.paper,
      p = el("div", "page " + side + " k-" + pp),
      b = el("div", "pb p-" + pp),
      bg = bgEl(e && e.cfg && e.cfg.bg !== undefined ? e.cfg.bg : S.bk.bg);
    if (bg) p.appendChild(bg);
    p.appendChild(b);
    // Contenido de la página: fecha, título, subtítulo y texto (si no se está escribiendo en ella).
    if (e) {
      if (!(e.cfg && e.cfg.nodate)) b.appendChild(el("div", "tx dt", fmt(e.d)));
      if (e.ti) b.appendChild(el("div", "tx tt", e.ti));
      if (e.st) b.appendChild(el("div", "tx dt", e.st));
      if (!ed0 && e.t) b.appendChild(el("div", "tx", e.t));
      var ph =
        e.photos && e.photos.length
          ? e.photos
          : ok(e.img)
            ? [{ u: e.img, x: 5, y: 10, w: 40, r: -1.4 }]
            : [];
      // Fotografías: las «b» van detrás del texto y las «f» por delante.
      ["b", "f"].forEach(function (L2) {
        var g = ph.filter(function (q) {
          return (q.l === "f" ? "f" : "b") === L2;
        });
        if (!g.length) return;
        var f = el("div", "fig");
        g.forEach(function (q) {
          f.appendChild(phEl(q));
        });
        if (L2 === "b") p.insertBefore(f, b);
        else p.appendChild(f);
      });
      p.appendChild(el("div", "no", String(k + 1)));
      // Si el día está finalizado y esta es su última página, muestra «fin del día».
      var nx = S.E[k + 1];
      if ((S.bk.done_days || []).indexOf(e.d) > -1 && (!nx || nx.d !== e.d)) {
        let end = el("div", "fin", "fin del día");
        if (S.bk.endings?.[e.d]) end.append(el("span", "raw", " · " + S.bk.endings[e.d]));
        p.append(end);
      }
      if (!ov && e.cfg?.voice) {
        let v = e.cfg.voice;
        p.append(player(v));
        if (v.note)
          p.append(
            btn("voiceNote", "…", () => {
              let m = panel("Ver contexto");
              m.bx.append(el("p", "raw", v.note), m.close);
            }),
          );
      }
      if (e.cfg?.pin) p.append(el("span", "ribbon"));
      if (!ov && S.mine && !S.bk.closed)
        p.appendChild(
          btn("ed", "editar", async function (ev) {
            ev.stopPropagation();
            if (!(await ready())) return;
            if (ld("pd:" + S.E[k]?.id)) return historyView();
            openEd(k);
          }),
        );
    }
    // Si la página es editable, se añade el cuadro donde escribir.
    if (ed0) b.appendChild(liveTa(k, e));
    if (ed0 && !e)
      p.appendChild(
        btn("ed", "editar", async function (ev) {
          ev.stopPropagation();
          var ne =
            S.E[k] ||
            (S.E[k] = {
              id: null,
              d: today(),
              ti: "",
              st: "",
              t: (b.querySelector("textarea") || {}).value || "",
              img: null,
              photos: [],
              cfg: { nodate: true },
            });
          await push(ne);
          if (!(await ready())) return;
          openEd(k);
        }),
      );
    return p;
  }
  // Dibuja la pantalla del lector: portada, libro (una o dos páginas), barra de navegación
  // y barra inferior (biblioteca, índice, buscar, compartir, nueva página, ajustes).
  // También conecta el clic en los bordes y el deslizamiento con el dedo para pasar de página.
  function mount() {
    root.replaceChildren();
    var cv = hx(S.bk.cover, "#0b0b0b");
    stage = el("div", "stage" + (single ? " one" : ""));
    cover = btn("cover", null, function () {
      snd(S.bk.closed ? "sealed" : "open");
      stage.classList.add("open");
      bar.hidden = false;
      hint.hidden = true;
    });
    var book = el("div", "book");
    spread = el("div", "spread");
    L = el("div", "slot");
    R = el("div", "slot");
    cover.setAttribute("aria-label", "Abrir «" + S.bk.title + "»");
    cover.style.color = tc(cv);
    var ct = el("span", "ct", S.bk.title);
    ct.style.zoom = tfit(S.bk.title);
    cover.append(ct, el("span", "ca", S.bk.author), el("span", "cy", String(S.bk.year)));
    spread.append(L, R);
    book.appendChild(spread);
    stage.append(book, cover);
    hint = el("p", "hint bar");
    coverEnd = btn("acc", "Ir al final", jumpToEnd);
    hint.append(
      el("span", null, S.bk.closed ? "Libro cerrado · solo lectura. Toca para abrir." : "Toca para abrir"),
      coverEnd,
    );
    bar = el("div", "bar");
    bar.style.columnGap = "clamp(0.45rem, 2.8vw, 1.4rem)";
    bar.hidden = true;
    prev = btn(null, "‹ anterior", function () {
      go(-1);
    });
    cnt = el("span");
    cnt.setAttribute("aria-live", "polite");
    next = btn(null, "siguiente ›", function () {
      go(1);
    });
    readerEnd = btn("acc", "Ir al final", jumpToEnd);
    bar.append(prev, cnt, next, readerEnd);
    var b2 = el("div", "bar"),
      ed = S.mine && !S.bk.closed;
    if (S.mine || S.B.length > 1)
      b2.appendChild(
        btn(null, "‹ biblioteca", async function () {
          if (!(await ready())) return;
          snd("close");
          library();
        }),
      );
    else {
      var a = el("a", "acc", S.user && !S.preview ? "ir a mi diario" : "crear mi propio diario");
      a.href = base();
      b2.appendChild(a);
    }
    // Barra sencilla: biblioteca, página nueva y «más ⋯»; lo demás va dentro del menú.
    const mbtn = btn(null, "más ⋯", () => {
      snd("tap");
      readerTools(ed);
    });
    mbtn.setAttribute("aria-haspopup", "dialog");
    if (ed) b2.append(btn("acc", "+ nueva página", newPage));
    b2.append(mbtn);
    if (S.bk.closed) b2.append(el("span", null, "libro cerrado"));
    if (ed) {
      var sv = el("span", "sv");
      sv.id = "svs";
      sv.setAttribute("aria-live", "polite");
      b2.appendChild(sv);
    }
    FW = el("div");
    FW.style.position = "relative";
    var inn = el("div");
    inn.appendChild(stage);
    FW.appendChild(inn);
    root.append(FW, hint, bar, b2);
    root.style.removeProperty("--reader-factor");
    root.style.removeProperty("--reader-line");
    if (S.mine) root.append(privacyLine());
    if (ed) {
      let pending = btn("pending whisper", "", async () => {
        await flushLive();
        historyView();
      });
      pending.hidden = true;
      root.append(pending, el("div", "suggest whisper"));
      queueStatus();
    }
    if (tour) readerCoach();
    if (!S.mine) watchBook();
    depth(stage, S.E.length);
    fitStage();
    checkBookText(FW);
    // Clic en el lado izquierdo = página anterior; en el derecho = siguiente.
    spread.onclick = function (ev) {
      if (ev.target.closest("button,textarea")) return;
      var r = spread.getBoundingClientRect(),
        x = (ev.clientX - r.left) / r.width;
      go(single ? (x < 0.3 ? -1 : 1) : x < 0.5 ? -1 : 1);
    };
    // Deslizar el dedo más de 50 px cambia de página (se ignora si el dedo empieza sobre el texto).
    var tx0 = null;
    spread.addEventListener(
      "touchstart",
      function (ev) {
        tx0 = ev.touches.length !== 1 || ev.target.closest("textarea,button") ? null : ev.touches[0];
      },
      { passive: true },
    );
    spread.addEventListener("touchend", function (ev) {
      if (tx0 == null) return;
      var dx = ev.changedTouches[0].clientX - tx0.clientX,
        dy = ev.changedTouches[0].clientY - tx0.clientY;
      tx0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
        ev.preventDefault();
        go(dx < 0 ? 1 : -1);
      }
    });
  }
  // Vuelve a dibujar el lector manteniendo la página actual (tras cambiar ajustes del libro).
  function remount() {
    var k = i;
    mount();
    theme(S.bk);
    i = Math.min(align(k), last());
    slots();
    stage.classList.add("open");
    bar.hidden = false;
    hint.hidden = true;
  }
  // En pantallas bajas, al pasar de hoja vuelve a mostrar el primer renglón.
  function showPageTop() {
    if (FW && FW.getBoundingClientRect().top < 0)
      FW.scrollIntoView({ block: "start" });
  }
  // Usar solo las páginas disponibles para este lector y el formato actual.
  function jumpToEnd() {
    if (busy || !S.E.length) return;
    const opened = stage.classList.contains("open");
    if (opened && i === last()) return;
    snd(opened ? "page" : S.bk.closed ? "sealed" : "open");
    jump(last());
  }
  // Salta a la página k, abriendo el libro si aún estaba con la portada cerrada.
  function jump(k) {
    if (!stage.classList.contains("open")) {
      stage.classList.add("open");
      bar.hidden = false;
      hint.hidden = true;
    }
    i = align(k);
    slots();
    showPageTop();
  }
  // Finaliza o reabre un día: tras finalizarlo, la siguiente página nueva será de otra fecha.
  async function finishDay(d) {
    d = d || pageDay();
    var dn = (S.bk.done_days || []).slice();
    if (dn.indexOf(d) > -1) {
      if (!confirm("El " + fmt(d).toLowerCase() + " ya está finalizado. ¿Quieres reabrirlo?"))
        return false;
      dn = dn.filter(function (x) {
        return x !== d;
      });
    } else if (
      !confirm(
        "¿Finalizar " +
          fmt(d).toLowerCase() +
          "? La siguiente página que crees será de otra fecha. Podrás seguir consultando y editando este día.",
      )
    )
      return false;
    let endings = { ...S.bk.endings };
    if (!(S.bk.done_days || []).includes(d)) {
      let word = window.prompt(tr("Una palabra, ánimo o frase breve (opcional)"), "");
      if (word === null) return false;
      dn.push(d);
      if (word.trim()) endings[d] = word.trim().slice(0, 45);
    } else delete endings[d];
    var r = await vault
      .from("books")
      .update({ done_days: dn, endings })
      .eq("id", S.bk.id)
      .select("*")
      .single();
    if (r.error) {
      alert("No se pudo guardar.");
      return false;
    }
    setBk(r.data);
    slots();
    return true;
  }

  /* ---------- índice y búsqueda ---------- */
  // Ventana con el índice: lista las páginas que tienen título o subtítulo.
  function openIndex() {
    var m = modal(),
      ix = el("div", "idx"),
      n = 0;
    S.E.forEach(function (e, k) {
      if (!e.ti && !e.st && !e.cfg?.pin) return;
      n++;
      var b = btn(null, null, function () {
          m.ov.remove();
          jump(k);
        }),
        l = el("span", "ixl");
      if (e.ti || e.cfg?.pin)
        l.appendChild(
          el("span", "it", (e.cfg?.pin ? "◆ " : "") + (e.ti || e.t?.slice(0, 30) || e.d)),
        );
      if (e.st) l.appendChild(el("span", "is", e.st));
      b.append(l, el("span", "a", e.cfg && e.cfg.nodate ? "" : fmt(e.d)));
      if (e.cfg?.pin) ix.prepend(b);
      else ix.appendChild(b);
    });
    m.bx.append(
      el("h2", null, "Índice"),
      n ? ix : el("p", "fmsg", "Aún no hay títulos. Añádelos desde «editar» en cada página."),
      btn(null, "Cerrar", function () {
        m.ov.remove();
      }),
    );
  }
  // Ventana de búsqueda en el libro actual (texto, títulos y subtítulos), con espera de 0,3 s al escribir.
  function openSearch() {
    var m = modal(),
      q = el("input"),
      res = el("div", "idx"),
      fm = el("p", "fmsg"),
      tm,
      seq = 0;
    q.type = "search";
    q.placeholder = "Palabra, frase o título…";
    q.setAttribute("aria-label", "Buscar en este libro");
    q.oninput = function () {
      clearTimeout(tm);
      tm = setTimeout(run, 300);
    };
    // También busca frases partidas entre hojas consecutivas del mismo texto.
    async function run() {
      var s = q.value
          .trim()
          .replace(/[%,()*\\_"]/g, " ")
          .trim(),
        my = ++seq;
      res.replaceChildren();
      if (s.length < 2) {
        fm.textContent = "";
        return;
      }
      fm.textContent = "Buscando…";
      const needle = s.toLowerCase();
      const hits = [];
      for (let k = 0; k < S.E.length && hits.length < 50; k++) {
        const page = S.E[k];
        let text = page.t || "";
        let j = k;
        const limit = text.length + needle.length - 1;
        while (text.length < limit && S.E[j+1]?.cfg?.after &&
          S.E[j+1].cfg.after === (S.E[j].id || S.E[j]._insertId) && S.E[j+1].d === page.d) {
          text += (S.E[++j].t || "").slice(0,limit-text.length);
        }
        const index = text.toLowerCase().indexOf(needle);
        if ((index >= 0 && index < (page.t || "").length) ||
            [page.ti,page.st].join(" ").toLowerCase().includes(needle)) {
          hits.push({...page,t:text,pageIndex:k});
        }
      }
      const r = {data:hits};
      if (my !== seq) return;
      if (r.error) {
        fm.textContent = "No se pudo buscar.";
        return;
      }
      fm.textContent = r.data.length
        ? r.data.length + (r.data.length === 1 ? " resultado" : " resultados")
        : "Sin resultados.";
      r.data.forEach(function (e) {
        var k = e.pageIndex,
          x = (e.t || "").toLowerCase().indexOf(s.toLowerCase()),
          sn =
            x < 0
              ? e.ti || e.st || ""
              : (x > 25 ? "…" : "") +
                e.t.slice(Math.max(0, x - 25), x + 55).replace(/\s+/g, " ") +
                "…",
          b = btn(null, null, function () {
            m.ov.remove();
            if (k > -1) jump(k);
          }),
          l = el("span", "ixl");
        l.append(el("span", "a", fmt(e.d)), el("span", null, sn));
        b.append(l, el("span", "a", "p. " + (k + 1)));
        res.appendChild(b);
      });
    }
    m.bx.append(
      el("h2", null, "Buscar"),
      q,
      fm,
      res,
      btn(null, "Cerrar", function () {
        m.ov.remove();
      }),
    );
    q.focus();
  }

  /* ---------- ventanas ---------- */
  // Crea una ventana emergente (fondo + caja) que se cierra con Escape. Devuelve ov (fondo) y bx (caja).
  function modal() {
    var ov = el("div", "ov"),
      bx = el("div", "box");
    bx.setAttribute("role", "dialog");
    bx.setAttribute("aria-modal", "true");
    ov.appendChild(bx);
    root.appendChild(ov);
    ov.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && !ov.nox) ov.remove();
    });
    return { ov: ov, bx: bx };
  }
  // Fila de botones de selección única: marca el valor elegido y lo guarda en p[key].
  function pick(p, key, vals, mk) {
    var row = el("div", "row"),
      bs = [];
    vals.forEach(function (v) {
      var b = mk(v);
      b.type = "button";
      b.setAttribute("aria-pressed", p[key] === v);
      b.onclick = function () {
        p[key] = v;
        bs.forEach(function (x) {
          x.setAttribute("aria-pressed", x === b);
        });
      };
      bs.push(b);
      row.appendChild(b);
    });
    return { row: row, bs: bs };
  }
  // Ventana para crear un libro (b = null) o cambiar sus ajustes: título, autor, año,
  // portada, papel, letra y tinta. También permite eliminar el libro (con doble confirmación).
  function openBookEd(b, guided) {
    var neu = !b,
      p = Object.assign(
        {
          title: "",
          author: "",
          year: YEAR,
          cover: "#0b0b0b",
          paper: "lined",
          font: "Caveat",
          ink: "#243044",
        },
        b || {},
      ),
      m = modal(),
      fm = el("p", "fmsg"),
      tt = el("input"),
      au = el("input"),
      yr = el("input"),
      fs = el("select"),
      cc = el("input"),
      ci = el("input");
    tt.type = au.type = "text";
    tt.maxLength = au.maxLength = 40;
    tt.value = p.title;
    au.value = p.author || "";
    au.placeholder = "Cualquier nombre o seudónimo";
    yr.type = "number";
    yr.min = 1900;
    yr.max = 2200;
    yr.value = p.year;
    Object.keys(FONTS).forEach(function (f) {
      var o = el("option", null, FNAMES[f]);
      o.value = f;
      if (p.font === f) o.selected = true;
      fs.appendChild(o);
    });
    fs.onchange = function () {
      p.font = fs.value;
    };
    // Fábrica de botones redondos de color para elegir portada o tinta.
    function sw(l) {
      return function (v) {
        var x = el("button", "sw");
        x.style.background = v;
        x.setAttribute("aria-label", l + " " + v);
        return x;
      };
    }
    var cv = pick(p, "cover", COV, sw("Portada")),
      ik = pick(p, "ink", INK2, sw("Tinta")),
      pp = pick(p, "paper", Object.keys(PAPERS), function (v) {
        return el("button", "seg", PAPERS[v]);
      });
    cc.type = ci.type = "color";
    cc.value = hx(p.cover, "#0b0b0b");
    ci.value = hx(p.ink, "#243044");
    cc.setAttribute("aria-label", "Otro color de portada");
    ci.setAttribute("aria-label", "Otro color de tinta");
    // Los selectores de color libres desmarcan los colores predefinidos.
    cc.oninput = function () {
      p.cover = cc.value;
      cv.bs.forEach(function (x) {
        x.setAttribute("aria-pressed", false);
      });
    };
    ci.oninput = function () {
      p.ink = ci.value;
      ik.bs.forEach(function (x) {
        x.setAttribute("aria-pressed", false);
      });
    };
    cv.row.appendChild(cc);
    ik.row.appendChild(ci);
    var sv = btn("pri", "Guardar"),
      cx = btn(null, "Cancelar", function () {
        m.ov.remove();
      }),
      dx = btn(null, "Eliminar libro"),
      row = el("div", "row");
    dx.hidden = neu || !!tour;
    // Guardar: valida el año y crea o actualiza el libro en Supabase.
    sv.onclick = async function () {
      var y = parseInt(yr.value, 10);
      if (!(y >= 1900 && y <= 2200)) {
        fm.textContent = "Elige un año entre 1900 y 2200 (puede ser futuro).";
        return;
      }
      sv.disabled = true;
      fm.textContent = "Guardando…";
      var f = {
          title: tt.value.trim() || "Sin título",
          author: au.value.trim(),
          year: y,
          cover: hx(p.cover, "#0b0b0b"),
          paper: p.paper,
          font: p.font,
          ink: hx(p.ink, "#243044"),
        },
        r = neu
          ? await vault
              .from("books")
              .insert(Object.assign({ user_id: S.user.id, look: look() }, f))
              .select("*")
              .single()
          : await vault.from("books").update(f).eq("id", b.id).select("*").single();
      if (r.error) {
        fm.textContent = "No se pudo guardar.";
        sv.disabled = false;
        return;
      }
      m.ov.remove();
      if (neu) {
        snd("new");
        S.B.push(r.data);
        if (guided) await writeToday(guided.question, r.data);
        else library();
      } else {
        setBk(r.data);
        if (stage) remount();
        else library();
      }
    };
    // Eliminar libro: pide dos confirmaciones y borra el libro con todas sus páginas.
    dx.onclick = async function () {
      if (
        !confirm("¿Eliminar «" + b.title + "» con todas sus páginas? No se puede deshacer.") ||
        !confirm("Última confirmación: se borrará todo el contenido de este libro.")
      )
        return;
      var r = await vault.from("books").delete().eq("id", b.id);
      if (r.error) {
        fm.textContent = "No se pudo eliminar.";
        return;
      }
      snd("crumple");
      S.B = S.B.filter(function (x) {
        return x.id !== b.id;
      });
      m.ov.remove();
      library();
    };
    row.append(sv, cx, dx);
    m.bx.append(
      el("h2", null, neu ? "Nuevo libro" : "Ajustes del libro"),
      lab("Título", tt),
      lab("Autor", au),
      lab("Año (pasado, actual o futuro)", yr),
      lab("Color de portada", cv.row),
      lab("Papel", pp.row),
      lab("Letra", fs),
      lab("Color de tinta", ik.row),
      fm,
      row,
    );
    if (tour && guided) {
      sv.textContent = "Abrir mi libro";
      cx.textContent = "Omitir guía";
      cx.onclick = () => {
        if (sv.disabled) return;
        if (tt.value.trim() || au.value.trim()) {
          if (!confirm("¿Descartar la portada y omitir la guía?")) return;
        }
        m.ov.remove();
        leaveTour();
      };
      m.ov.nox = true;
      m.ov.addEventListener("keydown", event => {
        if (event.key === "Escape" && !sv.disabled) cx.click();
      });
      coachAt(m.bx, [
        [tt,"Bienvenido a tu diario","Vas a crear un libro en tu diario. Al final elegirás si lo conservas. Si recargas antes, perderás este borrador. Tus otros libros no se modificarán. Empieza por el título."],
        [au,"Firma","Pon tu nombre o un seudónimo y elige el año del libro."],
        [cv.row,"Portada","Escoge una muestra o toca el selector para crear tu propio color."],
        [pp.row,"Papel","Elige la textura de las hojas. Más tarde podrás cambiar una sola página."],
        [fs,"Letra y tinta","Elige una fuente y un color de tinta. Pulsa «Abrir mi libro» para escribir."]
      ], () => cx.click(), () => sv.click());
    }
    if (tour) m.bx.scrollTop = 0;
    else tt.focus();
  }

  /* ---------- editor de páginas con guardado automático ---------- */
  // Editor completo de una página (ventana): fecha, título, subtítulo, texto, fotografías
  // y fondo, con guardado automático. k = índice de la página (null = nueva); pre = datos iniciales.
  // Variables de estado: dirty (hay cambios), saving (guardando), conflict (otro dispositivo la cambió),
  // carry (texto sobrante que pasará a páginas nuevas).
  function openEd(k, pre) {
    var cur = k == null ? null : S.E[k],
      bid = S.bk.id,
      key = "pd:" + (cur ? cur.id : "n" + bid),
      m = modal(),
      mir = el("div", "tx"),
      e = cur
        ? Object.assign({}, cur)
        : Object.assign(
            {
              id: null,
              d: nextDate(),
              ti: "",
              st: "",
              t: "",
              img: null,
              updated_at: null,
            },
            pre || {},
          ),
      dirty = false,
      saving = false,
      conflict = false,
      tm = null,
      rt = null,
      carry = "",
      lastId = null;
    m.ov.nox = true;
    mir.style.cssText = "position:absolute;visibility:hidden;left:0;top:0;pointer-events:none";
    root.appendChild(mir);
    // dr: borrador guardado en el dispositivo; se usa si es más reciente que lo guardado en el servidor.
    // Debajo se normalizan las fotos antiguas al formato actual.
    var dr = pre ? null : ld(key);
    if (pre?.review) dr = pre.review;
    e.photos = (e.photos || []).map(function (q) {
      return q.m
        ? Object.assign({}, q)
        : Object.assign({}, q, { m: 1, y: (384 + (+q.y || 0) * 2.56) / 6.8 });
    });
    e.cfg = Object.assign({}, e.cfg || {});
    if (!e.photos.length && ok(e.img)) {
      e.photos = [{ u: e.img, x: 5, y: 58, w: 40, r: -1.4, m: 1, l: "b" }];
      e.img = null;
    }
    let recovered = false;
    if (dr && (!cur || pre?.review || dr.carry || dr.ts > Date.parse(cur.updated_at))) {
      remember(cur, dr);
      recovered = true;
      carry = dr.carry || "";
      e.d = dr.d || e.d;
      e.ti = dr.ti ?? e.ti;
      e.st = dr.st ?? e.st;
      e.t = dr.t || "";
      e.photos = dr.photos || e.photos;
      e.cfg = dr.cfg || e.cfg;
      e.img = null;
      dirty = true;
    }
    var d = el("input"),
      ti = el("input"),
      st = el("input"),
      t = el("textarea"),
      f = el("input"),
      pv = el("img", "pv"),
      qi = btn(null, "Quitar fotografía"),
      fm = el("p", "fmsg"),
      cap = el("p", "cap"),
      row = el("div", "row"),
      bdone = btn("pri", "Listo"),
      fd = btn(null, "Finalizar el día"),
      np = btn(null, "Página nueva"),
      rm = btn(null, "Borrar página");
    d.type = "date";
    d.value = e.d;
    ti.type = st.type = "text";
    ti.maxLength = 60;
    st.maxLength = 80;
    ti.placeholder = "Título (opcional)";
    st.placeholder = "Subtítulo (opcional)";
    ti.value = e.ti || "";
    st.value = e.st || "";
    t.value = (e.t || "") + carry;
    t.placeholder = "Escribe tu pensamiento…";
    f.type = "file";
    f.accept = "image/*";
    pv.alt = "";
    fm.setAttribute("aria-live", "polite");
    rm.hidden = !e.id;
    // Muestra un mensaje de estado dentro del editor.
    function stat(s) {
      fm.textContent = s;
    }
    // Cuenta cuántos renglones de 32 px ocupa el texto s en un ancho w (mide con un elemento invisible).
    function nl(s, w, c) {
      if (!s) return 0;
      mir.className = "tx" + (c ? " " + c : "");
      mir.style.width = w + "px";
      mir.textContent = s + "\u200b";
      return Math.round(mir.getBoundingClientRect().height / 32);
    }
    // Calcula el espacio de la hoja: ancho útil, renglones libres sin contar fecha, título ni subtítulo.
    function avail() {
      var G = geo(),
        r = { width: G.pw },
        w = G.w,
        tot = G.n,
        dl = e.cfg.nodate ? 0 : nl(fmt(e.d), w, "dt");
      return {
        pw: r.width,
        w: w,
        plain: tot - dl,
        free: tot - dl - nl(e.ti, w, "tt") - nl(e.st, w, "dt"),
      };
    }
    // El editor conserva el texto completo para que se pueda seguir editando.
    // La primera hoja y el sobrante forman un solo borrador.
    var full = false;
    function fit(nt) {
      const a = avail(), original = t.value;
      const limit = nt ? original.length :
        Paginacion.cut(original, s => nl(s, a.w) <= Math.max(0, a.free));
      const s = original.slice(0, limit);
      carry = original.slice(limit);
      e.t = s;
      // Renglones que quedan libres; actualiza el aviso («Casi llena», «Página llena»…) y el botón de página nueva.
      var left = a.free - nl(s, a.w);
      full = left <= 0;
      cap.textContent = carry
        ? "La página está llena: el resto del texto pasará a una página nueva."
        : left <= 0
          ? "Página llena. Para seguir escribiendo, pasa a la página siguiente."
          : left <= 3
            ? "Casi llena · quedan " + left + (left === 1 ? " renglón" : " renglones")
            : left + " renglones libres";
      np.textContent = carry || left <= 3 ? "Seguir en la página siguiente" : "Página nueva";
      np.classList.toggle("pri", full || !!carry);
    }
    // Marca la página como modificada: guarda una copia en el dispositivo y programa el guardado a los 0,9 s.
    function touch() {
      trackPhotos();
      dirty = true;
      e._revision = localId();
      sd(key, {
        book: bid,
        revision: e._revision,
        ts: Date.now(),
        base: e.updated_at,
        carry,
        d: e.d,
        ti: e.ti,
        st: e.st,
        t: e.t,
        photos: e.photos,
        cfg: e.cfg,
      });
      stat("Sin guardar…");
      clearTimeout(tm);
      tm = setTimeout(save, 900);
    }
    // Guarda la página en Supabase (crea o actualiza). Detecta conflictos con otros dispositivos
    // y, si falla la conexión, reintenta solo a los 8 s.
    async function save() {
      if (saving || conflict || !dirty) return;
      if (!e.id && !carry && !e.t && !e.ti && !e.st && !e.photos.length && !e.cfg.voice) {
        dirty = false;
        if (ld(key)?.revision === e._revision) sd(key, null);
        stat("");
        return;
      }
      saving = true;
      dirty = false;
      stat("Guardando…");
      clearTimeout(rt);
      var row2 = {
          d: e.d,
          ti: e.ti || null,
          st: e.st || null,
          t: e.t || "",
          img: e.img,
          photos: e.photos,
          cfg: e.cfg,
          updated_at: new Date().toISOString(),
        },
        r;
      try {
        if (e.id) {
          r = await vault
            .from("entries")
            .update(row2)
            .eq("book_id", bid)
            .eq("id", e.id)
            .eq("updated_at", e.updated_at)
            .select("id,updated_at");
          if (r.error) throw r.error;
          if (!r.data.length) {
            conflict = true;
            touch();
            clearTimeout(tm);
            saving = false;
            stat("Conflicto. Revisa el historial local para elegir una versión.");
            return;
          }
          e.updated_at = r.data[0].updated_at;
        } else {
          r = await vault
            .from("entries")
            .insert(Object.assign({ user_id: S.user.id, book_id: bid }, row2))
            .select("id,updated_at")
            .single();
          if (r.error) throw r.error;
          var old = key;
          e.id = r.data.id;
          e.updated_at = r.data.updated_at;
          key = "pd:" + e.id;
          if (dirty || carry) sd(key, {...ld(old), base:e.updated_at});
          sd(old, null);
          rm.hidden = false;
        }
        saving = false;
        if (dirty) {
          save();
          return;
        }
        if (ld(key)?.revision === e._revision) {
          sd(key, carry ? {...ld(key), base:e.updated_at} : null);
        }
        if (pre?.orphanKey) sd(pre.orphanKey, null);
        if (recovered) {
          snd("resolved");
          recovered = false;
        }
        stat(carry ? "Texto completo en el borrador. Pulsa Listo para repartirlo en nuevas hojas." :
          tour ? "En la guía · pendiente de tu decisión" : "Guardado");
      } catch (x) {
        saving = false;
        dirty = true;
        stat("Pendientes · 1");
        rt = setTimeout(save, 8000);
      }
    }
    // Espera a que termine cualquier guardado en curso y guarda lo pendiente.
    async function flush() {
      clearTimeout(tm);
      while (saving) await sleep(80);
      await save();
      while (saving) await sleep(80);
    }
    // Reparte el texto sobrante (de un pegado largo) en páginas nuevas del mismo día, una tras otra.
    async function spill(s) {
      const a = avail();
      const fits = value => nl(value, a.w) <= geoLines;
      const geoLines = geo().n;
      const parts = Paginacion.split(s, fits, fits);
      let after = e.id;
      const draft = ld(key);
      const pageIds = draft?.continuations || parts.map(() => crypto.randomUUID());
      if (draft) sd(key, {...draft, continuations:pageIds});
      const rows = parts.map((text, index) => {
        const id = pageIds[index] || crypto.randomUUID();
        const page = {
          id, user_id: S.user.id, book_id: bid, d: e.d, t: text,
          cfg: {nodate:true, after}
        };
        after = id;
        return page;
      });
      // Un solo INSERT para todas las continuaciones. Fallar no consume el borrador.
      const result = await vault.from("entries").insert(rows);
      if (result.error) {
        const check = await vault.from("entries").select("id").eq("book_id",bid);
        const ids = new Set(check.data?.map(item => item.id));
        if (rows.some(page => !ids.has(page.id))) throw result.error;
      }
      lastId = after;
      carry = "";
      if (ld(key)?.revision === e._revision) sd(key, null);
    }
    // Limpia temporizadores, avisos del navegador y el elemento de medición al cerrar el editor.
    function cleanup() {
      clearTimeout(tm);
      clearTimeout(rt);
      removeEventListener("online", onl);
      removeEventListener("beforeunload", bu);
      mir.remove();
    }
    // Al volver la conexión reintenta guardar; al cerrar la pestaña con cambios pendientes, avisa.
    var onl = function () {
        clearTimeout(rt);
        save();
      },
      bu = function (ev) {
        if (dirty || saving || carry) {
          ev.preventDefault();
          ev.returnValue = "";
        }
      };
    addEventListener("online", onl);
    addEventListener("beforeunload", bu);
    // Redibuja la vista previa de las fotografías.
    function show() {
      drawPh();
    }
    // «Listo»: guarda, reparte el texto sobrante en páginas nuevas, cierra el editor y recarga el libro.
    async function done() {
      if (f.disabled) return stat("Subiendo fotografía…");
      if (voiceBox.hasPending() && !confirm("Se descartará el audio sin subir. ¿Continuar?"))
        return;
      bdone.disabled = true;
      m.bx.inert = true;
      await flush();
      if (dirty || conflict) {
        if (
          !confirm("No se pudo guardar. Tu texto queda en este dispositivo. ¿Salir de todos modos?")
        ) {
          m.bx.inert = false;
          bdone.disabled = false;
          return;
        }
      } else if (carry) {
        try {
          await spill(carry);
          carry = "";
        } catch (x) {
          stat("No se pudo crear la página nueva. Inténtalo de nuevo.");
          m.bx.inert = false;
          bdone.disabled = false;
          return;
        }
      }
      if (pre?.scratchKey && !dirty && !conflict && e.id) sd(pre.scratchKey, null);
      cleanup();
      m.ov.remove();
      await reload(lastId || e.id);
      if (tour && endingTour) await finishTour();
      else if (tour && tour.readerStep === 1) root.querySelector(":scope > .coach .advance")?.click();
    }
    // Cambios en fecha, título y subtítulo: recalculan el espacio y programan el guardado.
    d.onchange = function () {
      e.d = d.value || today();
      fit();
      touch();
    };
    ti.oninput = function () {
      e.ti = ti.value;
      fit();
      touch();
    };
    st.oninput = function () {
      e.st = st.value;
      fit();
      touch();
    };
    // El texto puede ocupar tantas páginas como sean necesarias.
    t.onbeforeinput = function (ev) {
      var ty = ev.inputType || "";
      if (
        ty === "insertLineBreak" &&
        e.cfg.collection &&
        !full &&
        t.selectionEnd === t.value.length
      ) {
        ev.preventDefault();
        t.setRangeText("\n— ", t.selectionStart, t.selectionEnd, "end");
        fit();
        touch();
        return;
      }
    };
    t.oninput = function () {
      fit();
      touch();
    };
    // Subir una fotografía: se reduce, se sube a Supabase y se añade a la página (máximo 6).
    f.onchange = async function () {
      var file = f.files[0];
      if (!file) return;
      if (e.photos.length >= 6) {
        stat("Máximo 6 fotografías por página.");
        f.value = "";
        return;
      }
      stat("Subiendo fotografía…");
      f.disabled = true;
      try {
        let url = await upl(file);
        if (!m.ov.isConnected) return;
        e.photos.push({
          u: url,

          x: 5,
          y: 20,
          w: 40,
          r: 0,
          m: 1,
          l: "b",
        });
        snd("photo");
        sel = e.photos.length - 1;
        show();
        fit();
        touch();
      } catch (x) {
        stat(uploadError(x));
      }
      f.disabled = false;
      f.value = "";
    };
    // Quitar la fotografía seleccionada (con confirmación).
    qi.onclick = function () {
      if (sel < 0 || !confirm("¿Quitar esta fotografía de la página?")) return;
      snd("crumple");
      e.photos.splice(sel, 1);
      sel = -1;
      drawPh();
      fit();
      touch();
    };
    // Botones del editor: Listo, Finalizar el día, Página nueva y Borrar página.
    bdone.onclick = done;
    // Finalizar el día: guarda, marca el día como cerrado y sale del editor.
    fd.onclick = async function () {
      await flush();
      if (dirty || conflict || voiceBox.hasPending() || f.disabled) return;
      if (carry) return stat("Pulsa Listo para repartir el texto antes de finalizar el día.");
      if (await finishDay(e.d)) done();
    };
    // Página nueva / seguir en la siguiente: guarda, reparte el sobrante y abre el editor de la página siguiente.
    np.onclick = async function () {
      if (f.disabled) return stat("Subiendo fotografía…");
      np.disabled = true;
      m.bx.inert = true;
      await flush();
      if (dirty || conflict) {
        m.bx.inert = false;
        np.disabled = false;
        return;
      }
      try {
        if (carry) {
          await spill(carry);
          carry = "";
        }
      } catch (x) {
        stat("No se pudo crear la página.");
        m.bx.inert = false;
        np.disabled = false;
        return;
      }
      var d0 = e.d,
        id = lastId;
      cleanup();
      m.ov.remove();
      await reload(id || e.id);
      if (id) {
        var kk = S.E.findIndex(function (x) {
          return x.id === id;
        });
        if (kk > -1) openEd(kk);
      } else openEd(null, { d: d0 });
    };
    // Borrar la página (con confirmación) y recargar el libro.
    rm.onclick = async function () {
      if (!confirm("¿Borrar esta página? No se puede deshacer.")) return;
      clearTimeout(tm);
      dirty = false;
      while (saving) await sleep(80);
      if (e.id) {
        var r = await vault
          .from("entries")
          .delete()
          .eq("id", e.id)
          .eq("updated_at", e.updated_at)
          .select("id")
          .single();
        if (r.error) {
          stat("No se pudo borrar.");
          return;
        }
      }
      snd("crumple");
      sd(key, null);
      cleanup();
      m.ov.remove();
      await reload(null);
    };
    // Controles de las fotografías: pts = punteros activos (arrastrar, pellizcar); sel = foto seleccionada;
    // tamaño, giro, capa (delante/detrás), mover a otra página y fondo de la página.
    var pts = {},
      bs = {},
      pvb = el("div", "pvb"),
      pvbox = el("div", "pvbox"),
      sel = -1,
      ctl = el("div", "row"),
      sz = el("input"),
      rz = el("input"),
      fr = btn(null, "Al frente"),
      lyr = btn(null, "Detrás del texto"),
      mv = btn(null, "A otra página"),
      d1 = el("details"),
      d2 = el("details"),
      bgc = null,
      bp = el("div", "bgp"),
      bf = el("input"),
      sc = el("select"),
      ps = el("select"),
      sl = {},
      ba = btn(null, "Aplicar fondo"),
      bq = btn(null, "Quitar fondo"),
      bh = btn(null, "Usar el del libro"),
      br = el("div", "row");
    sz.type = rz.type = "range";
    sz.min = 15;
    sz.max = 90;
    rz.min = -180;
    rz.max = 180;
    sz.setAttribute("aria-label", "Tamaño");
    rz.setAttribute("aria-label", "Giro");
    // Historial de composición independiente del texto y del guardado remoto
    const thumbs = el("div", "chips thumbs"),
      undo = btn(null, "Deshacer", () => restore(-1)),
      redo = btn(null, "Rehacer", () => restore(1));
    let states = [JSON.stringify(e.photos)],
      pos = 0;
    function trackPhotos() {
      let s = JSON.stringify(e.photos);
      if (s !== states[pos]) {
        states.splice(pos + 1);
        states.push(s);
        if (states.length > 50) states.shift();
        pos = states.length - 1;
      }
      undo.disabled = !pos;
      redo.disabled = pos === states.length - 1;
    }
    function restore(dir) {
      if (!states[pos + dir]) return;
      e.photos = JSON.parse(states[(pos += dir)]);
      sel = Math.min(sel, e.photos.length - 1);
      drawPh();
      touch();
    }
    trackPhotos();
    const frame = choices([
        "Clásica",
        "Polaroid",
        "Recorte limpio",
        "Esquina con cinta",
        "Sin marco",
      ]),
      caption = input("text"),
      zoom = input("range"),
      cx = input("range"),
      cy = input("range");
    caption.maxLength = 48;
    zoom.min = 1;
    zoom.max = 4;
    zoom.step = 0.05;
    const options = { frame, caption, zoom, cx, cy };
    for (let [name, control] of Object.entries(options))
      control.oninput = () => {
        if (!e.photos[sel]) return;
        e.photos[sel][name] = name === "caption" ? control.value : +control.value;
        drawPh();
        touch();
      };
    function reorder(dir) {
      let to = sel + dir;
      if (sel < 0 || !e.photos[to]) return;
      e.photos.splice(to, 0, e.photos.splice(sel, 1)[0]);
      sel = to;
      drawPh();
      touch();
    }
    function snap(q, im) {
      let h = (100 * im.offsetHeight) / pvb.offsetHeight,
        margin = (look().mx || 29) / 4.4;
      for (let [axis, size, edge] of [
        ["x", q.w, margin],
        ["y", h, (100 * 32) / 680],
      ]) {
        let match = [
          [50 - size / 2, 50],
          [edge + (axis === "x" ? 7 / 4.4 : 0), edge + (axis === "x" ? 7 / 4.4 : 0)],
          [
            100 - edge - size + (axis === "x" ? 7 / 4.4 : 0),
            100 - edge + (axis === "x" ? 7 / 4.4 : 0),
          ],
        ].find(([p]) => Math.abs(q[axis] - p) < 1.25);
        pvb.style.setProperty("--guide-" + axis, match ? match[1] + "%" : "-2px");
        if (match) q[axis] = match[0];
      }
    }
    function rb(q) {
      var k = Object.keys(pts),
        p = pts[k[0]] || [0, 0];
      bs = { x: q.x, y: q.y, w: q.w, r: q.r, sx: p[0], sy: p[1] };
    }
    // Selecciona la foto n: la resalta y muestra sus controles (tamaño, giro, capa).
    function selPh(n) {
      sel = n;
      Array.prototype.forEach.call(pvb.children, function (c, k) {
        c.style.outline = k === n ? "2px solid var(--accent)" : "";
        c.style.touchAction = k === n ? "none" : "auto";
      });
      var q = e.photos[n];
      ctl.hidden = !q;
      [...thumbs.children].forEach((x, k) => x.setAttribute("aria-pressed", String(k === sel)));
      if (q)
        for (let [key, x] of Object.entries(options))
          x.value = q[key] ?? { zoom: 1, cx: 50, cy: 50, frame: 0, caption: "" }[key];
      if (q) {
        sz.value = q.w;
        rz.value = q.r;
        lyr.textContent = q.l === "f" ? "Delante del texto" : "Detrás del texto";
      }
    }
    // Coloca la foto dentro de la hoja, sin dejar que se salga de los bordes.
    function place(q, im) {
      var h = (im.offsetHeight / pvb.offsetHeight) * 100;
      q.x = cl(q.x, 0, 100 - q.w);
      q.y = cl(q.y, 0, Math.max(0, 100 - h));
      im.style.left = q.x + "%";
      im.style.top = q.y + "%";
    }
    // Dibuja la vista previa de la página con sus fotos, que se pueden arrastrar, girar y cambiar de tamaño.
    function drawPh() {
      pvbox.replaceChildren();
      thumbs.replaceChildren();
      pvbox.hidden = !e.photos.length;
      if (!e.photos.length) {
        sel = -1;
        ctl.hidden = true;
        return;
      }
      var k2 = Math.min(1, (m.bx.clientWidth - 40) / 440 || 1, (innerHeight * 0.6) / 680),
        wr = el("div"),
        pg = page(0, "r", Object.assign({}, e, { photos: [], img: null }));
      pvbox.style.height = 680 * k2 + "px";
      pvbox.style.width = 440 * k2 + "px";
      pvbox.style.margin = "0 auto";
      wr.style.cssText =
        "position:absolute;left:0;top:0;width:440px;height:680px;transform-origin:0 0;transform:scale(" +
        k2 +
        ")";
      pg.style.pointerEvents = "none";
      wr.appendChild(pg);
      pvbox.appendChild(wr);
      pvb = el("div", "fig");
      pvb.classList.add("guides");
      pvb.style.pointerEvents = "auto";
      pg.appendChild(pvb);
      if (sel < 0 && e.photos.length === 1) sel = 0;
      e.photos.forEach(function (q, n) {
        let thumb = btn(null, null, () => selPh(n)),
          pic = el("img");
        pic.alt = String(n + 1);
        if (ok(q.u)) displayPhoto(pic,q.u);
        thumb.append(pic);
        thumbs.append(thumb);
        var im = phEl(q);
        im.style.zIndex = q.l === "f" ? 2 : 1;
        im.style.pointerEvents = "auto";
        if (q.l !== "f") im.style.mixBlendMode = "multiply";
        im.style.cursor = "move";
        // Gestos sobre la foto: un dedo la arrastra; dos dedos la agrandan y la giran.
        im.onpointerdown = function (ev) {
          if (sel !== n) selPh(n);
          im.setPointerCapture(ev.pointerId);
          pts[ev.pointerId] = [ev.clientX, ev.clientY];
          rb(q);
        };
        im.onpointermove = function (v) {
          if (!pts[v.pointerId]) return;
          pts[v.pointerId] = [v.clientX, v.clientY];
          var k = Object.keys(pts),
            r = pvb.getBoundingClientRect();
          if (k.length > 1) {
            var p1 = pts[k[0]],
              p2 = pts[k[1]],
              dd = Math.hypot(p1[0] - p2[0], p1[1] - p2[1]),
              an = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]);
            if (!bs.d) {
              bs.d = dd;
              bs.a = an;
            }
            q.w = cl((bs.w * dd) / bs.d, 15, 90);
            q.r = cl(Math.round(bs.r + ((an - bs.a) * 180) / Math.PI), -180, 180);
            im.style.width = q.w + "%";
            im.style.transform = "rotate(" + q.r + "deg)";
          } else if (Math.hypot(v.clientX - bs.sx, v.clientY - bs.sy) > 3 || bs.mv) {
            bs.mv = 1;
            q.x = bs.x + ((v.clientX - bs.sx) / r.width) * 100;
            q.y = bs.y + ((v.clientY - bs.sy) / r.height) * 100;
          }
          snap(q, im);
          place(q, im);
          sz.value = q.w;
          rz.value = q.r;
        };
        im.onpointerup = im.onpointercancel = function (v) {
          delete pts[v.pointerId];
          var mv = bs.mv;
          rb(q);
          if (!Object.keys(pts).length) {
            pvb.style.removeProperty("--guide-x");
            pvb.style.removeProperty("--guide-y");
            touch();
          }
        };
        pvb.appendChild(im);
      });
      selPh(sel < e.photos.length ? sel : -1);
    }
    // Controles de la foto seleccionada: tamaño, giro, capa (delante/detrás del texto) y orden.
    sz.oninput = function () {
      var q = e.photos[sel];
      if (!q) return;
      q.w = +sz.value;
      var im = pvb.children[sel];
      im.style.width = q.w + "%";
      place(q, im);
      touch();
    };
    rz.oninput = function () {
      var q = e.photos[sel];
      if (!q) return;
      q.r = +rz.value;
      pvb.children[sel].style.transform = "rotate(" + q.r + "deg)";
      touch();
    };
    lyr.onclick = function () {
      var q = e.photos[sel];
      if (!q) return;
      q.l = q.l === "f" ? "b" : "f";
      drawPh();
      touch();
    };
    fr.onclick = function () {
      if (sel < 0) return;
      e.photos.push(e.photos.splice(sel, 1)[0]);
      sel = e.photos.length - 1;
      drawPh();
      touch();
    };
    // «A otra página»: crea una página nueva del mismo día con esta foto y la quita de la actual.
    mv.onclick = async function () {
      if (sel < 0) return;
      await flush();
      if (conflict || dirty || !e.id) return;
      if (carry) return stat("La página está llena: el resto del texto pasará a una página nueva.");
      let dest = window.prompt(tr("Número de página o vacío para una nueva"), "");
      if (dest === null) return;
      let other = dest.trim() ? S.E[Number(dest) - 1] : null;
      if (dest.trim() && (!other?.id || other.id === e.id || other.photos?.length >= 6))
        return stat("No se pudo mover la fotografía.");
      m.bx.inert = true;
      if (tour) return stat("Puedes mover fotografías entre páginas después de guardar el libro.");
      let r = await sb.rpc("pd_move", {
        src: e.id,
        dest: other?.id || null,
        idx: sel,
        stamp: e.updated_at,
        ...await vault.emptyPage(bid),
      });
      m.bx.inert = false;
      if (r.error) return stat("No se pudo mover la fotografía.");
      cleanup();
      m.ov.remove();
      await reload(r.data);
    };
    ctl.append(
      lab("Tamaño", sz),
      lab("Giro", rz),
      lab("Marco", frame),
      lab("Zoom", zoom),
      lab("Horizontal", cx),
      lab("Vertical", cy),
      lab("Pie de foto", caption),
      lyr,
      btn(null, "Bajar capa", () => reorder(-1)),
      btn(null, "Subir capa", () => reorder(1)),
      fr,
      mv,
      qi,
    );
    ctl.hidden = true;
    d1.append(
      el("summary", null, "Fotografías de la página"),
      lab(
        "Añadir fotografía · toca una foto para elegirla; un dedo la mueve, dos cambian tamaño y giro",
        f,
      ),
      thumbs,
      undo,
      redo,
      pvbox,
      ctl,
    );
    // Fondo de imagen: eff = fondo vigente (de la página o del libro); copy = copia editable;
    // drawBg = vista previa; loadSl = pone los deslizadores; rng = crea un deslizador; setBook = guarda el fondo en el libro.
    function eff() {
      var c = e.cfg.bg;
      return c === false ? null : c || S.bk.bg || null;
    }
    function copy() {
      var c = eff();
      return c ? Object.assign({}, c) : null;
    }
    function drawBg() {
      bp.replaceChildren();
      var g = bgEl(bgc);
      if (g) bp.appendChild(g);
    }
    function loadSl() {
      Object.keys(sl).forEach(function (k) {
        sl[k].value = bgc ? bgc[k] : 0;
      });
    }
    function rng(l, k, mn, mx, s) {
      var x = el("input");
      x.type = "range";
      x.min = mn;
      x.max = mx;
      x.step = s;
      x.value = 0;
      x.oninput = function () {
        if (bgc) {
          bgc[k] = +x.value;
          drawBg();
        }
      };
      sl[k] = x;
      return lab(l, x);
    }
    async function setBook(v) {
      var r = await vault.from("books").update({ bg: v }).eq("id", bid).select("*").single();
      if (r.error) {
        stat("No se pudo guardar el fondo del libro.");
        return false;
      }
      setBk(r.data);
      slots();
      return true;
    }
    bgc = copy();
    bf.type = "file";
    bf.accept = "image/*";
    // Subir imagen de fondo con valores iniciales (opacidad 0,6 y velo 0,35).
    bf.onchange = async function () {
      var file = bf.files[0];
      if (!file) return;
      stat("Subiendo fondo…");
      try {
        bgc = { u: await upl(file), x: 50, y: 50, o: 0.6, v: 0.35 };
        loadSl();
        drawBg();
        stat("Fondo listo: elige dónde y pulsa «Aplicar fondo».");
      } catch (x) {
        stat(uploadError(x));
      }
      bf.value = "";
    };
    [
      ["page", "Esta página"],
      ["book", "Todo el libro"],
    ].forEach(function (o) {
      var x = el("option", null, o[1]);
      x.value = o[0];
      sc.appendChild(x);
    });
    [["", "Igual que el libro"]]
      .concat(
        Object.keys(PAPERS).map(function (k) {
          return [k, PAPERS[k]];
        }),
      )
      .forEach(function (o) {
        var x = el("option", null, o[1]);
        x.value = o[0];
        if ((e.cfg.paper || "") === o[0]) x.selected = true;
        ps.appendChild(x);
      });
    // Papel propio de esta página (o «igual que el libro»).
    ps.onchange = function () {
      if (ps.value) e.cfg.paper = ps.value;
      else delete e.cfg.paper;
      touch();
    };
    // Aplicar, quitar o restablecer el fondo (de esta página o de todo el libro).
    ba.onclick = async function () {
      if (!bgc) return;
      if (sc.value === "page") {
        e.cfg.bg = bgc;
        touch();
      } else {
        if (!(await setBook(bgc))) return;
        delete e.cfg.bg;
        touch();
      }
      stat("Fondo aplicado.");
    };
    bq.onclick = async function () {
      if (
        !confirm(
          "¿Quitar el fondo " + (sc.value === "page" ? "de esta página" : "de todo el libro") + "?",
        )
      )
        return;
      if (sc.value === "page") {
        e.cfg.bg = false;
        touch();
      } else {
        if (!(await setBook(null))) return;
        delete e.cfg.bg;
        touch();
      }
      bgc = null;
      loadSl();
      drawBg();
      stat("Fondo quitado.");
    };
    bh.onclick = function () {
      delete e.cfg.bg;
      touch();
      bgc = copy();
      loadSl();
      drawBg();
    };
    br.append(ba, bq, bh);
    d2.append(
      el("summary", null, "Fondo y papel"),
      lab("Imagen de fondo", bf),
      bp,
      rng("Opacidad", "o", 0.1, 0.9, 0.05),
      rng("Velo de contraste", "v", 0, 0.9, 0.05),
      rng("Posición horizontal", "x", 0, 100, 1),
      rng("Posición vertical", "y", 0, 100, 1),
      lab("Aplicar a", sc),
      br,
      lab("Papel de esta página", ps),
    );
    loadSl();
    drawBg();
    // Casilla «Mostrar la fecha en esta página» y montaje final de la ventana del editor.
    var cd = el("input"),
      cl2 = el("label", "chk");
    cd.type = "checkbox";
    cd.checked = !e.cfg.nodate;
    cd.onchange = function () {
      if (cd.checked) delete e.cfg.nodate;
      else e.cfg.nodate = true;
      fit();
      touch();
    };
    cl2.append(cd, document.createTextNode("Mostrar la fecha en esta página"));
    row.append(bdone, fd, np, rm);
    const marks = intentions(e, touch);
    let voiceBox = recorder(e, touch, [bdone, fd, np, rm, mv]);
    m.bx.append(
      el("h2", null, cur ? "Editar página" : "Nueva página"),
      lab("Fecha", d),
      cl2,
      ti,
      st,
      t,
      cap,
      d1,
      d2,
      marks,
      voiceBox,
      fm,
      row,
    );
    let endingTour = false;
    if (tour) {
      mv.disabled = true;
      mv.hidden = true;
      coachAt(m.bx, [
        [ti,"Fecha y título","Elige la fecha y escribe un título. El subtítulo y la fecha visible son opcionales."],
        [t,"Escribir y pegar","Edita aquí el texto completo. Al pulsar Listo, lo que no quepa pasará a nuevas hojas sin reemplazar las siguientes."],
        [d1,"Fotografías","Elige una imagen. Tócala para arrastrarla, girarla o cambiar el tamaño, el marco, el pie y la capa. Puedes deshacer cambios."],
        [d2,"Fondo y papel","Añade una imagen de fondo o cambia el papel. Al aplicar un fondo, elige si afecta a esta página o al libro."],
        [marks,"Cintas y cápsulas","Fija hasta tres páginas, usa etiquetas como #viaje o elige una fecha para volver a leer este recuerdo."],
        [voiceBox,"Nota de voz","Si quieres, concede permiso al micrófono, graba hasta 90 segundos y escucha la toma. Pulsa Guardar audio o descártala."],
        [bdone,"Volver al libro","Pulsa Listo para continuar. Finalizar el día guarda un cierre opcional. Borrar página elimina esa hoja."]
      ], () => { endingTour = true; bdone.click(); }, () => bdone.click());
    }
    // La medición respeta los renglones y el historial de recuperación.
    fit(!pre?.scratchKey && !carry);
    if (pre && !pre.review && (pre.t || pre.ti)) dirty = true;
    show();
    if (dirty) {
      if (recovered) stat("Recuperado de este dispositivo. Guardando…");
      touch();
    }
    if (tour) m.bx.scrollTop = 0;
    else t.focus();
  }

  // Actualiza los botones «anterior / siguiente» y el contador de páginas (p. ej. «3–4 / 12»).
  function upd() {
    prev.disabled = i - step() < 0;
    next.disabled = i + step() >= S.E.length;
    coverEnd.hidden = readerEnd.hidden = last() === 0;
    readerEnd.disabled = i === last();
    if (i >= S.E.length) {
      cnt.textContent = "";
      return;
    }
    var a = i + 1,
      b = single ? a : Math.min(i + 2, S.E.length);
    cnt.textContent = (a === b ? a : a + "–" + b) + " / " + S.E.length;
  }
  // Dibuja las páginas visibles: una en móvil, dos con el libro abierto.
  function slots() {
    if (!stage) return;
    L.replaceChildren();
    R.replaceChildren();
    if (!single) L.appendChild(page(i, "l"));
    R.appendChild(page(single ? i : i + 1, "r"));
    upd();
    suggest();
    queueStatus();
  }
  // Pasa de página (dir = 1 siguiente, -1 anterior) con la animación de la hoja que gira.
  // Se ignora si ya hay una animación en curso (busy) o si no hay más páginas.
  function go(dir) {
    var ni = i + dir * step();
    if (busy || ni < 0 || ni >= S.E.length) return;
    showPageTop();
    busy = true;
    snd(dir < 0 ? "pageback" : "page");
    var lf = el("div", "leaf"),
      fr = el("div", "face"),
      bk = el("div", "face back"),
      s = 0,
      e2 = -180;
    if (single) {
      lf.classList.add("one");
      bk.appendChild(page(-1, "r"));
      if (dir > 0) {
        fr.appendChild(page(i, "r"));
        R.replaceChildren(page(ni, "r"));
      } else {
        fr.appendChild(page(ni, "r"));
        s = -180;
        e2 = 0;
      }
    } else if (dir > 0) {
      lf.classList.add("fw");
      fr.appendChild(page(i + 1, "r"));
      bk.appendChild(page(i + 2, "l"));
      R.replaceChildren(page(i + 3, "r"));
    } else {
      lf.classList.add("bw");
      fr.appendChild(page(i, "l"));
      bk.appendChild(page(i - 1, "r"));
      L.replaceChildren(page(i - 2, "l"));
      e2 = 180;
    }
    lf.append(fr, bk);
    lf.style.transform = "rotateY(" + s + "deg)";
    spread.appendChild(lf);
    var done = false;
    function fin() {
      if (done) return;
      done = true;
      i = ni;
      slots();
      lf.remove();
      busy = false;
    }
    lf.addEventListener("transitionend", fin);
    setTimeout(fin, 1300);
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        lf.style.transform = "rotateY(" + e2 + "deg)";
      });
    });
  }
  // Flechas del teclado para pasar de página (si no se está escribiendo ni hay una ventana abierta).
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && document.body.classList.contains("quiet")) quiet(false);
    if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.isComposing || ev.target.isContentEditable)
      return;
    if (
      !stage ||
      !stage.classList.contains("open") ||
      document.querySelector(".ov,dialog[open]") ||
      /TEXTAREA|INPUT|SELECT/.test(document.activeElement.tagName)
    )
      return;
    if (ev.key === "/") {
      ev.preventDefault();
      openSearch();
    }
    if (ev.key === "i") openIndex();
    if (ev.key === "n" && S.mine && !S.bk.closed) newPage();
    if (ev.key === "ArrowRight") go(1);
    if (ev.key === "ArrowLeft") go(-1);
  });
  // Si cambia el tamaño de pantalla entre móvil y ancho, cambia entre una y dos páginas.
  MQ.addEventListener("change", function () {
    single = MQ.matches;
    i = align(i);
    if (stage) {
      stage.classList.toggle("one", single);
      slots();
    }
  });

  // Reduce una imagen a 1400 px como máximo y la convierte a JPG (calidad 0,82) para que pese menos.
  function shrink(f) {
    if (f.size > 20 * 1024 * 1024 || !/^image\/(jpeg|png|webp|gif|avif)$/i.test(f.type))
      return Promise.reject({ status: 413 });
    return new Promise(function (res, no) {
      var im = new Image();
      im.onload = function () {
        URL.revokeObjectURL(im.src);
        var s = Math.min(1, 1400 / Math.max(im.width, im.height)),
          c = document.createElement("canvas");
        c.width = Math.round(im.width * s);
        c.height = Math.round(im.height * s);
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
        c.toBlob(
          function (b) {
            b ? res(b) : no(new Error("x"));
          },
          "image/jpeg",
          0.82,
        );
      };
      im.onerror = function () {
        URL.revokeObjectURL(im.src);
        no({ status: 415 });
      };
      im.src = URL.createObjectURL(f);
    });
  }
  // Lectura y apariencia
  function input(type, value) {
    let x = el("input");
    x.type = type;
    if (value != null) x.value = value;
    return x;
  }
  function choices(names) {
    let x = el("select");
    names.forEach((n, i) => {
      let o = el("option", null, n);
      o.value = i;
      x.append(o);
    });
    return x;
  }
  function fold(title, ...children) {
    let box = el("details");
    box.append(el("summary", null, title), ...children);
    return box;
  }
  function panel(title) {
    let m = modal();
    m.bx.append(el("h2", null, title));
    m.close = btn(null, "Cerrar", () => m.ov.remove());
    return m;
  }
  function localTime(d) {
    return dstr(d) + "T" + d.toTimeString().slice(0, 5);
  }
  function depth(node, n) {
    node.style.setProperty("--edge", Math.min(10, 2 + Math.sqrt(n || 0) * 0.62) + "px");
  }
  async function sharedRead(bid, slug, summary_only = false) {
    const r = await sb.rpc("pd_read", {
      summary_only,
      bid: bid || null,
      diary_slug: slug || null,
      preview: new URLSearchParams(location.search).get("preview") === "1",
    });
    try {
      const result = await vault.shared(r);
      for (const book of result.data || []) book.pages = Paginacion.order(book.pages);
      return result;
    } catch { return {error:{message:"Enlace inválido"}}; }
  }
  let savingLook = Promise.resolve();
  function persistLook(b) {
    let look = b.look;
    const ownerVault = vault;
    savingLook = savingLook.then(async () => {
      let r = await ownerVault.from("books").update({ look }).eq("id", b.id).select("id").single();
      if (r.error) alert("No se pudo guardar.");
    });
  }
  function watchBook() {
    let original = S.bk,
      view = stage,
      notice = btn("whisper", "", () => location.reload());
    notice.hidden = true;
    root.append(notice);
    async function poll() {
      if (view !== stage || !view.isConnected) return;
      let r = await sharedRead(original.id, null, true);
      if (view !== stage || !view.isConnected) return;
      if (!r.error && !r.data?.length) {
        stopRoom();
        stage = null;
        FW = null;
        S.B = [];
        S.E = [];
        S.bk = null;
        return msgScreen("Acceso finalizado", true);
      }
      let b = r.data?.[0];
      notice.hidden = !r.error && JSON.stringify(b) === JSON.stringify({ ...original, pages: [] });
      notice.textContent = r.error
        ? "Sin conexión"
        : b?.closed && !original.closed
          ? "Libro cerrado · actualizar"
          : "Cambios disponibles · actualizar";
      setTimeout(poll, 45000);
    }
    setTimeout(poll, 45000);
  }
  async function notes() {
    if (tour) {
      const m = panel("Notas al margen");
      m.bx.append(el("p",null,"Si habilitas las notas al compartir el libro, aquí podrás leerlas. Este libro todavía no está compartido."),m.close);
      return;
    }
    let m = panel("Notas al margen"),
      out = el("p", "cap");
    m.bx.append(out, m.close);
    for (let e of S.E.slice(i, i + step())) {
      if (!e.id) continue;
      let box = el("section");
      m.bx.insertBefore(box, out);
      box.append(el("h3", "raw", e.ti || e.d));
      if (S.mine) {
        let r = await sb
          .from("margin_notes")
          .select("body,created_at")
          .eq("entry_id", e.id)
          .order("created_at");
        if (!r.data?.length)
          box.append(el("p", "cap", r.error ? "No se pudo conectar." : "Sin notas."));
        for (let n of r.data || []) {
          try { box.append(el("p","raw",await vault.note(S.bk.id,e.id,n.body,false))); }
          catch { box.append(el("p","cap","Nota no verificable.")); }
        }
      } else if (!S.user || S.preview)
        out.textContent = "Inicia sesión para dejar una nota privada.";
      else {
        let t = el("textarea");
        t.placeholder = "Nota privada para el autor";
        t.maxLength = 280;
        let send = btn(null, "Enviar al autor", async () => {
          if (!t.value.trim()) return;
          send.disabled = true;
          let r = await sb.from("margin_notes").insert({ body: await vault.note(S.bk.id,e.id,t.value.trim(),true), entry_id: e.id });
          out.textContent = r.error ? "No se pudo guardar." : "Guardado";
          send.disabled = false;
          if (!r.error) t.value = "";
        });
        box.append(t, send);
      }
    }
  }
  // Ambiente independiente de los efectos breves
  let room,
    volume = 0.22,
    scene = 0;
  function stopRoom() {
    if (room) {
      room.sources.forEach((s) => s.stop());
      room.g.disconnect();
      room = null;
    }
    scene = 0;
  }
  function ambience() {
    let m = panel("Ambiente"),
      list = choices(["Silencio", "Lluvia suave", "Cafetería lejana", "Ventilador", "Noche"]),
      level = input("range");
    list.value = scene;
    level.value = volume * 100;
    level.oninput = () => {
      volume = level.value / 100;
      if (room) room.g.gain.setTargetAtTime(volume, AC.currentTime, 0.08);
    };
    list.onchange = () => {
      stopRoom();
      scene = +list.value;
      if (!scene) return;
      AC = audio();
      let g = AC.createGain();
      room = { sources: [], g };
      g.gain.value = volume;
      g.connect(AC.destination);
      function layer(kind, freq, q, gain, rate) {
        let s = AC.createBufferSource(),
          f = AC.createBiquadFilter(),
          a = AC.createGain(),
          l = AC.createOscillator(),
          mod = AC.createGain();
        s.buffer = noiseBuf(kind);
        s.loop = true;
        f.type = "bandpass";
        f.frequency.value = freq;
        f.Q.value = q;
        a.gain.value = gain;
        l.frequency.value = rate;
        mod.gain.value = gain * 0.38;
        l.connect(mod).connect(a.gain);
        s.connect(f).connect(a).connect(g);
        s.start();
        l.start();
        room.sources.push(s, l);
      }
      layer("brown", scene === 3 ? 118 : 340, 1, 0.53, 0.083);
      if (scene === 1) layer("pink", 2600, 0.65, 0.62, 0.19);
      if (scene === 2)
        [310, 560, 910, 1500].forEach((f, k) => layer("pink", f, 4, 0.56, 0.39 + k * 0.18));
      if (scene === 3) layer("pink", 185, 9, 0.8, 2.1);
      if (scene === 4) layer("white", 4300, 65, 0.14, 3.4);
    };
    m.bx.append(list, lab("Volumen", level), m.close);
  }
  function quiet(on) {
    document.body.classList.toggle("quiet", on);
    document.getElementById("leaveQuiet").hidden = !on;
  }
  document.getElementById("leaveQuiet").onclick = () => quiet(false);
  function readerTools(ed) {
    const groups = [
      [
        "Encontrar páginas",
        [
          ["índice", openIndex],
          ["buscar", openSearch],
          ["Archivo", () => archive(false)],
        ],
      ],
      [
        "Escribir",
        ed && [
          [
            "Ideas",
            () => {
              sd("pd_hide", null);
              if (!stage.classList.contains("open")) jump(i);
              suggest(true);
            },
          ],
          ["No enviar", scratch],
          ["Colecciones", collections],
          ["Historial local", historyView],
        ],
      ],
      [
        "Lectura y ambiente",
        [
          [
            "Solo papel",
            () => {
              if (!stage.classList.contains("open")) jump(i);
              quiet(true);
            },
          ],
          ["apariencia", S.mine && openLook],
          ["Ambiente", ambience],
        ],
      ],
      [
        "Libro y privacidad",
        S.mine && [
          ["ajustes del libro", ed && (() => openBookEd(S.bk))],
          ["compartir", () => openShare(S.bk)],
          ["Notas al margen", notes],
          ["pdf", () => exportPdf(S.bk)],
        ],
      ],
      ["Notas al margen", !S.mine && S.bk.allow_notes && notes],
    ];
    menuSheet("Más opciones", groups);
  }
  const prompts = [
    "¿Qué sonido te acompañó hoy?",
    "¿Qué te gustaría volver a hacer mañana?",
    "¿Qué conversación se te quedó dando vueltas?",
    "¿Qué viste al mirar por la ventana?",
    "¿Qué te hizo reír últimamente?",
    "¿Qué te habría gustado escuchar hoy?",
    "¿En qué momento se te pasó el tiempo volando?",
    "¿Qué te gustaría decirle a alguien que echas de menos?",
    "¿Qué pequeño gesto te alegró el día?",
    "¿Cómo contarías este día en tres líneas?",
    "¿Qué detalle de hoy te gustaría guardar?",
    "¿Qué necesitas dejar ir?",
    "¿Qué te hizo sentir en casa?",
    "Escribe una frase para tu yo de mañana.",
  ];
  function suggest(force = false, question) {
    let box = root.querySelector(".suggest");
    if (!box) return;
    box.replaceChildren();
    if (
      !S.mine ||
      S.bk.closed ||
      (!question && ld("pd_hide")) ||
      (!force && ![...stage.querySelectorAll(".live")].some((x) => !x.value))
    )
      return;
    let line = el("span"),
      n = question ? prompts.indexOf(question) : Math.floor(Math.random() * prompts.length);
    function change() {
      line.textContent = prompts[n++ % prompts.length];
    }
    change();
    box.append(
      line,
      btn(null, "otra", change),
      btn(null, "ocultar", () => {
        sd("pd_hide", true);
        box.replaceChildren();
      }),
    );
  }
  function scratch() {
    let m = panel("No enviar"),
      key = "pd_free:" + S.user.id + ":" + S.bk.id,
      t = el("textarea");
    t.value = ld(key) || "";
    t.oninput = () => sd(key, t.value);
    t.rows = 8;
    m.bx.append(
      el("p", "cap", "Solo en este dispositivo."),
      t,
      btn(null, "Pasar al libro", async () => {
        if (!t.value.trim() || !(await ready())) return;
        if (ld("pd:n" + S.bk.id)) {
          m.ov.remove();
          return historyView();
        }
        if ((S.bk.done_days || []).includes(today()) && !(await finishDay(today()))) return;
        m.ov.remove();
        openEd(null, { t: t.value, scratchKey: key });
      }),
      btn(null, "Descartar", () => {
        if (confirm("¿Descartar borrador?")) {
          sd(key, null);
          m.ov.remove();
        }
      }),
      m.close,
    );
  }
  function collections() {
    if (ld("pd:n" + S.bk.id)) return historyView();
    let m = panel("Colecciones");
    ["Libros leídos", "Lugares", "Citas", "Canciones", "Partidas"].forEach((name, k) =>
      m.bx.append(
        btn(null, name, async () => {
          if (!(await ready())) return;
          if ((S.bk.done_days || []).includes(today()) && !(await finishDay(today()))) return;
          m.ov.remove();
          openEd(null, { ti: tr(name), t: "— ", cfg: { collection: k + 1 } });
        }),
      ),
    );
    m.bx.append(m.close);
  }
  async function ready() {
    await flushLive();
    if (S.E.some((e) => e._s || e._d || e._conflict)) {
      alert("Revisa los cambios pendientes.");
      return false;
    }
    return true;
  }
  function remember(e, draft) {
    if (!e?.id) return;
    let key = "pd_history:" + S.user.id + ":" + S.bk.id;
    sd(
      key,
      [
        { id: e.id, when: Date.now(), local: draft.t, remote: e.t, d: e.d },
        ...(ld(key) || []),
      ].slice(0, 15),
    );
  }
  async function historyView() {
    let m = panel("Historial local"),
      log = ld("pd_history:" + S.user.id + ":" + S.bk.id) || [];
    m.bx.append(m.close);
    let r = await pages(S.bk.id);
    if (r.error) m.bx.append(el("p", "cap", "Sin conexión"));
    let missing = [];
    if (r.data) {
      let ids = new Set(r.data.map((e) => e.id));
      try {
        for (let key of Object.keys(localStorage)) {
          if (!key.startsWith("pd:") || key === "pd:n" + S.bk.id || ids.has(key.slice(3))) continue;
          let draft = ld(key);
          if (draft?.book === S.bk.id) missing.push({ key, draft });
        }
      } catch {}
    }
    for (let e of S.E) {
      let draft = ld("pd:" + e.id),
        server = r.data?.find((x) => x.id === e.id);
      if (draft && server)
        log.unshift({
          id: e.id,
          d: e.d,
          local: draft.t,
          remote: server.t,
          when: draft.ts,
          pending: true,
        });
    }
    let fresh = ld("pd:n" + S.bk.id);
    if (fresh)
      m.bx.append(
        btn(null, "Recuperar página nueva", () => {
          m.ov.remove();
          openEd(null);
        }),
      );
    if (!fresh)
      for (let { key, draft } of missing) {
        m.bx.append(
          fold(
            draft.d,
            el("p", "raw", draft.t),
            btn(null, "La página ya no existe. Recuperar como nueva", () => {
              m.ov.remove();
              S.E = S.E.filter((e) => "pd:" + e.id !== key);
              openEd(null, { review: draft, orphanKey: key });
            }),
          ),
        );
      }
    if (!log.length && !fresh && !missing.length) m.bx.append(el("p", "cap", "Sin resultados."));
    for (let h of log) {
      let box = fold(
        h.d + " · " + new Date(h.when).toLocaleString(LANG),
        el("h4", null, h.pending ? "Pendiente" : "Recuperado"),
        el("p", "raw", h.local),
        el("h4", null, "Supabase"),
        el("p", "raw", h.remote),
      );
      m.bx.append(box);
      if (h.pending)
        box.append(
          btn(null, "Conservar servidor", () => {
            let k = S.E.findIndex((e) => e.id === h.id);
            if (k < 0 || S.E[k]._s || S.E[k]._d || !confirm("¿Descartar borrador?")) return;
            sd("pd:" + h.id, null);
            S.E[k] = r.data.find((e) => e.id === h.id);
            m.ov.remove();
            slots();
          }),
          btn(null, "Usar borrador y editar", async () => {
            let k = S.E.findIndex((e) => e.id === h.id);
            if (k < 0 || S.E[k]._s || S.E[k]._d) return;
            let server = r.data.find((e) => e.id === h.id);
            S.E[k] = server;
            m.ov.remove();
            slots();
            openEd(k, { review: ld("pd:" + h.id) });
          }),
        );
    }
  }

  // Archivo, efemérides y actividad
  async function libraryRows() {
    let rows = [],
      user = S.user?.id;
    for (let n = 0; user && S.mine && user === S.user?.id; n += 1000) {
      let r = await vault
        .from("entries")
        .select("id,book_id,d,ti,st,t,cfg,img,photos")
        .eq("user_id", user)
        .order("d")
        .order("id")
        .range(n, n + 999);
      if (r.error) return null;
      rows.push(...r.data);
      if (r.data.length < 1000) return rows;
    }
    return null;
  }
  async function visit(e, m) {
    if (S.mine && !(await ready())) return;
    m?.ov.remove();
    if (e.book_id && e.book_id !== S.bk?.id) {
      let b = S.B.find((b) => b.id === e.book_id);
      if (!b) return;
      await openBook(b);
    }
    let k = S.E.findIndex((x) => x === e || x.id === e.id);
    if (k >= 0) jump(k);
  }
  async function memories(node) {
    const now=today(), rows=await libraryRows();
    if (!rows) return;
    const data={counts:{},moments:[],days:0}, days=new Set();
    for (const e of rows) {
      data.counts[e.book_id]=(data.counts[e.book_id]||0)+1;
      if (e.d.slice(0,7)===now.slice(0,7) && (e.t||e.ti||e.st||e.img||e.photos?.length||e.cfg?.voice)) days.add(e.d);
      if (e.cfg?.capsule===now || (e.d<now && e.d.slice(5)===now.slice(5)))
        data.moments.push({...e,capsule:e.cfg?.capsule,excerpt:e.t?.slice(0,44)});
    }
    data.days=days.size;
    data.moments.sort((a,b)=>Number(b.capsule===now)-Number(a.capsule===now)||b.d.localeCompare(a.d));
    data.moments=data.moments.slice(0,2);
    if (!data || !node.isConnected) return;
    S.B.forEach((b, k) => {
      b.count = data.counts?.[b.id] || 0;
      let c = root.querySelectorAll(".vol .bkc")[k];
      if (c) depth(c, b.count);
    });
    node.append(btn(null, "Días activos · " + (data.days || 0), () => archive(true)));
    for (let e of data.moments || []) {
      let b = btn(
        null,
        e.capsule === now
          ? "Cápsula"
          : +now.slice(0, 4) - +e.d.slice(0, 4) === 1
            ? "Hoy hace un año"
            : "Tal día como hoy",
        () => visit(e),
      );
      b.append(el("span", "raw", " · " + (e.ti || e.excerpt || e.d).slice(0, 44)));
      node.append(b);
    }
  }
  async function archive(all) {
    let m = panel("Archivo"),
      month = input("month", today().slice(0, 7)),
      q = input("search"),
      cal = el("div", "calendar"),
      out = el("div", "results"),
      tags = el("div", "chips"),
      pins = el("div", "chips");
    q.placeholder = "#etiqueta";
    m.bx.append(pins, month, cal, q, tags, out, m.close);
    if (!all && S.mine)
      m.bx.append(
        btn(null, "Toda la biblioteca", () => {
          m.ov.remove();
          archive(true);
        }),
      );
    let rows = all ? await libraryRows() : S.E;
    if (!rows) return (out.textContent = "Sin conexión");
    let labels = (e) =>
      [e.ti, e.st, e.t, e.cfg?.tags]
        .join(" ")
        .toLowerCase()
        .match(/#[\p{L}\p{N}_-]+/gu) || [];
    let link = (e) =>
      btn(
        "raw",
        e.d +
          " · " +
          (all ? (S.B.find((x) => x.id === e.book_id)?.title || "") + " · " : "") +
          (e.ti || e.t || "—").slice(0, 50),
        () => visit(e, m),
      );
    for (let e of rows.filter((e) => e.cfg?.pin)) pins.append(link(e));
    for (let tag of new Set(rows.flatMap(labels)))
      tags.append(
        btn("raw", tag, () => {
          q.value = tag;
          draw();
        }),
      );
    function draw() {
      let v = q.value.trim().toLowerCase(),
        list = rows.filter((e) => !v || labels(e).includes(v)),
        start = new Date(month.value + "-01T12:00:00");
      cal.replaceChildren();
      out.replaceChildren();
      if (month.value)
        for (
          let d = 1;
          d <= new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
          d++
        ) {
          let day = month.value + "-" + String(d).padStart(2, "0"),
            hits = list.filter((e) => e.d === day),
            b = btn(null, String(d), () => visit(hits[0], m));
          b.disabled = !hits.length;
          if (d === 1) b.style.gridColumnStart = ((start.getDay() + 6) % 7) + 1;
          b.style.setProperty("--heat", Math.min(0.55, 0.14 * hits.length));
          cal.append(b);
        }
      list.filter((e) => v || e.d.startsWith(month.value)).forEach((e) => out.append(link(e)));
    }
    month.onchange = q.oninput = draw;
    draw();
  }
  function intentions(e, touch) {
    let date = input("date", e.cfg.capsule),
      pin = input("checkbox"),
      tags = input("text", e.cfg.tags || "");
    let now = new Date();
    date.min = dstr(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
    pin.checked = !!e.cfg.pin;
    tags.placeholder = "#lectura #viaje";
    tags.maxLength = 160;
    tags.oninput = () => {
      e.cfg.tags = tags.value;
      touch();
    };
    pin.onchange = () => {
      if (pin.checked && S.E.filter((x) => x.id !== e.id && x.cfg?.pin).length >= 3) {
        pin.checked = false;
        return alert("Máximo tres cintas.");
      }
      e.cfg.pin = pin.checked;
      touch();
    };
    date.onchange = () => {
      if (date.value && !date.validity.valid) {
        date.value = e.cfg.capsule || "";
        return alert("Revisa las fechas.");
      }
      e.cfg.capsule = date.value;
      touch();
    };
    function later(n) {
      let y = now.getFullYear(),
        m = now.getMonth() + n;
      date.value = dstr(new Date(y, m, Math.min(now.getDate(), new Date(y, m + 1, 0).getDate())));
      date.onchange();
    }
    return fold(
      "Cintas, etiquetas y cápsulas",
      lab("Fijar con cinta", pin),
      lab("Etiquetas", tags),
      lab("Recordar en una fecha o cumpleaños", date),
      btn(null, "En un mes", () => later(1)),
      btn(null, "En un año", () => later(12)),
    );
  }
  function localExists(key) {
    try {
      return !!localStorage.getItem(key);
    } catch {
      return false;
    }
  }
  function queueStatus() {
    let box = root.querySelector(".pending");
    if (!box) return;
    let count =
      S.E.filter((e) => e._d || e._s || e._conflict || (e.id && localExists("pd:" + e.id))).length +
      Number(!!ld("pd:n" + S.bk.id));
    box.textContent = count ? "Pendientes · " + count : navigator.onLine ? "" : "Sin conexión";
    box.hidden = !box.textContent;
  }
  addEventListener("offline", queueStatus);
  addEventListener("online", queueStatus);
  root.addEventListener("beforeinput", (ev) => {
    if (ev.target.matches("textarea")) {
      if (ev.inputType === "insertFromPaste") snd("paste");
      else if (ev.inputType?.startsWith("delete")) snd("erase");
    }
  });

  // Voz. El navegador decodifica el formato nativo de MediaRecorder.
  // Se conservan 120 ms a cada lado de la voz, sin cortar pausas internas.
  function uploadError(x) {
    return /413|415|mime|format|size|large|limit/i.test(
      [x.status, x.statusCode, x.message].join(" "),
    )
      ? "Tamaño o formato no admitido. Fotos JPG, PNG, GIF, WebP o AVIF hasta 20 MB. Voz WAV hasta 12 MB."
      : "No se pudo subir. Revisa la conexión y los permisos de Storage.";
  }
  function encodeVoice(buffer) {
    let a = buffer.getChannelData(0),
      rate = buffer.sampleRate,
      start = 0,
      end = a.length;
    while (start < end && Math.abs(a[start]) < 0.012) start++;
    if (start === end) return null;
    while (end > start && Math.abs(a[end - 1]) < 0.012) end--;
    a = a.subarray(Math.max(0, start - Math.floor(0.12 * rate)), end + Math.floor(0.12 * rate));
    let bytes = a.length * 2,
      v = new DataView(new ArrayBuffer(44 + bytes)),
      bars = Array(32).fill(0);
    function ascii(p, s) {
      [...s].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0)));
    }
    ascii(0, "RIFF");
    ascii(8, "WAVEfmt ");
    ascii(36, "data");
    for (let [p, x] of [
      [4, 36 + bytes],
      [16, 16],
      [24, rate],
      [28, rate * 2],
      [40, bytes],
    ])
      v.setUint32(p, x, true);
    for (let [p, x] of [
      [20, 1],
      [22, 1],
      [32, 2],
      [34, 16],
    ])
      v.setUint16(p, x, true);
    for (let i = 0; i < a.length; i++) {
      let k = Math.floor((i * 32) / a.length);
      bars[k] = Math.max(bars[k], Math.abs(a[i]));
      v.setInt16(44 + i * 2, cl(a[i], -1, 1) * 32767, true);
    }
    let peak = Math.max(...bars);
    return {
      blob: new Blob([v.buffer], { type: "audio/wav" }),
      meta: {
        bars: bars.map((x) => Math.round((x / peak) * 16)),
        seconds: Math.max(1, Math.round(a.length / rate)),
      },
    };
  }
  function duration(seconds) {
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  }
  let playing;
  function player(v) {
    let b = btn("voice"),
      icon = el("span", null, "▷"),
      wave = el("span", "wave"),
      sound;
    b.title = v.note || "Reproducir";
    b.setAttribute("aria-label", tr("Reproducir") + " " + duration(v.seconds));
    for (let h of Array.isArray(v.bars) ? v.bars.slice(0, 32) : []) {
      let bar = el("i");
      bar.style.height = cl(+h || 2, 2, 16) + "px";
      wave.append(bar);
    }
    b.append(icon, wave, el("span", null, duration(v.seconds)));
    b.onclick = async () => {
      if (sound && !sound.paused) {
        sound.pause();
        return;
      }
      b.disabled = true;
      try {
        if (!sound) {
          const blob=await vault.download(v.path,"audio/wav");
          if (!b.isConnected) return;
          sound = new Audio(URL.createObjectURL(blob));
          sound.onpause = () => (icon.textContent = "▷");
          let observer = new MutationObserver(() => {
            if (!b.isConnected) {
              observer.disconnect();
              sound.pause();
              URL.revokeObjectURL(sound.src);
              if (playing === sound) playing = null;
            }
          });
          observer.observe(root, { childList: true, subtree: true });
        }
        playing?.pause();
        playing = sound;
        await sound.play();
        icon.textContent = "Ⅱ";
      } catch {
        alert("No se pudo reproducir la nota.");
      } finally {
        b.disabled = false;
      }
    };
    return b;
  }
  function recorder(e, touch, actions) {
    let rec,
      stream,
      timer,
      pending,
      recBtn = btn(null, "Grabar"),
      retry = btn(null, "Guardar audio", upload),
      preview = el("audio"),
      discard = btn(null, "Descartar toma", () => {
        clearTake();
        note.value=e.cfg.voice?.note || "";
        msg.textContent="Toma descartada.";
        lock(false);
        show();
      }),
      note = input("text", e.cfg.voice?.note || ""),
      sample = el("div"),
      msg = el("p", "cap"),
      remove = btn(null, "Quitar nota", () => {
        if (!confirm("¿Quitar la nota de esta página?")) return;
        delete e.cfg.voice;
        note.value = "";
        show();
        touch();
      });
    preview.controls=true;
    preview.style.maxWidth="100%";
    let box = fold("Nota de voz · 90 s", sample, note, recBtn, preview, retry, discard, remove, msg);
    function clearTake() {
      pending=null;
      preview.pause();
      if (preview.src) URL.revokeObjectURL(preview.src);
      preview.removeAttribute("src");
      preview.load();
    }
    note.maxLength = 160;
    note.placeholder = "Contexto o transcripción";
    note.oninput = () => {
      if (e.cfg.voice && !pending) {
        e.cfg.voice = { ...e.cfg.voice, note: note.value };
        touch();
      }
    };
    function show() {
      sample.replaceChildren();
      remove.hidden = !e.cfg.voice || !!pending;
      recBtn.hidden=!!pending;
      retry.hidden = discard.hidden = preview.hidden = !pending;
      if (e.cfg.voice && !pending) sample.append(player(e.cfg.voice));
    }
    function lock(b) {
      for (let x of [...actions, recBtn, retry, discard, remove, note]) x.disabled = b;
      if (!b && pending) for (let x of actions.slice(1)) x.disabled = true;
    }
    function release() {
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    let observer = new MutationObserver(() => {
      if (!box.isConnected) {
        observer.disconnect();
        clearTake();
        release();
      }
    });
    observer.observe(root, { childList: true, subtree: true });
    async function upload() {
      if (!pending) return;
      lock(true);
      msg.textContent = "Subiendo…";
      try {
        let path=await vault.upload(pending.blob);
        if (!box.isConnected) return;
        e.cfg.voice = { ...pending.meta, path, note: note.value };
        clearTake();
        touch();
        msg.textContent = "";
      } catch (x) {
        msg.textContent = uploadError(x);
      } finally {
        lock(false);
        show();
      }
    }
    recBtn.onclick = async () => {
      if (rec?.state === "recording") {
        recBtn.disabled = true;
        rec.stop();
        release();
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        msg.textContent = "Micrófono no disponible. Usa HTTPS y un navegador compatible.";
        return;
      }
      lock(true);
      try {
        AC = audio() || AC;
        playing?.pause();
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!box.isConnected) return release();
        let chunks = [];
        rec = new MediaRecorder(stream);
        rec.ondataavailable = (ev) => {
          if (ev.data.size) chunks.push(ev.data);
        };
        rec.onstop = async () => {
          release();
          lock(true);
          recBtn.textContent = "Grabar";
          if (!box.isConnected) return;
          try {
            let data = await AC.decodeAudioData(await new Blob(chunks).arrayBuffer());
            pending = encodeVoice(data);
            if (!pending) throw Error();
            if (!box.isConnected) return clearTake();
            preview.src=URL.createObjectURL(pending.blob);
            msg.textContent=e.cfg.voice
              ? "La toma está en este dispositivo. Guardarla reemplazará la nota anterior."
              : "Escucha la toma antes de subirla.";
            lock(false);
            show();
          } catch {
            msg.textContent = "No se detectó voz o el audio no es compatible.";
            lock(false);
          }
        };
        rec.start();
        recBtn.textContent = "Detener";
        recBtn.disabled = false;
        msg.textContent = "Grabando…";
        timer = setTimeout(() => recBtn.click(), 90000);
      } catch {
        release();
        lock(false);
        msg.textContent = "Revisa el permiso del micrófono.";
      }
    };
    box.hasPending = () => !!pending;
    show();
    return box;
  }

  // Arranque: si faltan las claves de Supabase, avisa; si no, comprueba la sesión y muestra
  // la pantalla que toca (acceso, recuperar contraseña o diario).
  if (!sb) {
    msgScreen(
      "Configura la URL y la clave pública de Supabase en js/config.js.",
    );
    return;
  }
  // Error que Supabase deja en la dirección cuando un enlace del correo caducó o ya se usó.
  var hashErr = new URLSearchParams(location.hash.replace(/^#/, "")).get("error_code");
  addEventListener("pageshow",ev=>{ if (ev.persisted) location.reload(); });
  sb.auth.getSession().then(function (r) {
    S.user = r.data.session ? r.data.session.user : null;
    if (hashErr && !S.user) {
      history.replaceState(null, "", location.pathname + location.search);
      renderAuth(
        false,
        hashErr === "otp_expired"
          ? "El enlace caducó o ya se usó. Pide uno nuevo."
          : "No se pudo validar el enlace. Inténtalo de nuevo.",
      );
    } else if (recovering && S.user) renderRecovery();
    else route();
    // Reacciona a cambios de sesión (entrar, salir, recuperar contraseña) volviendo a cargar la pantalla.
    sb.auth.onAuthStateChange(function (ev, s) {
      var u = s ? s.user : null;
      if (ev === "SIGNED_OUT" || ev === "PASSWORD_RECOVERY" || (u && S.user && u.id !== S.user.id)) {
        sessionKey.forget();
      }
      if (ev === "PASSWORD_RECOVERY") {
        if (S.mine) return location.reload();
        recovering = true;
        S.user = u;
        setTimeout(renderRecovery, 0);
        return;
      }
      if (recovering) return;
      if ((u && u.id) !== (S.user && S.user.id)) {
        location.reload();
      }
    });
  });
})();
