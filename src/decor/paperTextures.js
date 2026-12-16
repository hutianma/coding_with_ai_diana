// Paper textures drawn by code (a canvas, once), for the CSS to use.
// - Kraft paper (--kraft-fibers): brown paper is made of wood fibers you can see: lots of
//   short, thin, slightly curved hairs, some lighter and some darker than the paper, soft
//   cloudy patches where the pulp was thicker or thinner, and tiny dark specks. Drawn on
//   nothing (see-through), so it goes over a cover of any color. The tile repeats without a
//   seam (anything crossing an edge is drawn again on the other side).

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const KRAFT_TILE = 240; // px (CSS), drawn twice as big so it stays sharp on phones

function kraftTile() {
  const size = KRAFT_TILE * 2;
  const random = seeded(23);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const wrapped = (draw) => {
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        ctx.save();
        ctx.translate(dx, dy);
        draw();
        ctx.restore();
      }
    }
  };
  // Cloudy patches, lighter and darker
  for (let i = 0; i < 40; i++) {
    const x = random() * size;
    const y = random() * size;
    const r = size * (0.06 + random() * 0.16);
    const dark = random() < 0.55;
    const a = 0.05 + random() * 0.07;
    wrapped(() => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, dark ? `rgba(70, 40, 12, ${a})` : `rgba(255, 238, 205, ${a})`);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    });
  }
  // The fibers
  ctx.lineCap = 'round';
  for (let i = 0; i < 1400; i++) {
    const x = random() * size;
    const y = random() * size;
    const len = 6 + random() * 26;
    const a = random() * Math.PI;
    const bend = (random() - 0.5) * len * 0.5;
    const light = random() < 0.45;
    const alpha = 0.12 + random() * 0.3;
    const width = 0.6 + random() * 1.2;
    const ex = x + Math.cos(a) * len;
    const ey = y + Math.sin(a) * len;
    const cx = (x + ex) / 2 - Math.sin(a) * bend;
    const cy = (y + ey) / 2 + Math.cos(a) * bend;
    wrapped(() => {
      ctx.strokeStyle = light ? `rgba(255, 240, 212, ${alpha})` : `rgba(62, 36, 12, ${alpha})`;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(cx, cy, ex, ey);
      ctx.stroke();
    });
  }
  // Tiny dark specks (and a few bigger bits of bark)
  for (let i = 0; i < 260; i++) {
    const x = random() * size;
    const y = random() * size;
    const r = random() < 0.92 ? 0.5 + random() * 0.9 : 1.4 + random() * 1.4;
    const alpha = 0.35 + random() * 0.45;
    const squash = 0.5 + random() * 0.5;
    const turn = random() * Math.PI;
    wrapped(() => {
      ctx.fillStyle = `rgba(48, 26, 8, ${alpha})`;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * squash, turn, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  return canvas;
}

// Make the kraft texture once and put it where the CSS can find it. As a picture file (not a
// long text) so it costs little; if anything goes wrong, kraft covers just have no fibers.
let kraftStarted = false;
export function prepareKraft(root = document.documentElement) {
  if (kraftStarted || typeof HTMLCanvasElement === 'undefined') return;
  kraftStarted = true;
  try {
    kraftTile().toBlob((blob) => {
      if (blob) root.style.setProperty('--kraft-fibers', `url(${URL.createObjectURL(blob)})`);
    });
  } catch {
    // (no canvas)
  }
}
