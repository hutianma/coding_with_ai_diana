// The Christmas theme's drawings, all in crayon (crayon.js): the decorations around the shelf
// (an alphabet wall of string lights along the top that spells a message, trees on snow
// along the bottom) and the Christmas stickers. Also the message, and its editor.
import { startDrawing, jitter, crayonFilter, crayonLayer, scribble, crayonLine, crayonDot, wobblyPath } from './crayon.js';
import { remember, recall } from '../storage/db.js';

const RED = '#ff5d73';
const YELLOW = '#ffd25e';
const MINT = '#6fe3b8';
const BLUE = '#76b8ff';
const PINK = '#ff9ad5';
const SNOW = '#eef2f7';
const BULBS = [RED, YELLOW, MINT, BLUE, PINK];

// ---------- A Christmas tree (in a 100 × 130 box) ----------
// id: a name for its parts, different for each tree on the same page.
// Gives { drawing, outline } (outline: its shape, for a sticker's paper edge).
function tree(id, seed, green, edge) {
  startDrawing(seed);
  const body = `<path d="${wobblyPath([[50, 12], [70, 40], [61, 40], [80, 70], [69, 70], [90, 104], [10, 104], [31, 70], [20, 70], [39, 40], [30, 40]])}"/>`;
  const trunk = `<path d="${wobblyPath([[43, 103], [57, 103], [57, 124], [43, 124]], 0.8)}"/>`;
  const star = '<path d="M50 0 L53.5 8 L62 8.5 L55.5 14 L57.5 22 L50 17.5 L42.5 22 L44.5 14 L38 8.5 L46.5 8Z"/>';
  const baubles = [[42, 34], [58, 47], [36, 60], [63, 76], [45, 86], [75, 97], [27, 96], [53, 64]]
    .map(([x, y], i) => crayonDot(x + jitter(2), y + jitter(2), 3.6, BULBS[(i + seed) % BULBS.length])).join('');
  const drawing = scribble(trunk, '#9a6847', { box: [43, 103, 57, 124], clip: `${id}-trunk`, edge: '#6e4a33' })
    + scribble(body, green, { box: [10, 12, 90, 104], clip: `${id}-body`, edge })
    + crayonLine('M32 50 Q50 60 67 48', YELLOW, 1.8)
    + crayonLine('M24 84 Q50 96 78 82', PINK, 1.8)
    + baubles
    + scribble(star, YELLOW, { box: [38, 0, 62, 22], clip: `${id}-star`, gap: 3, width: 2.4, edge: '#f0b429' });
  return { drawing, outline: body + trunk + star };
}

// ---------- The decorations around the shelf ----------

// ---------- The alphabet wall: string lights with a letter painted under each bulb ----------
// Three rows, A–H, I–Q and R–Z (each 360 × 36). Two pictures per row: the crayon wire, unlit
// bulbs and letters, and on top the light of each bulb (kept apart, so lighting a bulb
// doesn't make the phone draw the crayon again).
const ROWS = ['ABCDEFGH', 'IJKLMNOPQ', 'RSTUVWXYZ'];
const LETTER_FONT = '"Marker Felt", "Chalkboard SE", "Comic Sans MS", cursive';

