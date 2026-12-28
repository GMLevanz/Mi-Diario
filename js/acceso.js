import { CFG, db, root, state } from "./config.js";
import { baseUrl, btn, el, msgScreen } from "./utilidades.js";

// ===== Acceso, registro y recuperación de contraseña =====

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
    return db.auth.resend({
      type: "signup",
      email: e,
      options: { emailRedirectTo: baseUrl() },
    });
  if (kind === "reset") return db.auth.resetPasswordForEmail(e, { redirectTo: baseUrl() });
  return db.auth.signInWithOtp({
    email: e,
    options: { emailRedirectTo: baseUrl() },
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
        db.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo: baseUrl() },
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
        var r = await db.auth.signUp({
          email: e,
          password: p,
          options: { emailRedirectTo: baseUrl() },
        });
        if (r.error) ms.textContent = authErr(r.error);
        else if (r.data.session) ms.textContent = "¡Listo! Entrando…";
        else if (r.data.user && r.data.user.identities && r.data.user.identities.length === 0)
          ms.textContent = "Ese correo ya tiene cuenta. Toca “Entrar”.";
        else renderSent(e, "signup");
      } else {
        var r2 = await db.auth.signInWithPassword({ email: e, password: p });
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
    el("p", "sub", "Escribe tu correo y te enviaremos un enlace para elegir una contraseña nueva."),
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
    var r = await db.auth.updateUser({ password: p });
    if (r.error) {
      ms.textContent = authErr(r.error);
      go.disabled = false;
      return;
    }
    // Por seguridad se cierran todas las sesiones y se pide entrar con la contraseña nueva.
    try {
      await db.auth.signOut({ scope: "global" });
    } catch (x) {}
    state.user = null;
    recovering = false;
    history.replaceState(null, "", baseUrl());
    renderAuth(false, "Contraseña cambiada. Entra con tu contraseña nueva.");
  };
}

// ===== Presentación y ejemplo =====

// Página pública de presentación («Pensamientos») para quien aún no ha entrado.
function landingIcon(name) {
  var paths = {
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

// ===== Inicio y cambios de sesión =====

function startSession(route) {
  // Comprobar la sesión antes de mostrar el diario o las pantallas de acceso.
  if (!db) {
    msgScreen("Falta conectar Supabase. Revisa la URL y la clave pública en js/config.js.");
    return;
  }

  // Error que Supabase deja en la dirección cuando un enlace del correo caducó o ya se usó.
  var hashErr = new URLSearchParams(location.hash.replace(/^#/, "")).get("error_code");
  db.auth.getSession().then(function (r) {
    state.user = r.data.session ? r.data.session.user : null;
    if (hashErr && !state.user) {
      history.replaceState(null, "", location.pathname + location.search);
      renderAuth(
        false,
        hashErr === "otp_expired"
          ? "El enlace caducó o ya se usó. Pide uno nuevo."
          : "No se pudo validar el enlace. Inténtalo de nuevo.",
      );
    } else if (recovering && state.user) renderRecovery();
    else route();
    // Reacciona a cambios de sesión (entrar, salir, recuperar contraseña) volviendo a cargar la pantalla.
    db.auth.onAuthStateChange(function (ev, s) {
      var u = s ? s.user : null;
      if (ev === "PASSWORD_RECOVERY") {
        recovering = true;
        state.user = u;
        setTimeout(renderRecovery, 0);
        return;
      }
      if (recovering) return;
      if ((u && u.id) !== (state.user && state.user.id)) {
        state.user = u;
        setTimeout(route, 0);
      }
    });
  });
}

export { landingIcon, renderLanding, startSession };
