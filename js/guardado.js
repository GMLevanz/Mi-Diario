import { playSound } from "./audio.js";
import { fetchSharedBooks } from "./compartir.js";
import { db, root, state } from "./config.js";
import { openPageEditor } from "./editor.js";
import { LANG, alert, confirm, tr } from "./idioma.js";
import { renderPages, stage } from "./lector.js";
import { btn, el, fold, panel, readLocal, sleep, today, writeLocal } from "./utilidades.js";

// Descarga todas las páginas de un libro, de mil en mil (límite de Supabase),
// ordenadas por fecha y por orden de creación.
async function fetchPages(bid) {
  if (!state.isOwner) {
    let r = await fetchSharedBooks(bid);
    return {
      data: r.data?.[0]?.pages,
      error: r.error || (!r.data?.length ? { message: tr("Acceso finalizado") } : null),
    };
  }
  var all = [],
    n = 0,
    r;
  do {
    r = await db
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
  return { data: all };
}

// ===== Guardado local, sincronización y conflictos =====

// Muestra en la barra el estado de guardado («Guardando…», «Guardado», errores).
function showSaveStatus(t) {
  var n = document.getElementById("svs");
  if (n) n.textContent = t;
  queueStatus();
}

// Las hojas sin id se distinguen incluso si se pegan varias estando sin conexión.
function localId() {
  return crypto.randomUUID?.() || Date.now() + "-" + Math.random().toString(36).slice(2);
}

function pendingKey() {
  return "pd_queue:" + state.user.id + ":" + state.book.id;
}

function checkpoint(e) {
  let draft = {
    ts: Date.now(),
    book: state.book.id,
    base: e.updated_at,
    t: e.t,
    d: e.d,
    revision: localId(),
  };
  e._revision = draft.revision;
  if (e.id) writeLocal("pd:" + e.id, draft);
  else {
    e._local ||= localId();
    let list = readLocal(pendingKey()) || {};
    list[e._local] = draft;
    writeLocal(pendingKey(), list);
  }
}

function restorePending() {
  let list = readLocal(pendingKey()) || {},
    legacy = readLocal("pdn:" + state.book.id);
  if (legacy) {
    list[localId()] = legacy;
    writeLocal(pendingKey(), list);
    writeLocal("pdn:" + state.book.id, null);
  }
  for (let [id, draft] of Object.entries(list)) {
    let e = {
      _local: id,
      _d: true,
      t: draft.t || "",
      d: draft.d || today(),
      photos: [],
      cfg: { nodate: true },
    };
    state.pages.push(e);
    scheduleSave(e);
  }
}

// Guardar el borrador local de inmediato y esperar 900 ms antes de sincronizar.
function scheduleSave(e) {
  e._d = true;
  clearTimeout(e._tm);
  e._tm = setTimeout(function () {
    e._tm = null;
    savePage(e);
  }, 900);
  showSaveStatus("Sin guardar…");
  checkpoint(e);
}

// Guarda la página e en Supabase (actualiza si ya existe, la crea si es nueva).
//  - Si otra pestaña o dispositivo la cambió antes, avisa del conflicto y no la pisa.
//  - Si falla (sin conexión), reintenta a los 8 s; el texto sigue a salvo en el dispositivo.
async function savePage(e) {
  if (e._conflict || !state.isOwner || !state.pages.includes(e)) return;
  if (e._s) {
    e._again = true;
    return;
  }
  if (!e.id && !e._local) checkpoint(e);
  let localKey = pendingKey();
  e._s = true;
  e._d = false;
  showSaveStatus("Guardando…");
  var row = { d: e.d, t: e.t || "", updated_at: new Date().toISOString() },
    r;
  try {
    if (e.id) {
      r = await db
        .from("entries")
        .update(row)
        .eq("id", e.id)
        .eq("updated_at", e.updated_at)
        .select("id,updated_at");
      if (r.error) throw r.error;
      if (!r.data.length) {
        e._s = false;
        e._conflict = true;
        e._d = false;
        checkpoint(e);
        if (state.pages.includes(e) && stage) renderPages();
        showSaveStatus("Conflicto. Revisa el historial local para elegir una versión.");
        return;
      }
      e.updated_at = r.data[0].updated_at;
    } else {
      r = await db
        .from("entries")
        .insert(
          Object.assign(
            {
              user_id: state.user.id,
              book_id: state.book.id,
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
      if (r.error) throw r.error;
      e.id = r.data.id;
      e.updated_at = r.data.updated_at;
      let list = readLocal(localKey) || {};
      delete list[e._local];
      writeLocal(localKey, Object.keys(list).length ? list : null);
    }
    e._s = false;
    if (e._d || e._again) {
      checkpoint(e);
      e._again = false;
      savePage(e);
      return;
    }
    if (readLocal("pd:" + e.id)?.revision === e._revision) writeLocal("pd:" + e.id, null);
    if (e._resolved) {
      playSound("resolved");
      delete e._resolved;
    }
    showSaveStatus("Guardado");
  } catch (x) {
    e._s = false;
    e._d = true;
    showSaveStatus("Error al guardar. Tu texto está a salvo en este dispositivo.");
    setTimeout(function () {
      if (e._d) savePage(e);
    }, 8000);
  }
}

// Guarda dos páginas seguidas, en orden (la que se llenó y la que recibió el sobrante).
async function savePagePair(a, b) {
  for (let e of [a, b]) {
    clearTimeout(e._tm);
    e._tm = null;
    e._d = true;
    checkpoint(e);
  }
  await savePage(a);
  await savePage(b);
}

// Espera a que termine de guardarse todo lo pendiente (se usa antes de salir o cambiar de pantalla).
async function flushLive() {
  for (var j = 0; j < state.pages.length; j++) {
    var e = state.pages[j];
    while (e._s) await sleep(60);
    if (e._tm) {
      clearTimeout(e._tm);
      e._tm = null;
    }
    if (e._d) await savePage(e);
  }
}

async function ensureSaved() {
  await flushLive();
  if (state.pages.some((e) => e._s || e._d || e._conflict)) {
    alert("Revisa los cambios pendientes.");
    return false;
  }
  return true;
}

function remember(e, draft) {
  if (!e?.id) return;
  let key = "pd_history:" + state.user.id + ":" + state.book.id;
  writeLocal(
    key,
    [
      { id: e.id, when: Date.now(), local: draft.t, remote: e.t, d: e.d },
      ...(readLocal(key) || []),
    ].slice(0, 15),
  );
}

async function historyView() {
  let m = panel("Historial local"),
    log = readLocal("pd_history:" + state.user.id + ":" + state.book.id) || [];
  m.bx.append(m.close);
  let r = await fetchPages(state.book.id);
  if (r.error) m.bx.append(el("p", "cap", "Sin conexión"));
  let missing = [];
  if (r.data) {
    let ids = new Set(r.data.map((e) => e.id));
    try {
      for (let key of Object.keys(localStorage)) {
        if (!key.startsWith("pd:") || key === "pd:n" + state.book.id || ids.has(key.slice(3)))
          continue;
        let draft = readLocal(key);
        if (draft?.book === state.book.id) missing.push({ key, draft });
      }
    } catch {}
  }
  for (let e of state.pages) {
    let draft = readLocal("pd:" + e.id),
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
  let fresh = readLocal("pd:n" + state.book.id);
  if (fresh)
    m.bx.append(
      btn(null, "Recuperar página nueva", () => {
        m.ov.remove();
        openPageEditor(null);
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
            state.pages = state.pages.filter((e) => "pd:" + e.id !== key);
            openPageEditor(null, { review: draft, orphanKey: key });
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
          let k = state.pages.findIndex((e) => e.id === h.id);
          if (k < 0 || state.pages[k]._s || state.pages[k]._d || !confirm("¿Descartar borrador?"))
            return;
          writeLocal("pd:" + h.id, null);
          state.pages[k] = r.data.find((e) => e.id === h.id);
          m.ov.remove();
          renderPages();
        }),
        btn(null, "Usar borrador y editar", async () => {
          let k = state.pages.findIndex((e) => e.id === h.id);
          if (k < 0 || state.pages[k]._s || state.pages[k]._d) return;
          let server = r.data.find((e) => e.id === h.id);
          state.pages[k] = server;
          m.ov.remove();
          renderPages();
          openPageEditor(k, { review: readLocal("pd:" + h.id) });
        }),
      );
  }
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
    state.pages.filter((e) => e._d || e._s || e._conflict || (e.id && localExists("pd:" + e.id)))
      .length + Number(!!readLocal("pd:n" + state.book.id));
  box.textContent = count ? "Pendientes · " + count : navigator.onLine ? "" : "Sin conexión";
  box.hidden = !box.textContent;
}

// ===== Eventos de conectividad y escritura =====

function initSaving() {
  // Si hay cambios sin guardar, el navegador pide confirmación antes de cerrar la pestaña.
  addEventListener("beforeunload", function (ev) {
    if (
      state.pages.some(function (e) {
        return e._d || e._s;
      })
    ) {
      ev.preventDefault();
      ev.returnValue = "";
    }
  });

  // Al volver la conexión, reintenta guardar las páginas pendientes.
  addEventListener("online", function () {
    state.pages.forEach(function (e) {
      if (e._d && !e._s) savePage(e);
    });
  });
  addEventListener("offline", queueStatus);
  addEventListener("online", queueStatus);
  root.addEventListener("beforeinput", (ev) => {
    if (ev.target.matches("textarea")) {
      if (ev.inputType === "insertFromPaste") playSound("paste");
      else if (ev.inputType?.startsWith("delete")) playSound("erase");
    }
  });
}

export {
  ensureSaved,
  fetchPages,
  flushLive,
  historyView,
  initSaving,
  localId,
  queueStatus,
  remember,
  restorePending,
  savePage,
  savePagePair,
  scheduleSave,
  showSaveStatus,
};
