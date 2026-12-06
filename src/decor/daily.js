// The Daily theme's drawings, as pen doodles (like Korean journaling stickers): a thin,
// slightly wobbly dark pen line, colored in with soft colors that sit a little off the line.
// The decorations around the shelf (a wired-earphone cord along the top, little silver stars
// that twinkle) and the Daily stickers (our own bunny, earphones, silver stars, a bow…).
import { startDrawing, jitter, crayonFilter } from './crayon.js';

const INK = '#4a3f45';
const WHITE = '#fffdfb';
const GRAY_PINK = '#e8c4cc';
const MINT = '#cdeadf';
const MATCHA = '#c9dbad';
const PLUM = '#7d4e6d';
const BLUSH = '#f4b8c4';
const PEN = 'currentColor'; // the decorations' pen: colored by the CSS (themes.css)

// Shapes (SVG elements with no fill or stroke of their own) drawn in pen, colored in with
// fill (the color a little off the line, as if colored in by hand)
function pen(shapes, fill = 'none', { width = 2.2, ink = INK } = {}) {
  const colored = fill === 'none' ? '' : `<g transform="translate(1.5 1.2)" fill="${fill}">${shapes}</g>`;
  return `${colored}<g fill="none" stroke="${ink}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${shapes}</g>`;
}

