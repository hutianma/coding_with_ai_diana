// Turns the noise textures in decor.css (--noise-grain and friends) into plain pictures.
// They are SVG filters, and an SVG filter is worked out again every time the thing it's
// on grows or shrinks: a box or a binder coming off the shelf stuttered on a phone.
// A plain picture is just stretched. Done once when the app starts, all swapped in
// together; if anything goes wrong, the SVG ones stay (they look the same, just slower).
// The big, soft ones get their edges blended too, so the tiles meet without a seam (the SVG
// ones show a faint grid). Fine specks are left as they are: blending would dim them.

export const NOISES = ['grain', 'sparkle', 'sparkle-tint', 'frost', 'blotch', 'fleck', 'thread', 'pebble', 'thread-v', 'fiber'];
const SEAMLESS = new Set(['blotch', 'pebble', 'fiber']);

// Drawn bigger than their size, so they stay crisp on a phone's screen (2 or 3 times)
const sharper = () => Math.min(3, Math.max(2, Math.ceil(globalThis.devicePixelRatio || 1)));

export async function useNoiseBitmaps(root = document.documentElement) {
  if (typeof HTMLCanvasElement === 'undefined') return [];
  const style = getComputedStyle(root);
  const scale = sharper();
  const made = await Promise.all(NOISES.map(async (name) => {
    const prop = `--noise-${name}`;
    try {
      // url("data:image/svg+xml,…") (the SVG has ' inside, so the quotes must match)
      const svg = style.getPropertyValue(prop).match(/^\s*url\(\s*(["']?)(data:image\/svg\+xml,.+?)\1\s*\)\s*$/)?.[2];
      if (!svg) return null;
      const img = new Image();
      img.src = svg;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth * scale;
      canvas.height = img.naturalHeight * scale;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      if (SEAMLESS.has(name)) seamless(ctx, canvas.width, canvas.height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      return blob ? [prop, URL.createObjectURL(blob)] : null;
    } catch {
      return null; // (keep the SVG one)
    }
  }));
  const done = made.filter(Boolean);
  for (const [prop, url] of done) root.style.setProperty(prop, `url("${url}")`);
  if (done.length < NOISES.length) console.warn(`Noise textures: ${NOISES.length - done.length} kept as SVG (slower)`);
  return done.map(([prop]) => prop.slice('--noise-'.length));
}

// Make a tile meet itself without a seam: near its left and right edges (the outer quarter
// each side), mix it with a copy moved half a tile across, whose edges are the tile's smooth
// middle; then the same up and down. The middle half is left as it was.
export function seamless(ctx, w, h) {
  const image = ctx.getImageData(0, 0, w, h);
  const across = blendHalf(image.data, w, h, true);
  image.data.set(blendHalf(across, w, h, false));
  ctx.putImageData(image, 0, 0);
}

function blendHalf(src, w, h, across) {
  const out = new Uint8ClampedArray(src.length);
  const hw = w >> 1;
  const hh = h >> 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // 0 in the middle half, rising smoothly to 1 at the edges
      const t = Math.max(0, (across ? Math.abs(x - hw) / hw : Math.abs(y - hh) / hh) * 2 - 1);
      const k = t * t * (3 - 2 * t);
      const i = (y * w + x) * 4;
      const j = across ? (y * w + ((x + hw) % w)) * 4 : ((((y + hh) % h) * w) + x) * 4;
      for (let c = 0; c < 4; c++) out[i + c] = src[i + c] + (src[j + c] - src[i + c]) * k;
    }
  }
  return out;
}
