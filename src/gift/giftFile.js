// Gifts: one binder packed into a single file you can send to a friend (AirDrop, a chat app,
// email…). Opening the file in Pocket Fandom gives them their own copy to keep and edit.
// Nothing is uploaded anywhere: the file is the gift.
//
// What's in the file (JSON): who it's for and from, a short message and the wrapping paper,
// the binder (cover and pages), every card it shows (in pockets, on journal pages, in the cover
// window, in sleeves) and every badge, polaroid and sleeve on its journal pages. Pictures are
// stored as data URLs in an `images` list; the records point at them with { $image: n }.
// A CD's sounds (cd/sound.js) likewise, in a `sounds` list, pointed at with { $sound: n }.
// A card's bigger original photo (kept for re-cropping) stays at home: the gift is much smaller,
// and your friend re-crops from the card itself.
//
// A gift file comes from someone else, so opening one is careful: it must look exactly like a
// gift, every picture must really be a PNG, JPEG, WebP or GIF, settings can't carry HTML or
// CSS, and everything gets new ids so it can never replace anything you already have.
import { isJournal, isBox, floorOf, LAYOUTS } from '../storage/collection.js';
import { makeId } from '../storage/ids.js';
import { emptySlots } from '../binder/layout.js';
import { PATTERNS } from '../decor/patterns.js';
import { TEXT_MAX as JOURNAL_TEXT_MAX } from '../journal/JournalPage.js';
import { BACK_TEXT_MAX } from '../cards/CardBack.js';
import { LINE_MAX } from '../binder/CoverDesign.js';
import { anyColor } from '../decor/colorWheel.js';
import { isSoundBlob, dataUrlToSound } from '../cd/sound.js';
import { SONG_NAME_MAX } from '../cd/songs.js';

const BINDER_NAME_MAX = 40; // as in the cover editor

export const GIFT_APP = 'pocket-fandom';
export const GIFT_TYPE = 'gift';
export const GIFT_VERSION = 1;
export const GIFT_MAX_BYTES = 60 * 1024 * 1024; // bigger files are refused (phones run out of memory)
export const NOTE_MAX = 40; // "To" and "From"
export const MESSAGE_MAX = 200;

export const WRAP_COLORS = [
  { value: '#f4b6c8', name: 'Pink' },
  { value: '#c9b8f0', name: 'Lilac' },
  { value: '#a8d8f0', name: 'Sky' },
  { value: '#b7e4c7', name: 'Mint' },
  { value: '#ffe08a', name: 'Butter' },
  { value: '#f4f1ee', name: 'Cream' },
  { value: '#e05a6d', name: 'Cherry' },
  { value: '#7d4e6d', name: 'Plum' },
];
export const RIBBON_COLORS = [
  { value: '#ffffff', name: 'White' },
  { value: '#e05a6d', name: 'Red' },
  { value: '#d9b45a', name: 'Gold' },
  { value: '#c0c4cc', name: 'Silver' },
  { value: '#3b2f3a', name: 'Black' },
];
export const WRAP_PATTERNS = PATTERNS;

export function defaultWrap() {
  return { color: WRAP_COLORS[0].value, pattern: 'dots', ribbon: RIBBON_COLORS[0].value };
}

// The wrapping (paper and ribbon: any #rrggbb), with anything unknown replaced by the default
export function wrapOf(wrap = {}) {
  const fallback = defaultWrap();
  return {
    color: anyColor(wrap?.color, fallback.color),
    pattern: WRAP_PATTERNS.some((p) => p.value === wrap?.pattern) ? wrap.pattern : fallback.pattern,
    ribbon: anyColor(wrap?.ribbon, fallback.ribbon),
  };
}

// ---------- What goes in ----------

