// Crumpled paper, drawn by code (a canvas), the same every time for the same seed.
// - crumpledPaper(): creases for a letter that was scrunched into a ball and smoothed out
//   again, to lay over it (multiply): lots of little flat bits, each tilted a little, so each
//   catches the light a bit differently, with sharp creases between them.
// - paperBall(): the ball itself: lumpy, its flat bits lit from the top left, and dark gaps
//   going in where the paper folds over itself.

// A small seeded random number maker (the same seed, the same numbers)
function seeded(seed) {
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

// The light comes from the top left, a little in front
const LIGHT = (() => {
  const [x, y, z] = [-0.55, -0.65, 0.75];
  const len = Math.hypot(x, y, z);
  return [x / len, y / len, z / len];
})();

// How bright a flat bit facing (nx, ny, nz) is (0 dark … 1 lit)
function lit(nx, ny, nz) {
  const len = Math.hypot(nx, ny, nz);
  return Math.max(0, (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / len);
}

// Triangles over a w × h area from points on a wobbly grid (cell px apart), so the flat bits
// are all different shapes
function wobblyGrid(w, h, cell, random) {
  const cols = Math.ceil(w / cell) + 1;
  const rows = Math.ceil(h / cell) + 1;
  const points = [];
  for (let r = 0; r <= rows; r++) {
    const row = [];
    for (let c = 0; c <= cols; c++) {
      const edge = r === 0 || c === 0 || r === rows || c === cols;
      row.push([
        (c - 0.5) * cell + (edge ? 0 : (random() - 0.5) * cell * 0.8),
        (r - 0.5) * cell + (edge ? 0 : (random() - 0.5) * cell * 0.8),
      ]);
    }
    points.push(row);
  }
  // Each square of the grid is two triangles, split one way or the other
  const triangles = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = points[r][c];
      const b = points[r][c + 1];
      const d = points[r + 1][c];
      const e = points[r + 1][c + 1];
      if (random() < 0.5) triangles.push([a, b, e], [a, e, d]);
      else triangles.push([a, b, d], [b, e, d]);
    }
  }
  return triangles;
}

function path(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (const [x, y] of pts.slice(1)) ctx.lineTo(x, y);
  ctx.closePath();
}

