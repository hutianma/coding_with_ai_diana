// Crayon drawings, as SVG markup: wobbly hand-drawn edges, a waxy grain with the paper
// showing through, and fills scribbled in with back-and-forth strokes. Used for the theme
// decorations and the Christmas stickers.
//
// A drawing is made of shapes (SVG elements with no fill or stroke of their own, e.g.
// '<path d="…"/>'), scribbled in a color. Put the parts inside crayonLayer(id, …), with
// crayonFilter(id) in the same SVG's <defs>.

// The scribbles wobble at random, but the same way every time (so a drawing doesn't change
// each time it's drawn): start each drawing with startDrawing(itsOwnNumber).
let state = 1;
export function startDrawing(seed) {
  state = seed;
}

function random() { // mulberry32: a small random number maker you can restart
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// A random amount between -size and size
export function jitter(size) {
  return (random() - 0.5) * 2 * size;
}

const round = (n) => Math.round(n * 10) / 10;

// The crayon look, for everything inside crayonLayer(id). grain: false for just the wobble
// (e.g. the white paper edge around a sticker). area: [x, y, width, height] it may draw in
// (needed for thick lines, which can reach past the edge of their shapes' box).
export function crayonFilter(id, { wobble = 2.5, grain = true, area = null } = {}) {
  const where = area
    ? `filterUnits="userSpaceOnUse" x="${area[0]}" y="${area[1]}" width="${area[2]}" height="${area[3]}"`
    : 'x="-15%" y="-15%" width="130%" height="130%"';
  return `<filter id="${id}" ${where}>
    <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="4" result="wobble"/>
    <feDisplacementMap in="SourceGraphic" in2="wobble" scale="${wobble}" xChannelSelector="R" yChannelSelector="G" result="drawn"/>
    ${grain ? `<feTurbulence type="fractalNoise" baseFrequency="0.5 0.8" numOctaves="2" seed="9" result="grain"/>
    <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -3 0 0 0 2.25" result="wax"/>
    <feComposite in="drawn" in2="wax" operator="in"/>` : ''}
  </filter>`;
}

export function crayonLayer(id, markup) {
  return `<g filter="url(#${id})">${markup}</g>`;
}

// Fill a shape in with crayon: a light layer of color, back-and-forth strokes across it
// (box: [left, top, right, bottom] around the shape), and its outline gone over twice.
// clip: a name for the shape, different for each shape in the same SVG.
export function scribble(shape, color, { box, clip, gap = 4, width = 3.2, edge = color, edgeWidth = 2 } = {}) {
  const [x0, y0, x1, y1] = box;
  let zigzag = '';
  for (let i = 0, y = y0 - 2; y <= y1 + gap; i += 1, y += gap / 2) {
    const x = i % 2 ? x1 + 3 : x0 - 3;
    zigzag += `${i ? ' L' : 'M'}${round(x + jitter(2))} ${round(y + jitter(0.8))}`;
  }
  const dx = round(jitter(0.9));
  const dy = round(jitter(0.9));
  return `<clipPath id="${clip}">${shape}</clipPath>
    <g fill="${color}" opacity=".45">${shape}</g>
    <path d="${zigzag}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" clip-path="url(#${clip})"/>
    <g fill="none" stroke="${edge}" stroke-width="${edgeWidth}" stroke-linecap="round" stroke-linejoin="round">${shape}<g transform="translate(${dx} ${dy})">${shape}</g></g>`;
}

// A line drawn in crayon (gone over twice, a little apart)
export function crayonLine(d, color, width = 2.4) {
  const dx = round(jitter(0.8));
  const dy = round(jitter(0.8));
  return `<g fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/><path d="${d}" transform="translate(${dx} ${dy})" opacity=".7"/></g>`;
}

// A blob of crayon (a small round thing: a bauble, a cheek, a bulb)
export function crayonDot(cx, cy, r, color) {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}"/><circle cx="${round(cx + jitter(0.6))}" cy="${round(cy + jitter(0.6))}" r="${round(r * 0.9)}" fill="none" stroke="${color}" stroke-width="1.6"/>`;
}

// A path's points, each moved a little (so straight hand-drawn lines aren't too straight).
// points: [[x, y], …]
export function wobblyPath(points, size = 1.5) {
  return `M${points.map(([x, y]) => `${round(x + jitter(size))} ${round(y + jitter(size))}`).join(' L')}Z`;
}
