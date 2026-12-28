import { playSound, recorder } from "./audio.js";
import { PAPERS, db, root, setCurrentBook, state } from "./config.js";
import { backgroundElement, isDiaryImage, photoElement, uploadPhoto } from "./fotos.js";
import { ensureSaved, historyView, localId, remember } from "./guardado.js";
import { alert, confirm, formatDate, tr } from "./idioma.js";
import {
  bookAppearance,
  finishDay,
  page,
  pageGeometry,
  reloadPages,
  renderPages,
  stage,
} from "./lector.js";
import {
  btn,
  choices,
  clamp,
  dateKey,
  el,
  fold,
  input,
  labelField,
  modal,
  panel,
  readLocal,
  sleep,
  today,
  uploadError,
  writeLocal,
} from "./utilidades.js";

// ===== Etiquetas, destacados y cápsulas =====

function intentions(e, touch) {
  let date = input("date", e.cfg.capsule),
    pin = input("checkbox"),
    tags = input("text", e.cfg.tags || "");
  let now = new Date();
  date.min = dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  pin.checked = !!e.cfg.pin;
  tags.placeholder = "#lectura #viaje";
  tags.maxLength = 160;
  tags.oninput = () => {
    e.cfg.tags = tags.value;
    touch();
  };
  pin.onchange = () => {
    if (pin.checked && state.pages.filter((x) => x.id !== e.id && x.cfg?.pin).length >= 3) {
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
    date.value = dateKey(new Date(y, m, Math.min(now.getDate(), new Date(y, m + 1, 0).getDate())));
    date.onchange();
  }
  return fold(
    "Cintas, etiquetas y cápsulas",
    labelField("Fijar con cinta", pin),
    labelField("Etiquetas", tags),
    labelField("Recordar en una fecha o cumpleaños", date),
    btn(null, "En un mes", () => later(1)),
    btn(null, "En un año", () => later(12)),
  );
}

// Fecha que se pone a una página nueva (hoy).
function nextDate() {
  return today();
}

// ===== Editor de páginas =====

// Editor completo de una página (ventana): fecha, título, subtítulo, texto, fotografías
// y fondo. Un índice nulo abre una página nueva con los datos iniciales opcionales.
// Variables de estado: dirty (hay cambios), saving (guardando), conflict (otro dispositivo la cambió),
// carry (texto sobrante que pasará a páginas nuevas).
function openPageEditor(index, initialData) {
  var currentPage = index == null ? null : state.pages[index],
    bid = state.book.id,
    key = "pd:" + (currentPage ? currentPage.id : "n" + bid),
    m = modal(),
    textMirror = el("div", "tx"),
    entry = currentPage
      ? Object.assign({}, currentPage)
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
          initialData || {},
        ),
    dirty = false,
    saving = false,
    conflict = false,
    saveTimer = null,
    retryTimer = null,
    carry = "",
    lastId = null;
  m.ov.nox = true;
  textMirror.style.cssText = "position:absolute;visibility:hidden;left:0;top:0;pointer-events:none";
  root.appendChild(textMirror);
  // Recuperar el borrador local si es más reciente que la página del servidor.

  var draft = initialData ? null : readLocal(key);
  if (initialData?.review) draft = initialData.review;
  entry.photos = (entry.photos || []).map(function (q) {
    return q.m
      ? Object.assign({}, q)
      : Object.assign({}, q, { m: 1, y: (384 + (+q.y || 0) * 2.56) / 6.8 });
  });
  entry.cfg = Object.assign({}, entry.cfg || {});
  if (!entry.photos.length && isDiaryImage(entry.img)) {
    entry.photos = [{ u: entry.img, x: 5, y: 58, w: 40, r: -1.4, m: 1, l: "b" }];
    entry.img = null;
  }
  let recovered = false;
  if (
    draft &&
    (!currentPage || initialData?.review || draft.ts > Date.parse(currentPage.updated_at))
  ) {
    remember(currentPage, draft);
    recovered = true;
    carry = draft.carry || "";
    entry.d = draft.d || entry.d;
    entry.ti = draft.ti ?? entry.ti;
    entry.st = draft.st ?? entry.st;
    entry.t = draft.t || "";
    entry.photos = draft.photos || entry.photos;
    entry.cfg = draft.cfg || entry.cfg;
    entry.img = null;
    dirty = true;
  }
  var dateInput = el("input"),
    titleInput = el("input"),
    subtitleInput = el("input"),
    textInput = el("textarea"),
    photoInput = el("input"),
    pv = el("img", "pv"),
    qi = btn(null, "Quitar fotografía"),
    statusMessage = el("p", "fmsg"),
    cap = el("p", "cap"),
    row = el("div", "row"),
    doneButton = btn("pri", "Listo"),
    finishButton = btn(null, "Finalizar el día"),
    newPageButton = btn(null, "Página nueva"),
    deleteButton = btn(null, "Borrar página");
  dateInput.type = "date";
  dateInput.value = entry.d;
  titleInput.type = subtitleInput.type = "text";
  titleInput.maxLength = 60;
  subtitleInput.maxLength = 80;
  titleInput.placeholder = "Título (opcional)";
  subtitleInput.placeholder = "Subtítulo (opcional)";
  titleInput.value = entry.ti || "";
  subtitleInput.value = entry.st || "";
  textInput.value = entry.t || "";
  textInput.placeholder = "Escribe tu pensamiento…";
  photoInput.type = "file";
  photoInput.accept = "image/*";
  pv.alt = "";
  statusMessage.setAttribute("aria-live", "polite");
  deleteButton.hidden = !entry.id;

  // --- Medición y distribución del texto ---

  // Muestra un mensaje de estado dentro del editor.
  function setStatus(s) {
    statusMessage.textContent = s;
  }
  // Cuenta cuántos renglones de 32 px ocupa el texto s en un ancho w (mide con un elemento invisible).
  function countLines(s, w, c) {
    if (!s) return 0;
    textMirror.className = "tx" + (c ? " " + c : "");
    textMirror.style.width = w + "px";
    textMirror.textContent = s + "\u200b";
    return Math.round(textMirror.getBoundingClientRect().height / 32);
  }
  // Calcula el espacio de la hoja: ancho útil, renglones libres sin contar fecha, título ni subtítulo.
  function availableSpace() {
    var G = pageGeometry(),
      r = { width: G.pw },
      w = G.w,
      tot = G.n,
      dl = entry.cfg.nodate ? 0 : countLines(formatDate(entry.d), w, "dt");
    return {
      pw: r.width,
      w: w,
      plain: tot - dl,
      free: tot - dl - countLines(entry.ti, w, "tt") - countLines(entry.st, w, "dt"),
    };
  }
  // Busca por bisección dónde cortar el texto s para que quepa en «free» renglones,
  // cortando preferiblemente en un espacio o salto de línea.
  function findTextBreak(s, w, free) {
    var lo = 0,
      hi = s.length;
    while (lo < hi) {
      var mid = (lo + hi + 1) >> 1;
      if (countLines(s.slice(0, mid), w) <= free) lo = mid;
      else hi = mid - 1;
    }
    if (lo < s.length) {
      var c = Math.max(s.lastIndexOf(" ", lo), s.lastIndexOf("\n", lo));
      if (c > 0 && c < lo && lo - c < 30) lo = c + 1;
    }
    return lo;
  }
  // typed: true si el último cambio fue escrito a mano (no pegado); full: la página está llena.
  var typed = false,
    full = false;
  // Recorta el texto a lo que cabe en la página; si fue un pegado, el sobrante se guarda en «carry»
  // para repartirlo en páginas nuevas al terminar.
  function fitText(nt) {
    var a = availableSpace(),
      s = textInput.value;
    if (!nt && countLines(s, a.w) > a.free) {
      var lo = findTextBreak(s, a.w, Math.max(a.free, 0));
      if (!typed) carry += s.slice(lo);
      s = s.slice(0, lo);
      textInput.value = s;
    }
    entry.t = s;
    // Renglones que quedan libres; actualiza el aviso («Casi llena», «Página llena»…) y el botón de página nueva.
    var left = a.free - countLines(s, a.w);
    full = left <= 0;
    cap.textContent = carry
      ? "La página está llena: el resto del texto pasará a una página nueva."
      : left <= 0
        ? "Página llena. Para seguir escribiendo, pasa a la página siguiente."
        : left <= 3
          ? "Casi llena · quedan " + left + (left === 1 ? " renglón" : " renglones")
          : left + " renglones libres";
    newPageButton.textContent =
      carry || left <= 3 ? "Seguir en la página siguiente" : "Página nueva";
    newPageButton.classList.toggle("pri", full || !!carry);
  }

  // --- Guardado y recuperación ---

  // Marca la página como modificada: guarda una copia en el dispositivo y programa el guardado a los 0,9 s.
  function markDirty() {
    trackPhotos();
    dirty = true;
    entry._revision = localId();
    writeLocal(key, {
      book: bid,
      revision: entry._revision,
      ts: Date.now(),
      base: entry.updated_at,
      carry,
      d: entry.d,
      ti: entry.ti,
      st: entry.st,
      t: entry.t,
      photos: entry.photos,
      cfg: entry.cfg,
    });
    setStatus("Sin guardar…");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 900);
  }
  // Guarda la página en Supabase (crea o actualiza). Detecta conflictos con otros dispositivos
  // y, si falla la conexión, reintenta solo a los 8 s.
  async function save() {
    if (saving || conflict || !dirty) return;
    if (
      !entry.id &&
      !entry.t &&
      !entry.ti &&
      !entry.st &&
      !entry.photos.length &&
      !entry.cfg.voice
    ) {
      dirty = false;
      if (readLocal(key)?.revision === entry._revision) writeLocal(key, null);
      setStatus("");
      return;
    }
    saving = true;
    dirty = false;
    setStatus("Guardando…");
    clearTimeout(retryTimer);
    var row2 = {
        d: entry.d,
        ti: entry.ti || null,
        st: entry.st || null,
        t: entry.t || "",
        img: entry.img,
        photos: entry.photos,
        cfg: entry.cfg,
        updated_at: new Date().toISOString(),
      },
      r;
    try {
      if (entry.id) {
        r = await db
          .from("entries")
          .update(row2)
          .eq("id", entry.id)
          .eq("updated_at", entry.updated_at)
          .select("id,updated_at");
        if (r.error) throw r.error;
        if (!r.data.length) {
          conflict = true;
          markDirty();
          clearTimeout(saveTimer);
          saving = false;
          setStatus("Conflicto. Revisa el historial local para elegir una versión.");
          return;
        }
        entry.updated_at = r.data[0].updated_at;
      } else {
        r = await db
          .from("entries")
          .insert(Object.assign({ user_id: state.user.id, book_id: bid }, row2))
          .select("id,updated_at")
          .single();
        if (r.error) throw r.error;
        var old = key;
        entry.id = r.data.id;
        entry.updated_at = r.data.updated_at;
        key = "pd:" + entry.id;
        if (dirty) writeLocal(key, readLocal(old));
        writeLocal(old, null);
        deleteButton.hidden = false;
      }
      saving = false;
      if (dirty) {
        save();
        return;
      }
      if (!carry && readLocal(key)?.revision === entry._revision) writeLocal(key, null);
      if (initialData?.orphanKey) writeLocal(initialData.orphanKey, null);
      if (recovered) {
        playSound("resolved");
        recovered = false;
      }
      setStatus("Guardado");
    } catch (x) {
      saving = false;
      dirty = true;
      setStatus("Pendientes · 1");
      retryTimer = setTimeout(save, 8000);
    }
  }
  // Espera a que termine cualquier guardado en curso y guarda lo pendiente.
  async function flush() {
    clearTimeout(saveTimer);
    while (saving) await sleep(80);
    await save();
    while (saving) await sleep(80);
  }
  // Reparte el texto sobrante (de un pegado largo) en páginas nuevas del mismo día, una tras otra.
  async function saveOverflow(s) {
    var a = availableSpace(),
      free = a.plain;
    s = s.replace(/^\s+/, "");
    while (s) {
      var n = countLines(s, a.w) <= free ? s.length : Math.max(findTextBreak(s, a.w, free), 1),
        r = await db
          .from("entries")
          .insert({
            user_id: state.user.id,
            book_id: bid,
            d: entry.d,
            t: s.slice(0, n).replace(/\s+$/, ""),
          })
          .select("id")
          .single();
      if (r.error) throw r.error;
      lastId = r.data.id;
      s = s.slice(n).replace(/^\s+/, "");
      carry = s;
      let draft = readLocal(key);
      if (draft?.revision === entry._revision) writeLocal(key, s ? { ...draft, carry: s } : null);
    }
  }
  // Limpia temporizadores, avisos del navegador y el elemento de medición al cerrar el editor.
  function cleanup() {
    clearTimeout(saveTimer);
    clearTimeout(retryTimer);
    removeEventListener("online", onl);
    removeEventListener("beforeunload", bu);
    textMirror.remove();
  }
  // Al volver la conexión reintenta guardar; al cerrar la pestaña con cambios pendientes, avisa.
  var onl = function () {
      clearTimeout(retryTimer);
      save();
    },
    bu = function (ev) {
      if (dirty || saving) {
        ev.preventDefault();
        ev.returnValue = "";
      }
    };
  addEventListener("online", onl);
  addEventListener("beforeunload", bu);
  // Redibuja la vista previa de las fotografías.
  function show() {
    renderPhotos();
  }
  // «Listo»: guarda, reparte el texto sobrante en páginas nuevas, cierra el editor y recarga el libro.
  async function done() {
    if (photoInput.disabled) return setStatus("Subiendo fotografía…");
    if (voiceBox.hasPending() && !confirm("Se descartará el audio sin subir. ¿Continuar?")) return;
    doneButton.disabled = true;
    await flush();
    if (dirty || conflict) {
      if (
        !confirm("No se pudo guardar. Tu texto queda en este dispositivo. ¿Salir de todos modos?")
      ) {
        doneButton.disabled = false;
        return;
      }
    } else if (carry) {
      try {
        await saveOverflow(carry);
        carry = "";
      } catch (x) {
        setStatus("No se pudo crear la página nueva. Inténtalo de nuevo.");
        doneButton.disabled = false;
        return;
      }
    }
    if (initialData?.scratchKey && !dirty && !conflict && entry.id)
      writeLocal(initialData.scratchKey, null);
    cleanup();
    m.ov.remove();
    await reloadPages(lastId || entry.id);
  }
  // Cambios en fecha, título y subtítulo: recalculan el espacio y programan el guardado.
  dateInput.onchange = function () {
    entry.d = dateInput.value || today();
    fitText();
    markDirty();
  };
  titleInput.oninput = function () {
    entry.ti = titleInput.value;
    fitText();
    markDirty();
  };
  subtitleInput.oninput = function () {
    entry.st = subtitleInput.value;
    fitText();
    markDirty();
  };
  // Con la página llena se bloquea escribir más, pero se permite pegar (el sobrante irá a otra página).
  textInput.onbeforeinput = function (ev) {
    var ty = ev.inputType || "";
    if (
      ty === "insertLineBreak" &&
      entry.cfg.collection &&
      !full &&
      textInput.selectionEnd === textInput.value.length
    ) {
      ev.preventDefault();
      textInput.setRangeText("\n— ", textInput.selectionStart, textInput.selectionEnd, "end");
      fitText();
      markDirty();
      return;
    }
    if (full && ty.indexOf("insert") === 0 && !/Paste|Drop/.test(ty)) ev.preventDefault();
  };
  // Al escribir: distingue entre teclear y pegar para decidir si se descarta o se reparte el exceso.
  textInput.oninput = function (ev) {
    var ty = (ev && ev.inputType) || "";
    typed = ty.indexOf("insert") === 0 && !/Paste|Drop/.test(ty);
    fitText();
    typed = false;
    markDirty();
  };
  // Subir una fotografía: se reduce, se sube a Supabase y se añade a la página (máximo 6).
  photoInput.onchange = async function () {
    var file = photoInput.files[0];
    if (!file) return;
    if (entry.photos.length >= 6) {
      setStatus("Máximo 6 fotografías por página.");
      photoInput.value = "";
      return;
    }
    setStatus("Subiendo fotografía…");
    photoInput.disabled = true;
    try {
      let url = await uploadPhoto(file);
      if (!m.ov.isConnected) return;
      entry.photos.push({
        u: url,

        x: 5,
        y: 20,
        w: 40,
        r: 0,
        m: 1,
        l: "b",
      });
      playSound("photo");
      selectedPhoto = entry.photos.length - 1;
      show();
      fitText();
      markDirty();
    } catch (x) {
      setStatus(uploadError(x));
    }
    photoInput.disabled = false;
    photoInput.value = "";
  };
  // Quitar la fotografía seleccionada (con confirmación).
  qi.onclick = function () {
    if (selectedPhoto < 0 || !confirm("¿Quitar esta fotografía de la página?")) return;
    playSound("crumple");
    entry.photos.splice(selectedPhoto, 1);
    selectedPhoto = -1;
    renderPhotos();
    fitText();
    markDirty();
  };
  // Botones del editor: Listo, Finalizar el día, Página nueva y Borrar página.
  doneButton.onclick = done;
  // Finalizar el día: guarda, marca el día como cerrado y sale del editor.
  finishButton.onclick = async function () {
    await flush();
    if (dirty || conflict || voiceBox.hasPending() || photoInput.disabled) return;
    if (await finishDay(entry.d)) done();
  };
  // Página nueva / seguir en la siguiente: guarda, reparte el sobrante y abre el editor de la página siguiente.
  newPageButton.onclick = async function () {
    if (photoInput.disabled) return setStatus("Subiendo fotografía…");
    newPageButton.disabled = true;
    await flush();
    if (dirty || conflict) {
      newPageButton.disabled = false;
      return;
    }
    try {
      if (carry) {
        await saveOverflow(carry);
        carry = "";
      }
    } catch (x) {
      setStatus("No se pudo crear la página.");
      newPageButton.disabled = false;
      return;
    }
    var d0 = entry.d,
      id = lastId;
    cleanup();
    m.ov.remove();
    await reloadPages(id || entry.id);
    if (id) {
      var kk = state.pages.findIndex(function (x) {
        return x.id === id;
      });
      if (kk > -1) openPageEditor(kk);
    } else openPageEditor(null, { d: d0 });
  };
  // Borrar la página (con confirmación) y recargar el libro.
  deleteButton.onclick = async function () {
    if (!confirm("¿Borrar esta página? No se puede deshacer.")) return;
    clearTimeout(saveTimer);
    dirty = false;
    while (saving) await sleep(80);
    if (entry.id) {
      var r = await db
        .from("entries")
        .delete()
        .eq("id", entry.id)
        .eq("updated_at", entry.updated_at)
        .select("id")
        .single();
      if (r.error) {
        setStatus("No se pudo borrar.");
        return;
      }
    }
    playSound("crumple");
    writeLocal(key, null);
    cleanup();
    m.ov.remove();
    await reloadPages(null);
  };

  // --- Fotografías y gestos ---

  var pointers = {},
    gestureStart = {},
    photoLayer = el("div", "pvb"),
    pvbox = el("div", "pvbox"),
    selectedPhoto = -1,
    photoControls = el("div", "row"),
    sizeInput = el("input"),
    rotationInput = el("input"),
    frontButton = btn(null, "Al frente"),
    layerButton = btn(null, "Detrás del texto"),
    moveButton = btn(null, "A otra página"),
    photoDetails = el("details"),
    backgroundDetails = el("details"),
    backgroundConfig = null,
    backgroundPreview = el("div", "bgp"),
    backgroundFile = el("input"),
    sc = el("select"),
    paperSelect = el("select"),
    sliders = {},
    applyBackgroundButton = btn(null, "Aplicar fondo"),
    removeBackgroundButton = btn(null, "Quitar fondo"),
    inheritBackgroundButton = btn(null, "Usar el del libro"),
    backgroundActions = el("div", "row");
  sizeInput.type = rotationInput.type = "range";
  sizeInput.min = 15;
  sizeInput.max = 90;
  rotationInput.min = -180;
  rotationInput.max = 180;
  sizeInput.setAttribute("aria-label", "Tamaño");
  rotationInput.setAttribute("aria-label", "Giro");
  // Historial de composición independiente del texto y del guardado remoto
  const thumbs = el("div", "chips thumbs"),
    undo = btn(null, "Deshacer", () => restore(-1)),
    redo = btn(null, "Rehacer", () => restore(1));
  let states = [JSON.stringify(entry.photos)],
    pos = 0;
  function trackPhotos() {
    let s = JSON.stringify(entry.photos);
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
    entry.photos = JSON.parse(states[(pos += dir)]);
    selectedPhoto = Math.min(selectedPhoto, entry.photos.length - 1);
    renderPhotos();
    markDirty();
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
      if (!entry.photos[selectedPhoto]) return;
      entry.photos[selectedPhoto][name] = name === "caption" ? control.value : +control.value;
      renderPhotos();
      markDirty();
    };
  function reorder(dir) {
    let to = selectedPhoto + dir;
    if (selectedPhoto < 0 || !entry.photos[to]) return;
    entry.photos.splice(to, 0, entry.photos.splice(selectedPhoto, 1)[0]);
    selectedPhoto = to;
    renderPhotos();
    markDirty();
  }

  function snap(q, im) {
    let h = (100 * im.offsetHeight) / photoLayer.offsetHeight,
      margin = (bookAppearance().mx || 29) / 4.4;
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
      photoLayer.style.setProperty("--guide-" + axis, match ? match[1] + "%" : "-2px");
      if (match) q[axis] = match[0];
    }
  }

  function startGesture(q) {
    var k = Object.keys(pointers),
      p = pointers[k[0]] || [0, 0];
    gestureStart = { x: q.x, y: q.y, w: q.w, r: q.r, sx: p[0], sy: p[1] };
  }
  // Selecciona la foto n: la resalta y muestra sus controles (tamaño, giro, capa).
  function selectPhoto(n) {
    selectedPhoto = n;
    Array.prototype.forEach.call(photoLayer.children, function (c, k) {
      c.style.outline = k === n ? "2px solid var(--accent)" : "";
      c.style.touchAction = k === n ? "none" : "auto";
    });
    var q = entry.photos[n];
    photoControls.hidden = !q;
    [...thumbs.children].forEach((x, k) =>
      x.setAttribute("aria-pressed", String(k === selectedPhoto)),
    );
    if (q)
      for (let [key, x] of Object.entries(options))
        x.value = q[key] ?? { zoom: 1, cx: 50, cy: 50, frame: 0, caption: "" }[key];
    if (q) {
      sizeInput.value = q.w;
      rotationInput.value = q.r;
      layerButton.textContent = q.l === "f" ? "Delante del texto" : "Detrás del texto";
    }
  }
  // Coloca la foto dentro de la hoja, sin dejar que se salga de los bordes.
  function place(q, im) {
    var h = (im.offsetHeight / photoLayer.offsetHeight) * 100;
    q.x = clamp(q.x, 0, 100 - q.w);
    q.y = clamp(q.y, 0, Math.max(0, 100 - h));
    im.style.left = q.x + "%";
    im.style.top = q.y + "%";
  }
  // Dibuja la vista previa de la página con sus fotos, que se pueden arrastrar, girar y cambiar de tamaño.
  function renderPhotos() {
    pvbox.replaceChildren();
    thumbs.replaceChildren();
    pvbox.hidden = !entry.photos.length;
    if (!entry.photos.length) {
      selectedPhoto = -1;
      photoControls.hidden = true;
      return;
    }
    var k2 = Math.min(1, (m.bx.clientWidth - 40) / 440 || 1, (innerHeight * 0.6) / 680),
      wr = el("div"),
      pg = page(0, "r", Object.assign({}, entry, { photos: [], img: null }));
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
    photoLayer = el("div", "fig");
    photoLayer.classList.add("guides");
    photoLayer.style.pointerEvents = "auto";
    pg.appendChild(photoLayer);
    if (selectedPhoto < 0 && entry.photos.length === 1) selectedPhoto = 0;
    entry.photos.forEach(function (q, n) {
      let thumb = btn(null, null, () => selectPhoto(n)),
        pic = el("img");
      pic.alt = String(n + 1);
      if (isDiaryImage(q.u)) pic.src = q.u;
      thumb.append(pic);
      thumbs.append(thumb);
      var im = photoElement(q);
      im.style.zIndex = q.l === "f" ? 2 : 1;
      im.style.pointerEvents = "auto";
      if (q.l !== "f") im.style.mixBlendMode = "multiply";
      im.style.cursor = "move";
      // Gestos sobre la foto: un dedo la arrastra; dos dedos la agrandan y la giran.
      im.onpointerdown = function (ev) {
        if (selectedPhoto !== n) selectPhoto(n);
        im.setPointerCapture(ev.pointerId);
        pointers[ev.pointerId] = [ev.clientX, ev.clientY];
        startGesture(q);
      };
      im.onpointermove = function (v) {
        if (!pointers[v.pointerId]) return;
        pointers[v.pointerId] = [v.clientX, v.clientY];
        var k = Object.keys(pointers),
          r = photoLayer.getBoundingClientRect();
        if (k.length > 1) {
          var p1 = pointers[k[0]],
            p2 = pointers[k[1]],
            dd = Math.hypot(p1[0] - p2[0], p1[1] - p2[1]),
            an = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]);
          if (!gestureStart.d) {
            gestureStart.d = dd;
            gestureStart.a = an;
          }
          q.w = clamp((gestureStart.w * dd) / gestureStart.d, 15, 90);
          q.r = clamp(
            Math.round(gestureStart.r + ((an - gestureStart.a) * 180) / Math.PI),
            -180,
            180,
          );
          im.style.width = q.w + "%";
          im.style.transform = "rotate(" + q.r + "deg)";
        } else if (
          Math.hypot(v.clientX - gestureStart.sx, v.clientY - gestureStart.sy) > 3 ||
          gestureStart.mv
        ) {
          gestureStart.mv = 1;
          q.x = gestureStart.x + ((v.clientX - gestureStart.sx) / r.width) * 100;
          q.y = gestureStart.y + ((v.clientY - gestureStart.sy) / r.height) * 100;
        }
        snap(q, im);
        place(q, im);
        sizeInput.value = q.w;
        rotationInput.value = q.r;
      };
      im.onpointerup = im.onpointercancel = function (v) {
        delete pointers[v.pointerId];
        var mv = gestureStart.mv;
        startGesture(q);
        if (!Object.keys(pointers).length) {
          photoLayer.style.removeProperty("--guide-x");
          photoLayer.style.removeProperty("--guide-y");
          markDirty();
        }
      };
      photoLayer.appendChild(im);
    });
    selectPhoto(selectedPhoto < entry.photos.length ? selectedPhoto : -1);
  }
  // Controles de la foto seleccionada: tamaño, giro, capa (delante/detrás del texto) y orden.
  sizeInput.oninput = function () {
    var q = entry.photos[selectedPhoto];
    if (!q) return;
    q.w = +sizeInput.value;
    var im = photoLayer.children[selectedPhoto];
    im.style.width = q.w + "%";
    place(q, im);
    markDirty();
  };
  rotationInput.oninput = function () {
    var q = entry.photos[selectedPhoto];
    if (!q) return;
    q.r = +rotationInput.value;
    photoLayer.children[selectedPhoto].style.transform = "rotate(" + q.r + "deg)";
    markDirty();
  };
  layerButton.onclick = function () {
    var q = entry.photos[selectedPhoto];
    if (!q) return;
    q.l = q.l === "f" ? "b" : "f";
    renderPhotos();
    markDirty();
  };
  frontButton.onclick = function () {
    if (selectedPhoto < 0) return;
    entry.photos.push(entry.photos.splice(selectedPhoto, 1)[0]);
    selectedPhoto = entry.photos.length - 1;
    renderPhotos();
    markDirty();
  };
  // «A otra página»: crea una página nueva del mismo día con esta foto y la quita de la actual.
  moveButton.onclick = async function () {
    if (selectedPhoto < 0) return;
    await flush();
    if (conflict || dirty || !entry.id) return;
    if (carry)
      return setStatus("La página está llena: el resto del texto pasará a una página nueva.");
    let dest = window.prompt(tr("Número de página o vacío para una nueva"), "");
    if (dest === null) return;
    let other = dest.trim() ? state.pages[Number(dest) - 1] : null;
    if (dest.trim() && (!other?.id || other.id === entry.id || other.photos?.length >= 6))
      return setStatus("No se pudo mover la fotografía.");
    m.bx.inert = true;
    let r = await db.rpc("pd_move", {
      src: entry.id,
      dest: other?.id || null,
      idx: selectedPhoto,
      stamp: entry.updated_at,
    });
    m.bx.inert = false;
    if (r.error) return setStatus("No se pudo mover la fotografía.");
    cleanup();
    m.ov.remove();
    await reloadPages(r.data);
  };
  photoControls.append(
    labelField("Tamaño", sizeInput),
    labelField("Giro", rotationInput),
    labelField("Marco", frame),
    labelField("Zoom", zoom),
    labelField("Horizontal", cx),
    labelField("Vertical", cy),
    labelField("Pie de foto", caption),
    layerButton,
    btn(null, "Bajar capa", () => reorder(-1)),
    btn(null, "Subir capa", () => reorder(1)),
    frontButton,
    moveButton,
    qi,
  );
  photoControls.hidden = true;
  photoDetails.append(
    el("summary", null, "Fotografías de la página"),
    labelField(
      "Añadir fotografía · toca una foto para elegirla; un dedo la mueve, dos cambian tamaño y giro",
      photoInput,
    ),
    thumbs,
    undo,
    redo,
    pvbox,
    photoControls,
  );

  // --- Fondo de la página ---

  function effectiveBackground() {
    var c = entry.cfg.bg;
    return c === false ? null : c || state.book.bg || null;
  }

  function copyBackground() {
    var c = effectiveBackground();
    return c ? Object.assign({}, c) : null;
  }

  function renderBackground() {
    backgroundPreview.replaceChildren();
    var g = backgroundElement(backgroundConfig);
    if (g) backgroundPreview.appendChild(g);
  }

  function syncSliders() {
    Object.keys(sliders).forEach(function (k) {
      sliders[k].value = backgroundConfig ? backgroundConfig[k] : 0;
    });
  }

  function addSlider(l, k, mn, mx, s) {
    var x = el("input");
    x.type = "range";
    x.min = mn;
    x.max = mx;
    x.step = s;
    x.value = 0;
    x.oninput = function () {
      if (backgroundConfig) {
        backgroundConfig[k] = +x.value;
        renderBackground();
      }
    };
    sliders[k] = x;
    return labelField(l, x);
  }

  async function saveBookBackground(v) {
    var r = await db.from("books").update({ bg: v }).eq("id", bid).select("*").single();
    if (r.error) {
      setStatus("No se pudo guardar el fondo del libro.");
      return false;
    }
    setCurrentBook(r.data);
    renderPages();
    return true;
  }
  backgroundConfig = copyBackground();
  backgroundFile.type = "file";
  backgroundFile.accept = "image/*";
  // Subir imagen de fondo con valores iniciales (opacidad 0,6 y velo 0,35).
  backgroundFile.onchange = async function () {
    var file = backgroundFile.files[0];
    if (!file) return;
    setStatus("Subiendo fondo…");
    try {
      backgroundConfig = { u: await uploadPhoto(file), x: 50, y: 50, o: 0.6, v: 0.35 };
      syncSliders();
      renderBackground();
      setStatus("Fondo listo: elige dónde y pulsa «Aplicar fondo».");
    } catch (x) {
      setStatus(uploadError(x));
    }
    backgroundFile.value = "";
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
      if ((entry.cfg.paper || "") === o[0]) x.selected = true;
      paperSelect.appendChild(x);
    });
  // Papel propio de esta página (o «igual que el libro»).
  paperSelect.onchange = function () {
    if (paperSelect.value) entry.cfg.paper = paperSelect.value;
    else delete entry.cfg.paper;
    markDirty();
  };
  // Aplicar, quitar o restablecer el fondo (de esta página o de todo el libro).
  applyBackgroundButton.onclick = async function () {
    if (!backgroundConfig) return;
    if (sc.value === "page") {
      entry.cfg.bg = backgroundConfig;
      markDirty();
    } else {
      if (!(await saveBookBackground(backgroundConfig))) return;
      delete entry.cfg.bg;
      markDirty();
    }
    setStatus("Fondo aplicado.");
  };
  removeBackgroundButton.onclick = async function () {
    if (
      !confirm(
        "¿Quitar el fondo " + (sc.value === "page" ? "de esta página" : "de todo el libro") + "?",
      )
    )
      return;
    if (sc.value === "page") {
      entry.cfg.bg = false;
      markDirty();
    } else {
      if (!(await saveBookBackground(null))) return;
      delete entry.cfg.bg;
      markDirty();
    }
    backgroundConfig = null;
    syncSliders();
    renderBackground();
    setStatus("Fondo quitado.");
  };
  inheritBackgroundButton.onclick = function () {
    delete entry.cfg.bg;
    markDirty();
    backgroundConfig = copyBackground();
    syncSliders();
    renderBackground();
  };
  backgroundActions.append(applyBackgroundButton, removeBackgroundButton, inheritBackgroundButton);
  backgroundDetails.append(
    el("summary", null, "Fondo y papel"),
    labelField("Imagen de fondo", backgroundFile),
    backgroundPreview,
    addSlider("Opacidad", "o", 0.1, 0.9, 0.05),
    addSlider("Velo de contraste", "v", 0, 0.9, 0.05),
    addSlider("Posición horizontal", "x", 0, 100, 1),
    addSlider("Posición vertical", "y", 0, 100, 1),
    labelField("Aplicar a", sc),
    backgroundActions,
    labelField("Papel de esta página", paperSelect),
  );
  syncSliders();
  renderBackground();
  // Casilla «Mostrar la fecha en esta página» y montaje final de la ventana del editor.
  var cd = el("input"),
    cl2 = el("label", "chk");
  cd.type = "checkbox";
  cd.checked = !entry.cfg.nodate;
  cd.onchange = function () {
    if (cd.checked) delete entry.cfg.nodate;
    else entry.cfg.nodate = true;
    fitText();
    markDirty();
  };
  cl2.append(cd, document.createTextNode("Mostrar la fecha en esta página"));

  // --- Controles del editor ---

  row.append(doneButton, finishButton, newPageButton, deleteButton);
  let voiceBox = recorder(entry, markDirty, [
    doneButton,
    finishButton,
    newPageButton,
    deleteButton,
    moveButton,
  ]);
  m.bx.append(
    el("h2", null, currentPage ? "Editar página" : "Nueva página"),
    labelField("Fecha", dateInput),
    cl2,
    titleInput,
    subtitleInput,
    textInput,
    cap,
    photoDetails,
    backgroundDetails,
    intentions(entry, markDirty),
    voiceBox,
    statusMessage,
    row,
  );
  // La medición respeta los renglones y el historial de recuperación.
  fitText(!initialData?.scratchKey);
  if (initialData && !initialData.review && (initialData.t || initialData.ti)) dirty = true;
  show();
  if (dirty) {
    if (recovered) setStatus("Recuperado de este dispositivo. Guardando…");
    markDirty();
  }
  textInput.focus();
}

