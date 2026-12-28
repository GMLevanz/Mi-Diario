import { ambience, playSound, player } from "./audio.js";
import { archive, library, openBookEditor } from "./biblioteca.js";
import { fetchSharedBooks, notes, openShare, watchBook } from "./compartir.js";
import { FONT_SIZES, db, root, setCurrentBook, state } from "./config.js";
import { collections, openPageEditor, scratch, suggest } from "./editor.js";
import { exportPdf } from "./exportar.js";
import { backgroundElement, isDiaryImage, photoElement } from "./fotos.js";
import {
  ensureSaved,
  fetchPages,
  flushLive,
  historyView,
  queueStatus,
  remember,
  restorePending,
  savePage,
  savePagePair,
  scheduleSave,
  showSaveStatus,
} from "./guardado.js";
import { alert, confirm, formatDate, tr } from "./idioma.js";
import {
  baseUrl,
  btn,
  clamp,
  contrastColor,
  el,
  labelField,
  menuSheet,
  modal,
  msgScreen,
  panel,
  readLocal,
  today,
  validColor,
  writeLocal,
} from "./utilidades.js";

// ===== Estado y ciclo de vida del lector =====

// En pantallas estrechas se muestra una página. En las demás, dos.
// pageIndex identifica la primera página visible. busy bloquea giros simultáneos.
var mobileQuery = matchMedia("(max-width:760px)"),
  single = mobileQuery.matches,
  pageIndex = 0,
  busy = false,
  stage,
  cover,
  spread,
  leftSlot,
  rightSlot,
  hint,
  bar,
  prevButton,
  pageCounter,
  nextButton;

// El marco del lector escala las hojas y las fotografías como una unidad.
var readerFrame = null;

function resetReader() {
  stage = null;
  readerFrame = null;
}

function initReader() {
  if (document.fonts && document.fonts.load) {
    document.fonts
      .load('400 25px "Caveat"', "M")
      .then(function (faces) {
        caveatReady = faces.length > 0;
        if (readerFrame) measureText();
      })
      .catch(function () {
        // Si la fuente local falla, conservar la medición en em.
      });
  }

  addEventListener("resize", fitStage);
  addEventListener("resize", function () {
    if (readerFrame) measureText();
  });
  if (document.fonts && document.fonts.addEventListener)
    document.fonts.addEventListener("loadingdone", function () {
      measureText();
    });
  addEventListener("load", function () {
    measureText();
  });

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
    if (ev.key === "n" && state.isOwner && !state.book.closed) newPage();
    if (ev.key === "ArrowRight") turnPage(1);
    if (ev.key === "ArrowLeft") turnPage(-1);
  });

  // Si cambia el tamaño de pantalla entre móvil y ancho, cambia entre una y dos páginas.
  mobileQuery.addEventListener("change", function () {
    single = mobileQuery.matches;
    pageIndex = alignPage(pageIndex);
    if (stage) {
      stage.classList.toggle("one", single);
      renderPages();
    }
  });

  document.getElementById("leaveQuiet").onclick = () => quiet(false);
}

// ===== Calibración de la letra y los renglones =====

// En Caveat regular la M avanza 720 de 1000 unidades. Medimos diez letras
// a 25 px (180 px) y un renglón, sin la escala del libro ni ajustes previos.
var caveatReady = false,
  textProbe;
var textObserver =
  window.ResizeObserver &&
  new ResizeObserver(function () {
    if (readerFrame && textProbe.isConnected) measureText();
  });

function calibrateText() {
  if (!readerFrame) return;
  if (!textProbe) {
    textProbe = el("div", "tx", "MMMMMMMMMM");
    textProbe.style.cssText =
      "position:absolute;visibility:hidden;left:0;top:0;white-space:nowrap;" +
      "font-family:Caveat;font-weight:400;font-kerning:none;letter-spacing:0;" +
      "--fs:25px;--lh:32px;--font-factor:1;--line-factor:1";
    // Detectar cambios tardíos del navegador sin observar el texto ya corregido.
    if (textObserver) textObserver.observe(textProbe);
  }
  textProbe.style.width = caveatReady ? "max-content" : "1em";
  if (!textProbe.isConnected) root.appendChild(textProbe);
  var size = textProbe.getBoundingClientRect();
  if (!size.width || !size.height) return;
  root.style.setProperty("--font-factor", (caveatReady ? 180 : 25) / size.width);
  root.style.setProperty("--line-factor", 32 / size.height);
}

