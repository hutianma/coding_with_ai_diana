// A tiny wrapper around IndexedDB, the browser's on-device database.
// Everything stays on this device; nothing is uploaded.
//
// Stores:
//   cards   – one record per card you made (photos are kept as Blobs)
//   binders – your binders: name, cover, layout, pages of card ids
//   merch   – badges and polaroids (added in version 2)
//   settings – bigger settings for this device, e.g. your photo behind the shelf (version 3)

const DB_NAME = 'pocket-fandom';
const DB_VERSION = 3;
const OPEN_TIMEOUT_MS = 10000;
const WRITE_TIMEOUT_MS = 10000; // a save that hasn't finished by then is reported as failed
export const STORES = ['cards', 'binders', 'merch', 'settings'];

let dbPromise = null;

// If the browser won't let us save (some private-browsing modes, or the database never
// answers), we keep everything in memory instead, so the app still works, and the app
// says that cards won't be kept. A database that's busy in another tab is an error instead,
// so saved cards are never hidden behind memory mode.
let memory = null; // { storeName: Map(id → record) } when saving isn't available

export function savingIsAvailable() {
  return memory === null;
}

// ?memory in the link: keep everything in memory (used by the automated tests, so they
// never touch saved cards and don't depend on the browser's database)
const memoryOnlyLink = new URLSearchParams(location.search).has('memory');

function openDb() {
  if (memoryOnlyLink && !memory) {
    memory = Object.fromEntries(STORES.map((name) => [name, new Map()]));
    dbPromise = Promise.resolve(null);
  }
  dbPromise ??= Promise.race([
    openIndexedDb(),
    new Promise((_, reject) => setTimeout(() => reject(new Error('timed out')), OPEN_TIMEOUT_MS)),
  ]).catch((err) => {
    if (err.name === 'BlockedError') {
      dbPromise = null; // let a reload try again
      throw err;
    }
    memory = Object.fromEntries(STORES.map((name) => [name, new Map()]));
    return null;
  });
  return dbPromise;
}

function openIndexedDb() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) throw new Error('IndexedDB is not available');
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      for (const name of STORES) {
        if (!request.result.objectStoreNames.contains(name)) {
          request.result.createObjectStore(name, { keyPath: 'id' });
        }
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      // A newer version of the app (another tab) needs to upgrade the database:
      // let it, and reload this tab so it runs the new version too
      db.onversionchange = () => {
        db.close();
        location.reload();
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      const err = new Error('Pocket Fandom is open in another tab. Close the other tab and reload.');
      err.name = 'BlockedError';
      reject(err);
    };
  });
}

// Run one transaction and resolve when it has been saved
async function run(storeName, mode, work) {
  const db = await openDb();
  if (!db) return memoryRun(storeName, work);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    let result;
    const request = work(store);
    if (request) request.onsuccess = () => { result = request.result; };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Saving was cancelled (is the device out of space?)'));
  });
}

export const getAll = (storeName) => run(storeName, 'readonly', (s) => s.getAll());
export const get = (storeName, id) => run(storeName, 'readonly', (s) => s.get(id));

// Told after every save: listener(changes). (Together uses it to send changes to friends.)
const writeListeners = new Set();
export function onWrite(listener) {
  writeListeners.add(listener);
  return () => writeListeners.delete(listener);
}
const told = (changes) => writeListeners.forEach((listener) => {
  try { listener(changes); } catch { /* a listener's problem isn't the save's */ }
});

// Save or delete several records in different stores all at once (all or nothing).
// Each change is { store, value } to save, or { store, deleteId } to delete.
export async function writeMany(changes) {
  await writeOnly(changes);
  told(changes);
}

// Safari keeps each photo saved here as a file, and a photo read from here is only a link to
// that file. Saving the record again makes a new file and removes the old one, so the photo
// the app still holds can't be read any more ("The object can not be found here."). So after a
// save, the photos just saved are read back and put in place of the old ones (in place: the
// same objects the app uses).
function hasBlob(value, depth = 0) {
  if (value instanceof Blob) return true;
  if (!value || typeof value !== 'object' || depth > 8) return false;
  return Object.values(value).some((v) => hasBlob(v, depth + 1));
}

const firstCopy = new WeakMap(); // a photo read back → the one it replaced first (the same picture)
// The photo this one replaced (so what's known about it, like its fingerprint, still holds)
export function sameAs(blob) {
  return firstCopy.get(blob) ?? null;
}

function copyBlobs(target, source, depth = 0) {
  if (!target || !source || typeof target !== 'object' || typeof source !== 'object' || depth > 8) return;
  for (const key of Object.keys(target)) {
    if (target[key] instanceof Blob) {
      if (source[key] instanceof Blob && source[key] !== target[key]) {
        firstCopy.set(source[key], firstCopy.get(target[key]) ?? target[key]);
        target[key] = source[key];
      }
    } else copyBlobs(target[key], source[key], depth + 1);
  }
}

async function useSavedBlobs(db, changes) {
  const saved = changes.filter((c) => c.deleteId === undefined && hasBlob(c.value));
  if (!saved.length) return;
  const names = [...new Set(saved.map((c) => c.store))];
  await new Promise((resolve) => {
    const tx = db.transaction(names, 'readonly');
    for (const { store, value } of saved) {
      const request = tx.objectStore(store).get(value.id);
      request.onsuccess = () => copyBlobs(value, request.result);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve(); // (the save itself worked: keep the old ones)
    tx.onabort = () => resolve();
  });
}

// Read one record's photos again from here (when the ones held can't be read any more)
export async function reloadBlobs(storeName, value) {
  const stored = await get(storeName, value.id);
  if (stored) copyBlobs(value, stored);
}

async function writeOnly(changes) {
  const db = await openDb();
  if (!db) {
    for (const { store, value, deleteId } of changes) {
      if (deleteId !== undefined) memory[store].delete(deleteId);
      else memory[store].set(value.id, value);
    }
    return;
  }
  const names = [...new Set(changes.map((c) => c.store))];
  return withTimeout(new Promise((resolve, reject) => {
    const tx = db.transaction(names, 'readwrite');
    for (const { store, value, deleteId } of changes) {
      if (deleteId !== undefined) tx.objectStore(store).delete(deleteId);
      else tx.objectStore(store).put(value);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Saving was cancelled (is the device out of space?)'));
  })).then(() => useSavedBlobs(db, changes));
}

// Give up on a save that never finishes, so the app shows an error instead of waiting forever
function withTimeout(promise) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Saving took too long. Please try again.')), WRITE_TIMEOUT_MS)),
  ]);
}

// Ask the browser not to clear our data when space is low (works best when the
// app is added to the home screen; Safari may otherwise clear site data after
// 7 days without a visit)
export function askToKeepData() {
  navigator.storage?.persist?.().catch(() => {});
}

// Small settings for this device (e.g. the binder you last looked at), kept in the
// browser's localStorage. Not kept with ?memory (tests), or if the browser blocks it.
export function remember(key, value) {
  if (memoryOnlyLink) return;
  try { localStorage.setItem(`pocket-fandom:${key}`, value); } catch { /* not kept: fine */ }
}

export function recall(key) {
  if (memoryOnlyLink) return null;
  try { return localStorage.getItem(`pocket-fandom:${key}`); } catch { return null; }
}

// The same reads as `run`, against the in-memory fallback
function memoryRun(storeName, work) {
  const map = memory[storeName];
  const store = {
    getAll: () => ({ result: [...map.values()] }),
    get: (id) => ({ result: map.get(id) }),
  };
  return work(store).result;
}
