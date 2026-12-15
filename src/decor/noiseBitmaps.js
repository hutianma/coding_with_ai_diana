// Turns the noise textures in decor.css (--noise-grain and friends) into plain pictures.
// They are SVG filters, and an SVG filter is worked out again every time the thing it's
// on grows or shrinks: a box or a binder coming off the shelf stuttered on a phone.
// A plain picture is just stretched. Done once when the app starts, all swapped in
// together; if anything goes wrong, the SVG ones stay (they look the same, just slower).

export const NOISES = ['grain', 'sparkle', 'sparkle-tint', 'frost', 'blotch', 'fleck', 'thread'];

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
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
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