// The cards and things a binder shows: { cards: [card], merch: [thing] }
export function giftContents(binder, cards = {}, merch = {}) {
  const cardIds = new Set();
  const merchIds = new Set();
  for (const page of binder.pages) {
    if (isJournal(page)) {
      for (const item of page.items) {
        if (item.kind === 'card') cardIds.add(item.cardId);
        if (item.kind === 'merch') merchIds.add(item.merchId);
      }
    } else {
      page.slots.forEach((id) => id && cardIds.add(id));
    }
  }
  if (binder.cover?.window?.cardId) cardIds.add(binder.cover.window.cardId);
  const things = [...merchIds].map((id) => merch[id]).filter((m) => m && m.kind !== 'itabag');
  for (const thing of things) if (thing.kind === 'sleeve' && thing.cardId) cardIds.add(thing.cardId);
  return { cards: [...cardIds].map((id) => cards[id]).filter(Boolean), merch: things };
}

// About how big the gift file will be, in bytes (pictures grow by a third as text)
export function giftSize(binder, cards, merch) {
  const { cards: cardList, merch: merchList } = giftContents(binder, cards, merch);
  const blobs = [];
  findBlobs([binder, cardList.map(withoutSource), merchList], blobs);
  const bytes = [...new Set(blobs)].reduce((sum, b) => sum + b.size, 0);
  return Math.round(bytes * 4 / 3) + 4096;
}

// What would stop your friend's app from opening this gift, said for you (or '' if nothing)
export function giftProblem(binder, cards, merch) {
  const { cards: cardList, merch: merchList } = giftContents(binder, cards, merch);
  const blobs = [];
  findBlobs([binder, cardList.map(withoutSource), merchList], blobs);
  const pictures = new Set(blobs.filter((b) => !isSoundBlob(b)));
  const sounds = new Set(blobs.filter(isSoundBlob));
  if (sounds.size > MAX_SOUNDS) return `This has too many sounds for one gift (${sounds.size}; the most is ${MAX_SOUNDS}).`;
  if (pictures.size > MAX_IMAGES) return `This binder has too many pictures for one gift (${pictures.size}; the most is ${MAX_IMAGES}).`;
  if ([...pictures].some((b) => !SIGNATURES[b.type])) return 'A picture in this binder is in a kind of file a gift can\'t carry.';
  const { gift: _, shared: __, ...plainBinder } = binder;
  const swapped = swapPictures([plainBinder, cardList.map(withoutSource), merchList], [], []);
  if (!isSafe(swapped, 0)) return 'Something in this binder can\'t be put in a gift.';
  return '';
}

const withoutSource = ({ source: _, ...card }) => card;

// Every picture (Blob) in these records, added to list
export function findBlobs(value, list) {
  if (value instanceof Blob) list.push(value);
  else if (Array.isArray(value)) value.forEach((v) => findBlobs(v, list));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => findBlobs(v, list));
}

// ---------- Packing ----------

// The gift file (a File, ready to share or download).
// note: { to, from, message }, wrap: { color, pattern, ribbon }.
export async function packGift({ binder, cards = {}, merch = {}, note = {}, wrap = defaultWrap() }) {
  const contents = giftContents(binder, cards, merch);
  const blobs = [];
  const sounds = [];
  const swap = (value) => swapPictures(value, blobs, sounds);
  const { gift: _, shared: __, ...plainBinder } = binder; // a gift you got (or a shared binder) goes as new
  const header = {
    app: GIFT_APP,
    type: GIFT_TYPE,
    version: GIFT_VERSION,
    madeAt: Date.now(),
    note: {
      to: cleanText(note.to, NOTE_MAX),
      from: cleanText(note.from, NOTE_MAX),
      message: cleanText(note.message, MESSAGE_MAX),
    },
    wrap: wrapOf(wrap),
    binder: swap(plainBinder),
    cards: swap(contents.cards.map(withoutSource)),
    merch: swap(contents.merch),
  };
  // Built in pieces so a big gift never has to be one huge string
  const json = JSON.stringify(header);
  const parts = [json.slice(0, -1), ',"images":['];
  for (let i = 0; i < blobs.length; i++) {
    parts.push(i ? ',"' : '"', await blobToDataUrl(blobs[i]), '"');
  }
  parts.push(']');
  if (sounds.length) {
    parts.push(',"sounds":[');
    for (let i = 0; i < sounds.length; i++) parts.push(i ? ',"' : '"', await blobToDataUrl(sounds[i]), '"');
    parts.push(']');
  }
  parts.push('}');
  const name = `Pocket Fandom gift - ${fileSafe(binder.name) || 'binder'}.json`;
  return new File(parts, name, { type: 'application/json' });
}

