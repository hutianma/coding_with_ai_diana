// An ita bag: a bag with a clear window, filled with your badges, photocards, polaroids and
// card sleeves, with charms hanging from the handle and stickers on the bag. All the bags are
// drawn here (our own simple shapes); nothing is a picture of a real bag.
//
// Saved in "merch" as { id, kind: 'itabag', name, style, material, color,
//   insert: { color, pattern },  the fabric you see behind the window
//   items: [...],                your things in the window, placed like stickers (x, y as
//                                fractions of the window): { kind: 'card', cardId } or
//                                { kind: 'merch', merchId } (see JournalPage.js)
//   charms: ['heart', ...],      up to MAX_CHARMS, hanging from the handle or strap
//   stickers: [...],             on the bag (x, y as fractions of the whole bag)
//   createdAt }
// The things in the window aren't copied: deleting a bag keeps them in your collection.
import { createSticker, placeSticker } from '../decor/stickers.js';
import { createPiece, canShow } from '../journal/JournalPage.js';
import { patternBackground, PATTERNS } from '../decor/patterns.js';
import { COVER_COLORS, isDark } from '../binder/CoverDesign.js';
import { charmSvg, CHARMS, sleeveRatio, sleeveWidthPerCard } from './CardSleeve.js';
import { polaroidRatio } from './Polaroid.js';
import { anyColor, isLight } from '../decor/colorWheel.js';

export const BAG_STYLES = [
  { value: 'tote', name: 'Tote' },
  { value: 'backpack', name: 'Backpack' },
  { value: 'crossbody', name: 'Crossbody' },
  { value: 'heart', name: 'Mini heart' },
];

export const MATERIALS = [
  { value: 'pu', name: 'PU leather' },
  { value: 'quilted', name: 'Quilted' },
  { value: 'canvas', name: 'Canvas' },
];

export const BAG_COLORS = COVER_COLORS; // the same 14 colors as binder covers

export const INSERT_COLORS = [
  { value: '#ffffff', name: 'White' },
  { value: '#fde3ec', name: 'Pink' },
  { value: '#e7defd', name: 'Lilac' },
  { value: '#dcecff', name: 'Sky' },
  { value: '#ddf3e4', name: 'Mint' },
  { value: '#fff2c4', name: 'Butter' },
  { value: '#2b2230', name: 'Black' },
];

export const INSERT_PATTERNS = PATTERNS;

export const BAG_CHARMS = CHARMS.filter((c) => c.value !== 'none');
export const MAX_CHARMS = 3;
export const MAX_ITEMS = 40;
export const NAME_MAX = 40;

// ---------- Shapes (the bag is 100 units wide) ----------

// A rounded rectangle as a path
function rr(x, y, w, h, r) {
  return `M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`;
}

const HEART = 'M50 98C16 76 2 58 4 40 6 22 22 14 36 18 44 20 48 26 50 30 52 26 56 20 64 18 78 14 94 22 96 40 98 58 84 76 50 98Z';
const HEART_WINDOW = 'M30 50C11 39 2 30 3 19 4 9 12 4 20 5.5 25 6.5 28 10 30 13.5 32 10 35 6.5 40 5.5 48 4 56 9 57 19 58 30 49 39 30 50Z';