// Medir la línea base para alinear la letra con los renglones.
function measureText() {
  calibrateText();
  var probe = el("div", "tx"),
    marker = document.createElement("span");
  probe.style.cssText = "position:absolute;visibility:hidden;left:0;top:0;width:200px";
  marker.style.cssText = "display:inline-block;width:0;height:0";
  probe.append("Hg", marker);
  root.appendChild(probe);
  var baseline = Math.round(
    marker.getBoundingClientRect().bottom - probe.getBoundingClientRect().top,
  );
  probe.remove();
  root.style.setProperty("--bl", baseline + "px");
}

// Aplica al libro su tipografía, tamaño de letra, tinta y color de portada
// como variables CSS, y vuelve a medir cuando la fuente termina de cargar.
function applyBookTheme(p) {
  var f = FONT_SIZES[p.font] ? p.font : "Caveat";
  root.style.setProperty(
    "--hf",
    f === "Newsreader" ? '"Newsreader",Georgia,serif' : '"' + f + '","Segoe Script",cursive',
  );
  applyAppearance(f);
  root.style.setProperty("--pen", p.ink);
  root.style.setProperty("--cv", p.cover);
  measureText();
  if (document.fonts && document.fonts.load)
    document.fonts.load(FONT_SIZES[f] + 'px "' + f + '"').then(measureText, measureText);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measureText);
  setTimeout(measureText, 700);
}

// Mide, con una página invisible, el ancho útil de texto y cuántos renglones (de 32 px) caben en una hoja.
function pageGeometry() {
  var wrapper = el("div"),
    sheetElement = el("div", "page"),
    content = el("div", "pb p-plain");
  wrapper.style.cssText = "position:absolute;visibility:hidden;width:var(--pw);height:var(--ph)";
  sheetElement.appendChild(content);
  wrapper.appendChild(sheetElement);
  root.appendChild(wrapper);
  var style = getComputedStyle(content),
    geometry = {
      pw: wrapper.offsetWidth,
      w: content.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
      n: Math.floor(
        (content.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)) /
          32,
      ),
    };
  wrapper.remove();
  return geometry;
}

// ===== Apariencia del libro =====

// La apariencia se guarda en el libro. El dueño importa una vez sus ajustes antiguos.
var TONES = ["claro", "hueso", "noche"];

// Lee la apariencia guardada: tono del papel ("" = el del libro), cambio de tamaño de letra (-4 a 4 px) y margen lateral (16 a 48 px; 0 = el original, 29).
function bookAppearance() {
  var l = state.book?.look || (state.isOwner ? readLocal("pd_look") : null) || {};
  return {
    tone: TONES.indexOf(l.tone) > -1 ? l.tone : "",
    fs: l.fs ? clamp(Math.round(+l.fs) || 0, -4, 4) : 0,
    mx: l.mx ? clamp(Math.round(+l.mx) || 0, 16, 48) : 0,
  };
}

// Aplica la apariencia como variables CSS: tono del papel, tamaño de letra y margen.
function applyAppearance(f) {
  var l = bookAppearance();
  root.dataset.tone = l.tone;
  root.style.setProperty("--fs", FONT_SIZES[f] + l.fs + "px");
  if (l.mx) root.style.setProperty("--mx", l.mx + "px");
  else root.style.removeProperty("--mx");
}

// Ventana de apariencia, con botón para volver al original.
function openAppearance() {
  var m = modal(),
    tone = el("select"),
    fs = el("input"),
    mx = el("input"),
    fv = el("span", "val"),
    mv = el("span", "val"),
    f = state.book && FONT_SIZES[state.book.font] ? state.book.font : "Caveat",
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
    var l = bookAppearance();
    tone.value = l.tone;
    fs.value = l.fs;
    mx.value = l.mx || 29;
    fv.textContent = FONT_SIZES[f] + l.fs + " px";
    mv.textContent = (l.mx || 29) + " px";
  }
  // Guarda y aplica lo elegido; «redraw» vuelve a dibujar las páginas (al soltar el control).
  function change(redraw) {
    var mxv = +mx.value;
    state.book.look = { tone: tone.value, fs: +fs.value, mx: mxv === 29 ? 0 : mxv };
    if (redraw) saveAppearance(state.book);
    if (state.book) {
      applyAppearance(f);
      measureText();
      if (redraw) renderPages();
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
      state.book.look = {};
      saveAppearance(state.book);
      if (state.book) {
        applyAppearance(f);
        measureText();
        renderPages();
      }
      sync();
    }),
    btn(null, "Cerrar", function () {
      m.ov.remove();
    }),
  );
  m.bx.append(
    el("h2", null, "Apariencia"),
    labelField("Papel", tone),
    labelField("Tamaño de letra", fs),
    fv,
    labelField("Margen", mx),
    mv,
    el("p", "fmsg", "La apariencia se guarda en este libro y se comparte con sus lectores."),
    row,
  );
  sync();
}

