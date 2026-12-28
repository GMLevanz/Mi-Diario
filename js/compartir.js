import { playSound, stopRoom } from "./audio.js";
import { db, root, state } from "./config.js";
import { bookAppearance, pageIndex, pageStep, resetReader, stage } from "./lector.js";
import {
  baseUrl,
  btn,
  el,
  input,
  labelField,
  localTime,
  modal,
  msgScreen,
  panel,
} from "./utilidades.js";

// ===== Acceso compartido y notas al margen =====

function fetchSharedBooks(bid, slug, summary_only = false) {
  return db.rpc("pd_read", {
    summary_only,
    bid: bid || null,
    diary_slug: slug || null,
    preview: new URLSearchParams(location.search).get("preview") === "1",
  });
}

// Ventana para compartir un libro: activa o desactiva el enlace público de solo lectura.
function openShare(b) {
  b =
    state.books.filter(function (x) {
      return x.id === b.id;
    })[0] || b;
  var m = modal(),
    u = baseUrl() + "?b=" + b.id,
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

    var r = await db
      .from("books")
      .update({
        shared: on.checked,
        look: b.look || bookAppearance(),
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
    if (!state.book) b.count = state.books.find((x) => x.id === b.id)?.count;
    state.books = state.books.map((x) => (x.id === b.id ? b : x));
    if (state.book?.id === b.id) state.book = b;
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
        playSound("ok");
      }
    } catch (x) {
      lk.select();
    }
  };
  row.append(
    apply,
    btn(null, "Ver como invitado", () => {
      window.open(u + "&preview=1", "_blank", "noopener");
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
    labelField("Desde", from),
    labelField("Hasta", to),
    labelField("Caduca", until),
    labelField("Permitir notas privadas", allow),
    lk,
    fm,
    row,
  );
}

function watchBook() {
  let original = state.book,
    view = stage,
    notice = btn("whisper", "", () => location.reload());
  notice.hidden = true;
  root.append(notice);
  async function poll() {
    if (view !== stage || !view.isConnected) return;
    let r = await fetchSharedBooks(original.id, null, true);
    if (view !== stage || !view.isConnected) return;
    if (!r.error && !r.data?.length) {
      stopRoom();
      resetReader();
      state.books = [];
      state.pages = [];
      state.book = null;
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
  let m = panel("Notas al margen"),
    out = el("p", "cap");
  m.bx.append(out, m.close);
  for (let e of state.pages.slice(pageIndex, pageIndex + pageStep())) {
    if (!e.id) continue;
    let box = el("section");
    m.bx.insertBefore(box, out);
    box.append(el("h3", "raw", e.ti || e.d));
    if (state.isOwner) {
      let r = await db
        .from("margin_notes")
        .select("body,created_at")
        .eq("entry_id", e.id)
        .order("created_at");
      if (!r.data?.length)
        box.append(el("p", "cap", r.error ? "No se pudo conectar." : "Sin notas."));
      for (let n of r.data || []) box.append(el("p", "raw", n.body));
    } else if (!state.user || state.preview)
      out.textContent = "Inicia sesión para dejar una nota privada.";
    else {
      let t = el("textarea");
      t.placeholder = "Nota privada para el autor";
      t.maxLength = 280;
      let send = btn(null, "Enviar al autor", async () => {
        if (!t.value.trim()) return;
        send.disabled = true;
        let r = await db.from("margin_notes").insert({ body: t.value.trim(), entry_id: e.id });
        out.textContent = r.error ? "No se pudo guardar." : "Guardado";
        send.disabled = false;
        if (!r.error) t.value = "";
      });
      box.append(t, send);
    }
  }
}

export { fetchSharedBooks, notes, openShare, watchBook };
