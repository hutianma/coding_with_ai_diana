// Keeping a shared binder in step with your friends' copies.
//
// On the server (supabase/together.sql) a shared binder is its design (name, cover, pages:
// the "doc") and its things (cards, badges, polaroids, sleeves: the "items"), with pictures
// as paths to photos in a private folder: { $photo: '<binder id>/<sha-256 of the photo>' }.
// Each phone keeps its own copy (a normal binder with binder.shared) plus what the server
// had when they last matched (shared.base). Syncing:
//   1. fetch the server's copy;
//   2. for each thing and for the design: if only one side changed since the base, take that
//      side; if both did, yours wins (pages are merged one by one, see mergeDoc);
//   3. tidy the result like a gift (renumber, keeping ids: only safe values, a card in one
//      pocket, every card in a pocket) and save it here;
//   4. send what's different to the server (the design only if nobody changed it meanwhile;
//      otherwise go round again).
import { giftContents, isSafe, renumber, bytesToImage } from '../gift/giftFile.js';
import { writeMany, onWrite, get } from '../storage/db.js';
import { isJournal, isBox, placeInNextPocket, homeBinder } from '../storage/collection.js';
import * as api from './api.js';
import { followBinder } from './live.js';
import { applyTalk, talkEpoch } from './talk.js';

const DOC_FIELDS = ['name', 'shape', 'coverColor', 'layout', 'pages', 'cover'];
const EMPTY_DOC = '{}';

// ---------- Fingerprints ----------

