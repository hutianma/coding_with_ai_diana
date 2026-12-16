// What a text is written with: a normal pen, a crayon or a colored pencil. Crayon and
// pencil are the same letters with a see-through pattern over them (a CSS mask), so the
// paper shows through like it does on real paper:
// - crayon: waxy, with lots of little gaps where the wax skipped over the paper's bumps, and
//   rough, broken edges;
// - colored pencil: fine slanted strokes, some lighter than others.
// The patterns are drawn once (a canvas), the first time a crayon or pencil text is shown.

export const PENS = [
  { value: 'normal', name: 'Pen' },
  { value: 'crayon', name: 'Crayon' },
  { value: 'pencil', name: 'Colored pencil' },
];

export const penOf = (item) => (PENS.some((p) => p.value === item.pen) ? item.pen : 'normal');

// A small seeded random number maker (the same pattern every time)
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function crayonMask(size) {
  const random = seeded(7);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  // The gaps: lots of tiny flecks where the wax skipped over the paper's bumps, a bit
  // stretched sideways (the way a crayon is dragged), and a few fainter streaks
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < size * size * 0.05; i++) {
    ctx.globalAlpha = 0.5 + random() * 0.5;
    ctx.fillRect(random() * size, random() * size, 0.7 + random() * 2.2, 0.6 + random() * 0.8);
  }
  for (let i = 0; i < size * 0.6; i++) {
    ctx.globalAlpha = 0.15 + random() * 0.25;
    const x = random() * size;
    const y = random() * size;
    const len = 5 + random() * 16;
    for (const dx of [-size, 0, size]) ctx.fillRect(x + dx, y, len, 0.7 + random() * 1.1);
  }
  return canvas.toDataURL();
}

function pencilMask(size) {
  const random = seeded(11);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)'; // (between the strokes, a little color still)
  ctx.fillRect(0, 0, size, size);
  // Slanted strokes, close together, each its own strength. Drawn three times over, shifted,
  // so the pattern has no seam where it repeats.
  ctx.lineCap = 'round';
  for (let i = 0; i < size * 0.7; i++) {
    const x = random() * size * 2 - size * 0.5;
    const len = 6 + random() * 18;
    ctx.strokeStyle = `rgba(0, 0, 0, ${(0.55 + random() * 0.45).toFixed(2)})`;
    ctx.lineWidth = 0.6 + random() * 0.9;
    const y = random() * size;
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        ctx.beginPath();
        ctx.moveTo(x + dx, y + dy);
        ctx.lineTo(x + dx + len * 0.5, y + dy - len);
        ctx.stroke();
      }
    }
  }
  return canvas.toDataURL();
}

// Make the patterns (once) and put them where the CSS can find them (--pen-crayon, --pen-pencil)
let ready = false;
export function preparePens(root = document.documentElement) {
  if (ready || typeof HTMLCanvasElement === 'undefined') return;
  ready = true;
  try {
    root.style.setProperty('--pen-crayon', `url(${crayonMask(160)})`);
    root.style.setProperty('--pen-pencil', `url(${pencilMask(120)})`);
  } catch {
    // (no canvas: crayon and pencil look like a normal pen)
  }
}