// A pen line on its own
function line(d, { width = 1.8, ink = INK } = {}) {
  return `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

const dot = (x, y, r, color = INK) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;

// A 4-pointed sparkle star, centred on x, y, r long
function starPath(x, y, r) {
  const k = r * 0.22;
  return `M${x} ${y - r} C${x + k} ${y - k} ${x + k} ${y - k} ${x + r} ${y} C${x + k} ${y + k} ${x + k} ${y + k} ${x} ${y + r} C${x - k} ${y + k} ${x - k} ${y + k} ${x - r} ${y} C${x - k} ${y - k} ${x - k} ${y - k} ${x} ${y - r}Z`;
}

const SILVER = 'url(#silver)';
const silverGradient = '<linearGradient id="silver" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f5f8"/><stop offset=".5" stop-color="#c9ccd5"/><stop offset="1" stop-color="#a9aebb"/></linearGradient>';

// ---------- Stickers (100 × 100, doodled on a piece of white paper) ----------

function sticker(drawing, outline, paperWidth = 10) {
  const area = [-10, -10, 120, 120];
  return `<defs>${crayonFilter('w', { grain: false, wobble: 1.3, area })}${crayonFilter('p', { grain: false, wobble: 2, area })}${silverGradient}</defs>
    <g filter="url(#p)" fill="#fff" stroke="#fff" stroke-width="${paperWidth}" stroke-linejoin="round" stroke-linecap="round">${outline}</g>
    <g filter="url(#w)">${drawing}</g>`;
}

// Our bunny: one ear up, one folded over, a ω mouth and pink cheeks
const BUNNY_EARS = '<path d="M38 30 C30 11 33 2 40 3 C47 4 47 16 44 31Z"/><path d="M56 30 C58 17 66 8 74 12 C80 15 77 22 69 24 C63 26 60 29 60 32Z"/>';
const BUNNY_HEAD = '<ellipse cx="50" cy="44" rx="21" ry="18"/>';
function bunnyFace(y) {
  return dot(42, y, 2.2) + dot(58, y, 2.2)
    + `<ellipse cx="35.5" cy="${y + 6}" rx="4.2" ry="2.6" fill="${BLUSH}"/><ellipse cx="64.5" cy="${y + 6}" rx="4.2" ry="2.6" fill="${BLUSH}"/>`
    + line(`M46 ${y + 6} Q48 ${y + 9} 50 ${y + 6} Q52 ${y + 9} 54 ${y + 6}`, { width: 1.6 });
}

function bunnySticker() {
  const body = '<path d="M32 68 C30 54 70 54 68 68 C70 85 62 92 50 92 C38 92 30 85 32 68Z"/>';
  const feet = '<ellipse cx="40" cy="91" rx="8" ry="4"/><ellipse cx="60" cy="91" rx="8" ry="4"/>';
  const paws = '<ellipse cx="42" cy="73" rx="5" ry="4"/><ellipse cx="58" cy="73" rx="5" ry="4"/>';
  return sticker(
    pen(body + feet, WHITE) + pen(BUNNY_EARS, WHITE) + line('M40 10 L41.5 25', { ink: BLUSH, width: 3 })
    + pen(BUNNY_HEAD, WHITE) + pen(paws, WHITE, { width: 1.8 }) + bunnyFace(44),
    body + feet + BUNNY_EARS + BUNNY_HEAD,
  );
}

function bunnyPeekSticker() {
  const ears = '<path d="M36 48 C28 24 32 12 39 12 C46 12 46 28 44 48Z"/><path d="M56 48 C56 28 60 14 67 16 C73 18 70 32 64 49Z"/>';
  const head = '<path d="M22 86 C20 62 34 48 50 48 C66 48 80 62 78 86Z"/>';
  const pocket = '<path d="M10 84 L90 84 L90 96 L10 96Z"/>';
  const paws = '<ellipse cx="37" cy="84" rx="7" ry="5"/><ellipse cx="63" cy="84" rx="7" ry="5"/>';
  return sticker(
    pen(ears, WHITE) + line('M38 20 L40 40', { ink: BLUSH, width: 3 }) + line('M64 22 L62 42', { ink: BLUSH, width: 3 })
    + pen(head, WHITE) + bunnyFace(66).replaceAll('cx="35.5"', 'cx="34"').replaceAll('cx="64.5"', 'cx="66"')
    + pen(pocket, GRAY_PINK) + `<g fill="#fff">${dot(22, 90, 1.6, '#fff')}${dot(40, 91, 1.6, '#fff')}${dot(58, 90, 1.6, '#fff')}${dot(76, 91, 1.6, '#fff')}</g>`
    + pen(paws, WHITE, { width: 1.8 }),
    ears + head + pocket,
  );
}

// Wired earphones: two earbuds at the top, their wires joining, and the long cord tangled into
// a big heart, then curling once on its way to the plug
const CABLE = 'M30 27 C30 36 40 38 46 44 M62 27 C62 36 52 38 46 44 '
  + 'L46 50 C40 40 14 40 14 60 C14 74 32 80 46 92 C60 80 78 74 78 60 C78 40 52 40 46 54 '
  + 'C42 64 54 70 62 64 C70 58 64 50 60 56 C56 64 72 72 84 70';
function cable(d, width = 1, ink = INK) {
  return line(d, { width: 4.4 * width, ink }) + line(d, { width: 2 * width, ink: '#ffffff' });
}
function earphonesSticker() {
  const buds = '<circle cx="28" cy="12" r="8.5"/><circle cx="64" cy="12" r="8.5"/><rect x="26.5" y="15" width="6" height="14" rx="3"/><rect x="59.5" y="15" width="6" height="14" rx="3"/>';
  const plug = '<rect x="84" y="65" width="8" height="10" rx="2" transform="rotate(-70 88 70)"/>';
  return sticker(
    cable(CABLE, 0.85) + pen(buds, WHITE, { width: 1.9 }) + dot(26, 11, 2.6, '#d7d3d6') + dot(66, 11, 2.6, '#d7d3d6')
    + pen(plug, SILVER, { width: 1.9 }) + line('M93 66 L97 64.5', { width: 2.4 }),
    buds + plug + `<path fill="none" stroke-width="15" d="${CABLE}"/>`,
  );
}

function silverStarSticker() {
  const star = `<path d="${starPath(50, 50, 42)}"/>`;
  return sticker(
    pen(star, SILVER) + `<ellipse cx="44" cy="40" rx="3" ry="7" fill="#fff" opacity=".85" transform="rotate(-30 44 40)"/>`
    + pen(`<path d="${starPath(84, 18, 8)}"/>`, SILVER, { width: 1.8 }),
    star + `<path d="${starPath(84, 18, 8)}"/>`,
  );
}

function starTrioSticker() {
  const stars = [[34, 40, 24], [72, 28, 13], [66, 72, 17]].map(([x, y, r]) => `<path d="${starPath(x, y, r)}"/>`).join('');
  return sticker(pen(stars, SILVER), stars, 12);
}

function ribbonBowSticker() {
  const loops = '<path d="M50 48 C38 28 16 26 16 42 C16 58 38 58 50 50Z"/><path d="M50 48 C62 28 84 26 84 42 C84 58 62 58 50 50Z"/>';
  const tails = '<path d="M46 53 L36 85 L44 81 L48 89 L52 55Z"/><path d="M54 53 L64 85 L56 81 L52 89 L48 55Z"/>';
  const knot = '<ellipse cx="50" cy="50" rx="7" ry="8"/>';
  const dots = [[26, 40], [34, 48], [31, 34], [74, 40], [66, 48], [69, 34]].map(([x, y]) => dot(x, y, 2, '#fff')).join('');
  return sticker(pen(tails, GRAY_PINK) + pen(loops, GRAY_PINK) + dots + pen(knot, GRAY_PINK), loops + tails);
}

function penHeartSticker() {
  const heart = '<path d="M50 84 C20 64 12 44 20 30 C28 17 44 18 50 32 C56 18 72 17 80 30 C88 44 80 64 50 84Z"/>';
  const dots = [[32, 36], [50, 46], [68, 36], [38, 58], [62, 58], [50, 70], [24, 46], [76, 46]].map(([x, y]) => dot(x, y, 2.6, '#fff')).join('');
  return sticker(pen(heart, MATCHA) + dots + line('M28 28 Q24 32 24 38', { ink: '#fff', width: 2.4 }), heart);
}

function penCloudSticker() {
  const cloud = '<path d="M24 72 C10 72 10 52 24 50 C24 34 44 30 50 42 C56 28 80 32 78 48 C92 48 92 72 76 72Z"/>';
  return sticker(
    pen(cloud, MINT) + dot(42, 58, 2.2) + dot(58, 58, 2.2) + line('M46 63 Q50 67 54 63', { width: 1.6 })
    + `<ellipse cx="36" cy="63" rx="3.6" ry="2.2" fill="${BLUSH}"/><ellipse cx="64" cy="63" rx="3.6" ry="2.2" fill="${BLUSH}"/>`,
    cloud,
  );
}

function plumCherrySticker() {
  const cherries = '<circle cx="36" cy="70" r="15"/><circle cx="64" cy="66" r="15"/>';
  const leaf = '<path d="M66 16 C78 8 90 14 88 22 C80 26 70 24 66 16Z"/>';
  return sticker(
    line('M36 56 C40 38 52 24 66 16 M64 52 C62 38 64 26 66 16', { width: 2 }) + pen(leaf, MATCHA, { width: 1.8 })
    + pen(cherries, PLUM) + `<ellipse cx="30" cy="64" rx="3" ry="4.5" fill="#fff" opacity=".7"/><ellipse cx="58" cy="60" rx="3" ry="4.5" fill="#fff" opacity=".7"/>`,
    cherries + leaf + '<path fill="none" stroke-width="10" d="M36 56 C40 38 52 24 66 16 M64 52 C62 38 64 26 66 16"/>',
  );
}

// Shown first in the sticker palette while the Daily theme is on
export const DAILY_STICKERS = {
  bunny: { name: 'Bunny', theme: 'daily', svg: bunnySticker() },
  bunnyPeek: { name: 'Peeking bunny', theme: 'daily', svg: bunnyPeekSticker() },
  earphones: { name: 'Earphones', theme: 'daily', svg: earphonesSticker() },
  silverStar: { name: 'Silver star', theme: 'daily', svg: silverStarSticker() },
  starTrio: { name: 'Little stars', theme: 'daily', svg: starTrioSticker() },
  ribbonBow: { name: 'Ribbon', theme: 'daily', svg: ribbonBowSticker() },
  penHeart: { name: 'Polka-dot heart', theme: 'daily', svg: penHeartSticker() },
  penCloud: { name: 'Smiling cloud', theme: 'daily', svg: penCloudSticker() },
  plumCherry: { name: 'Plum cherries', theme: 'daily', svg: plumCherrySticker() },
};

// ---------- The decorations around the shelf ----------

// The earphone cord along the top of the screen (1600 wide; cut to the screen's width), drooping,
// with a heart loop, then splitting to the two earbuds a little left of the middle (on a
// phone: at the left, out of the way of the title). Its pen line is currentColor, so the CSS
// can make it lighter in dark mode.
function cord() {
  const d = 'M0 12 C120 30 220 2 340 14 S 520 30 600 18 C630 12 652 18 658 26 C664 36 650 42 645 34 C640 26 656 20 672 28 L 700 34';
  const wires = 'M700 34 C696 42 684 44 676 48 M700 34 C706 42 718 44 724 50';
  // Hanging down: a stem from the end of each wire, the round head below it
  const buds = '<rect x="673" y="44" width="6" height="14" rx="3" transform="rotate(14 676 51)"/><rect x="721" y="46" width="6" height="14" rx="3" transform="rotate(-14 724 53)"/><circle cx="672" cy="62" r="7.5"/><circle cx="728" cy="64" r="7.5"/>';
  return `<svg class="daily-cord" viewBox="0 0 1600 92" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><g filter="url(#daily-pen)" transform="translate(-40 0)">
    ${cable(d, 0.8, PEN)}<g transform="translate(700 34) scale(1.45) translate(-700 -34)">${cable(wires, 0.6, PEN)}${pen(buds, '#ebe8ec', { width: 1.4, ink: PEN })}${dot(670.5, 63, 2.6, '#b9b2b8')}${dot(729.5, 65, 2.6, '#b9b2b8')}</g>
  </g></svg>`;
}

// The whole decoration, behind the shelf (themes.css shows it only on the shelf)
export function dailyDecor() {
  startDrawing(5);
  const el = document.createElement('div');
  el.className = 'theme-decor theme-decor--daily';
  el.setAttribute('aria-hidden', 'true');
  // Little silver stars here and there, each twinkling in its own time
  const stars = Array.from({ length: 14 }, (_, i) => {
    const x = (4 + ((i * 37) % 92) + jitter(3)).toFixed(1);
    const y = (12 + ((i * 53) % 74) + jitter(3)).toFixed(1);
    const size = Math.round(12 + Math.abs(jitter(9)));
    return `<svg class="daily-star" viewBox="0 0 40 40" style="left:${x}%; top:${y}%; width:${size}px; --wait:${(-i * 0.73).toFixed(2)}s"><use href="#daily-star"/></svg>`;
  }).join('');
  el.innerHTML = `
    <svg class="theme-decor__defs" width="0" height="0"><defs>
      ${crayonFilter('daily-pen', { grain: false, wobble: 1.2 })}
      ${silverGradient}
      <symbol id="daily-star" viewBox="0 0 40 40">${pen(`<path d="${starPath(20, 20, 16)}"/>`, SILVER, { width: 1.8, ink: PEN })}</symbol>
    </defs></svg>
    ${cord()}
    ${stars}`;
  return el;
}
