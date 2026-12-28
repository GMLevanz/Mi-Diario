import { playSound } from "./audio.js";
import { library } from "./biblioteca.js";
import { FONT_SIZES, PAPERS, YEAR, db, setCurrentBook, state } from "./config.js";
import { isDiaryImage } from "./fotos.js";
import { fetchPages, flushLive } from "./guardado.js";
import { alert, confirm, formatDate, tr } from "./idioma.js";
import { btn, contrastColor, el, has, modal, validColor } from "./utilidades.js";

// ===== Copias de seguridad en JSON =====

// Descarga el objeto o como archivo .json con el nombre n.
function downloadJson(n, o) {
  var a = el("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(o, null, 2)], { type: "application/json" }),
  );
  a.download = n;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// Descarga todos tus libros y todas tus páginas en un archivo «mis-libros.json».
async function exportAll() {
  var all = [],
    n = 0,
    r;
  do {
    r = await db
      .from("entries")
      .select("*")
      .eq("user_id", state.user.id)
      .order("created_at")
      .range(n, n + 999);
    if (r.error) {
      alert("No se pudo descargar.");
      return;
    }
    all = all.concat(r.data);
    n += 1000;
  } while (r.data.length === 1000);
  downloadJson("mis-libros.json", { libros: state.books, paginas: all });
  playSound("ok");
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
      playSound("ok");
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
      state.books.some(function (x) {
        return (x.title || "").toLowerCase() === title.toLowerCase();
      })
    )
      title += " (importado)";
    var y = parseInt(b.year, 10),
      closed = b.closed === true,
      brow = {
        user_id: state.user.id,
        title: title,
        author: str(b.author, 120),
        year: y >= 1900 && y <= 2200 ? y : YEAR,
        cover: validColor(b.cover, "#0b0b0b"),
        paper: has(PAPERS, b.paper) ? b.paper : "lined",
        font: has(FONT_SIZES, b.font) ? b.font : "Caveat",
        ink: validColor(b.ink, "#243044"),
        closed: false,
        shared: false,
        look: b.look || {},
        endings: b.endings || {},
        done_days: (Array.isArray(b.done_days) ? b.done_days : []).filter(function (x) {
          return typeof x === "string" && DAY.test(x);
        }),
      };
    if (b.bg && typeof b.bg === "object" && isDiaryImage(b.bg.u)) brow.bg = b.bg;
    say("Creando «" + title + "»…");
    var rb = await db.from("books").insert(brow).select("*").single();
    if (rb.error) throw new Error("No se pudo crear el libro «" + title + "».");
    var nb = rb.data;
    state.books.push(nb);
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
        user_id: state.user.id,
        book_id: nb.id,
        d: p.d,
        ti: str(p.ti, 200) || null,
        st: str(p.st, 200) || null,
        t: typeof p.t === "string" ? p.t : "",
        img: isDiaryImage(p.img) ? p.img : null,
        photos: Array.isArray(p.photos)
          ? p.photos.filter((q) => isDiaryImage(q?.u)).slice(0, 6)
          : [],
        cfg: p.cfg && typeof p.cfg === "object" && !Array.isArray(p.cfg) ? p.cfg : {},
        created_at: when(p.created_at) ? p.created_at : new Date(t0 + n).toISOString(),
      });
    });
    for (var j = 0; j < rows.length; j += 40) {
      var ch = rows.slice(j, j + 40),
        ins = await db.from("entries").insert(ch);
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
      var rc = await db
        .from("books")
        .update({
          closed: true,
          closed_at: when(b.closed_at) ? b.closed_at : new Date().toISOString(),
        })
        .eq("id", nb.id)
        .select("*")
        .single();
      if (!rc.error) setCurrentBook(rc.data);
    }
  }
  // Páginas de la copia que no pertenecían a ningún libro del archivo.
  Object.keys(byBook).forEach(function (k) {
    made.omitidas += byBook[k].length;
  });
  return made;
}

// ===== Exportación en PDF =====

// El PDF se escribe a mano con las fuentes estándar de cualquier lector (Times),
// así el texto se puede seleccionar y buscar y el archivo pesa muy poco.
// Las fotografías y fondos no se incluyen. Cada página del libro es una página del PDF.
// Anchos de los caracteres 32–126 de Times-Roman (milésimas de la altura de letra).
var TIMES_WIDTHS = [
  250, 333, 408, 500, 500, 833, 778, 333, 333, 333, 500, 564, 250, 333, 250, 278, 500, 500, 500,
  500, 500, 500, 500, 500, 500, 500, 278, 278, 564, 564, 564, 444, 921, 722, 667, 667, 722, 611,
  556, 722, 722, 333, 389, 722, 611, 889, 722, 722, 556, 722, 667, 556, 611, 722, 722, 944, 722,
  722, 611, 333, 278, 333, 469, 500, 333, 444, 500, 444, 500, 444, 333, 500, 500, 278, 278, 500,
  278, 778, 500, 500, 500, 500, 333, 389, 278, 500, 500, 722, 500, 500, 444, 480, 200, 480, 541,
];

