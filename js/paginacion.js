"use strict";

const Paginacion = (() => {
  const segmenter = typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter("es", {granularity: "grapheme"})
    : null;

  // Mide prefijos cortos antes de probar con todo un capítulo.
  // Mantiene el delimitador original a un lado del corte.
  function cut(text, fits) {
    let lo = 0, hi = Math.min(256, text.length);
    while (hi < text.length && fits(text.slice(0, hi))) {
      lo = hi;
      hi = Math.min(hi * 2, text.length);
    }
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (fits(text.slice(0, mid))) lo = mid;
      else hi = mid - 1;
    }
    if (lo === text.length || !lo) return lo;
    if (segmenter) {
      lo = segmenter.segment(text).containing(lo).index;
    } else if (/[\uDC00-\uDFFF]/.test(text[lo])) {
      lo--;
    }
    if (!lo || /\s/u.test(text[lo]) || /\s/u.test(text[lo - 1])) return lo;
    const start = Math.max(0, lo - 45);
    const word = text.slice(start, lo).search(/\s\S*$/u);
    const split = start + word + 1;
    if (word < 0 || split < lo * 0.65) return lo;
    return segmenter ? segmenter.segment(text).containing(split).index : split;
  }

  function split(text, first, more) {
    const chunks = [];
    let cursor = 0;
    do {
      const tail = text.slice(cursor);
      const n = cut(tail, chunks.length ? more : first);
      if (!n && chunks.length) throw Error("No hay espacio para un renglón");
      chunks.push(tail.slice(0, n));
      cursor += n;
    } while (cursor < text.length);
    return chunks;
  }

  // Las continuaciones se enlazan en la configuración cifrada. Insertar una
  // hoja intermedia no exige modificar las fechas ni reescribir hojas ajenas.
  function order(rows) {
    const byId = new Map(rows.map(row => [row.id || row._insertId, row]));
    const children = new Map(), base = [], seen = new Set(), out = [];
    for (const row of rows) {
      const parent = row.cfg?.after && byId.get(row.cfg.after);
      if (!parent || parent.d !== row.d || parent.book_id !== row.book_id) {
        base.push(row);
        continue;
      }
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(row);
    }
    for (const row of [...base, ...rows]) {
      const stack = [row];
      while (stack.length) {
        const current = stack.pop();
        if (seen.has(current)) continue;
        seen.add(current);
        out.push(current);
        stack.push(...(children.get(current) || []));
      }
    }
    return out;
  }
  return {cut, split, order};
})();

if (typeof module !== "undefined") module.exports = Paginacion;
