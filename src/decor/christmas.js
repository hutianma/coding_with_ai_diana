// The Christmas theme's drawings, all in crayon (crayon.js): the decorations around the shelf
// (string lights along the top, trees on snow along the bottom) and the Christmas stickers.
import { startDrawing, jitter, crayonFilter, crayonLayer, scribble, crayonLine, crayonDot, wobblyPath } from './crayon.js';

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

// One swag of string lights (200 × 56), repeated along the top of the screen. Two pictures:
// the crayon wire and bulbs (unlit: dim), and on top of them the light of each bulb (a bright
// middle and a glow), which flickers on and off. Kept apart, so the flickering doesn't make
// the phone draw the crayon again and again.
function lightsSwag() {
  startDrawing(77);
  const curves = [[[0, 8], [50, 40], [100, 12]], [[100, 12], [150, 40], [200, 8]]];
  const at = ([p0, c, p1], t) => [0, 1].map((k) => (1 - t) ** 2 * p0[k] + 2 * (1 - t) * t * c[k] + t ** 2 * p1[k]);
  const spots = curves.flatMap((curve) => [0.22, 0.5, 0.78].map((t) => at(curve, t)))
    .map(([x, y], i) => ({ x, y, color: BULBS[i % BULBS.length], tilt: Math.round(jitter(14)) }));
  const bulbs = spots.map(({ x, y, color, tilt }) => `<g transform="rotate(${tilt} ${x} ${y})"><rect x="${x - 2.5}" y="${y}" width="5" height="4.5" rx="1" fill="#9aa3ad"/><g opacity=".55">${crayonDot(x, y + 11, 5, color)}<ellipse cx="${x}" cy="${y + 13}" rx="4" ry="5.5" fill="${color}"/></g></g>`).join('');
  // Each bulb flickers in its own time and rhythm (--len, --wait)
  const lights = spots.map(({ x, y, color, tilt }, i) => {
    const len = (4 + (i * 1.7) % 4 + jitter(0.5)).toFixed(1);
    const wait = (-(i * 2.3) % 7 - Math.abs(jitter(1))).toFixed(1); // already going at the start
    return `<g class="xmas-bulb" style="--len:${len}s; --wait:${wait}s" transform="rotate(${tilt} ${x} ${y})">
      <circle cx="${x}" cy="${y + 12}" r="15" fill="url(#xmas-glow${i % BULBS.length})"/>
      <ellipse cx="${x}" cy="${y + 12.5}" rx="4.2" ry="6" fill="${color}" opacity=".8"/>
      <ellipse cx="${x - 1}" cy="${y + 11}" rx="1.6" ry="2.6" fill="#fff" opacity=".75"/>
    </g>`;
  }).join('');
  return {
    bulbs: `<svg viewBox="0 0 200 56">${crayonLayer('xmas-crayon', crayonLine('M0 8 Q50 40 100 12 Q150 40 200 8', '#3e6b56', 2.2) + bulbs)}</svg>`,
    lights: `<svg viewBox="0 0 200 56">${lights}</svg>`,
  };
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
  const swag = lightsSwag();
  // Enough swags to cross the screen, even turned sideways
  const swags = Math.ceil((Math.max(screen.width, screen.height, innerWidth) + 30) / 200);
  const row = (svg) => Array.from({ length: swags }, (_, k) => svg.replace('<svg ', `<svg style="--k:${k}" `)).join('');
  const trees = TREES.map((t, i) => {
    const { drawing } = tree(`xmas-tree${i}`, 11 + i * 7, t.green, t.edge);
    return `<svg class="xmas-tree" viewBox="0 0 100 130" style="${t.side}: ${t.at}; height: ${t.height}px">${crayonLayer('xmas-crayon', drawing)}</svg>`;
  }).join('');
  el.innerHTML = `
    <svg class="theme-decor__defs" width="0" height="0"><defs>
      ${crayonFilter('xmas-crayon')}
      ${BULBS.map((color, i) => `<radialGradient id="xmas-glow${i}"><stop offset="0" stop-color="${color}" stop-opacity=".9"/><stop offset=".45" stop-color="${color}" stop-opacity=".45"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`).join('')}
    </defs></svg>
    <div class="xmas-lights">${row(swag.bulbs)}</div>
    <div class="xmas-lights xmas-lights--lit">${row(swag.lights)}</div>
    <div class="xmas-ground">${trees}${ground()}</div>`;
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