// Signos que el PDF (codificación WinAnsi) escribe con un código propio: [código, ancho].
var PDFSP = {
  "‘": [145, 333],
  "’": [146, 333],
  "“": [147, 444],
  "”": [148, 444],
  "•": [149, 350],
  "–": [150, 500],
  "—": [151, 1000],
  "…": [133, 1000],
  "€": [128, 500],
  "¿": [191, 444],
  "¡": [161, 333],
  "«": [171, 500],
  "»": [187, 500],
  "°": [176, 400],
  "·": [183, 250],
};

// Convierte un carácter en [código, ancho]; null si no hay que escribirlo (emojis, invisibles).
function pdfEnc(c) {
  if (PDFSP[c]) return PDFSP[c];
  var k = c.charCodeAt(0);
  if (k === 0x200b || k === 0x200d || k === 0xfe0f || k === 0xfeff) return null;
  if (k >= 32 && k < 127) return [k, TIMES_WIDTHS[k - 32]];
  var kb = c.normalize("NFD").charCodeAt(0);
  var w = kb >= 32 && kb < 127 ? TIMES_WIDTHS[kb - 32] : 600;
  if (k >= 160 && k <= 255) return [k, w];
  if (kb >= 32 && kb < 127) return [kb, w];
  return [63, 444];
}

// Texto -> lista de [código, ancho].
function pdfRun(s) {
  var out = [];
  for (var c of s) {
    var e = pdfEnc(c);
    if (e) out.push(e);
  }
  return out;
}

// Ancho en puntos de una línea; fac es un margen de seguridad para negrita y cursiva.
function pdfWidth(line, size, fac) {
  var w = 0;
  line.forEach(function (x) {
    w += (x[1] * size * fac) / 1000;
  });
  return w;
}

// Escribe un texto como cadena de PDF: solo caracteres imprimibles, el resto en octal.
function pdfStr(line) {
  return line
    .map(function (x) {
      var k = Array.isArray(x) ? x[0] : x;
      if (k === 40 || k === 41 || k === 92) return "\\" + String.fromCharCode(k);
      if (k < 32 || k > 126) return "\\" + ("00" + k.toString(8)).slice(-3);
      return String.fromCharCode(k);
    })
    .join("");
}

// Reparte un texto en líneas que caben en maxW puntos, respetando los saltos de línea.
function pdfWrap(text, size, maxW, fac) {
  var lines = [],
    sp = (TIMES_WIDTHS[0] * size * fac) / 1000;
  String(text || "")
    .replace(/\r/g, "")
    .replace(/\t/g, " ")
    .split("\n")
    .forEach(function (par) {
      var cur = [],
        cw = 0;
      par.split(" ").forEach(function (word) {
        if (!word) return;
        var r = pdfRun(word),
          ww = pdfWidth(r, size, fac);
        if (cur.length && cw + sp + ww <= maxW) {
          cur = cur.concat([[32, TIMES_WIDTHS[0]]], r);
          cw += sp + ww;
          return;
        }
        if (cur.length) {
          lines.push(cur);
          cur = [];
          cw = 0;
        }
        if (ww <= maxW) {
          cur = r;
          cw = ww;
          return;
        }
        // Palabra más larga que una línea: se parte por caracteres.
        r.forEach(function (x) {
          var xw = (x[1] * size * fac) / 1000;
          if (cw + xw > maxW && cur.length) {
            lines.push(cur);
            cur = [];
            cw = 0;
          }
          cur.push(x);
          cw += xw;
        });
      });
      lines.push(cur);
    });
  return lines;
}

