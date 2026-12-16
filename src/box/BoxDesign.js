// The outside of a box, seen from above: corrugated cardboard (in a few colors), the two
// flaps meeting in the middle under a strip of packing tape with a tear-here line, a
// shipping label with the box's name, and your stickers. Saved as binder.cover:
// { color, tape, stickers, fill } (settings, not a picture), so it can always be edited
// again. fill: what the bottom inside is lined with.
// Drawn here in CSS (box.css); nothing is a picture of a real box.
import { createSticker } from '../decor/stickers.js';
import { plural } from '../binder/layout.js';
import { lettersOf, floorOf, isGacha, isCd } from '../storage/collection.js';
import { decorateGacha, gachaOf } from '../gacha/GachaDesign.js';
import { decorateCd, cdOf } from '../cd/CdDesign.js';

export const BOX_COLORS = [
  { value: '#c69a6b', name: 'Kraft' },
  { value: '#efe7da', name: 'White' },
  { value: '#f2b8cc', name: 'Pink' },
  { value: '#a9d4ff', name: 'Sky' },
  { value: '#3a3438', name: 'Black' },
];

export const BOX_TAPES = [
  { value: 'kraft', name: 'Paper tape' },
  { value: 'clear', name: 'Clear tape' },
  { value: 'fragile', name: 'Fragile' },
  { value: 'hearts', name: 'Hearts' },
  { value: 'stripes', name: 'Washi stripes' },
];

// What the bottom inside is lined with (each is a hidden journal paper: journal.css / box.css)
export const BOX_FILLS = [
  { value: 'crinkle', name: 'Crinkle paper', paper: 'crinkle' },
  { value: 'bubble', name: 'Bubble wrap', paper: 'bubble' },
  { value: 'bare', name: 'Nothing', paper: 'cardboard' },
];

export function defaultBoxCover() {
  return { color: BOX_COLORS[0].value, tape: 'kraft', stickers: [], fill: 'crinkle' };
}

// The box's outside, filling in anything missing
export function boxOf(binder) {
  const cover = { ...defaultBoxCover(), ...(binder.cover ?? {}) };
  if (typeof cover.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(cover.color)) cover.color = BOX_COLORS[0].value;
  if (!BOX_TAPES.some((t) => t.value === cover.tape)) cover.tape = 'kraft';
  if (!Array.isArray(cover.stickers)) cover.stickers = [];
  if (!BOX_FILLS.some((f) => f.value === cover.fill)) cover.fill = 'crinkle';
  return cover;
}

// The bottom of the box (a journal page), on the lining chosen for it
export function floorToShow(binder) {
  const fill = boxOf(binder).fill;
  return { ...floorOf(binder), paper: BOX_FILLS.find((f) => f.value === fill).paper };
}

// How many things are in a box (cards and merch on its bottom, and letters)
export function countThings(box) {
  const floor = box.pages.find((page) => page.box);
  const things = floor ? floor.items.filter((item) => item.kind === 'card' || item.kind === 'merch').length : 0;
  return things + lettersOf(box).length;
}

// "3 things"
export const thingsLabel = (box) => plural(countThings(box), 'thing');

// Is this color dark (so the label's shadow and the flutes should be lighter)?
function isDark(hex) {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 120;
}

// Its outside's settings: a box's, a gacha machine's or a CD player's
export function outsideOf(binder) {
  if (isGacha(binder)) return gachaOf(binder);
  if (isCd(binder)) return cdOf(binder);
  return boxOf(binder);
}

// Fill an element (already sized, 1 : 1.45) with the outside of the box (a gacha machine:
// its front, see GachaDesign.js).
// count: a line on the label (e.g. "3 things"), or null. stickers: false to leave them off
// (the box editor draws them itself, so they can be moved).
export function decorateBox(el, binder, { count = null, stickers = true } = {}) {
  if (isGacha(binder)) return decorateGacha(el, binder, { count, stickers });
  if (isCd(binder)) return decorateCd(el, binder, { count, stickers });
  const box = boxOf(binder);
  el.classList.add('box-face', `box-face--tape-${box.tape}`);
  el.classList.toggle('box-face--dark', isDark(box.color));
  el.style.setProperty('--box-color', box.color);

  const seam = document.createElement('span');
  seam.className = 'box-face__seam';

  const tape = document.createElement('span');
  tape.className = 'box-face__tape';
  tape.innerHTML = '<span class="box-face__tear"></span><span class="box-face__tab">PULL</span>';

  const label = document.createElement('span');
  label.className = 'box-face__label';
  const to = document.createElement('span');
  to.className = 'box-face__to';
  to.textContent = 'TO';
  const name = document.createElement('span');
  name.className = 'box-face__name';
  name.textContent = binder.name; // plain text, never HTML
  label.append(to, name);
  if (count) {
    const small = document.createElement('span');
    small.className = 'box-face__count';
    small.textContent = count;
    label.append(small);
  }
  const barcode = document.createElement('span');
  barcode.className = 'box-face__barcode';
  label.append(barcode);

  const parts = [seam, tape, label];
  if (stickers) {
    const layer = document.createElement('span');
    layer.className = 'box-face__stickers';
    layer.append(...box.stickers.map(createSticker));
    parts.push(layer);
  }
  el.prepend(...parts);
  return el;
}