function wallRow(letters, rowIndex) {
  startDrawing(60 + rowIndex);
  const start = (360 - letters.length * 40) / 2 + 20;
  const spots = [...letters].map((letter, j) => ({
    letter,
    x: start + j * 40,
    y: 4 + jitter(1.5),
    color: BULBS[(j + rowIndex * 2) % BULBS.length],
    tilt: Math.round(jitter(12)),
  }));
  // The wire droops between the bulbs
  const anchors = [{ x: 0, y: 5 }, ...spots, { x: 360, y: 5 }];
  const wire = anchors.slice(1).reduce((d, p, k) => {
    const q = anchors[k];
    return `${d} Q${Math.round((q.x + p.x) / 2)} ${Math.round(13 + jitter(2))} ${Math.round(p.x)} ${Math.round(p.y)}`;
  }, 'M0 5');
  const bulbs = spots.map(({ x, y, color, tilt }) => `<g transform="rotate(${tilt} ${x} ${y})"><rect x="${x - 2.5}" y="${y}" width="5" height="4.5" rx="1" fill="#9aa3ad"/><g opacity=".5">${crayonDot(x, y + 10, 4.6, color)}<ellipse cx="${x}" cy="${y + 12}" rx="3.6" ry="5" fill="${color}"/></g></g>`).join('');
  // The letters, painted on (wobbly, but solid: crayon grain would make them hard to read)
  const painted = spots.map(({ letter, x }) => `<text x="${x}" y="34" transform="rotate(${Math.round(jitter(9))} ${x} 28)" text-anchor="middle" font-family='${LETTER_FONT}' font-size="16.5" font-weight="700" fill="#f3ead8" stroke="#f3ead8" stroke-width=".5">${letter}</text>`).join('');
  // Each bulb flickers in its own time and rhythm (--len, --wait)
  const lights = spots.map(({ letter, x, y, color, tilt }, j) => {
    const len = (4 + (j * 1.7 + rowIndex) % 4 + jitter(0.5)).toFixed(1);
    const wait = (-(j * 2.3 + rowIndex * 1.1) % 7 - Math.abs(jitter(1))).toFixed(1);
    return `<g class="xmas-bulb" data-letter="${letter}" style="--len:${len}s; --wait:${wait}s" transform="rotate(${tilt} ${x} ${y})">
      <circle cx="${x}" cy="${y + 11}" r="14" fill="url(#xmas-glow${BULBS.indexOf(color)})"/>
      <ellipse cx="${x}" cy="${y + 11.5}" rx="3.8" ry="5.4" fill="${color}" opacity=".85"/>
      <ellipse cx="${x - 1}" cy="${y + 10}" rx="1.4" ry="2.3" fill="#fff" opacity=".75"/>
    </g>`;
  }).join('');
  return `<div class="xmas-wall__row">
    <svg viewBox="0 0 360 36">${crayonLayer('xmas-crayon', crayonLine(wire, '#3e6b56', 2) + bulbs)}${crayonLayer('xmas-paint', painted)}</svg>
    <svg class="xmas-wall__lit" viewBox="0 0 360 36">${lights}</svg>
  </div>`;
}

// ---------- The message the lights spell ----------

const DEFAULT_MESSAGE = 'HAPPY CHRISTMAS';
export const MESSAGE_MAX = 24;
let message = null; // set this time (also kept on the device, when that works)

// Only letters A–Z and single spaces
export function cleanMessage(text) {
  return String(text).toUpperCase().replace(/[^A-Z ]/g, '').replace(/ +/g, ' ').trim().slice(0, MESSAGE_MAX);
}

export function lightsMessage() {
  return message ?? (cleanMessage(recall('lightsMessage') ?? '') || DEFAULT_MESSAGE);
}

export function setLightsMessage(text) {
  message = cleanMessage(text) || DEFAULT_MESSAGE;
  remember('lightsMessage', message);
  return message;
}

// The lights spell the message, a letter at a time, then flicker freely for a while, and
// spell it again. With Reduce Motion, the bulbs of the message's letters just stay on.
// Stops by itself once the wall is gone.
const LETTER_ON = 800;
const BETWEEN_LETTERS = 220;
const SPACE = 700;
const FLICKER_FOR = 4000;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function spell(wall) {
  const bulbs = [...wall.querySelectorAll('.xmas-bulb')];
  const bulbFor = (letter) => bulbs.find((b) => b.dataset.letter === letter);
  const lightOnly = (letters) => bulbs.forEach((b) => b.classList.toggle('is-lit', letters.includes(b.dataset.letter)));
  // Do next after a while: unless the wall is gone (stop), or hidden (e.g. inside a binder:
  // wait, and start over when it's back)
  const later = (ms, next) => setTimeout(() => {
    if (!wall.isConnected) return;
    if (!wall.offsetParent) {
      wall.classList.remove('is-spelling');
      lightOnly('');
      later(1000, start);
      return;
    }
    next();
  }, ms);

  function flicker() {
    wall.classList.remove('is-spelling');
    lightOnly('');
    later(FLICKER_FOR, start);
  }
  function start() {
    const text = lightsMessage();
    wall.classList.add('is-spelling');
    if (reducedMotion.matches) {
      lightOnly(text); // all at once, and stay so (looking again in a while, in case it changed)
      later(FLICKER_FOR, start);
      return;
    }
    step(text, 0);
  }
  function step(text, i) {
    lightOnly('');
    if (i >= text.length) {
      later(1200, flicker);
      return;
    }
    if (text[i] === ' ') {
      later(SPACE, () => step(text, i + 1));
      return;
    }
    bulbFor(text[i])?.classList.add('is-lit');
    later(LETTER_ON, () => {
      lightOnly('');
      later(BETWEEN_LETTERS, () => step(text, i + 1));
    });
  }
  // Wait till it's in the page, then begin with a little flickering
  later(0, () => later(2500, start));
}

