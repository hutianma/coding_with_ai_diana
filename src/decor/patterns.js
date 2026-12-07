// Repeating patterns (polka dots, gingham, stripes, little hearts, little stars), drawn as CSS
// backgrounds in any color. Used behind the shelf (background.js), later on binder covers too.

export const PATTERNS = [
  { value: 'plain', label: 'Plain' },
  { value: 'dots', label: 'Polka dots' },
  { value: 'gingham', label: 'Gingham' },
  { value: 'stripes', label: 'Stripes' },
  { value: 'hearts', label: 'Hearts' },
  { value: 'stars', label: 'Stars' },
];

// A small picture repeated as a tile
function tile(size, shapes) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${shapes}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const heart = (x, y, color) => `<path fill="${color}" transform="translate(${x} ${y})" d="M0 4 C-5 0 -6 -3 -4 -5 C-2 -7 0 -5 0 -3 C0 -5 2 -7 4 -5 C6 -3 5 0 0 4Z"/>`;
const sparkle = (x, y, r, color) => `<path fill="${color}" d="M${x} ${y - r} Q${x + r * 0.2} ${y - r * 0.2} ${x + r} ${y} Q${x + r * 0.2} ${y + r * 0.2} ${x} ${y + r} Q${x - r * 0.2} ${y + r * 0.2} ${x - r} ${y} Q${x - r * 0.2} ${y - r * 0.2} ${x} ${y - r}Z"/>`;

// The layers of the pattern `name` in `color`: [{ image, size, position }]. Sizes are in
// px times scale, or in another unit (e.g. 'cqi': a share of the cover's width).
function layers(name, color, scale, unit = 'px') {
  const px = (n) => `${+(n * scale).toFixed(3)}${unit}`;
  switch (name) {
    case 'dots': {
      const dot = `radial-gradient(circle, ${color} ${px(2.2)}, transparent ${px(2.8)})`;
      return [
        { image: dot, size: `${px(28)} ${px(28)}`, position: '0 0' },
        { image: dot, size: `${px(28)} ${px(28)}`, position: `${px(14)} ${px(14)}` },
      ];
    }
    case 'gingham': // where the two sets of bands cross, the color doubles
      return [
        { image: `linear-gradient(90deg, ${color} 50%, transparent 0)`, size: `${px(24)} ${px(24)}`, position: '0 0' },
        { image: `linear-gradient(${color} 50%, transparent 0)`, size: `${px(24)} ${px(24)}`, position: '0 0' },
      ];
    case 'stripes':
      return [{ image: `linear-gradient(90deg, ${color} 40%, transparent 0)`, size: `${px(24)} ${px(24)}`, position: '0 0' }];
    case 'hearts':
      return [{ image: tile(36, heart(9, 9, color) + heart(27, 27, color)), size: `${px(36)} ${px(36)}`, position: '0 0' }];
    case 'stars':
      return [{ image: tile(36, sparkle(9, 9, 6, color) + sparkle(27, 27, 4.5, color)), size: `${px(36)} ${px(36)}`, position: '0 0' }];
    default:
      return [];
  }
}

// The pattern `name` in `color`, as CSS: { image, size, position }, always two layers each
// (so a stylesheet can stack them over other backgrounds). scale: bigger or smaller than usual.
export function patternLayers(name, color, scale = 1) {
  const list = layers(name, color, scale);
  while (list.length < 2) list.push({ image: 'none', size: 'auto', position: '0 0' });
  const join = (key) => list.map((l) => l[key]).join(', ');
  return { image: join('image'), size: join('size'), position: join('position') };
}

// A whole CSS background: the pattern over `under` (e.g. a color or a gradient)
export function patternBackground(name, color, { scale = 1, unit = 'px', under = 'transparent' } = {}) {
  return [...layers(name, color, scale, unit).map((l) => `${l.image} ${l.position} / ${l.size}`), under].join(', ');
}
