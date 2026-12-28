import { root } from "./config.js";

// ===== Elementos y controles compartidos =====

// Crea un elemento HTML: etiqueta, clase (opcional) y texto (opcional).
function el(tag, className, text) {
  var element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = text;
  return element;
}

// Crea un botón (type=button) con clase, texto y la función que se ejecuta al pulsarlo.
function btn(className, text, onClick) {
  var button = el("button", className, text);
  if (className === "voiceNote") button.setAttribute("aria-label", "Ver contexto");
  button.type = "button";
  if (onClick) button.onclick = onClick;
  return button;
}

// Envuelve un control n dentro de una etiqueta con el texto t.
function labelField(t, n) {
  var l = el("label", null, t);
  l.appendChild(n);
  return l;
}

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

// Cuadros nativos para mantener el foco en la guía y las opciones.
function sheet(name, title) {
  const box = el("dialog", "sheet " + name);
  box.setAttribute("aria-label", title);
  box.onclose = () => box.remove();
  box.onclick = (ev) => {
    if (ev.target !== box) return;
    const r = box.getBoundingClientRect();
    if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom)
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

// Pantalla sencilla con un mensaje y, si se pide, un enlace «Ir al inicio».
function msgScreen(t, withLink) {
  root.replaceChildren();
  var p = el("p", "hint", t);
  root.appendChild(p);
  if (withLink) {
    var a = el("a", null, "Ir al inicio");
    a.href = baseUrl();
    var q = el("p", "hint");
    q.appendChild(a);
    root.appendChild(q);
  }
}

// ===== Fechas, colores y almacenamiento local =====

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
function baseUrl() {
  return location.origin + location.pathname;
}

// Espera «ms» milisegundos (se usa con await).
function sleep(ms) {
  return new Promise(function (r) {
    setTimeout(r, ms);
  });
}

// Convierte un objeto Date en «AAAA-MM-DD».
function dateKey(t) {
  return (
    t.getFullYear() +
    "-" +
    String(t.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(t.getDate()).padStart(2, "0")
  );
}

// Devuelve el color v si es un hexadecimal válido (#rrggbb); si no, el color d por defecto.
function validColor(v, d) {
  return /^#[0-9a-f]{6}$/i.test(v || "") ? v : d;
}

// Elige texto claro u oscuro según lo claro que sea el color de fondo h (para que se lea).
function contrastColor(h) {
  var n = parseInt(h.slice(1), 16),
    l = ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000;
  return l > 150 ? "#1d1b18" : "#d9d6cf";
}

// Lee un valor guardado en el dispositivo (localStorage); null si no existe o falla.
function readLocal(k) {
  try {
    return JSON.parse(localStorage.getItem(k));
  } catch (e) {
    return null;
  }
}

// Guarda un valor en el dispositivo (localStorage); si v es null, lo borra.
function writeLocal(k, v) {
  try {
    if (v == null) localStorage.removeItem(k);
    else localStorage.setItem(k, JSON.stringify(v));
  } catch (e) {}
}

function localTime(d) {
  return dateKey(d) + "T" + d.toTimeString().slice(0, 5);
}

// Limita el valor v al rango entre a y b.
function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

// Comprueba que una clave exista de verdad en un objeto (sin heredar propiedades).
function has(o, k) {
  return Object.prototype.hasOwnProperty.call(o, k);
}

function uploadError(x) {
  return /413|415|mime|format|size|large|limit/i.test([x.status, x.statusCode, x.message].join(" "))
    ? "Tamaño o formato no admitido. Fotos JPG, PNG, GIF, WebP o AVIF hasta 20 MB. Voz WAV hasta 12 MB."
    : "No se pudo subir. Revisa la conexión y los permisos de Storage.";
}

export {
  baseUrl,
  btn,
  choices,
  clamp,
  contrastColor,
  dateKey,
  el,
  fold,
  has,
  input,
  labelField,
  localTime,
  menuSheet,
  modal,
  msgScreen,
  panel,
  pick,
  readLocal,
  sheet,
  sleep,
  today,
  uploadError,
  validColor,
  writeLocal,
};
