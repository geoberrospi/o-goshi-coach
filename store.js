// Saved skeletons, kept in this browser's IndexedDB on the phone. Never uploaded.
// Two stores per kind: a small summary for the History list, and the full skeleton.
const DB = 'ogc', VER = 1;
let dbp = null;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, VER);
    r.onupgradeneeded = () => {
      const d = r.result;
      for (const s of ['repMeta', 'reps', 'refMeta', 'refs']) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => { dbp = null; rej(r.error); };
  });
  return dbp;
}
const done = tx => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = tx.onabort = () => rej(tx.error || new Error('Storage failed')); });
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const names = kind => kind === 'reference' ? ['refMeta', 'refs'] : ['repMeta', 'reps'];

export function sizeOf(obj) { return new Blob([JSON.stringify(obj)]).size; }
export function newId() { return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }

// meta: small summary shown in History. full: the whole skeleton object (the export format).
export async function save(full, meta) {
  const d = await open(), [m, s] = names(full.kind), tx = d.transaction([m, s], 'readwrite');
  tx.objectStore(s).put(full); tx.objectStore(m).put(meta);
  await done(tx);
}
export async function list(kind) {
  const d = await open(), [m] = names(kind);
  const all = await req(d.transaction(m).objectStore(m).getAll());
  return all.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}
export async function get(kind, id) {
  const d = await open(), [, s] = names(kind);
  return req(d.transaction(s).objectStore(s).get(id));
}
export async function remove(kind, id) {
  const d = await open(), [m, s] = names(kind), tx = d.transaction([m, s], 'readwrite');
  tx.objectStore(m).delete(id); tx.objectStore(s).delete(id);
  await done(tx);
}
export async function updateMeta(kind, id, patch) {
  const d = await open(), [m, s] = names(kind), tx = d.transaction([m, s], 'readwrite');
  // Puts are issued from the request callbacks so the transaction stays open on every browser.
  for (const st of [tx.objectStore(m), tx.objectStore(s)]) {
    const g = st.get(id);
    g.onsuccess = () => { if (g.result) st.put({ ...g.result, ...patch }); };
  }
  await done(tx);
}