// The same JSON whatever order the keys are in (the server reorders them)
export function canon(value) {
  if (Array.isArray(value)) return `[${value.map(canon).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().filter((k) => value[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canon(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function hashText(text) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))).slice(0, 40);
}

const blobHashes = new WeakMap(); // Blob → its sha-256 (a photo's name on the server)
async function hashBlob(blob) {
  if (!blobHashes.has(blob)) {
    let bytes;
    try {
      bytes = await blob.arrayBuffer();
    } catch (err) {
      throw api.photoUnreadable(err);
    }
    blobHashes.set(blob, hex(await crypto.subtle.digest('SHA-256', bytes)));
  }
  return blobHashes.get(blob);
}

// Safari keeps each saved photo as a file, and a photo read from storage is only a link to
// it. When the record is saved again, Safari makes a new file and removes the old one, so a
// photo the app still holds may not be readable any more ("The object can not be found
// here."). Those photos are read again from storage (each only if it can't be read: one
// that can is kept as it is).
async function reloadUnreadable(binder, ctx) {
  const contents = giftContents(binder, ctx.cards, ctx.merch);
  const records = [['binders', binder],
    ...contents.cards.map((c) => ['cards', ctx.cards[c.id]]),
    ...contents.merch.map((m) => ['merch', ctx.merch[m.id]])].filter(([, value]) => value);
  for (const [store, value] of records) {
    let stored;
    const fix = async (held, key, depth) => {
      const current = held[key];
      if (current instanceof Blob) {
        if (await canRead(current)) return;
        stored ??= (await get(store, value.id)) ?? {};
        const again = sameThing(value, stored, path);
        if (again instanceof Blob && await canRead(again)) held[key] = again;
        return;
      }
      if (current && typeof current === 'object' && depth < 8) {
        for (const k of Object.keys(current)) {
          path.push(k);
          await fix(current, k, depth + 1);
          path.pop();
        }
      }
    };
    const path = [];
    for (const k of Object.keys(value)) {
      path.push(k);
      await fix(value, k, 0);
      path.pop();
    }
  }
}

const canRead = (blob) => blob.slice(0, 1).arrayBuffer().then(() => true, () => false);
// The photo at the same place in the saved copy, if that place holds the same thing there
// (every object on the way with an id has the same id: a page or a sticker moved since isn't
// mistaken for another)
function sameThing(held, stored, path) {
  let a = held;
  let b = stored;
  for (const key of path) {
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return undefined;
    if ('id' in a && a.id !== b.id) return undefined;
    a = a[key];
    b = b[key];
  }
  return b;
}

// ---------- This phone's copy, as the server would have it ----------

// { doc, docKey, items: Map(id → { id, kind, data, hash }), photos: Map(path → Blob) }
export async function snapshot(binder, cards, merch, folder) {
  const photos = new Map();
  const swap = async (value) => {
    if (value instanceof Blob) {
      const path = `${folder}/${await hashBlob(value)}`;
      photos.set(path, value);
      return { $photo: path };
    }
    if (Array.isArray(value)) return Promise.all(value.map(swap));
    if (value && typeof value === 'object') {
      const out = {};
      // (a CD track's sound stays on each phone: it isn't shared, cd/sound.js)
      for (const [k, v] of Object.entries(value)) if (v !== undefined && k !== 'sound') out[k] = await swap(v);
      return out;
    }
    return value;
  };
  const doc = await swap(Object.fromEntries(DOC_FIELDS.filter((k) => binder[k] !== undefined).map((k) => [k, binder[k]])));
  const contents = giftContents(binder, cards, merch);
  const items = new Map();
  const add = async (kind, thing) => {
    const rest = { ...thing };
    if (kind === 'card') delete rest.source; // a card's bigger original photo stays at home
    const data = await swap(rest);
    items.set(thing.id, { id: thing.id, kind, data, hash: await hashText(canon(data)) });
  };
  for (const card of contents.cards) await add('card', card);
  for (const thing of contents.merch) await add('merch', thing);
  return { doc, docKey: canon(doc), items, photos };
}

const hashes = (items) => Object.fromEntries([...items.values()].map((item) => [item.id, item.hash]));

// ---------- Merging the design ----------

const same = (a, b) => canon(a) === canon(b);

// Your design and theirs, both changed since `base`: for each part (name, cover…) and each
// page, take the side that changed; if both changed the same part, yours wins. New pages from
// both sides are kept (yours after the page they followed); a page one side deleted goes,
// unless the other side changed it.
export function mergeDoc(base, mine, theirs) {
  const out = {};
  for (const key of DOC_FIELDS) {
    if (key === 'pages') continue;
    const value = same(mine[key], base[key]) ? theirs[key] : mine[key];
    if (value !== undefined) out[key] = value;
  }
  const byId = (doc) => new Map((Array.isArray(doc.pages) ? doc.pages : []).filter((p) => p && typeof p.id === 'string').map((p) => [p.id, p]));
  const B = byId(base);
  const M = byId(mine);
  const T = byId(theirs);
  const pages = [];
  for (const [id, page] of T) {
    if (M.has(id)) pages.push(same(M.get(id), B.get(id)) ? page : M.get(id));
    else if (!B.has(id) || !same(page, B.get(id))) pages.push(page); // new there, or changed there after you deleted it
  }
  // Yours that aren't there: new here, or deleted there but changed here
  const mineList = [...M.values()];
  mineList.forEach((page, i) => {
    if (T.has(page.id)) return;
    if (B.has(page.id) && same(page, B.get(page.id))) return; // they deleted it, you didn't change it
    const before = mineList.slice(0, i).reverse().find((p) => pages.some((q) => q.id === p.id));
    const at = before ? pages.findIndex((q) => q.id === before.id) + 1 : 0;
    pages.splice(at, 0, page);
  });
  out.pages = pages;
  return out;
}

// ---------- Syncing ----------

const queues = new Map(); // binder id → the sync running for it
// The sync's own saves are marked, so they don't start another sync
const save = (changes) => writeMany(changes.map((change) => ({ ...change, fromSync: true })));

// Sync a shared binder. ctx: { binders, cards, merch } (the app's own, updated in place).
// fresh: this phone's copy is new (just joined): take the server's copy as it is.
// onProgress(text): what's happening (e.g. photos uploading).
// Resolves to { changed, ended, members }: changed — something from friends arrived;
// ended — the binder isn't shared with you any more (it's now a normal binder here).
export function syncBinder(binder, ctx, options = {}) {
  const run = (queues.get(binder.id) ?? Promise.resolve()).catch(() => {}).then(() => doSyncReading(binder, ctx, options));
  queues.set(binder.id, run);
  return run;
}

// A photo Safari can't read any more: read this binder's photos again, and try once more
async function doSyncReading(binder, ctx, options) {
  // (photos are checked first too: one whose fingerprint is already known isn't read again
  // before it's saved, and saving a photo Safari removed fails)
  await reloadUnreadable(binder, ctx);
  try {
    return await doSync(binder, ctx, options);
  } catch (err) {
    if (!err?.photoUnreadable) throw err;
    await reloadUnreadable(binder, ctx);
    try {
      // (a copy that already has a base from the first try isn't new any more)
      return await doSync(binder, ctx, { ...options, fresh: options.fresh && !binder.shared?.base });
    } catch (again) {
      if (!again?.photoUnreadable) throw again;
      throw new Error('A photo in this binder can\'t be read on this phone any more. Close the app and open it again; if this keeps showing, add that photo again.');
    }
  }
}

async function doSync(binder, ctx, { fresh = false, onProgress = () => {} } = {}) {
  let changed = false;
  // What's new (M25): friends' new things and pages (not on a first sync: everything is new
  // then), and friends' news. (What you added, for "Tell your friends": noteTold.)
  const firstTime = fresh || !binder.shared?.base;
  const found = {}; // friend's id → { cards, things, pages }
  let inbox = [];
  let newsSeen = binder.shared?.newsSeen ?? null;
  let talkRows = null; // (M26: reactions and comments, taken in at the end)
  let talkAt = 0;
  if (binder.shared) {
    talkAt = talkEpoch(binder);
    let rows;
    [talkRows, rows] = await Promise.all([api.fetchTalk(binder.shared.id), api.fetchNews(binder.shared.id, newsSeen)]);
    if (rows) {
      if (newsSeen != null) inbox = rows.filter((n) => n.from_user !== api.myId()).map(newsEntry).filter(Boolean);
      newsSeen = Math.max(Number(newsSeen) || 0, ...rows.map((n) => Number(n.id) || 0));
    }
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    if (!binder.shared) return { changed, ended: true, members: [] };
    const shared = binder.shared;
    const folder = shared.id;
    const local = await snapshot(binder, ctx.cards, ctx.merch, folder);
    const base = fresh || !shared.base ? { docKey: local.docKey, items: hashes(local.items) } : shared.base;
    fresh = false;

    const remote = await api.fetchBinder(shared.id);
    if (!remote) {
      // Not shared with you any more (or this phone had to sign in again, as someone new)
      const signedOut = Boolean(shared.meId && shared.meId !== api.myId());
      await unshare(binder);
      return { changed: true, ended: signedOut ? 'signed-out' : true, members: [] };
    }
    const remoteItems = new Map(remote.items.map((item) => [item.id, item]));
    const remoteDocKey = canon(remote.data ?? {});
    // (A design that isn't safe is ignored: yours replaces it)
    const remoteOk = remote.data && typeof remote.data === 'object' && !Array.isArray(remote.data) && isSafe(remote.data);
    const remoteDoc = remoteOk ? remote.data : local.doc;

    // Which side each thing comes from
    const take = new Map(); // id → 'mine' | 'theirs'
    const takeOut = new Set(); // what you took out (to take off the server too)
    for (const id of new Set([...local.items.keys(), ...remoteItems.keys(), ...Object.keys(base.items)])) {
      const mine = local.items.get(id)?.hash;
      const theirs = remoteItems.get(id)?.hash;
      const was = base.items[id];
      if (mine === theirs) {
        if (mine) take.set(id, 'mine');
      } else if (mine !== was && (mine || theirs === was)) {
        if (mine) take.set(id, 'mine'); // yours changed (or you took it out): yours wins
        else takeOut.add(id);
      } else if (theirs) {
        const item = remoteItems.get(id);
        if (['card', 'merch'].includes(item.kind) && item.data && typeof item.data === 'object' && isSafe(item.data)) take.set(id, 'theirs');
        else if (mine) take.set(id, 'mine');
      }
    }

    // The design
    const mineChanged = local.docKey !== base.docKey;
    const theirsChanged = remoteOk && remoteDocKey !== base.docKey;
    let doc = local.doc;
    if (theirsChanged && !mineChanged) doc = remoteDoc;
    else if (theirsChanged && mineChanged) doc = mergeDoc(base.docKey === EMPTY_DOC ? {} : JSON.parse(base.docKey), local.doc, remoteDoc);

    // Their photos we don't have yet
    const theirs = [...take].filter(([, side]) => side === 'theirs').map(([id]) => remoteItems.get(id));
    const wanted = new Set();
    findPhotos([doc, theirs.map((item) => item.data)], wanted);
    const photos = new Map(local.photos);
    const missing = [...wanted].filter((path) => !photos.has(path) && path.startsWith(`${folder}/`) && /^[0-9a-f-]{36}\/[0-9a-f]{64}$/.test(path));
    for (let i = 0; i < missing.length; i++) {
      onProgress(`Getting photos… ${i + 1} of ${missing.length}`);
      const blob = await getPhoto(missing[i]);
      if (blob) photos.set(missing[i], blob);
    }

    // Everything together, tidied like a gift (keeping ids)
    const cardList = [];
    const merchList = [];
    for (const [id, side] of take) {
      const item = side === 'mine' ? local.items.get(id) : remoteItems.get(id);
      const thing = side === 'mine' ? (ctx.cards[id] ?? ctx.merch[id]) : unswap(item.data, photos);
      if (!thing) continue;
      (item.kind === 'card' ? cardList : merchList).push(thing);
    }
    const tidy = renumber(unswap(doc, photos), cardList, merchList, { keep: true, binderId: binder.id });
    // A card nothing shows (e.g. its page was changed on both sides, and yours won) gets a pocket
    const shown = new Set(tidy.binder.pages.flatMap((page) => (isJournal(page) ? page.items.map((item) => item.cardId) : page.slots)));
    shown.add(tidy.binder.cover?.window?.cardId);
    Object.values(tidy.merch).forEach((m) => m.kind === 'sleeve' && shown.add(m.cardId));
    // (Not in a box: it has no pockets. A card that arrives in a box gets a pocket in your first
    // binder instead, below.)
    if (!isBox(tidy.binder)) Object.keys(tidy.cards).filter((id) => !shown.has(id)).forEach((id) => placeInNextPocket(tidy.binder, id));

    // Save it here: the design, what came from friends, and what they took out
    const arrived = [...take].filter(([id, side]) => side === 'theirs' && (tidy.cards[id] || tidy.merch[id])).map(([id]) => id);
    const kept = new Set([...Object.keys(tidy.cards), ...Object.keys(tidy.merch)]);
    const gone = [...local.items.keys()].filter((id) => !kept.has(id));
    const next = { ...binder };
    for (const key of DOC_FIELDS) {
      if (tidy.binder[key] !== undefined) next[key] = tidy.binder[key];
      else delete next[key];
    }
    // (a CD track's sound isn't shared: this phone keeps its own, on the same thing)
    const sounds = new Map(binder.pages.flatMap((page) => (isJournal(page) ? page.items.filter((i) => i.id && i.sound).map((i) => [i.id, i.sound]) : [])));
    if (sounds.size && Array.isArray(next.pages)) {
      next.pages = next.pages.map((page) => (isJournal(page) && Array.isArray(page.items)
        ? { ...page, items: page.items.map((i) => (sounds.has(i.id) ? { ...i, sound: sounds.get(i.id) } : i)) } : page));
    }
    const designChanged = (await snapshot(next, {}, {}, folder)).docKey !== local.docKey;
    // You changed something while this was going on: start again (so it isn't lost)
    const meanwhile = await snapshot(binder, ctx.cards, ctx.merch, folder);
    if (meanwhile.docKey !== local.docKey || canon(hashes(meanwhile.items)) !== canon(hashes(local.items))) continue;
    const otherBinders = ctx.binders.filter((b) => b !== binder);
    const deletions = gone.filter((id) => !usedElsewhere(id, otherBinders, ctx.merch));
    // A card a friend put in a box: a pocket in your first binder, so it's in a binder here too
    const inPocket = new Set(ctx.binders.flatMap((b) => b.pages.flatMap((page) => page.slots ?? [])));
    const homeless = isBox(next) ? arrived.filter((id) => tidy.cards[id] && !inPocket.has(id)) : [];
    const home = homeless.length ? homeBinder(ctx.binders) : null;
    const homeNext = home && { ...home, pages: home.pages.map((page) => (isJournal(page) ? page : { ...page, slots: [...page.slots] })) };
    if (homeNext) homeless.forEach((id) => placeInNextPocket(homeNext, id));
    if (designChanged || arrived.length || gone.length) {
      await save([
        { store: 'binders', value: next },
        ...(homeNext ? [{ store: 'binders', value: homeNext }] : []),
        ...arrived.map((id) => (tidy.cards[id] ? { store: 'cards', value: tidy.cards[id] } : { store: 'merch', value: tidy.merch[id] })),
        ...deletions.map((id) => ({ store: ctx.cards[id] ? 'cards' : 'merch', deleteId: id })),
      ]);
      Object.assign(binder, next);
      for (const key of DOC_FIELDS) if (!(key in next)) delete binder[key];
      if (homeNext) home.pages = homeNext.pages;
      for (const id of arrived) {
        if (tidy.cards[id]) ctx.cards[id] = tidy.cards[id];
        else ctx.merch[id] = tidy.merch[id];
      }
      for (const id of deletions) {
        delete ctx.cards[id];
        delete ctx.merch[id];
      }
      if (arrived.length || gone.length || theirsChanged) changed = true;
      if (!firstTime) {
        for (const id of arrived) {
          if (base.items[id] || local.items.has(id)) continue; // (changed, not new)
          add(found, remoteItems.get(id)?.added_by, tidy.cards[id] ? 'cards' : 'things');
        }
        const before = new Set((local.doc.pages ?? []).map((page) => page?.id));
        for (const page of next.pages ?? []) {
          if (!before.has(page.id) && page.addedBy && page.addedBy !== api.myId()) add(found, page.addedBy, 'pages');
        }
      }
    }

    // Send what's different
    const now = await snapshot(binder, ctx.cards, ctx.merch, folder);
    const onServer = new Set();
    findPhotos([remote.data, remote.items.map((item) => item.data)], onServer);
    const sending = [...now.items.values()].filter((item) => remoteItems.get(item.id)?.hash !== item.hash);
    const needed = new Set();
    findPhotos([now.doc, sending.map((item) => item.data)], needed);
    const uploads = [...needed].filter((path) => !onServer.has(path) && now.photos.has(path));
    for (let i = 0; i < uploads.length; i++) {
      onProgress(`Uploading photos… ${i + 1} of ${uploads.length}`);
      await api.uploadPhoto(uploads[i], now.photos.get(uploads[i]));
    }
    await api.saveItems(shared.id, sending);
    const withFriends = remote.members.length > 1 && !firstTime;
    // (noted at once: once they're on the server, a later sync can't tell they're new)
    if (withFriends) for (const item of sending) if (!remoteItems.has(item.id)) noteTold(binder, item.kind === 'card' ? 'cards' : 'things');
    // (Only what you took out: a friend's thing this phone couldn't use stays for the others)
    await api.removeItems(shared.id, [...takeOut].filter((id) => remoteItems.has(id) && !now.items.has(id)));

    let version = remote.version;
    let docKey = remoteDocKey;
    if (now.docKey !== remoteDocKey) {
      const saved = await api.saveDesign(shared.id, now.doc, remote.version);
      if (saved === null) {
        // Someone changed the design meanwhile: the things are sent; merge the design again
        binder.shared = { ...binder.shared, base: { docKey: remoteDocKey, items: hashes(now.items) } };
        continue;
      }
      if (withFriends) {
        const there = new Set((remoteOk && Array.isArray(remote.data.pages) ? remote.data.pages : []).map((page) => page?.id));
        for (const page of now.doc.pages ?? []) if (page?.addedBy === api.myId() && !there.has(page.id)) noteTold(binder, 'pages');
      }
      version = saved;
      docKey = now.docKey;
    }
    const members = remote.members.map((m) => ({ id: m.user_id, name: m.name, color: m.color }));
    if (canon(members) !== canon(shared.members ?? [])) changed = true; // (names and colors: draw again)
    // Who added each thing (for their color); what you just sent is yours
    const addedBy = {};
    for (const item of now.items.values()) addedBy[item.id] = remoteItems.get(item.id)?.added_by ?? api.myId();
    const live = binder.shared; // (what's-new fields may have changed meanwhile: seen, sent)
    binder.shared = {
      ...shared,
      unseen: mergeFound(live.unseen, found),
      talk: live.talk,
      talkSeen: live.talkSeen,
      talkBase: live.talkBase,
      talkRead: live.talkRead,
      untold: withFriends ? live.untold : undefined,
      inbox: [...(live.inbox ?? []), ...inbox].slice(-INBOX_MAX),
      newsSeen: newsSeen ?? undefined,
      version,
      owner: remote.owner === api.myId(),
      ownerId: remote.owner,
      meId: api.myId(),
      members,
      addedBy,
      syncedAt: Date.now(),
      base: { docKey, items: hashes(now.items) },
    };
    inbox.push(...applyTalk(binder, talkRows, talkAt)); // (friends' reactions and comments for you)
    await save([{ store: 'binders', value: binder }]);
    const news = Object.keys(found).length || inbox.length ? { found, inbox } : null;
    return { changed, ended: false, members, news };
  }
  throw new api.TogetherError('This binder is changing a lot right now. Try again in a moment.');
}

// ---------- What's new (M25) ----------

const INBOX_MAX = 20;
const KINDS = ['cards', 'things', 'pages'];
const addTo = (counts, kind) => { counts[kind] = (counts[kind] ?? 0) + 1; };
const add = (byPerson, who, kind) => { if (who) addTo(byPerson[who] ??= {}, kind); };
const count = (n) => Math.max(0, Math.min(999, Math.floor(Number(n) || 0)));
export function addCounts(a = {}, b = {}) {
  const out = {};
  for (const kind of KINDS) if (count(a?.[kind]) + count(b?.[kind])) out[kind] = count(a?.[kind]) + count(b?.[kind]);
  return Object.keys(out).length ? out : undefined;
}
function mergeFound(a = {}, b = {}) {
  const out = {};
  for (const who of new Set([...Object.keys(a ?? {}), ...Object.keys(b)])) {
    const sum = addCounts(a?.[who], b[who]);
    if (sum) out[who] = sum;
  }
  return Object.keys(out).length ? out : undefined;
}
// A news row from the server, checked (anything odd is left out)
function newsEntry(row) {
  if (!row || typeof row.from_user !== 'string' || !Number.isSafeInteger(Number(row.id))) return null;
  const message = typeof row.message === 'string' ? api.cleanMessage(row.message) : '';
  return { id: Number(row.id), from: row.from_user, message, counts: addCounts(row.counts && typeof row.counts === 'object' ? row.counts : {}) ?? {} };
}

// Is there anything new from friends in this binder (things, pages or news)?
export const hasNews = (binder) => Boolean(binder.shared && (binder.shared.unseen || binder.shared.inbox?.length));

// You've seen what's new (you opened the binder)
export async function markSeen(binder) {
  if (!hasNews(binder)) return;
  const { unseen: _, inbox: __, ...rest } = binder.shared;
  binder.shared = rest;
  await save([{ store: 'binders', value: binder }]);
}

// What you added and haven't told your friends about yet ({ cards, things, pages } or null)
export const untold = (binder) => binder.shared?.untold ?? null;

// You added something new (sent to the server): one more to tell your friends about
function noteTold(binder, kind) {
  binder.shared = { ...binder.shared, untold: addCounts(binder.shared.untold, { [kind]: 1 }) };
}

// Told about `counts` (or you chose not to): those are taken off (what you added meanwhile stays)
export async function clearUntold(binder, counts) {
  if (!binder.shared?.untold) return;
  const left = {};
  for (const kind of KINDS) {
    const n = count(binder.shared.untold[kind]) - count(counts?.[kind]);
    if (n > 0) left[kind] = n;
  }
  const { untold: _, ...rest } = binder.shared;
  binder.shared = Object.keys(left).length ? { ...rest, untold: left } : rest;
  await save([{ store: 'binders', value: binder }]);
}

// Does this phone's copy differ from what the server had last time? (No need to sync if not.)
export async function hasLocalChanges(binder, ctx) {
  if (!binder.shared?.base) return Boolean(binder.shared);
  const local = await snapshot(binder, ctx.cards, ctx.merch, binder.shared.id);
  const base = binder.shared.base;
  if (local.docKey !== base.docKey) return true;
  const now = hashes(local.items);
  const ids = new Set([...Object.keys(now), ...Object.keys(base.items)]);
  return [...ids].some((id) => now[id] !== base.items[id]);
}

// It isn't shared with you any more: it stays here as a normal binder
export async function unshare(binder) {
  const { shared: _, ...plain } = binder;
  await save([{ store: 'binders', value: plain }]);
  delete binder.shared;
}

// Is this card or thing shown in one of your other binders, or in an ita bag?
function usedElsewhere(id, binders, merch) {
  const inBinder = (b) => b.pages.some((page) => (isJournal(page)
    ? page.items.some((item) => item.cardId === id || item.merchId === id)
    : page.slots.includes(id))) || b.cover?.window?.cardId === id;
  const inBag = Object.values(merch).some((m) => m.kind === 'itabag' && (m.items ?? []).some((item) => item.cardId === id || item.merchId === id));
  const inSleeve = Object.values(merch).some((m) => m.kind === 'sleeve' && m.cardId === id && binders.some((b) => b.pages.some((page) => isJournal(page) && page.items.some((item) => item.merchId === m.id))));
  return binders.some(inBinder) || inBag || inSleeve;
}

function findPhotos(value, found) {
  if (Array.isArray(value)) value.forEach((v) => findPhotos(v, found));
  else if (value && typeof value === 'object') {
    if (typeof value.$photo === 'string') found.add(value.$photo);
    else Object.values(value).forEach((v) => findPhotos(v, found));
  }
}

// { $photo: path } → the photo (or null if we don't have it)
function unswap(value, photos) {
  if (Array.isArray(value)) return value.map((v) => unswap(v, photos));
  if (value && typeof value === 'object') {
    if ('$photo' in value) return photos.get(value.$photo) ?? null;
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, unswap(v, photos)]));
  }
  return value;
}

const photoCache = new Map(); // path → Blob (this visit)
async function getPhoto(path) {
  if (photoCache.has(path)) return photoCache.get(path);
  let blob = null;
  try {
    blob = bytesToImage(await api.downloadPhoto(path));
  } catch (err) {
    // Not there (any more): what used it is left out. Anything else: try again later.
    const notFound = err.status === 404 || (err.status === 400 && /not.?found/i.test(err.body ?? ''));
    if (!notFound) throw err;
    blob = null;
  }
  if (blob) {
    blobHashes.set(blob, path.split('/')[1]);
    photoCache.set(path, blob);
  }
  return blob;
}

// ---------- Keeping shared binders in step while the app is open ----------

// Syncs a shared binder a moment after you change it, when you open it (syncNow), when you
// come back to the app or online, and, for the binder you have open (follow), as soon as a
// friend changes it. ctx: { binders, cards, merch }. current(): the open binder.
// onChanged(binder): friends' changes arrived (draw it again). onEnded(binder, why): it isn't
// shared any more. onStatus(binder, state): 'syncing' | 'synced' | 'offline' | 'error' (err).
// onNews(binder, { found, inbox }): friends added things or told you something (M25).
export function watchShared({ ctx, current = () => null, onChanged = () => {}, onEnded = () => {}, onStatus = () => {}, onNews = () => {} }) {
  let timer = null;
  let following = null; // { binder, connection }
  // quiet: a sync started by itself (not by you): "Syncing…" isn't shown for it
  const run = async (binder, options, { quiet = false } = {}) => {
    if (!binder?.shared) return null;
    if (!quiet) onStatus(binder, 'syncing');
    try {
      const result = await syncBinder(binder, ctx, options);
      if (result.ended) {
        onStatus(binder, 'ended');
        onEnded(binder, result.ended);
      }
      else {
        onStatus(binder, 'synced');
        if (result.changed) onChanged(binder);
        if (result.news) onNews(binder, result.news);
      }
      return result;
    } catch (err) {
      onStatus(binder, err.offline ? 'offline' : 'error', err);
      return null;
    }
  };
  // Live changes arrive in bursts (a card and the page it's on): one sync for them
  let nudge = null;
  let nudging = null;
  const nudged = (binder) => {
    if (nudge && nudging === binder) return; // (one is coming)
    clearTimeout(nudge);
    nudging = binder;
    nudge = setTimeout(() => {
      nudge = null;
      run(binder, {}, { quiet: true });
    }, 600);
  };
  const checkAll = async () => {
    for (const binder of ctx.binders.filter((b) => b.shared)) {
      try {
        if (await hasLocalChanges(binder, ctx)) run(binder, {}, { quiet: true });
      } catch (err) {
        onStatus(binder, 'error', err);
      }
    }
  };
  const stopWriting = onWrite((changes) => {
    if (changes.every((change) => change.fromSync)) return; // (the sync's own saves)
    clearTimeout(timer);
    timer = setTimeout(checkAll, 1500);
  });
  const onVisible = () => {
    if (!document.hidden) run(current(), {}, { quiet: true });
  };
  const onOnline = () => {
    run(current(), {}, { quiet: true });
    checkAll();
  };
  document.addEventListener('visibilitychange', onVisible);
  addEventListener('online', onOnline);

  // Follow the open shared binder live (or nothing: null)
  function follow(binder) {
    if (following?.binder === binder && following.id === binder?.shared?.id) return;
    following?.connection.close();
    following = null;
    if (!binder?.shared) return;
    const owns = (table, id) => {
      const list = table === 'together_reactions' ? binder.shared?.talk?.reactions : table === 'together_comments' ? binder.shared?.talk?.comments : null;
      return Boolean(list?.some((x) => x.id === id));
    };
    following = { binder, id: binder.shared.id, connection: followBinder(binder.shared.id, { onChange: () => nudged(binder), owns }) };
  }

  return {
    syncNow: run,
    follow,
    stop() {
      stopWriting();
      clearTimeout(timer);
      clearTimeout(nudge);
      follow(null);
      document.removeEventListener('visibilitychange', onVisible);
      removeEventListener('online', onOnline);
    },
  };
}
