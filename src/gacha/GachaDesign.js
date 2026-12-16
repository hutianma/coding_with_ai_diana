// The outside of a gacha machine, from the front: a round glass dome full of capsules (one
// for each card, piece of merch and letter in it), on a colored stand with a name plate, a
// knob to turn, a coin slot and the chute the capsules come out of. Saved as binder.cover:
// { kind: 'gacha', color, capsules, stickers } (settings, not a picture), so it can always be
// edited again. kind: what makes this box a gacha machine. capsules: their colors. All drawn in CSS (gacha.css), our own design.
import { createSticker } from '../decor/stickers.js';
import { plural } from '../binder/layout.js';
import { floorOf, lettersOf } from '../storage/collection.js';

export const GACHA_COLORS = [
  { value: '#f2a7bf', name: 'Pink' },
  { value: '#9fd8c8', name: 'Mint' },
  { value: '#f3efe9', name: 'White' },
  { value: '#b9b4b8', name: 'Gray' },
  { value: '#a9d4ff', name: 'Sky' },
  { value: '#e0565b', name: 'Red' },
];

// The capsules' colors (each capsule gets one, the same every time)
export const GACHA_CAPSULES = [
  { value: 'pastel', name: 'Pastel', colors: ['#ffb3c7', '#a8e6cf', '#ffd59e', '#b5c7ff', '#e0b8ff'] },
  { value: 'pink', name: 'Pinks', colors: ['#ff9ec0', '#ffc2d6', '#f58fae', '#ffd9e6', '#e98bb0'] },
  { value: 'mint', name: 'Mint & sky', colors: ['#8fdcc5', '#bdf0e0', '#7fcfe0', '#d3f5ea', '#a8c8f0'] },
  { value: 'rainbow', name: 'Rainbow', colors: ['#ff6b6b', '#ffb347', '#ffe066', '#6bcb77', '#4d96ff', '#9b5de5'] },
];

export function defaultGachaCover() {
  return { kind: 'gacha', color: GACHA_COLORS[0].value, capsules: 'pastel', stickers: [] };
}

// The machine's outside, filling in anything missing
export function gachaOf(binder) {
  const cover = { ...defaultGachaCover(), ...(binder.cover ?? {}), kind: 'gacha' };
  if (typeof cover.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(cover.color)) cover.color = GACHA_COLORS[0].value;
  if (!GACHA_CAPSULES.some((c) => c.value === cover.capsules)) cover.capsules = 'pastel';
  if (!Array.isArray(cover.stickers)) cover.stickers = [];
  return cover;
}

// Every capsule in the machine, in order: { id, item } for each card and piece of merch on
// its bottom (id: the item's id), { id, letter, index } for each letter (id: the page's id).
// (Something without an id gets one from what it is and where, so each is its own capsule.)
export function capsulesOf(binder) {
  const things = floorOf(binder).items.filter((item) => item.kind === 'card' || item.kind === 'merch')
    .map((item, i) => ({ id: item.id ?? `${item.kind}:${item.cardId ?? item.merchId}:${i}`, item }));
  const letters = lettersOf(binder).map((page, index) => ({ id: page.id ?? `letter:${index}`, letter: page, index }));
  return [...things, ...letters];
}

// The color of a capsule (from its id, so it's always the same)
export function capsuleColor(id, palette = 'pastel') {
  const colors = (GACHA_CAPSULES.find((c) => c.value === palette) ?? GACHA_CAPSULES[0]).colors;
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return colors[h % colors.length];
}

// A capsule: the top half colored, the bottom half clear
export function createCapsule(color) {
  const capsule = document.createElement('span');
  capsule.className = 'capsule';
  capsule.style.setProperty('--c', color);
  capsule.setAttribute('aria-hidden', 'true');
  return capsule;
}

const MAX_SHOWN = 40; // (more than this and the dome is simply full)

// Where the capsules lie in the dome: piled up from the bottom, in rows, each a little
// jumbled. Returns { x, y, d, r } in % of the dome (x, y: the middle; d: the size).
export function pileSpots(n) {
  const count = Math.min(n, MAX_SHOWN);
  // (smaller capsules when there are more, until they all fit)
  let size = count <= 6 ? 25 : count <= 12 ? 21 : count <= 20 ? 17.5 : count <= 30 ? 15 : 13;
  let spots = pile(count, size);
  while (spots.length < count && size > 8) spots = pile(count, --size);
  return spots;
}