// box: [w, h]. body: the outline (filled). window: [x, y, w, h] and its shape (a path in
// the window's own units). straps: handle / strap lines (drawn behind the bag).
// stitch: stitching lines on the bag. charms: where charms hang from (left to right).
// charmSize: how wide a charm is. things: how big your things are (a mini bag makes them
// look bigger). inset: Neat rows keeps this far in from the window's edges (0–0.5).
const SHAPES = {
  tote: {
    box: [100, 118],
    body: rr(4, 38, 92, 78, 7),
    window: { box: [12, 47, 76, 61], path: rr(0, 0, 76, 61, 5) },
    straps: ['M30 40C30 2 70 2 70 40', 'M26 40C26 -2 74 -2 74 40'],
    stitch: [rr(7.5, 41.5, 85, 71, 4.5)],
    charms: [[34.4, 22.9], [65.6, 22.9], [50, 11.5]],
    charmSize: 13,
    things: 1,
    inset: 0.02,
  },
  backpack: {
    box: [100, 124],
    body: 'M14 32Q14 8 50 8Q86 8 86 32V112Q86 121 77 121H23Q14 121 14 112Z',
    window: { box: [22, 47, 56, 64], path: rr(0, 0, 56, 64, 9) },
    straps: ['M40 10C40 -3 60 -3 60 10', 'M17 28C3 48 3 92 11 114', 'M83 28C97 48 97 92 89 114'],
    stitch: ['M18 32Q18 12 50 12Q82 12 82 32V111Q82 117 76 117H24Q18 117 18 111Z'],
    zip: 'M22 34Q22 15 50 15Q78 15 78 34',
    charms: [[50, 1.5], [26, 25], [74, 25]],
    charmSize: 12,
    things: 1.05,
    inset: 0.03,
  },
  crossbody: {
    box: [100, 112],
    body: rr(6, 46, 88, 64, 18),
    window: { box: [26, 54, 48, 48], path: rr(0, 0, 48, 48, 24) },
    straps: ['M13 52C10 -8 90 -8 87 52'],
    stitch: [rr(9.5, 49.5, 81, 57, 15)],
    charms: [[16.1, 29.8], [83.9, 29.8], [50, 6]],
    charmSize: 14,
    things: 1.3,
    inset: 0.08,
  },
  heart: {
    box: [100, 100],
    body: HEART,
    window: { box: [20, 33, 60, 52], path: HEART_WINDOW },
    straps: ['M32 24C32 -8 68 -8 68 24'],
    stitch: ['M50 93C20 73 8 57 9.5 41 11 26 24 19.5 35.5 22.5 43 24.5 47 30 50 34.5 53 30 57 24.5 64.5 22.5 76 19.5 89 26 90.5 41 92 57 80 73 50 93Z'],
    charms: [[37.6, 6], [62.4, 6], [50, 0.5]],
    charmSize: 17,
    things: 1.45,
    inset: 0.15,
  },
};

const pick = (list, value) => (list.some((x) => x.value === value) ? value : list[0].value);

export function newItaBag() {
  return {
    kind: 'itabag',
    name: '',
    style: 'tote',
    material: 'pu',
    color: BAG_COLORS[0].value,
    insert: { color: INSERT_COLORS[0].value, pattern: 'dots' },
    items: [],
    charms: ['heart'],
    stickers: [],
  };
}

// A bag with every choice filled in (older or odd values fall back to the first choice)
export function itaBagOf(item) {
  const insert = item.insert ?? {};
  return {
    ...item,
    name: String(item.name ?? '').slice(0, NAME_MAX),
    style: pick(BAG_STYLES, item.style),
    material: pick(MATERIALS, item.material),
    color: anyColor(item.color, BAG_COLORS[0].value),
    insert: { color: anyColor(insert.color, INSERT_COLORS[0].value), pattern: pick(INSERT_PATTERNS, insert.pattern) },
    items: item.items ?? [],
    charms: (item.charms ?? []).filter((c) => BAG_CHARMS.some((x) => x.value === c)).slice(0, MAX_CHARMS),
    stickers: item.stickers ?? [],
  };
}

export function itaBagName(item, fallback = 'Ita bag') {
  return String(item.name ?? '').trim() || fallback;
}

export function itaBagRatio(item) {
  const [w, h] = SHAPES[itaBagOf(item).style].box;
  return w / h;
}

// ---------- Your things in the window ----------

// How wide each thing is at scale 1, in bag units (a 100-unit tote is about 40 cm wide)
const THING_WIDTH = { card: 15, badge: 17, polaroid: 17, polaroidWide: 29 };

// The size of one placed thing at scale 1: w as a fraction of the window's width,
// aspect = its height / its width
export function thingSize(item, things, style) {
  const shape = SHAPES[style] ?? SHAPES.tote;
  let units = THING_WIDTH.card;
  let aspect = 85 / 55;
  if (item.kind === 'merch') {
    const thing = things.merch?.[item.merchId];
    if (thing?.kind === 'badge') {
      units = THING_WIDTH.badge;
      aspect = 1;
    } else if (thing?.kind === 'sleeve') {
      aspect = 1 / sleeveRatio(thing);
      units = THING_WIDTH.card * sleeveWidthPerCard(thing); // the card inside is card-sized
    } else if (thing) {
      units = thing.layout === 'side' ? THING_WIDTH.polaroidWide : THING_WIDTH.polaroid;
      aspect = 1 / polaroidRatio(thing);
    }
  }
  return { w: (units * shape.things) / shape.window.box[2], aspect };
}