// A copy with every picture replaced by { $image: n } (its place in `blobs`, added once), and
// every sound by { $sound: n } (in `sounds`)
function swapPictures(value, blobs, sounds) {
  if (isSoundBlob(value)) {
    let n = sounds.indexOf(value);
    if (n === -1) n = sounds.push(value) - 1;
    return { $sound: n };
  }
  if (value instanceof Blob) {
    let n = blobs.indexOf(value);
    if (n === -1) n = blobs.push(value) - 1;
    return { $image: n };
  }
  if (Array.isArray(value)) return value.map((v) => swapPictures(v, blobs, sounds));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, swapPictures(v, blobs, sounds)]));
  return value;
}

async function blobToDataUrl(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${blob.type || 'application/octet-stream'};base64,${btoa(binary)}`;
}

const fileSafe = (text = '') => String(text).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim().slice(0, 40);

export function cleanText(text, max) {
  // eslint-disable-next-line no-control-regex
  return String(text ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, max);
}

// ---------- Opening ----------

export class GiftError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GiftError';
  }
}

const NOT_A_GIFT = 'This file isn\'t a Pocket Fandom gift.';
const BROKEN = 'This gift file is damaged, so it can\'t be opened. Ask your friend to send it again (as a file, not a photo).';

// Words people write (shown as plain text, never as HTML): anything goes, up to a length
const FREE_TEXT = new Set(['name', 'text', 'issue', 'headline', 'to', 'from', 'message']);
const TEXT_MAX = 400;
// Everything else (ids, colors, choices) is a short plain value: no markup, quotes or CSS
const UNSAFE = /[<>"'`\\;{}]|url\s*\(|javascript:|expression\s*\(|@import/i;
const TOKEN_MAX = 200;
const MAX_DEPTH = 12;
const MAX_IMAGES = 3000;
const MAX_SOUNDS = 500;

// Read a gift file. Returns { note, wrap, binder, cards: { id: card }, merch: { id: thing } },
// with new ids throughout (ready to save), or throws a GiftError saying what's wrong.
export async function openGift(file) {
  if (!file || file.size === 0) throw new GiftError(NOT_A_GIFT);
  if (file.size > GIFT_MAX_BYTES) throw new GiftError('This gift is too big to open on this device.');
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new GiftError(NOT_A_GIFT);
  }
  if (!data || typeof data !== 'object' || data.app !== GIFT_APP || data.type !== GIFT_TYPE) throw new GiftError(NOT_A_GIFT);
  if (!Number.isInteger(data.version) || data.version < 1) throw new GiftError(BROKEN);
  if (data.version > GIFT_VERSION) throw new GiftError('This gift was made with a newer Pocket Fandom. Reload the app to get the newest version, then open it again.');

  const images = data.images;
  if (!Array.isArray(images) || images.length > MAX_IMAGES) throw new GiftError(BROKEN);
  // One at a time, letting go of each picture's text once it's decoded (saves memory)
  const blobs = [];
  for (let i = 0; i < images.length; i++) {
    const blob = dataUrlToImage(images[i]);
    if (!blob) throw new GiftError(BROKEN);
    blobs.push(blob);
    images[i] = null;
  }
  const soundList = data.sounds ?? [];
  if (!Array.isArray(soundList) || soundList.length > MAX_SOUNDS) throw new GiftError(BROKEN);
  const sounds = [];
  for (let i = 0; i < soundList.length; i++) {
    const sound = dataUrlToSound(soundList[i]);
    if (!sound) throw new GiftError(BROKEN);
    sounds.push(sound);
    soundList[i] = null;
  }

  const { binder, cards, merch } = data;
  if (!isPlainObject(binder) || !Array.isArray(cards) || !Array.isArray(merch)) throw new GiftError(BROKEN);
  if (![binder, cards, merch, data.note ?? {}].every((part) => isSafe(part, 0))) throw new GiftError(BROKEN);

  // Pictures back in their places (and only where the file pointed at a real one)
  let badPicture = false;
  // (a sound only where a sound goes, item.sound.audio: never as a picture)
  const unswap = (value, key = '') => {
    if (Array.isArray(value)) return value.map((v) => unswap(v));
    if (isPlainObject(value)) {
      if ('$image' in value) {
        const blob = blobs[value.$image];
        if (!Number.isInteger(value.$image) || !blob) badPicture = true;
        return blob ?? null;
      }
      if ('$sound' in value) {
        const sound = sounds[value.$sound];
        if (!Number.isInteger(value.$sound) || !sound || key !== 'audio') badPicture = true;
        return sound ?? null;
      }
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, unswap(v, k)]));
    }
    return value;
  };
  const gotBinder = unswap(binder);
  const gotCards = unswap(cards);
  const gotMerch = unswap(merch);
  if (badPicture) throw new GiftError(BROKEN);
  const result = renumber(gotBinder, gotCards, gotMerch);
  const note = data.note ?? {};
  return {
    note: { to: cleanText(note.to, NOTE_MAX), from: cleanText(note.from, NOTE_MAX), message: cleanText(note.message, MESSAGE_MAX) },
    wrap: wrapOf(data.wrap),
    madeAt: Number.isFinite(data.madeAt) ? data.madeAt : null,
    ...result,
  };
}

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Only plain values, safe strings and not too deep
export function isSafe(value, depth = 0, key = '') {
  if (depth > MAX_DEPTH) return false;
  if (value === null || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'string') {
    if (FREE_TEXT.has(key)) return value.length <= TEXT_MAX;
    return value.length <= TOKEN_MAX && !UNSAFE.test(value);
  }
  if (Array.isArray(value)) return value.every((v) => isSafe(v, depth + 1, key));
  if (isPlainObject(value)) {
    return Object.entries(value).every(([k, v]) => k !== '__proto__' && k.length <= 40 && !UNSAFE.test(k) && isSafe(v, depth + 1, k));
  }
  return false;
}