// A canvas w × h (in px): the creases, on white (lay it over the paper with multiply)
export function crumpledPaper(w, h, seed = 'paper') {
  const random = seeded(seed);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  // The flat bits: smoothed out, so each is only tilted a little. Big ones, then small ones
  // over them (multiply), as it was scrunched up more than once.
  const passes = [[Math.min(w, h) / 5, 50, 0.14], [Math.min(w, h) / 15, 36, 0.05]];
  for (const [cell, contrast, crease] of passes) {
    for (const tri of wobblyGrid(w, h, cell, random)) {
      const shade = lit((random() - 0.5) * 0.9, (random() - 0.5) * 0.9, 1);
      const v = Math.min(255, Math.round(247 + (shade - 0.75) * contrast));
      path(ctx, tri);
      ctx.fillStyle = `rgb(${v}, ${v}, ${v - 2})`;
      ctx.fill();
      // (a hairline where it meets the next one: the crease)
      ctx.lineWidth = 0.7;
      ctx.strokeStyle = `rgba(90, 75, 60, ${crease})`;
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'multiply';
  }
  ctx.globalCompositeOperation = 'source-over';
  const cell = Math.min(w, h) / 9;
  // A few longer creases, right across: a dark side and a lit side
  for (let i = 0; i < 9; i++) {
    let x = random() * w;
    let y = random() * h;
    let a = random() * Math.PI * 2;
    for (let s = 0; s < 4; s++) {
      const len = cell * (0.8 + random() * 1.6);
      const nx = x + Math.cos(a) * len;
      const ny = y + Math.sin(a) * len;
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(90, 75, 60, 0.22)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(nx, ny);
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(90, 75, 60, 0.05)';
      ctx.beginPath();
      ctx.moveTo(x + Math.sin(a) * 2.5, y - Math.cos(a) * 2.5);
      ctx.lineTo(nx + Math.sin(a) * 2.5, ny - Math.cos(a) * 2.5);
      ctx.stroke();
      x = nx;
      y = ny;
      a += (random() - 0.5) * 1.4;
    }
  }
  return canvas;
}

// A canvas size × size (in px): a crumpled paper ball, on nothing (see-through)
export function paperBall(size, seed = 'ball') {
  const random = seeded(seed);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = size / 2;
  const R = size * 0.4;

  // Its outline: lumpy, with dents where the paper folds in
  const edge = [];
  const lumps = 30;
  const [p1, p2] = [random() * 6.3, random() * 6.3];
  for (let i = 0; i < lumps; i++) {
    const a = (i / lumps) * Math.PI * 2;
    const dent = random() < 0.3 ? 0.07 + random() * 0.05 : random() * 0.03;
    const r = R * (0.96 + 0.035 * Math.sin(3 * a + p1) + 0.03 * Math.sin(5 * a + p2) - dent);
    edge.push([c + Math.cos(a) * r, c + Math.sin(a) * r]);
  }
  ctx.save();
  path(ctx, edge);
  ctx.clip();

  // The flat bits, tilted every which way, more so towards the edge (it's round)
  for (const tri of wobblyGrid(size, size, R / 3.4, random)) {
    const mx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3;
    const my = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
    const dx = (mx - c) / R;
    const dy = (my - c) / R;
    const nz = Math.sqrt(Math.max(0.04, 1 - dx * dx - dy * dy));
    const shade = lit(dx + (random() - 0.5) * 1.6, dy + (random() - 0.5) * 1.6, nz);
    const v = Math.round(125 + shade * 130);
    path(ctx, tri);
    ctx.fillStyle = `rgb(${v}, ${v - 4}, ${v - 11})`;
    ctx.fill();
    ctx.lineWidth = size / 500;
    ctx.strokeStyle = 'rgba(90, 75, 60, 0.25)';
    ctx.stroke();
  }

  // The gaps: where the paper folds over itself, a dark opening going in, with the lip of
  // paper over it catching the light
  for (let i = 0; i < 12; i++) {
    const inner = i >= 8; // (the last few are in the middle, not from the edge)
    const a = (i / 8) * Math.PI * 2 + random() * 0.5;
    const startR = inner ? R * (0.15 + random() * 0.35) : R * 1.05;
    const sx = c + Math.cos(a) * startR;
    const sy = c + Math.sin(a) * startR;
    const toward = inner ? random() * Math.PI * 2 : a + Math.PI + (random() - 0.5) * 0.9;
    const len = inner ? R * (0.18 + random() * 0.2) : R * (0.35 + random() * 0.35);
    const width = R * (inner ? 0.05 + random() * 0.06 : 0.09 + random() * 0.1);
    const ex = sx + Math.cos(toward) * len;
    const ey = sy + Math.sin(toward) * len;
    const px = -Math.sin(toward);
    const py = Math.cos(toward);
    const bend = (random() - 0.5) * width * 2;
    // a wedge, widest at the opening (or in the middle, for the inner ones)
    const mx = (sx + ex) / 2 + px * bend;
    const my = (sy + ey) / 2 + py * bend;
    const w0 = inner ? 0 : width;
    const wedge = [
      [sx + px * w0, sy + py * w0],
      [mx + px * width * 0.7, my + py * width * 0.7],
      [ex, ey],
      [mx - px * width * 0.5, my - py * width * 0.5],
      [sx - px * w0 * 0.6, sy - py * w0 * 0.6],
    ];
    const g = ctx.createLinearGradient(sx, sy, ex, ey);
    g.addColorStop(0, inner ? 'rgba(60, 48, 38, 0.6)' : 'rgba(40, 32, 26, 0.95)');
    g.addColorStop(0.5, 'rgba(55, 45, 36, 0.85)');
    g.addColorStop(1, 'rgba(90, 76, 62, 0.2)');
    path(ctx, wedge);
    ctx.fillStyle = g;
    ctx.fill();
    // the lip: a bright edge along one side
    ctx.beginPath();
    ctx.moveTo(wedge[0][0], wedge[0][1]);
    ctx.lineTo(wedge[1][0], wedge[1][1]);
    ctx.lineTo(wedge[2][0], wedge[2][1]);
    ctx.lineWidth = size / 260;
    ctx.strokeStyle = 'rgba(255, 253, 248, 0.6)';
    ctx.stroke();
  }

  // Round: light top left, shadow bottom right
  const light = ctx.createRadialGradient(c - R * 0.35, c - R * 0.4, R * 0.1, c, c, R * 1.1);
  light.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
  light.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
  light.addColorStop(1, 'rgba(50, 38, 28, 0.4)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();

  // A soft edge line, so it doesn't melt into a light background
  path(ctx, edge);
  ctx.lineWidth = size / 220;
  ctx.strokeStyle = 'rgba(120, 105, 88, 0.6)';
  ctx.stroke();
  return canvas;
}