// Monta el archivo PDF completo (portada + una página por cada página del libro) como texto ASCII.
function buildPdf(b, rows, index) {
  var W = 440,
    H = 680,
    M = 29,
    TOP = H - 32,
    BOT = 40,
    BW = W - 2 * M,
    pages = [],
    rgb = function (h) {
      var n = parseInt(h.slice(1), 16);
      return [n >> 16, (n >> 8) & 255, n & 255]
        .map(function (v) {
          return (v / 255).toFixed(3);
        })
        .join(" ");
    },
    put = function (F, size, x, y, line) {
      return (
        "BT /" +
        F +
        " " +
        size +
        " Tf " +
        x.toFixed(2) +
        " " +
        y.toFixed(2) +
        " Td (" +
        pdfStr(line) +
        ") Tj ET"
      );
    },
    ink = rgb(validColor(b.ink, "#243044")) + " rg",
    grey = "0.420 0.420 0.420 rg",
    cv = validColor(b.cover, "#0b0b0b"),
    cc = rgb(contrastColor(cv)) + " rg",
    cov = [rgb(cv) + " rg 0 0 " + W + " " + H + " re f"],
    y = H * 0.6;
  // Portada: fondo del color del libro con título, autor y año centrados.
  pdfWrap(b.title, 30, W - 100, 1.1).forEach(function (l) {
    cov.push(cc + " " + put("F3", 30, (W - pdfWidth(l, 30, 1.1)) / 2, y, l));
    y -= 36;
  });
  y -= 8;
  [
    ["F2", 14, b.author || ""],
    ["F1", 12, String(b.year || "")],
  ].forEach(function (a) {
    var l = pdfRun(a[2]);
    if (l.length) cov.push(cc + " " + put(a[0], a[1], (W - pdfWidth(l, a[1], 1.05)) / 2, y, l));
    y -= 22;
  });
  pages.push(cov.join("\n"));
  if (index)
    for (let n = 0; n < rows.length; n += 22) {
      let lines = [put("F2", 22, 42, H - 54, pdfRun(tr("índice")))];
      rows
        .slice(n, n + 22)
        .forEach((e, j) =>
          lines.push(
            put(
              "F2",
              12,
              42,
              H - 88 - j * 22,
              pdfRun(
                n +
                  j +
                  1 +
                  "   " +
                  e.d +
                  "   " +
                  (e.ti || e.st || e.t || "").replace(/\s+/g, " ").slice(0, 32),
              ),
            ),
          ),
        );
      pages.push(lines.join("\n"));
    }
  rows.forEach(function (e, k) {
    var items = [],
      cur = [],
      py = TOP,
      num = pdfRun(String(k + 1));
    function close() {
      cur.push(grey + " " + put("F2", 14, W - 19 - pdfWidth(num, 14, 1.05), 16, num));
      pages.push(cur.join("\n"));
      cur = [];
      py = TOP;
    }
    if (!(e.cfg && e.cfg.nodate))
      pdfWrap(formatDate(e.d), 17, BW, 1.04).forEach(function (l) {
        items.push({ F: "F2", s: 17, c: grey, l: l, ld: 32 });
      });
    if (e.ti)
      pdfWrap(e.ti, 24, BW, 1.1).forEach(function (l) {
        items.push({ F: "F3", s: 24, c: ink, l: l, ld: 32 });
      });
    if (e.st)
      pdfWrap(e.st, 17, BW, 1.04).forEach(function (l) {
        items.push({ F: "F2", s: 17, c: grey, l: l, ld: 32 });
      });
    pdfWrap(e.t, 21, BW, 1).forEach(function (l) {
      items.push({ F: "F1", s: 21, c: ink, l: l, ld: 32 });
    });
    items.forEach(function (it) {
      if (it.gap) {
        py -= it.gap;
        return;
      }
      if (py - 32 < BOT - 0.5 && cur.length) close();
      if (it.l.length) cur.push(it.c + " " + put(it.F, it.s, M, py - 24, it.l));
      py -= it.ld;
    });
    close();
  });
  // Objetos del PDF: 1 catálogo, 2 páginas, 3-5 fuentes, 6 datos, luego (página, contenido) por cada hoja.
  var N = pages.length,
    kids = [],
    objs = [],
    font = function (n) {
      return "<< /Type /Font /Subtype /Type1 /BaseFont /" + n + " /Encoding /WinAnsiEncoding >>";
    };
  for (var i = 0; i < N; i++) kids.push(7 + 2 * i + " 0 R");
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objs[2] = "<< /Type /Pages /Kids [" + kids.join(" ") + "] /Count " + N + " >>";
  objs[3] = font("Times-Roman");
  objs[4] = font("Times-Italic");
  objs[5] = font("Times-Bold");
  objs[6] =
    "<< /Title (" +
    pdfStr(pdfRun(b.title || "")) +
    ") /Author (" +
    pdfStr(pdfRun(b.author || "")) +
    ") /Producer (Pensamientos) >>";
  pages.forEach(function (c, n) {
    objs[7 + 2 * n] =
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " +
      W * 0.75 +
      " " +
      H * 0.75 +
      "] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents " +
      (8 + 2 * n) +
      " 0 R >>";
    // El diario mide 440 × 680 px; en el PDF (puntos) se escala a 0,75 para respetar su tamaño real.
    c = "0.75 0 0 0.75 0 0 cm\n" + c;
    objs[8 + 2 * n] = "<< /Length " + c.length + " >>\nstream\n" + c + "\nendstream";
  });
  var out = "%PDF-1.4\n",
    off = [];
  for (var o = 1; o < objs.length; o++) {
    off[o] = out.length;
    out += o + " 0 obj\n" + objs[o] + "\nendobj\n";
  }
  var xr = out.length;
  out += "xref\n0 " + objs.length + "\n0000000000 65535 f \n";
  for (var q = 1; q < objs.length; q++) out += ("0000000000" + off[q]).slice(-10) + " 00000 n \n";
  out +=
    "trailer\n<< /Size " +
    objs.length +
    " /Root 1 0 R /Info 6 0 R >>\nstartxref\n" +
    xr +
    "\n%%EOF";
  return out;
}

// Descarga el PDF de un libro de la biblioteca. «button» es el botón pulsado (se desactiva mientras trabaja).
async function exportPdf(b, button) {
  var old = button ? button.textContent : "";
  if (button) {
    button.disabled = true;
    button.textContent = "preparando…";
  }
  try {
    await flushLive();
    var q = await fetchPages(b.id);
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
    playSound("ok");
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

export { exportAll, exportPdf, openImport };