// The first bytes of each kind of picture we accept
export const SIGNATURES = {
  'image/png': [[0x89, 0x50, 0x4e, 0x47]],
  'image/jpeg': [[0xff, 0xd8, 0xff]],
  'image/gif': [[0x47, 0x49, 0x46, 0x38]],
  'image/webp': [[0x52, 0x49, 0x46, 0x46]], // "RIFF" (…"WEBP" at byte 8, checked below)
};

// A data URL → a picture Blob, or null if it isn't really one of the pictures we accept
export function dataUrlToImage(url) {
  if (typeof url !== 'string') return null;
  const match = /^data:(image\/(?:png|jpeg|gif|webp));base64,([A-Za-z0-9+/]*={0,2})$/.exec(url);
  if (!match) return null;
  let bytes;
  try {
    const raw = atob(match[2]);
    bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  } catch {
    return null;
  }
  return bytesToImage(bytes, match[1]);
}

// Picture bytes → a picture Blob, or null if they aren't really a picture of this type (or,
// without a type, of any type we accept)
export function bytesToImage(bytes, type = Object.keys(SIGNATURES).find((t) => looksLike(bytes, t))) {
  if (!type || !SIGNATURES[type] || !looksLike(bytes, type)) return null;
  return new Blob([bytes], { type });
}

