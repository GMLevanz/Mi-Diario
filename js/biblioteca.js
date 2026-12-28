import { landingIcon, renderLanding } from "./acceso.js";
import { playSound, soundOn, stopRoom } from "./audio.js";
import { fetchSharedBooks, openShare } from "./compartir.js";
import {
  COVER_PALETTE,
  FONT_LABELS,
  FONT_SIZES,
  INK_PALETTE,
  PAPERS,
  YEAR,
  db,
  root,
  setCurrentBook,
  state,
} from "./config.js";
import { prompts, suggest } from "./editor.js";
import { exportAll, exportPdf, openImport } from "./exportar.js";
import { ensureSaved } from "./guardado.js";
import { alert, confirm, formatDate } from "./idioma.js";
import {
  bookAppearance,
  jump,
  newPage,
  openBook,
  quiet,
  remount,
  resetReader,
  setBookDepth,
  stage,
  titleScale,
} from "./lector.js";
import {
  baseUrl,
  btn,
  contrastColor,
  el,
  input,
  labelField,
  menuSheet,
  modal,
  msgScreen,
  panel,
  pick,
  readLocal,
  sheet,
  today,
  validColor,
  writeLocal,
} from "./utilidades.js";

// ===== Tutorial de bienvenida =====

// Una vez por cuenta y dispositivo para esta edición, incluso si ya vio la anterior.
function tourKey() {
  return "pd_onb:guia2:" + state.user.id;
}

function openTour() {
  const first = !state.books.length,
    book = currentBook(),
    key = tourKey(),
    cards = [
      [
        "feather",
        first ? "Bienvenido a Pensamientos" : "Qué bueno verte de nuevo",
        first
          ? "Te acompaño en tu primera página. Puedes saltarte esta guía y volver a ella desde la biblioteca."
          : "Te enseño dónde está cada cosa. Puedes omitir la guía y volver a abrirla cuando quieras.",
      ],
      [
        "journal",
        first ? "Elige tu primer cuaderno" : "Vuelve a tu cuaderno",
        first
          ? "Pulsa «Crear mi primer libro» y ponle un título. Si aún no sabes qué papel o tinta elegir, podrás cambiarlos después."
          : "Toca una portada para abrir el libro. Con «Escribir hoy» te llevo a la página de hoy de tu último libro abierto.",
      ],
      [
        "book",
        "Empieza con una frase",
        "Escribe sobre los renglones. Si te cuesta empezar, prueba la pregunta del día. Tus palabras se guardan mientras escribes.",
      ],
      [
        "photo",
        "El resto puede esperar",
        "En «editar» puedes guardar una foto o tu voz. Cuando quieras releer algo, abre «más» y elige «Encontrar páginas».",
      ],
    ];
  if (!first && !book)
    cards[1][2] =
      "Tus libros están cerrados. Puedes leerlos, reabrir uno desde «Opciones del libro» o empezar otro.";
  const box = sheet("tour", "Tutorial de bienvenida"),
    head = el("header"),
    count = el("span", "tn"),
    skip = btn("skip", "Omitir tutorial", () => finish(false)),
    card = el("section", "tourCard"),
    row = el("footer"),
    dots = el("div", "dots"),
    back = btn(null, "Anterior", () => go(-1)),
    next = btn("enter", "Siguiente", () => go(1));
  let n = 0;
  head.append(count, skip);
  row.append(back, dots, next);
  card.setAttribute("aria-live", "polite");
  card.setAttribute("aria-atomic", "true");
  box.append(head, card, row);
  box.oncancel = () => writeLocal(key, 1);
  box.onclose = () => {
    box.remove();
  };
  function finish(start) {
    writeLocal(key, 1);
    box.close();
    if (start) {
      if (first || book) writeToday();
    }
  }

  function go(dir) {
    if (n + dir < 0) return;
    if (n + dir >= cards.length) return finish(true);
    n += dir;
    draw();
    next.focus();
  }

  function draw() {
    const [icon, title, copy] = cards[n];
    count.textContent = "Paso " + (n + 1) + " de " + cards.length;
    card.replaceChildren(landingIcon(icon), el("h2", null, title), el("p", null, copy));
    dots.replaceChildren(...cards.map((_, i) => el("i", i === n ? "on" : null)));
    back.disabled = n === 0;
    next.textContent =
      n < cards.length - 1
        ? "Siguiente"
        : first
          ? "Crear mi primer libro"
          : book
            ? "Escribir hoy"
            : "Mi biblioteca";
  }
  box.onkeydown = (ev) => {
    if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
      ev.preventDefault();
      go(ev.key === "ArrowLeft" ? -1 : 1);
    }
  };
  draw();
  box.showModal();
  next.focus();
}