// ===== Ideas de escritura, borradores y colecciones =====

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
    !state.isOwner ||
    state.book.closed ||
    (!question && readLocal("pd_hide")) ||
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
      writeLocal("pd_hide", true);
      box.replaceChildren();
    }),
  );
}

function scratch() {
  let m = panel("No enviar"),
    key = "pd_free:" + state.user.id + ":" + state.book.id,
    t = el("textarea");
  t.value = readLocal(key) || "";
  t.oninput = () => writeLocal(key, t.value);
  t.rows = 8;
  m.bx.append(
    el("p", "cap", "Solo en este dispositivo."),
    t,
    btn(null, "Pasar al libro", async () => {
      if (!t.value.trim() || !(await ensureSaved())) return;
      if (readLocal("pd:n" + state.book.id)) {
        m.ov.remove();
        return historyView();
      }
      if ((state.book.done_days || []).includes(today()) && !(await finishDay(today()))) return;
      m.ov.remove();
      openPageEditor(null, { t: t.value, scratchKey: key });
    }),
    btn(null, "Descartar", () => {
      if (confirm("¿Descartar borrador?")) {
        writeLocal(key, null);
        m.ov.remove();
      }
    }),
    m.close,
  );
}

function collections() {
  if (readLocal("pd:n" + state.book.id)) return historyView();
  let m = panel("Colecciones");
  ["Libros leídos", "Lugares", "Citas", "Canciones", "Partidas"].forEach((name, k) =>
    m.bx.append(
      btn(null, name, async () => {
        if (!(await ensureSaved())) return;
        if ((state.book.done_days || []).includes(today()) && !(await finishDay(today()))) return;
        m.ov.remove();
        openPageEditor(null, { ti: tr(name), t: "— ", cfg: { collection: k + 1 } });
      }),
    ),
  );
  m.bx.append(m.close);
}

export { collections, openPageEditor, prompts, scratch, suggest };
