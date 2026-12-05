// ROM guardadas SOLO en este dispositivo (IndexedDB). Nunca se suben a GitHub.
(() => {
  const DB = 'ludoteca-roms', ST = 'roms';
  const open = () => new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const tx = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction(ST, mode), s = t.objectStore(ST), out = fn(s);
      t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
      t.onerror = () => rej(t.error);
    });
  };
  window.ROMS = {
    // Sistemas que se pueden jugar y extensiones de archivo aceptadas
    SYS: {NES: {core: 'nes', ext: '.nes,.zip,.7z'}, SNES: {core: 'snes', ext: '.sfc,.smc,.zip,.7z'}},
    get: k => tx('readonly', s => s.get(k)),
    put: (k, file) => tx('readwrite', s => s.put({name: file.name, size: file.size, added: Date.now(), blob: file}, k)),
    del: k => tx('readwrite', s => s.delete(k)),
    keys: () => tx('readonly', s => s.getAllKeys()),
    persist: () => (navigator.storage && navigator.storage.persist) ? navigator.storage.persist().catch(() => false) : Promise.resolve(false)
  };
})();