// Can this thing be shown in a bag? (Only cards, badges, polaroids and sleeves; not other bags.)
export function canShowInBag(item, things) {
  if (item.kind === 'merch' && things.merch?.[item.merchId]?.kind === 'itabag') return false;
  return (item.kind === 'card' || item.kind === 'merch') && canShow(item, things);
}

// Draw one thing in the window, sized for this bag
export function createBagPiece(item, things, style) {
  if (!canShowInBag(item, things)) return null;
  const el = createPiece(item, things);
  if (!el) return null;
  el.dataset.width = thingSize(item, things, style).w;
  placeSticker(el, item);
  return el;
}

// Put the things in neat rows ('rows') or scattered around ('scatter'), as large as fits.
// Returns new copies (the list given isn't changed).
export function arrangeThings(items, things, style, how = 'rows', random = Math.random) {
  const list = items.filter((item) => canShowInBag(item, things));
  if (!list.length) return [];
  const shape = SHAPES[style] ?? SHAPES.tote;
  const [, , ww, wh] = shape.window.box;
  const windowAspect = wh / ww;
  const sizes = list.map((item) => thingSize(item, things, style));
  const inner = 1 - shape.inset * 2;

  // Each thing as big as fits in its cell. Try every number of columns; keep the one that
  // covers the most of the window.
  const fit = (cols, rows) => sizes.map(({ w, aspect }) => Math.max(0.3, Math.min(1.6,
    ((inner / cols) * 0.92) / w,
    ((inner / rows) * 0.92) / ((w * aspect) / windowAspect))));
  let best = null;
  for (let cols = 1; cols <= list.length; cols++) {
    const rows = Math.ceil(list.length / cols);
    const scales = fit(cols, rows);
    const area = scales.reduce((sum, s, i) => sum + (sizes[i].w * s) ** 2 * sizes[i].aspect, 0);
    if (!best || area > best.area) best = { cols, rows, scales, area };
  }
  const { cols, rows, scales } = best;

  return list.map((item, i) => {
    const row = Math.floor(i / cols);
    const inRow = row === rows - 1 ? list.length - row * cols : cols; // the last row is centred
    const col = i - row * cols;
    let x = shape.inset + ((col + 0.5 + (cols - inRow) / 2) / cols) * inner;
    let y = shape.inset + ((row + 0.5) / rows) * inner;
    let rotation = 0;
    let s = scales[i];
    if (how === 'scatter') {
      // Near its neat place, but nudged, turned and a little bigger or smaller
      x += (random() - 0.5) * (inner / cols) * 0.5;
      y += (random() - 0.5) * (inner / rows) * 0.5;
      rotation = Math.round((random() - 0.5) * 36);
      s *= 0.9 + random() * 0.25;
    }
    const clamp = (v) => Math.min(1, Math.max(0, v));
    return { ...item, x: clamp(x), y: clamp(y), scale: +s.toFixed(3), rotation };
  });
}

// ---------- Drawing ----------

// Shapes as mask images (made once each)
const masks = new Map();
function maskUrl(key, [w, h], d) {
  if (!masks.has(key)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><path d="${d}"/></svg>`;
    masks.set(key, `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
  }
  return masks.get(key);
}

function setMask(el, url) {
  el.style.webkitMaskImage = url;
  el.style.maskImage = url;
}

const pct = (v, of) => `${(v / of) * 100}%`;

// The fabric behind the window: a color with a pattern on it
function insertBackground({ color, pattern }) {
  const ink = isDark(color) ? 'rgba(255, 255, 255, 0.3)'
    : isLight(color, 245) ? '#f7c6d9' : 'rgba(255, 255, 255, 0.85)'; // white, or nearly
  return patternBackground(pattern, ink, { scale: 0.22, unit: 'cqw', under: color });
}