let savingLook = Promise.resolve();

function saveAppearance(b) {
  let look = b.look;
  savingLook = savingLook.then(async () => {
    let r = await db.from("books").update({ look }).eq("id", b.id).select("id").single();
    if (r.error) alert("No se pudo guardar.");
  });
}

// ===== Escala del lector y cambios de pantalla =====

// Escala el libro (440 px una página, 880 px dos) para que quepa en la ventana sin cortarse.
function fitStage() {
  if (!readerFrame) return;
  var singlePage = mobileQuery.matches,
    naturalWidth = (singlePage ? 440 : 880) + 18,
    naturalHeight = 698,
    scale = Math.min(1, (innerWidth - 24) / naturalWidth, (innerHeight * 0.74) / naturalHeight);
  root.style.setProperty(
    "--reader-top",
    Math.max(36, (innerHeight - naturalHeight * scale - 158) / 2) + "px",
  );
  readerFrame.style.width = naturalWidth * scale + "px";
  readerFrame.style.height = naturalHeight * scale + "px";
  readerFrame.firstChild.style.cssText =
    "position:absolute;left:0;top:0;transform-origin:0 0;transform:scale(" +
    scale +
    ");width:" +
    naturalWidth +
    "px";
}

// Factor de reducción para que un título largo quepa en la portada (entre 0,55 y 1).
function titleScale(t) {
  return Math.max(0.55, Math.min(1, 1 - ((t || "").length - 14) * 0.02));
}

function setBookDepth(node, n) {
  node.style.setProperty("--edge", Math.min(10, 2 + Math.sqrt(n || 0) * 0.62) + "px");
}

// Abre un libro: carga sus páginas, dibuja el lector, aplica su tema y muestra la primera hoja.
async function openBook(b) {
  msgScreen("Cargando…");
  if (!state.isOwner && (!b.pages || !new URLSearchParams(location.search).get("b"))) {
    let r = await fetchSharedBooks(b.id);
    if (!r.data?.length) return msgScreen("Este libro no existe o ya no está compartido.", true);
    b = r.data[0];
  }
  state.book = b;
  if (state.isOwner && !b.look) {
    b.look = bookAppearance();
    saveAppearance(b);
  }
  if (state.isOwner && state.user) writeLocal("pd_last:" + state.user.id, b.id); // para «continuar» en la biblioteca
  var q = state.isOwner ? await fetchPages(b.id) : { data: b.pages };
  if (q.error) {
    msgScreen("No se pudieron cargar las páginas (" + q.error.message + ").");
    return;
  }
  state.pages = q.data;
  if (state.isOwner && !b.closed) restorePending();
  b.count = state.pages.length;
  mount();
  applyBookTheme(b);
  pageIndex = 0;
  renderPages();
}

// Recarga las páginas del libro desde el servidor y vuelve a la página fid (si existe).
async function reloadPages(fid) {
  let current = state.book;
  var q = await fetchPages(current.id);
  if (current !== state.book) return;
  if (q.error) {
    renderPages();
    showSaveStatus("Sin conexión");
    return;
  }
  state.pages = q.data;
  state.book.count = state.pages.length;
  setBookDepth(stage, state.pages.length);
  var k = -1;
  state.pages.forEach(function (x, n) {
    if (x.id === fid) k = n;
  });
  pageIndex = k >= 0 ? alignPage(k) : Math.min(pageIndex, lastPageIndex());
  renderPages();
}

// Fecha de la página que se está viendo (o de hoy si no hay).
function pageDay() {
  var e = state.pages[Math.min(pageIndex + (single ? 0 : 1), state.pages.length - 1)];
  return e ? e.d : today();
}

