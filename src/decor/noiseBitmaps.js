// Turns the noise textures in decor.css (--noise-grain and friends) into plain pictures.
// They are SVG filters, and an SVG filter is worked out again every time the thing it's
// on grows or shrinks: a box or a binder coming off the shelf stuttered on a phone.
// A plain picture is just stretched. Done once when the app starts; if anything goes
// wrong, the SVG ones stay (they look the same, just slower).

export const NOISES = ['grain', 'sparkle', 'sparkle-tint', 'frost', 'blotch', 'fleck', 'thread'];

const SHARPER = 2; // drawn at twice their size, so they stay crisp on a phone's screen

export async function useNoiseBitmaps(root = document.documentElement) {
  if (typeof HTMLCanvasElement === 'undefined') return [];
  const style = getComputedStyle(root);
  const done = await Promise.all(NOISES.map(async (name) => {
    const prop = `--noise-${name}`;
    try {
      const svg = style.getPropertyValue(prop).trim().match(/^url\("(data:image\/svg\+xml,[^"]+)"\)$/)?.[1]; // (in double quotes: they have ' inside)
      if (!svg) return null;
      const img = new Image();
      img.src = svg;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth * SHARPER;
      canvas.height = img.naturalHeight * SHARPER;
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) return null;
      root.style.setProperty(prop, `url("${URL.createObjectURL(blob)}")`);
      return name;
    } catch {
      return null; // (keep the SVG one)
    }
  }));
  return done.filter(Boolean);
}
