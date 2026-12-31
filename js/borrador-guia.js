"use strict";

// Adaptador limitado al libro nuevo. No delega consultas al diario del usuario.
// Fotos, grabaciones y borradores permanecen en memoria hasta confirmar.
function crearBorradorGuia() {
  const tables = {books: [], entries: []};
  const blobs = new Map(), local = new Map();
  const copy = value => structuredClone(value);
  let committed = false;
  const uploaded = new Map();

  function from(table) {
    const filters = [], sorts = [];
    let mode = "read", values, single = false, start = 0, end = Infinity;
    const query = {
      select() { return query; },
      insert(data) { mode = "insert"; values = data; return query; },
      update(data) { mode = "update"; values = data; return query; },
      delete() { mode = "delete"; return query; },
      eq(name, value) { filters.push(row => row[name] === value); return query; },
      order(key) { sorts.push(key); return query; },
      range(a, b) { start = a; end = b + 1; return query; },
      single() { single = true; return query; },
      then(resolve, reject) { return Promise.resolve().then(execute).then(resolve, reject); }
    };
    function execute() {
      const rows = tables[table];
      if (!rows || committed) return {error: Error("Borrador cerrado")};
      let data = rows.filter(row => filters.every(check => check(row)));
      if (mode === "insert") {
        data = [values].flat().map(row => {
          const now = new Date(Date.now() + rows.length).toISOString();
          const item = {
            id:crypto.randomUUID(), created_at:now, updated_at:now,
            ...(table === "books" ? {done_days:[], closed:false, shared:false} : {photos:[], cfg:{}}),
            ...copy(row)
          };
          rows.push(item);
          return item;
        });
      } else if (mode === "update") {
        for (const row of data) Object.assign(row, copy(values));
      } else if (mode === "delete") {
        tables[table] = rows.filter(r => !data.includes(r));
      }
      for (const key of sorts.reverse()) {
        data.sort((a,b) => String(a[key]).localeCompare(String(b[key])));
      }
      data = data.slice(start, end);
      return {data:copy(single ? data[0] : data), error:null};
    }
    return query;
  }

  async function upload(blob) {
    const id = "mem:" + crypto.randomUUID();
    blobs.set(id, blob);
    return id;
  }

  async function keep(vault) {
    const book = copy(tables.books[0]);
    if (!book || committed) throw Error("No hay libro");
    const rows = copy(tables.entries);
    async function attach(object, key) {
      const ref = object?.[key];
      if (!ref) return;
      if (!blobs.has(ref)) throw Error("Adjunto no disponible");
      if (!uploaded.has(ref)) uploaded.set(ref, await vault.upload(blobs.get(ref)));
      object[key] = uploaded.get(ref);
    }
    await attach(book.bg, "u");
    for (const row of rows) {
      await attach(row.cfg?.bg, "u");
      await attach(row.cfg?.voice, "path");
      for (const p of row.photos) await attach(p, "u");
    }
    delete book.updated_at;
    book.shared = false;
    // Los IDs son estables para poder comprobar una respuesta perdida al reintentar.
    const created = await vault.from("books").insert(book);
    if (created.error) {
      const found = await vault.from("books").select("id").eq("id", book.id).single();
      if (!found.data) throw created.error;
    }
    if (rows.length) {
      const saved = await vault.from("entries").insert(rows);
      if (saved.error) {
        const found = await vault.from("entries").select("id").eq("book_id", book.id);
        const ids = new Set(found.data?.map(r => r.id));
        if (rows.some(row => !ids.has(row.id))) throw saved.error;
      }
    }
    committed = true;
    return {...book, count:rows.length};
  }
  return {
    local, blobs, keep, tables,
    vault: {
      from, upload, valid:ref => blobs.has(ref),
      convert:async ref => ref,
      download:async ref => blobs.get(ref)
    }
  };
}