// ===== Escritura directa sobre la hoja =====

// Alto libre (múltiplo de 32 px) que le queda a la zona de escritura dentro de la hoja.
function roomOf(ta, e) {
  var pb = ta.parentNode,
    c = getComputedStyle(pb),
    ph = 0;
  return Math.floor((pb.clientHeight - parseFloat(c.paddingBottom) - ph - ta.offsetTop) / 32) * 32;
}

// Ajusta la altura del cuadro de texto a su contenido, en renglones de 32 px. Devuelve la altura del contenido.
function resizeTextarea(ta, e) {
  ta.style.minHeight = "0";
  ta.style.height = "0";
  var h = ta.scrollHeight;
  ta.style.height = Math.max(32, Math.ceil(h / 32) * 32) + "px";
  ta.style.minHeight = Math.max(0, roomOf(ta, e)) + "px";
  return h;
}

// Crea el cuadro de escritura de la página k. Recupera un borrador guardado en el
// dispositivo si es más reciente que el del servidor, y detecta si el texto ya desborda.
function liveTextarea(k, e) {
  var ta = el("textarea", "tx live"),
    dr = e?.id ? readLocal("pd:" + e.id) : null;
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
    let current = state.pages[k],
      height = resizeTextarea(ta, current);
    if (current?._spill && !ta.readOnly) {
      delete current._spill;
      if (height > roomOf(ta, current) + 1) fitLive(k, ta, true);
    }
  }, 0);
  // Al escribir o pegar: ignora eventos de cuadros que ya no están en pantalla
  // (el navegador puede dispararlos tras redibujar la página) y reparte el texto.
  ta.oninput = function () {
    if (!ta.isConnected || ta.readOnly) return;
    if (state.pages[k]?._conflict) {
      ta.value = state.pages[k].t;
      historyView();
      return;
    }
    if (ta.value) root.querySelector(".suggest")?.replaceChildren();
    if (!state.pages[k])
      state.pages[k] = {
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

// Reparte el texto de la página k cuando no cabe:
//  1) si cabe, solo programa el guardado
//  2) si no, busca por bisección cuánto texto cabe y corta en un espacio o salto de línea
//  3) lo que sobra pasa al principio de la página siguiente (o a una página nueva)
//  4) lleva el cursor a donde quedó. «quiet» = sin mover el cursor ni guardar.
// La primera línea ignora llamadas de cuadros desconectados: así un pegado largo
// rellena esta página y continúa en las siguientes en vez de moverse entero a una nueva.
function fitLive(k, ta, quiet) {
  if (!ta.isConnected) return;
  var e = state.pages[k],
    cp = ta.selectionStart,
    room = roomOf(ta, e),
    oi = pageIndex;
  e.t = ta.value;
  var h = resizeTextarea(ta, e);
  if (h <= room + 1 || room < 32) {
    ta._v = ta.value;
    if (!quiet) scheduleSave(e);
    return;
  }
  var s = ta.value,
    lo = 0,
    hi = s.length;
  ta.style.minHeight = "0";
  while (lo < hi) {
    var m = (lo + hi + 1) >> 1;
    ta.value = s.slice(0, m);
    ta.style.height = "0";
    if (ta.scrollHeight <= room + 1) lo = m;
    else hi = m - 1;
  }
  var c = Math.max(s.lastIndexOf(" ", lo), s.lastIndexOf("\n", lo));
  if (c > 0 && c < lo && lo - c < 30) lo = c + 1;
  var rest = s.slice(lo),
    tail = rest.replace(/^\s+/, ""),
    sk = rest.length - tail.length,
    nx = state.pages[k + 1],
    same =
      nx &&
      nx.d === e.d &&
      !nx._conflict &&
      !(nx.id && !nx._d && !nx._s && readLocal("pd:" + nx.id)),
    ne;
  ta.value = s.slice(0, lo).replace(/\s+$/, "");
  e.t = ta.value;
  ta._v = ta.value;
  if (same) {
    ne = nx;
    if (tail) nx.t = tail + (nx.t ? "\n" + nx.t : "");
  } else {
    ne = {
      id: null,
      d: e.d,
      ti: "",
      st: "",
      t: tail,
      img: null,
      photos: [],
      cfg: { nodate: true },
    };
    state.pages.splice(k + 1, 0, ne);
  }
  ne._spill = true;
  var tg = !quiet && cp > lo ? k + 1 : k,
    cpos = cp > lo ? Math.max(0, cp - lo - sk) : Math.min(cp, e.t.length);
  if (quiet) keepFocus(renderPages);
  else {
    pageIndex = alignPage(tg);
    renderPages();
    var t2 = stage.querySelector('textarea[aria-label="Página ' + (tg + 1) + '"]');
    if (t2) {
      t2.focus();
      t2.setSelectionRange(cpos, cpos);
    }
    if (oi !== pageIndex) {
      playSound("page");
      flipVis(oi, pageIndex);
    }
  }
  savePagePair(e, ne);
}

// Añade una página en blanco al final y pone el cursor en ella.
async function newPage() {
  if ((state.book.done_days || []).includes(today()) && !(await finishDay(today()))) return;
  playSound("new");
  var k = state.pages.length;
  pageIndex = single ? k : alignPage(k);
  if (!stage.classList.contains("open")) {
    stage.classList.add("open");
    bar.hidden = false;
    hint.hidden = true;
  }
  renderPages();
  var t = stage.querySelector('textarea[aria-label="Página ' + (k + 1) + '"]');
  if (t) t.focus();
}

// ===== Montaje del libro y navegación =====

// Cuántas páginas avanza cada giro: 1 en móvil, 2 con el libro abierto.
function pageStep() {
  return single ? 1 : 2;
}

// Ajusta un índice al comienzo de su hoja: con el libro abierto, a la página izquierda (par).
function alignPage(k) {
  return single ? k : k & ~1;
}

// Índice de la última hoja del libro.
function lastPageIndex() {
  return alignPage(Math.max(0, state.pages.length - 1));
}

// La vista previa y el enlace compartido muestran la misma página que el editor.
// Solo el propietario puede escribir en un libro abierto.
function page(index, side, preview) {
  var entry = preview || state.pages[index],
    editable =
      state.isOwner &&
      !state.book.closed &&
      !preview &&
      index >= 0 &&
      (!!entry ||
        (index === state.pages.length && !(state.book.done_days || []).includes(today()))),
    paper = (entry && entry.cfg && entry.cfg.paper) || state.book.paper,
    sheetElement = el("div", "page " + side + " k-" + paper),
    content = el("div", "pb p-" + paper),
    background = backgroundElement(
      entry && entry.cfg && entry.cfg.bg !== undefined ? entry.cfg.bg : state.book.bg,
    );
  if (background) sheetElement.appendChild(background);
  sheetElement.appendChild(content);
  // Contenido de la página: fecha, título, subtítulo y texto (si no se está escribiendo en ella).
  if (entry) {
    if (!(entry.cfg && entry.cfg.nodate))
      content.appendChild(el("div", "tx dt", formatDate(entry.d)));
    if (entry.ti) content.appendChild(el("div", "tx tt", entry.ti));
    if (entry.st) content.appendChild(el("div", "tx dt", entry.st));
    if (!editable && entry.t) content.appendChild(el("div", "tx", entry.t));
    var ph =
      entry.photos && entry.photos.length
        ? entry.photos
        : isDiaryImage(entry.img)
          ? [{ u: entry.img, x: 5, y: 10, w: 40, r: -1.4 }]
          : [];
    // Fotografías: las «b» van detrás del texto y las «f» por delante.
    ["b", "f"].forEach(function (L2) {
      var g = ph.filter(function (q) {
        return (q.l === "f" ? "f" : "b") === L2;
      });
      if (!g.length) return;
      var f = el("div", "fig");
      g.forEach(function (q) {
        f.appendChild(photoElement(q));
      });
      if (L2 === "b") sheetElement.insertBefore(f, content);
      else sheetElement.appendChild(f);
    });
    sheetElement.appendChild(el("div", "no", String(index + 1)));
    // Si el día está finalizado y esta es su última página, muestra «fin del día».
    var nx = state.pages[index + 1];
    if ((state.book.done_days || []).indexOf(entry.d) > -1 && (!nx || nx.d !== entry.d)) {
      let end = el("div", "fin", "fin del día");
      if (state.book.endings?.[entry.d])
        end.append(el("span", "raw", " · " + state.book.endings[entry.d]));
      sheetElement.append(end);
    }
    if (!preview && entry.cfg?.voice) {
      let v = entry.cfg.voice;
      sheetElement.append(player(v));
      if (v.note)
        sheetElement.append(
          btn("voiceNote", "…", () => {
            let m = panel("Ver contexto");
            m.bx.append(el("p", "raw", v.note), m.close);
          }),
        );
    }
    if (entry.cfg?.pin) sheetElement.append(el("span", "ribbon"));
    if (!preview && state.isOwner && !state.book.closed)
      sheetElement.appendChild(
        btn("ed", "editar", async function (ev) {
          ev.stopPropagation();
          if (!(await ensureSaved())) return;
          if (readLocal("pd:" + state.pages[index]?.id)) return historyView();
          openPageEditor(index);
        }),
      );
  }
  // Si la página es editable, se añade el cuadro donde escribir.
  if (editable) content.appendChild(liveTextarea(index, entry));
  if (editable && !entry)
    sheetElement.appendChild(
      btn("ed", "editar", async function (ev) {
        ev.stopPropagation();
        var ne =
          state.pages[index] ||
          (state.pages[index] = {
            id: null,
            d: today(),
            ti: "",
            st: "",
            t: (content.querySelector("textarea") || {}).value || "",
            img: null,
            photos: [],
            cfg: { nodate: true },
          });
        await savePage(ne);
        if (!(await ensureSaved())) return;
        openPageEditor(index);
      }),
    );
  return sheetElement;
}

// Dibuja la pantalla del lector: portada, libro (una o dos páginas), barra de navegación
// y barra inferior (biblioteca, índice, buscar, compartir, nueva página, ajustes).
// También conecta el clic en los bordes y el deslizamiento con el dedo para pasar de página.
function mount() {
  root.replaceChildren();
  var cv = validColor(state.book.cover, "#0b0b0b");
  stage = el("div", "stage" + (single ? " one" : ""));
  cover = btn("cover", null, function () {
    playSound(state.book.closed ? "sealed" : "open");
    stage.classList.add("open");
    bar.hidden = false;
    hint.hidden = true;
  });
  var book = el("div", "book");
  spread = el("div", "spread");
  leftSlot = el("div", "slot");
  rightSlot = el("div", "slot");
  cover.setAttribute("aria-label", "Abrir «" + state.book.title + "»");
  cover.style.color = contrastColor(cv);
  var ct = el("span", "ct", state.book.title);
  ct.style.zoom = titleScale(state.book.title);
  cover.append(ct, el("span", "ca", state.book.author), el("span", "cy", String(state.book.year)));
  spread.append(leftSlot, rightSlot);
  book.appendChild(spread);
  stage.append(book, cover);
  hint = el(
    "p",
    "hint",
    state.book.closed ? "Libro cerrado · solo lectura. Toca para abrir." : "Toca para abrir",
  );
  bar = el("div", "bar");
  bar.hidden = true;
  prevButton = btn(null, "‹ anterior", function () {
    turnPage(-1);
  });
  pageCounter = el("span");
  nextButton = btn(null, "siguiente ›", function () {
    turnPage(1);
  });
  bar.append(prevButton, pageCounter, nextButton);
  var b2 = el("div", "bar"),
    ed = state.isOwner && !state.book.closed;
  if (state.isOwner || state.books.length > 1)
    b2.appendChild(
      btn(null, "‹ biblioteca", async function () {
        if (!(await ensureSaved())) return;
        playSound("close");
        library();
      }),
    );
  else {
    var a = el(
      "a",
      "acc",
      state.user && !state.preview ? "ir a mi diario" : "crear mi propio diario",
    );
    a.href = baseUrl();
    b2.appendChild(a);
  }
  // Barra sencilla: biblioteca, página nueva y «más ⋯»; lo demás va dentro del menú.
  const mbtn = btn(null, "más ⋯", () => {
    playSound("tap");
    readerTools(ed);
  });
  mbtn.setAttribute("aria-haspopup", "dialog");
  if (ed) b2.append(btn("acc", "+ nueva página", newPage));
  b2.append(mbtn);
  if (state.book.closed) b2.append(el("span", null, "libro cerrado"));
  if (ed) {
    var sv = el("span", "sv");
    sv.id = "svs";
    sv.setAttribute("aria-live", "polite");
    b2.appendChild(sv);
  }
  readerFrame = el("div");
  readerFrame.style.position = "relative";
  var inn = el("div");
  inn.appendChild(stage);
  readerFrame.appendChild(inn);
  root.append(readerFrame, hint, bar, b2);
  if (ed) {
    let pending = btn("pending whisper", "", async () => {
      await flushLive();
      historyView();
    });
    pending.hidden = true;
    root.append(pending, el("div", "suggest whisper"));
    queueStatus();
  }
  if (!state.isOwner) watchBook();
  setBookDepth(stage, state.pages.length);
  fitStage();
  // Clic en el lado izquierdo = página anterior; en el derecho = siguiente.
  spread.onclick = function (ev) {
    if (ev.target.closest("button,textarea")) return;
    var r = spread.getBoundingClientRect(),
      x = (ev.clientX - r.left) / r.width;
    turnPage(single ? (x < 0.3 ? -1 : 1) : x < 0.5 ? -1 : 1);
  };
  // Deslizar el dedo más de 50 px cambia de página (se ignora si el dedo empieza sobre el texto).
  var tx0 = null;
  spread.addEventListener(
    "touchstart",
    function (ev) {
      tx0 = ev.target.closest("textarea,button") ? null : ev.touches[0].clientX;
    },
    { passive: true },
  );
  spread.addEventListener("touchend", function (ev) {
    if (tx0 == null) return;
    var dx = ev.changedTouches[0].clientX - tx0;
    tx0 = null;
    if (Math.abs(dx) > 50) {
      ev.preventDefault();
      turnPage(dx < 0 ? 1 : -1);
    }
  });
}

// Vuelve a dibujar el lector manteniendo la página actual (tras cambiar ajustes del libro).
function remount() {
  var k = pageIndex;
  mount();
  applyBookTheme(state.book);
  pageIndex = Math.min(alignPage(k), lastPageIndex());
  renderPages();
  stage.classList.add("open");
  bar.hidden = false;
  hint.hidden = true;
}

// Salta a la página k, abriendo el libro si aún estaba con la portada cerrada.
function jump(k) {
  if (!stage.classList.contains("open")) {
    stage.classList.add("open");
    bar.hidden = false;
    hint.hidden = true;
  }
  pageIndex = alignPage(k);
  renderPages();
}

// Actualiza los botones «anterior / siguiente» y el contador de páginas (p. ej. «3–4 / 12»).
function updateNavigation() {
  prevButton.disabled = pageIndex - pageStep() < 0;
  nextButton.disabled = pageIndex + pageStep() >= state.pages.length;
  if (pageIndex >= state.pages.length) {
    pageCounter.textContent = "";
    return;
  }
  var a = pageIndex + 1,
    b = single ? a : Math.min(pageIndex + 2, state.pages.length);
  pageCounter.textContent = (a === b ? a : a + "–" + b) + " / " + state.pages.length;
}

// Dibuja las páginas visibles: una en móvil, dos con el libro abierto.
function renderPages() {
  if (!stage) return;
  leftSlot.replaceChildren();
  rightSlot.replaceChildren();
  if (!single) leftSlot.appendChild(page(pageIndex, "l"));
  rightSlot.appendChild(page(single ? pageIndex : pageIndex + 1, "r"));
  updateNavigation();
  suggest();
  queueStatus();
}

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

// Pasa de página (dir = 1 siguiente, -1 anterior) con la animación de la hoja que gira.
// Se ignora si ya hay una animación en curso (busy) o si no hay más páginas.
function turnPage(dir) {
  var ni = pageIndex + dir * pageStep();
  if (busy || ni < 0 || ni >= state.pages.length) return;
  busy = true;
  playSound(dir < 0 ? "pageback" : "page");
  var lf = el("div", "leaf"),
    fr = el("div", "face"),
    bk = el("div", "face back"),
    s = 0,
    e2 = -180;
  if (single) {
    lf.classList.add("one");
    bk.appendChild(page(-1, "r"));
    if (dir > 0) {
      fr.appendChild(page(pageIndex, "r"));
      rightSlot.replaceChildren(page(ni, "r"));
    } else {
      fr.appendChild(page(ni, "r"));
      s = -180;
      e2 = 0;
    }
  } else if (dir > 0) {
    lf.classList.add("fw");
    fr.appendChild(page(pageIndex + 1, "r"));
    bk.appendChild(page(pageIndex + 2, "l"));
    rightSlot.replaceChildren(page(pageIndex + 3, "r"));
  } else {
    lf.classList.add("bw");
    fr.appendChild(page(pageIndex, "l"));
    bk.appendChild(page(pageIndex - 1, "r"));
    leftSlot.replaceChildren(page(pageIndex - 2, "l"));
    e2 = 180;
  }
  lf.append(fr, bk);
  lf.style.transform = "rotateY(" + s + "deg)";
  spread.appendChild(lf);
  var done = false;
  function fin() {
    if (done) return;
    done = true;
    pageIndex = ni;
    renderPages();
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

// ===== Índice, búsqueda y cierre del día =====

// Ventana con el índice: lista las páginas que tienen título o subtítulo.
function openIndex() {
  var m = modal(),
    ix = el("div", "idx"),
    n = 0;
  state.pages.forEach(function (e, k) {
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
    b.append(l, el("span", "a", e.cfg && e.cfg.nodate ? "" : formatDate(e.d)));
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
  // Lanza la búsqueda en Supabase. «seq» descarta respuestas viejas si ya se escribió otra cosa.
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
    var r = {
      data: state.pages
        .filter((e) => [e.t, e.ti, e.st].join(" ").toLowerCase().includes(s.toLowerCase()))
        .slice(0, 50),
    };

    if (my !== seq) return;
    if (r.error) {
      fm.textContent = "No se pudo buscar.";
      return;
    }
    fm.textContent = r.data.length
      ? r.data.length + (r.data.length === 1 ? " resultado" : " resultados")
      : "Sin resultados.";
    r.data.forEach(function (e) {
      var k = state.pages.findIndex(function (x) {
          return x.id === e.id;
        }),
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
      l.append(el("span", "a", formatDate(e.d)), el("span", null, sn));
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

// Finaliza o reabre un día: tras finalizarlo, la siguiente página nueva será de otra fecha.
async function finishDay(d) {
  d = d || pageDay();
  var dn = (state.book.done_days || []).slice();
  if (dn.indexOf(d) > -1) {
    if (!confirm("El " + formatDate(d).toLowerCase() + " ya está finalizado. ¿Quieres reabrirlo?"))
      return false;
    dn = dn.filter(function (x) {
      return x !== d;
    });
  } else if (
    !confirm(
      "¿Finalizar " +
        formatDate(d).toLowerCase() +
        "? La siguiente página que crees será de otra fecha. Podrás seguir consultando y editando este día.",
    )
  )
    return false;
  let endings = { ...state.book.endings };
  if (!(state.book.done_days || []).includes(d)) {
    let word = window.prompt(tr("Una palabra, ánimo o frase breve (opcional)"), "");
    if (word === null) return false;
    dn.push(d);
    if (word.trim()) endings[d] = word.trim().slice(0, 45);
  } else delete endings[d];
  var r = await db
    .from("books")
    .update({ done_days: dn, endings })
    .eq("id", state.book.id)
    .select("*")
    .single();
  if (r.error) {
    alert("No se pudo guardar.");
    return false;
  }
  setCurrentBook(r.data);
  renderPages();
  return true;
}

// ===== Modo de lectura y herramientas =====

function quiet(on) {
  document.body.classList.toggle("quiet", on);
  document.getElementById("leaveQuiet").hidden = !on;
}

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
            writeLocal("pd_hide", null);
            if (!stage.classList.contains("open")) jump(pageIndex);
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
            if (!stage.classList.contains("open")) jump(pageIndex);
            quiet(true);
          },
        ],
        ["apariencia", state.isOwner && openAppearance],
        ["Ambiente", ambience],
      ],
    ],
    [
      "Libro y privacidad",
      state.isOwner && [
        ["ajustes del libro", ed && (() => openBookEditor(state.book))],
        ["compartir", () => openShare(state.book)],
        ["Notas al margen", notes],
        ["pdf", () => exportPdf(state.book)],
      ],
    ],
    ["Notas al margen", !state.isOwner && state.book.allow_notes && notes],
  ];
  menuSheet("Más opciones", groups);
}

export {
  bookAppearance,
  finishDay,
  initReader,
  jump,
  newPage,
  openBook,
  page,
  pageGeometry,
  pageIndex,
  pageStep,
  quiet,
  readerFrame,
  reloadPages,
  remount,
  renderPages,
  resetReader,
  setBookDepth,
  stage,
  titleScale,
};