// item: the bag. things: { cards, merch } (what's in the window).
// side: 'front' or 'back' (the back has no window, and the charms hang the other way).
// items / stickers: false leaves them off (the editor draws them so they can be moved).
// windowEl / stickersEl: elements to use as the window and the sticker layer (the editor
// keeps its own, so they stay put when the bag is drawn again).
export function createItaBag(item, things = {}, { side = 'front', items = true, stickers = true, windowEl = null, stickersEl = null } = {}) {
  const bag = itaBagOf(item);
  const shape = SHAPES[bag.style];
  const [w, h] = shape.box;
  const front = side === 'front';

  const el = document.createElement('div');
  el.className = `ita-bag ita-bag--${bag.style} ita-bag--${bag.material} ita-bag--${side}`;
  el.classList.toggle('ita-bag--dark', isDark(bag.color));
  el.style.setProperty('--ratio', w / h);
  el.style.setProperty('--bag', bag.color);
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', describeItaBag(bag, things));

  const svg = (name, content) => `<svg class="ita-bag__${name}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">${content}</svg>`;

  // Handles and straps, behind the bag
  el.insertAdjacentHTML('beforeend', svg('straps', shape.straps.map((d) => `<path d="${d}"/>`).join('')));

  const body = document.createElement('div');
  body.className = 'ita-bag__body';
  setMask(body, maskUrl(`body/${bag.style}`, shape.box, shape.body));
  el.append(body);

  if (front) {
    const [x, y, ww, wh] = shape.window.box;
    const win = windowEl ?? document.createElement('div');
    win.classList.add('ita-bag__window');
    Object.assign(win.style, { left: pct(x, w), top: pct(y, h), width: pct(ww, w), height: pct(wh, h) });
    win.style.background = insertBackground(bag.insert);
    setMask(win, maskUrl(`window/${bag.style}`, [ww, wh], shape.window.path));
    if (items && !windowEl) {
      const box = document.createElement('div');
      box.className = 'ita-bag__items';
      box.append(...bag.items.map((thing) => createBagPiece(thing, things, bag.style)).filter(Boolean));
      win.append(box);
    }
    if (!win.querySelector(':scope > .ita-bag__glare')) {
      const glare = document.createElement('div');
      glare.className = 'ita-bag__glare';
      win.append(glare);
    }
    el.append(win);
  }

  // Stitching, the zip, and a rim around the window
  const [x, y, ww, wh] = shape.window.box;
  const rim = front ? `<path class="ita-bag__rim" transform="translate(${x} ${y})" d="${shape.window.path}"/>` : '';
  el.insertAdjacentHTML('beforeend', svg('art', `
    ${shape.stitch.map((d) => `<path class="ita-bag__stitch" d="${d}"/>`).join('')}
    ${shape.zip ? `<path class="ita-bag__zip" d="${shape.zip}"/>` : ''}
    ${rim}`));
  const shine = document.createElement('div');
  shine.className = 'ita-bag__shine';
  setMask(shine, maskUrl(`body/${bag.style}`, shape.box, shape.body));
  el.append(shine);

  if (front) {
    const box = stickersEl ?? document.createElement('div');
    box.classList.add('ita-bag__stickers');
    if (stickers && !stickersEl) box.append(...bag.stickers.map(createSticker));
    el.append(box);
  }

  // Charms hang from the handle; seen from behind, from the other side
  bag.charms.forEach((name, i) => {
    const [ax, ay] = shape.charms[i];
    const charm = document.createElement('div');
    charm.className = 'ita-bag__charm';
    Object.assign(charm.style, { left: pct(front ? ax : w - ax, w), top: pct(ay, h), width: pct(shape.charmSize, w) });
    charm.innerHTML = charmSvg(name);
    el.append(charm);
  });
  return el;
}

// What screen readers hear: the bag and what's in it
export function describeItaBag(item, things = {}) {
  const bag = itaBagOf(item);
  const style = BAG_STYLES.find((s) => s.value === bag.style).name;
  const count = bag.items.filter((thing) => canShowInBag(thing, things)).length;
  const what = count === 1 ? '1 thing' : `${count} things`;
  const name = itaBagName(bag, '');
  return `${name ? `${name}: ` : ''}${style.toLowerCase()} ita bag with ${what} in the window`;
}
