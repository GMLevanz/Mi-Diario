"use strict";

// El identificador y la caja cifrada viven solo en la sesión de la pestaña.
// IndexedDB admite claves CryptoKey no exportables. Nunca guarda la frase.
function sesionDeDiario() {
  const name = "pd-reload:" + location.pathname;
  const ttl = 15 * 60 * 1000;
  let timer, active = null;

  function operate(run) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => request.result.createObjectStore("keys");
      request.onerror = request.onblocked = () => reject(Error("Almacenamiento no disponible"));
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("keys", "readwrite");
        const store = tx.objectStore("keys");
        const result = run(store);
        tx.oncomplete = () => resolve(result?.result);
        tx.onabort = () => reject(tx.error);
        db.close();
      };
    });
  }

  function read() {
    try { return JSON.parse(sessionStorage.getItem(name)); }
    catch { return null; }
  }

  function forget() {
    clearTimeout(timer);
    const id = active?.id || read()?.id;
    active = null;
    try { sessionStorage.removeItem(name); } catch {}
    if (id) void operate(store => store.delete(id)).catch(() => {});
  }

  function touch() {
    if (!active) return;
    const now = Date.now();
    if (now >= active.until) return forget();
    if (active.until - now > ttl - 15000) return;
    active.until = now + ttl;
    const {id, key, until} = active;
    void operate(store => store.put({key, until}, id)).catch(forget);
    clearTimeout(timer);
    timer = setTimeout(forget, ttl);
  }

  for (const type of ["keydown", "pointerdown", "input", "wheel"]) {
    addEventListener(type, event => { if (event.isTrusted) touch(); }, {passive:true});
  }

  async function save(uid, encrypt) {
    forget();
    try {
      const id = crypto.randomUUID();
      const key = await crypto.subtle.generateKey({name:"AES-GCM", length:256}, false, ["encrypt","decrypt"]);
      const box = await encrypt(key);
      const until = Date.now() + ttl;
      await operate(store => {
        const cursor = store.openCursor();
        cursor.onsuccess = () => {
          const item = cursor.result;
          if (!item) return;
          if (item.value.until <= Date.now()) item.delete();
          item.continue();
        };
        return store.put({key, until}, id);
      });
      active = {id, key, until};
      sessionStorage.setItem(name, JSON.stringify({id, uid, box}));
      timer = setTimeout(forget, ttl);
      return true;
    } catch {
      forget();
      return false;
    }
  }

  async function resume(uid, decrypt) {
    const data = read();
    if (!data) return false;
    try {
      if (data.uid !== uid || performance.getEntriesByType("navigation")[0]?.type !== "reload") {
        return false;
      }
      // Consumir una sola vez. La nueva sesión creará otra caja y otra clave.
      const record = await operate(store => {
        const value = store.get(data.id);
        store.delete(data.id);
        return value;
      });
      if (!record || record.until <= Date.now()) return false;
      return await decrypt(record.key, data.box);
    } catch {
      return false;
    } finally {
      forget();
    }
  }
  return {save, resume, forget};
}