function looksLike(bytes, type) {
  if (!SIGNATURES[type].some((sig) => sig.every((b, i) => bytes[i] === b))) return false;
  return type !== 'image/webp' || String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
}

// A CD put in a box (cd/songs.js): its name and songs' names cleaned, songs with new ids
function cleanCd(cd, newId) {
  const from = isPlainObject(cd) ? cd : {};
  return {
    name: cleanText(from.name, BINDER_NAME_MAX) || 'CD',
    color: typeof from.color === 'string' ? from.color : null,
    art: from.art instanceof Blob ? from.art : null,
    disc: typeof from.disc === 'string' ? from.disc : 'silver',
    songs: (Array.isArray(from.songs) ? from.songs : []).filter(isPlainObject).map((song) => {
      const copy = { id: newId('song', song.id) ?? makeId('song'), name: cleanText(song.name, SONG_NAME_MAX) || 'Song' };
      if (isPlainObject(song.sound)) copy.sound = song.sound;
      return copy;
    }),
  };
}

// New ids for everything, with the binder, cards and things pointing at each other again.
// Cards the binder shows outside its pockets (on a journal page, in the cover window or in a
// sleeve) get pockets of their own on a new page at the end, as every card lives in a pocket.
//
// keep: true keeps the ids (and times) that look right, for a binder shared with friends
// (Together), where everyone's copy must use the same ids; binderId: the binder's id then.
export function renumber(binder, cardList, merchList, { keep = false, binderId = null } = {}) {
  const now = Date.now();
  const newId = (kind, old) => {
    if (!keep) return makeId(kind);
    if (typeof old === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(old)) return old;
    return old === undefined && !['card', 'badge', 'polaroid', 'sleeve'].includes(kind) ? undefined : makeId(kind); // (no id stays no id)
  };
  const time = (thing, fallback) => (keep && Number.isFinite(thing.createdAt) ? thing.createdAt : fallback);
  const cardIds = new Map();
  const cards = {};
  cardList.forEach((card, i) => {
    if (!isPlainObject(card) || typeof card.id !== 'string' || !(card.front instanceof Blob)) return;
    if (cardIds.has(card.id)) return;
    const id = newId('card', card.id);
    cardIds.set(card.id, id);
    // Re-cropping starts from the card itself (its original photo isn't in gifts)
    const source = keep && card.source instanceof Blob ? card.source : card.front;
    cards[id] = { ...card, id, createdAt: time(card, now + i), source };
    if (!(cards[id].signature instanceof Blob)) delete cards[id].signature;
    if (isPlainObject(card.back)) cards[id].back = { ...card.back, text: cleanText(card.back.text, BACK_TEXT_MAX) };
  });

  const merchIds = new Map();
  const merch = {};
  merchList.forEach((thing, i) => {
    if (!isPlainObject(thing) || typeof thing.id !== 'string' || !['badge', 'polaroid', 'sleeve'].includes(thing.kind)) return;
    if (merchIds.has(thing.id)) return;
    if (thing.kind === 'sleeve' ? !cardIds.has(thing.cardId) : !(thing.image instanceof Blob)) return;
    const id = newId(thing.kind, thing.id);
    merchIds.set(thing.id, id);
    merch[id] = { ...thing, id, createdAt: time(thing, now + i) };
    if (thing.kind === 'sleeve') merch[id].cardId = cardIds.get(thing.cardId);
  });

  const layout = LAYOUTS.includes(binder.layout) ? binder.layout : '2x2';
  const pocketed = new Set();
  const stickers = (list) => (Array.isArray(list) ? list.filter(isPlainObject).map((s) => ({ ...s, id: newId('sticker', s.id) })) : []);
  const pages = (Array.isArray(binder.pages) ? binder.pages : []).filter(isPlainObject).map((page) => {
    if (page.kind === 'journal') {
      const items = (Array.isArray(page.items) ? page.items : []).filter(isPlainObject).flatMap((item) => {
        const id = newId('item', item.id);
        if (item.kind === 'card') return cardIds.has(item.cardId) ? [{ ...item, id, cardId: cardIds.get(item.cardId) }] : [];
        if (item.kind === 'merch') return merchIds.has(item.merchId) ? [{ ...item, id, merchId: merchIds.get(item.merchId) }] : [];
        if (item.kind === 'image' && !(item.image instanceof Blob)) return [];
        if (item.kind === 'text') return [{ ...item, id, text: cleanText(item.text, JOURNAL_TEXT_MAX) }];
        if (item.kind === 'song') return [{ ...item, id, name: cleanText(item.name, SONG_NAME_MAX) || 'Song' }];
        if (item.kind === 'cd') return [{ ...item, id, cd: cleanCd(item.cd, newId) }]; // (a CD in a box)
        return [{ ...item, id }];
      });
      return { ...page, id: newId('page', page.id), kind: 'journal', items };
    }
    const slots = emptySlots(layout).map((_, i) => {
      const id = cardIds.get(Array.isArray(page.slots) ? page.slots[i] : null) ?? null;
      if (!id || pocketed.has(id)) return null; // a card is in one pocket only
      pocketed.add(id);
      return id;
    });
    return { id: newId('page', page.id), slots };
  });

  const cover = isPlainObject(binder.cover) ? { ...binder.cover } : undefined;
  if (cover) {
    if ('issue' in cover) cover.issue = cleanText(cover.issue, LINE_MAX);
    if ('headline' in cover) cover.headline = cleanText(cover.headline, LINE_MAX);
    cover.stickers = stickers(cover.stickers).filter((s) => s.kind !== 'image' || s.image instanceof Blob);
    // (a background photo that isn't a picture is left off; the parts are checked when drawn)
    if (isPlainObject(cover.background) && cover.background.kind === 'photo' && !(cover.background.image instanceof Blob)) cover.background = null;
    if ('art' in cover && !(cover.art instanceof Blob)) cover.art = null; // (a CD's album art)
    if (isPlainObject(cover.window)) {
      cover.window = cardIds.has(cover.window.cardId) ? { ...cover.window, cardId: cardIds.get(cover.window.cardId) } : null;
    } else {
      cover.window = null;
    }
  }

  const made = {
    id: binderId ?? makeId('binder'),
    name: cleanText(binder.name, BINDER_NAME_MAX) || (keep ? 'Shared binder' : 'A gift'),
    coverColor: typeof binder.coverColor === 'string' ? binder.coverColor : '#f2b8cc',
    layout,
    pages: pages.length ? pages : [{ id: makeId('page'), slots: emptySlots(layout) }],
    createdAt: now,
  };
  if (cover) made.cover = cover;

  // A box: only its bottom and letters (no pockets); its cards get pockets in your binders
  // when it's kept (saveGift)
  if (isBox(binder)) {
    made.shape = 'box';
    const journal = pages.filter(isJournal);
    const bottom = journal.find((page) => page.box === true);
    made.pages = journal.filter((page) => page !== bottom).map(({ box, ...letter }) => letter);
    if (bottom) made.pages.unshift(bottom);
    floorOf(made); // (made if there wasn't one)
    return { binder: made, cards, merch };
  }

  // Every card in a pocket: cards shown only elsewhere get new pages of pockets at the end
  // (the empty pockets your friend left stay empty). Not for a shared binder: a card shown
  // on its journal page may live in a pocket of another binder of yours.
  if (keep) return { binder: made, cards, merch };
  const inPockets = new Set(made.pages.flatMap((page) => page.slots ?? []));
  const extra = Object.keys(cards).filter((id) => !inPockets.has(id));
  const perPage = emptySlots(layout).length;
  for (let i = 0; i < extra.length; i += perPage) {
    const slots = emptySlots(layout).map((_, j) => extra[i + j] ?? null);
    made.pages.push({ id: makeId('page'), slots });
  }
  return { binder: made, cards, merch };
}