// The snowy ground along the bottom of the screen: gentle hills of white, colored in with
// crayon along the top. (Wide, and cut to the screen's width: stretched, crayon looks wrong.)
function ground() {
  startDrawing(31);
  const top = 'M0 22 Q120 4 240 18 Q380 34 520 14 Q660 0 800 20 Q940 36 1080 16 Q1220 2 1360 20 Q1480 32 1600 14';
  const hill = `<path d="${top} L1600 60 L0 60Z"/>`;
  return `<svg class="xmas-ground__snow" viewBox="0 0 1600 60" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <g fill="${SNOW}" opacity=".9">${hill}</g>
    ${crayonLayer('xmas-crayon', `<clipPath id="xmas-hill">${hill}</clipPath><g clip-path="url(#xmas-hill)">${crayonLine(top.replace(/(\d+) (\d+)/g, (m, x, y) => `${x} ${Number(y) + 5}`), '#ffffff', 9)}</g>${crayonLine(top, '#ffffff', 2.4)}`)}
  </svg>`;
}

const TREES = [
  { side: 'left', at: '3%', height: 150, green: '#5fae74', edge: '#3f8a57' },
  { side: 'left', at: 'calc(3% + 78px)', height: 98, green: '#93c26a', edge: '#6c9a45' },
  { side: 'right', at: '2%', height: 138, green: '#4f9a6a', edge: '#357551' },
  { side: 'right', at: 'calc(2% + 84px)', height: 92, green: '#7cc48a', edge: '#55a066' },
];

// The whole decoration, behind the shelf (themes.css shows it only on the shelf)
export function christmasDecor() {
  const el = document.createElement('div');
  el.className = 'theme-decor theme-decor--christmas';
  el.setAttribute('aria-hidden', 'true');
  const trees = TREES.map((t, i) => {
    const { drawing } = tree(`xmas-tree${i}`, 11 + i * 7, t.green, t.edge);
    return `<svg class="xmas-tree" viewBox="0 0 100 130" style="${t.side}: ${t.at}; height: ${t.height}px">${crayonLayer('xmas-crayon', drawing)}</svg>`;
  }).join('');
  el.innerHTML = `
    <svg class="theme-decor__defs" width="0" height="0"><defs>
      ${crayonFilter('xmas-crayon')}
      ${crayonFilter('xmas-paint', { grain: false, wobble: 1.6 })}
      ${BULBS.map((color, i) => `<radialGradient id="xmas-glow${i}"><stop offset="0" stop-color="${color}" stop-opacity=".9"/><stop offset=".45" stop-color="${color}" stop-opacity=".45"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`).join('')}
    </defs></svg>
    <div class="xmas-wall">${ROWS.map(wallRow).join('')}</div>
    <div class="xmas-ground">${trees}${ground()}</div>`;
  spell(el.querySelector('.xmas-wall'));
  return el;
}

// ---------- The Christmas stickers (100 × 100, drawn in crayon on a piece of white paper) ----------

function sticker(drawing, outline, paperWidth = 10) {
  const area = [-10, -10, 120, 120];
  return `<defs>${crayonFilter('c', { area })}${crayonFilter('p', { grain: false, wobble: 2, area })}</defs>
    <g filter="url(#p)" fill="#fff" stroke="#fff" stroke-width="${paperWidth}" stroke-linejoin="round" stroke-linecap="round">${outline}</g>
    ${crayonLayer('c', drawing)}`;
}

function treeSticker() {
  const { drawing, outline } = tree('t', 5, '#5fae74', '#3f8a57');
  const place = 'transform="translate(14 3) scale(0.74)"';
  return sticker(`<g ${place}>${drawing}</g>`, `<g ${place}>${outline}</g>`, 13);
}

