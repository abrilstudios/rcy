// The last recording, kept in IndexedDB until the next one replaces it, so it
// survives the panel closing. Shared by offscreen.js and panel.js.
const rcyDb = (() => {
  function open() {
    return new Promise((resolve, reject) => {
      const r = indexedDB.open("rcy", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("takes");
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }
  async function run(mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("takes", mode);
      const req = fn(tx.objectStore("takes"));
      tx.oncomplete = () => { db.close(); resolve(req && req.result); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }
  return {
    put: (take) => run("readwrite", (s) => s.put(take, "last")),
    get: () => run("readonly", (s) => s.get("last")),
  };
})();