function pile(count, d) {
  const R = 50 - 4 - d / 2; // (the glass is a little thick)
  const spots = [];
  const jitter = (k) => (Math.sin(k * 12.9898) * 43758.5453) % 1; // (-1 to 1, the same every time)
  // Each row sits in the dips of the one below; the lowest is above the ring the dome stands in
  for (let row = 0, y = 50 + R * 0.84; spots.length < count && y >= 50 - R; row++, y -= d * 0.86) {
    const half = Math.sqrt(Math.max(0, R * R - (y - 50) ** 2)); // (how wide the dome is there)
    const across = Math.floor((2 * half) / d) + 1;
    const shift = row % 2 && (across - 1) * d + d / 2 <= 2 * half ? d / 4 : 0;
    for (let i = 0; i < across && spots.length < count; i++) {
      const k = spots.length + 1;
      const x = 50 - ((across - 1) * d) / 2 + i * d + shift;
      spots.push({ x: x + jitter(k) * 1.2, y: y + jitter(k + 7) * 1, d, r: Math.round(jitter(k + 3) * 180) });
    }
  }
  return spots;
}

// Fill the dome with these capsules (ids), in their colors
export function fillDome(pile, ids, palette) {
  const spots = pileSpots(ids.length);
  pile.replaceChildren(...spots.map((spot, i) => {
    const capsule = createCapsule(capsuleColor(ids[i], palette));
    capsule.style.left = `${spot.x - spot.d / 2}%`;
    capsule.style.top = `${spot.y - spot.d / 2}%`;
    capsule.style.width = `${spot.d}%`;
    capsule.style.setProperty('--r', `${spot.r}deg`);
    capsule.style.setProperty('--d', `${(i % 7) * 40}ms`); // (they don't all jiggle at once)
    return capsule;
  }));
}

function isDark(hex) {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 120;
}

// Fill an element (already sized, 1 : 1.45) with the front of the machine.
// count: show how many capsules on the name plate (anything truthy), or null.
// capsules: the capsule ids in the dome (all of them if not given). stickers: false to leave
// them off (the editor draws them itself, so they can be moved).
export function decorateGacha(el, binder, { count = null, stickers = true, capsules = null } = {}) {
  const machine = gachaOf(binder);
  el.classList.add('gacha-face');
  el.classList.toggle('gacha-face--dark', isDark(machine.color));
  el.style.setProperty('--gacha-color', machine.color);
  const all = capsules ?? capsulesOf(binder).map((c) => c.id);

  const dome = document.createElement('span');
  dome.className = 'gacha-face__dome';
  const pile = document.createElement('span');
  pile.className = 'gacha-face__pile';
  fillDome(pile, all, machine.capsules);
  const glass = document.createElement('span');
  glass.className = 'gacha-face__glass';
  dome.append(pile, glass);

  const collar = document.createElement('span');
  collar.className = 'gacha-face__collar';

  const body = document.createElement('span');
  body.className = 'gacha-face__body';
  const plate = document.createElement('span');
  plate.className = 'gacha-face__plate';
  const name = document.createElement('span');
  name.className = 'gacha-face__name';
  name.textContent = binder.name; // plain text, never HTML
  plate.append(name);
  if (count) {
    const small = document.createElement('span');
    small.className = 'gacha-face__count';
    small.textContent = plural(capsulesOf(binder).length, 'capsule');
    plate.append(small);
  }
  const knob = document.createElement('span');
  knob.className = 'gacha-face__knob';
  knob.innerHTML = '<span class="gacha-face__grip"></span>';
  const coin = document.createElement('span');
  coin.className = 'gacha-face__coin';
  const chute = document.createElement('span');
  chute.className = 'gacha-face__chute';
  body.append(plate, knob, coin, chute);
  for (const part of [dome, collar, knob, coin, chute]) part.setAttribute('aria-hidden', 'true');

  const parts = [dome, collar, body];
  if (stickers) {
    const layer = document.createElement('span');
    layer.className = 'gacha-face__stickers';
    layer.append(...machine.stickers.map(createSticker));
    parts.push(layer);
  }
  el.prepend(...parts);
  return el;
}