function snowflakeSticker() {
  startDrawing(3);
  const arms = [0, 60, 120].map((turn) => `<path transform="rotate(${turn} 50 50)" d="M50 10 L50 90 M40 21 L50 30 L60 21 M40 79 L50 70 L60 79"/>`).join('');
  const lines = [0, 60, 120].map((turn) => `<g transform="rotate(${turn} 50 50)">${crayonLine('M50 10 L50 90 M40 21 L50 30 L60 21 M40 79 L50 70 L60 79', '#8ccbef', 4.5)}</g>`).join('');
  return sticker(lines + crayonDot(50, 50, 5, '#cfeaff'), `<g fill="none" stroke-width="16">${arms}</g>`);
}

function giftSticker() {
  startDrawing(8);
  const box = `<path d="${wobblyPath([[18, 46], [82, 46], [82, 88], [18, 88]])}"/>`;
  const lid = `<path d="${wobblyPath([[13, 34], [87, 34], [87, 48], [13, 48]])}"/>`;
  const ribbon = `<path d="${wobblyPath([[45, 34], [55, 34], [55, 88], [45, 88]], 0.6)}"/>`;
  const bow = '<ellipse cx="39" cy="27" rx="12" ry="8"/><ellipse cx="61" cy="27" rx="12" ry="8"/>';
  return sticker(
    scribble(bow, MINT, { box: [27, 19, 73, 35], clip: 'bow', gap: 3, edge: '#3fb98d' })
    + scribble(box, '#ff7b93', { box: [18, 46, 82, 88], clip: 'box', edge: '#e0506d' })
    + scribble(lid, RED, { box: [13, 34, 87, 48], clip: 'lid', gap: 3, edge: '#d9445f' })
    + scribble(ribbon, MINT, { box: [45, 34, 55, 88], clip: 'ribbon', gap: 3, edge: '#3fb98d' })
    + crayonDot(50, 31, 5, '#3fb98d'),
    box + lid + bow,
  );
}

function ornamentSticker() {
  startDrawing(14);
  const ball = '<circle cx="50" cy="58" r="30"/>';
  const cap = `<path d="${wobblyPath([[41, 16], [59, 16], [59, 28], [41, 28]], 0.6)}"/>`;
  return sticker(
    crayonLine('M44 16 C44 6 56 6 56 16', '#9aa3ad', 2.4)
    + scribble(ball, RED, { box: [20, 28, 80, 88], clip: 'ball', edge: '#d9445f' })
    + crayonLine('M22 56 C32 46 42 66 50 56 C58 46 68 66 78 56', '#fff', 3.6)
    + crayonDot(34, 72, 2.6, YELLOW) + crayonDot(50, 76, 2.6, YELLOW) + crayonDot(66, 72, 2.6, YELLOW)
    + scribble(cap, '#c9ccd6', { box: [41, 16, 59, 28], clip: 'cap', gap: 3, edge: '#9aa3ad' }),
    ball + cap + '<path fill="none" stroke-width="12" d="M44 16 C44 6 56 6 56 16"/>',
  );
}

function candyCaneSticker() {
  startDrawing(21);
  const d = 'M60 88 L60 36 C60 15 33 15 33 34';
  return sticker(
    crayonLine(d, '#e0607e', 17)
    + crayonLine(d, '#ffe1e8', 13)
    + `<path d="${d}" fill="none" stroke="${RED}" stroke-width="12" stroke-dasharray="7 8"/>`,
    `<path fill="none" stroke-width="26" d="${d}"/>`,
  );
}