// ===== Sesión, enlaces compartidos y carga de libros =====

// Decide qué mostrar según la dirección y la sesión:
//  ?b=...  -> un libro compartido (se abre directamente)
//  ?u=...  -> el diario público de otra persona
//  sin datos y con sesión -> tu propio diario (se crea tu perfil la primera vez)
//  sin sesión -> la página de presentación
async function route() {
  msgScreen("Cargando…");
  stopRoom();
  quiet(false);
  resetReader();
  state.book = null;
  state.pages = [];
  state.books = [];
  state.isOwner = false;
  var params = new URLSearchParams(location.search),
    bid = params.get("b"),
    slug = params.get("u"),
    p = null,
    r;
  state.preview = params.get("preview") === "1";
  if (bid || slug) {
    state.profile = null;
    r = await fetchSharedBooks(bid, slug);
    if (r.error || !r.data?.length)
      return msgScreen(
        r.error ? "No se pudo conectar." : "Este libro no existe o ya no está compartido.",
        true,
      );
    state.books = r.data;
    if (state.books.length === 1) return openBook(state.books[0]);
    return library();
  }
  try {
    if (state.user) {
      r = await db.from("profiles").select("*").eq("id", state.user.id).maybeSingle();
      if (r.error) {
        msgScreen("No se pudo leer tu perfil (" + r.error.message + ").");
        return;
      }
      p = r.data;
      if (!p) {
        var ins = await db
          .from("profiles")
          .insert({
            id: state.user.id,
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
  var q = await db.from("books").select("*").eq("user_id", p.id).order("created_at");
  if (q.error) {
    msgScreen(
      "No se pudieron cargar los libros (" +
        q.error.message +
        "). ¿Ejecutaste migration.sql en Supabase?",
    );
    return;
  }
  state.profile = p;
  state.books = q.data || [];
  state.isOwner = !!state.user && state.user.id === p.id;
  if (!state.isOwner && state.books.length === 1) {
    openBook(state.books[0]);
    return;
  }
  library();
  if (state.isOwner && !readLocal(tourKey())) openTour();
}

// ===== Biblioteca y escritura del día =====

// Biblioteca: estantería con los libros del diario (crear, abrir, ordenar, compartir).
function library() {
  stopRoom();
  quiet(false);
  resetReader();
  state.book = null;
  state.pages = [];
  root.replaceChildren();
  var w = el("main", "lib"),
    h = el("header"),
    sh = el("div", "shelf"),
    ft = el("div", "bar");
  h.append(el("h1", null, state.isOwner ? "Mi biblioteca" : "Biblioteca"));
  // Fecha de hoy y número de libros; y, si hay un libro abierto antes, acceso directo para continuar.
  if (state.isOwner) {
    h.appendChild(
      el(
        "p",
        "sub",
        formatDate(today()) +
          " · " +
          state.books.length +
          (state.books.length === 1 ? " libro" : " libros"),
      ),
    );
    var lastB = state.user ? readLocal("pd_last:" + state.user.id) : null;
    state.books.forEach(function (x) {
      if (x.id === lastB && !x.closed)
        h.appendChild(
          btn("acc cont", "continuar: «" + x.title + "»", function () {
            openBook(x);
          }),
        );
    });
  }
  // Cada portada agrupa sus acciones en un solo menú.
  state.books.forEach(function (b) {
    var v = el("div", "vol" + (b.closed ? " shut" : "")),
      cv = validColor(b.cover, "#0b0b0b"),
      c = btn("bkc", null, function () {
        openBook(b);
      });
    setBookDepth(c, b.count ?? b.entries?.[0]?.count);
    c.style.backgroundColor = cv;
    c.style.color = contrastColor(cv);
    c.setAttribute("aria-label", "Abrir «" + b.title + "»" + (b.closed ? " (cerrado)" : ""));
    var bt = el("span", "bt", b.title);
    bt.style.zoom = titleScale(b.title);
    c.append(bt, el("span", "ba", b.author), el("span", "by", String(b.year)));
    if (b.closed) c.appendChild(el("span", "bs", "cerrado"));
    v.appendChild(c);
    if (state.isOwner) {
      const a = el("div", "acts");
      a.append(
        btn(null, "Opciones del libro", () =>
          bookOptions(state.books.find((x) => x.id === b.id) || b),
        ),
      );
      v.append(a);
    }
    sh.appendChild(v);
  });
  // Tarjeta «+ nuevo libro» (solo en tu propia biblioteca).
  if (state.isOwner) {
    var nv = el("div", "vol new");
    nv.appendChild(
      btn("bkc", "+ nuevo libro", function () {
        openBookEditor(null);
      }),
    );
    sh.appendChild(nv);
  }
  if (state.isOwner)
    ft.append(
      btn(null, "Archivo", () => archive(true)),
      btn(null, "Guía", openTour),
      btn(null, "Preferencias", libraryOptions),
    );
  else {
    var a2 = el(
      "a",
      "acc",
      state.user && !state.preview ? "ir a mi diario" : "crear mi propio diario",
    );
    a2.href = baseUrl();
    ft.appendChild(a2);
  }
  const desk = el("section", "desk");
  desk.append(sh);
  if (state.isOwner) desk.append(dailyNote());
  w.append(h, desk, ft);
  root.appendChild(w);
  if (state.isOwner) {
    let corner = el("div", "whisper memories");
    h.append(corner);
    memories(corner);
  }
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
        playSound("tap");
        libraryOptions();
      },
    ],
    ["descargar todo", exportAll],
    ["importar copia", openImport],
    [
      "salir",
      async () => {
        await db.auth.signOut();
        location.href = baseUrl();
      },
    ],
  ]);
}

function bookOptions(b) {
  menuSheet("Opciones del libro", [
    ["editar", !b.closed && (() => openBookEditor(b))],
    ["compartir", () => openShare(b)],
    ["pdf", () => exportPdf(b)],
    [b.closed ? "reabrir" : "cerrar", () => toggleClose(b)],
  ]);
}

function currentBook() {
  const id = readLocal("pd_last:" + state.user.id);
  return state.books.find((b) => b.id === id && !b.closed) || state.books.find((b) => !b.closed);
}

async function writeToday(question, book = currentBook()) {
  if (!book) return openBookEditor(null, { question });
  await openBook(book);
  if (!stage?.isConnected || state.book !== book) return;
  const day = today();
  let k = state.pages.length - 1;
  while (k >= 0 && state.pages[k].d !== day) k--;
  if (k < 0) await newPage();
  else {
    jump(k);
    const page = stage.querySelector('textarea[aria-label="Página ' + (k + 1) + '"]');
    if (page) {
      page.focus();
      page.setSelectionRange(page.value.length, page.value.length);
    }
  }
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
      currentBook()
        ? "Escribir hoy"
        : state.books.length
          ? "+ nuevo libro"
          : "Crear mi primer libro",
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
  var r = await db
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
  playSound(b.closed ? "sealed" : "close");
  setCurrentBook(r.data);
  library();
}

// Ventana para crear un libro (b = null) o cambiar sus ajustes: título, autor, año,
// portada, papel, letra y tinta. También permite eliminar el libro (con doble confirmación).
function openBookEditor(b, guided) {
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
  Object.keys(FONT_SIZES).forEach(function (f) {
    var o = el("option", null, FONT_LABELS[f]);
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
  var cv = pick(p, "cover", COVER_PALETTE, sw("Portada")),
    ik = pick(p, "ink", INK_PALETTE, sw("Tinta")),
    pp = pick(p, "paper", Object.keys(PAPERS), function (v) {
      return el("button", "seg", PAPERS[v]);
    });
  cc.type = ci.type = "color";
  cc.value = validColor(p.cover, "#0b0b0b");
  ci.value = validColor(p.ink, "#243044");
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
  dx.hidden = neu;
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
        cover: validColor(p.cover, "#0b0b0b"),
        paper: p.paper,
        font: p.font,
        ink: validColor(p.ink, "#243044"),
      },
      r = neu
        ? await db
            .from("books")
            .insert(Object.assign({ user_id: state.user.id, look: bookAppearance() }, f))
            .select("*")
            .single()
        : await db.from("books").update(f).eq("id", b.id).select("*").single();
    if (r.error) {
      fm.textContent = "No se pudo guardar.";
      sv.disabled = false;
      return;
    }
    m.ov.remove();
    if (neu) {
      playSound("new");
      state.books.push(r.data);
      if (guided) await writeToday(guided.question, r.data);
      else library();
    } else {
      setCurrentBook(r.data);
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
    var r = await db.from("books").delete().eq("id", b.id);
    if (r.error) {
      fm.textContent = "No se pudo eliminar.";
      return;
    }
    playSound("crumple");
    state.books = state.books.filter(function (x) {
      return x.id !== b.id;
    });
    m.ov.remove();
    library();
  };
  row.append(sv, cx, dx);
  m.bx.append(
    el("h2", null, neu ? "Nuevo libro" : "Ajustes del libro"),
    labelField("Título", tt),
    labelField("Autor", au),
    labelField("Año (pasado, actual o futuro)", yr),
    labelField("Color de portada", cv.row),
    labelField("Papel", pp.row),
    labelField("Letra", fs),
    labelField("Color de tinta", ik.row),
    fm,
    row,
  );
  tt.focus();
}

// ===== Archivo, búsquedas y recuerdos =====

async function libraryRows() {
  let rows = [],
    user = state.user?.id;
  for (let n = 0; user && state.isOwner && user === state.user?.id; n += 1000) {
    let r = await db
      .from("entries")
      .select("id,book_id,d,ti,st,t,cfg")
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
  if (state.isOwner && !(await ensureSaved())) return;
  m?.ov.remove();
  if (e.book_id && e.book_id !== state.book?.id) {
    let b = state.books.find((b) => b.id === e.book_id);
    if (!b) return;
    await openBook(b);
  }
  let k = state.pages.findIndex((x) => x === e || x.id === e.id);
  if (k >= 0) jump(k);
}

async function memories(node) {
  const now = today(),
    { data } = await db.rpc("pd_memories", { day_key: now });
  if (!data || !node.isConnected) return;
  state.books.forEach((b, k) => {
    b.count = data.counts?.[b.id] || 0;
    let c = root.querySelectorAll(".vol .bkc")[k];
    if (c) setBookDepth(c, b.count);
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
  if (!all && state.isOwner)
    m.bx.append(
      btn(null, "Toda la biblioteca", () => {
        m.ov.remove();
        archive(true);
      }),
    );
  let rows = all ? await libraryRows() : state.pages;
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
        (all ? (state.books.find((x) => x.id === e.book_id)?.title || "") + " · " : "") +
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
      for (let d = 1; d <= new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate(); d++) {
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

export { archive, library, openBookEditor, route };