function santaBunnySticker() {
  startDrawing(42);
  const ears = '<ellipse cx="38" cy="27" rx="8" ry="20" transform="rotate(-12 38 27)"/><ellipse cx="60" cy="25" rx="8" ry="20" transform="rotate(12 60 25)"/>';
  const head = '<ellipse cx="50" cy="65" rx="30" ry="25"/>';
  const hat = '<path d="M24 50 C26 30 50 24 68 30 C80 35 88 44 88 56 L72 48Z"/>';
  const brim = `<path d="${wobblyPath([[21, 44], [77, 44], [77, 54], [21, 54]], 0.6)}"/>`;
  const fur = '#fffaf3';
  const line = '#8f8790';
  return sticker(
    scribble(ears, fur, { box: [28, 4, 70, 46], clip: 'ears', edge: line })
    + crayonLine('M37 12 L38 34 M61 10 L59 32', '#ffb3c8', 3.4)
    + scribble(head, fur, { box: [20, 40, 80, 90], clip: 'head', edge: line })
    + scribble(hat, RED, { box: [24, 24, 88, 56], clip: 'hat', edge: '#d9445f' })
    + scribble(brim, '#ffffff', { box: [21, 44, 77, 54], clip: 'brim', gap: 3, edge: '#c7c0c6' })
    + crayonDot(88, 57, 6.5, '#ffffff') + `<circle cx="88" cy="57" r="6.5" fill="none" stroke="#c7c0c6" stroke-width="1.6"/>`
    + crayonDot(40, 66, 2.8, '#3b2f36') + crayonDot(60, 66, 2.8, '#3b2f36')
    + crayonLine('M47 72 L50 75 L53 72', '#ff8fa8', 1.8)
    + crayonDot(32, 73, 4.5, 'rgba(255, 143, 168, .55)') + crayonDot(68, 73, 4.5, 'rgba(255, 143, 168, .55)'),
    ears + head + hat + '<circle cx="88" cy="57" r="6.5"/>',
  );
}

// Shown first in the sticker palette while the Christmas theme is on
export const CHRISTMAS_STICKERS = {
  tree: { name: 'Christmas tree', theme: 'christmas', svg: treeSticker() },
  snowflake: { name: 'Snowflake', theme: 'christmas', svg: snowflakeSticker() },
  gift: { name: 'Gift', theme: 'christmas', svg: giftSticker() },
  ornament: { name: 'Ornament', theme: 'christmas', svg: ornamentSticker() },
  candyCane: { name: 'Candy cane', theme: 'christmas', svg: candyCaneSticker() },
  santaBunny: { name: 'Santa bunny', theme: 'christmas', svg: santaBunnySticker() },
};

// ---------- Choosing the message ----------

// A small window to type the lights' message. onSave(message) after it's saved.
export function openLightsMessage({ onSave }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'make-menu lights-message';
  dialog.setAttribute('aria-label', 'Lights message');
  dialog.innerHTML = `
    <p class="make-menu__title">Lights message</p>
    <label class="workshop__text">
      <span>The lights spell it out, letter by letter</span>
      <input type="text" name="message" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done">
    </label>
    <p class="lights-message__hint">Letters A–Z and spaces. Leave it empty for HAPPY CHRISTMAS.</p>
    <button class="workshop__primary" type="button">Save</button>
    <button class="make-menu__cancel" type="button">Cancel</button>`;
  const input = dialog.querySelector('input');
  input.value = lightsMessage();
  // Only what the lights can show, as you type: letters and single spaces, at most
  // MESSAGE_MAX. (They show in capitals; saving makes them capitals. Not while a keyboard is
  // still putting a character together, e.g. pinyin. The cursor stays where it was.)
  const keep = (text) => text.replace(/[^A-Za-z ]/g, '').replace(/ +/g, ' ');
  input.addEventListener('input', (event) => {
    if (event.isComposing) return;
    const cleaned = keep(input.value).slice(0, MESSAGE_MAX);
    if (cleaned === input.value) return;
    const caret = Math.min(cleaned.length, keep(input.value.slice(0, input.selectionStart ?? input.value.length)).length);
    input.value = cleaned;
    input.setSelectionRange(caret, caret);
  });
  const close = () => { dialog.close(); dialog.remove(); };
  const save = () => {
    const saved = setLightsMessage(input.value);
    close();
    onSave(saved);
  };
  dialog.querySelector('.workshop__primary').addEventListener('click', save);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing) save();
  });
  dialog.querySelector('.make-menu__cancel').addEventListener('click', close);
  // A tap outside the window (on the dimmed page) closes it; inside it, never
  dialog.addEventListener('click', (event) => {
    const box = dialog.getBoundingClientRect();
    const outside = event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
    if (event.target === dialog && outside) close();
  });
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); close(); });
  document.body.append(dialog);
  dialog.showModal();
  input.select();
}
