// A binder's cover: material, color and pattern, the title (its font, or a whole magazine
// cover), a window showing one of
// your cards (on a magazine cover: the cover photo), a border, and stickers. Saved as binder.cover (settings, not a picture), so it can always
// be edited again.
import { imageUrl } from '../cards/imageUrls.js';
import { createSticker } from '../decor/stickers.js';
import { prepareKraft } from '../decor/paperTextures.js';
import { PATTERNS, PAPER_PATTERNS, patternBackground } from '../decor/patterns.js';
import { anyColor, mixColor } from '../decor/colorWheel.js';

export const MATERIALS = [
  { value: 'pastel', name: 'Pastel' },
  { value: 'pu', name: 'Matte leather' },
  { value: 'glitter', name: 'Glitter' },
  { value: 'kraft', name: 'Kraft paper' },
  { value: 'linen', name: 'Linen' },
  { value: 'clear', name: 'Clear plastic' },
];

// Materials that were renamed or taken away (covers saved before get the nearest one)
const RENAMED = { leather: 'pu', frosted: 'clear', furry: 'linen', pearl: 'pastel' };

export const COVER_COLORS = [
  { value: '#f2b8cc', name: 'Pink' },
  { value: '#c9b6ff', name: 'Lilac' },
  { value: '#a9d4ff', name: 'Sky' },
  { value: '#b9e8c8', name: 'Mint' },
  { value: '#ffe08a', name: 'Butter' },
  { value: '#f7f3ee', name: 'Cream' },
  { value: '#2b2230', name: 'Black' },
  // Soft Korean colors (like the Daily theme)
  { value: '#e3c3ca', name: 'Gray pink' },
  { value: '#c5d6a8', name: 'Matcha' },
  { value: '#d9d2ea', name: 'Lavender' },
  { value: '#e6d3bf', name: 'Milk tea' },
  { value: '#cfd2d8', name: 'Silver' },
  { value: '#7d4e6d', name: 'Plum' },
  { value: '#4a4650', name: 'Charcoal' },
  // Scrapbook colors
  { value: '#c8a27c', name: 'Kraft' },
  { value: '#6b7fa8', name: 'Denim' },
];

// Fonts: for letters, ones already on phones and computers; for Chinese (phones have only one
// Chinese font), a matching free font of ours, downloaded a piece at a time (styles/fonts.css)
export const FONTS = [
  { value: 'rounded', name: 'Rounded', css: "ui-rounded, 'SF Pro Rounded', 'Arial Rounded MT Bold', 'Nunito', system-ui, sans-serif" },
  { value: 'cute', name: 'Cute', css: "'Chalkboard SE', 'Comic Sans MS', 'Marker Felt', 'PF KuaiLe', ui-rounded, sans-serif" },
  { value: 'handwritten', name: 'Handwritten', css: "'Noteworthy', 'Bradley Hand', 'Segoe Print', 'Segoe Script', 'PF MaShanZheng', cursive" },
  { value: 'elegant', name: 'Elegant', css: "'Snell Roundhand', 'Brush Script MT', 'Segoe Script', 'PF XiaoWei', cursive" },
  { value: 'classic', name: 'Classic', css: "Georgia, 'Times New Roman', 'PF XiaoWei', serif" },
];

export const WINDOW_SHAPES = [
  { value: 'rounded', name: 'Rounded' },
  { value: 'heart', name: 'Heart' },
  { value: 'circle', name: 'Circle' },
  { value: 'arch', name: 'Arch' },
];

// Patterns over the cover (patterns.js), and paper patterns only covers have
export const COVER_PATTERNS = [...PATTERNS, ...PAPER_PATTERNS];
export const patternShows = (cover) => cover.pattern !== 'plain';

// The pattern's color, judged by how the cover looks:
// soft white on a dark cover; white bands for gingham and stripes (like real gingham, the
// color and white) unless the cover is nearly white already; otherwise a deeper shade.
function patternInk(hex, pattern, material) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  if (Number.isNaN(n)) return 'rgba(74, 42, 58, 0.18)';
  const rgb = [16, 8, 0].map((shift) => (n >> shift) & 255);
  const light = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
  const bands = ['gingham', 'stripes', 'checker', 'plaid'].includes(pattern);
  if (light < 120) return 'rgba(255, 255, 255, 0.22)';
  if (bands && light < 220) return 'rgba(255, 255, 255, 0.42)';
  const deeper = rgb.map((c) => Math.round(c * 0.62));
  return `rgba(${deeper.join(', ')}, ${bands ? 0.22 : 0.38})`; // bands double where they cross
}

// A border around the cover, like on a decorated notebook
export const COVER_BORDERS = [
  { value: 'none', name: 'None' },
  { value: 'washi', name: 'Washi tape' },
  { value: 'stitch', name: 'Stitched' },
  { value: 'lace', name: 'Lace' },
];

// Parts of the binder itself (not printed on it): a strap with a button, metal corners,
// shoelaces, earphones wound round it, a belt, a zipper. Any of them, each in one of its
// colors or any color you pick. Saved as cover.parts: { strap: '#7a4a2e', corners: 'gold', … }
// (no key: not on). Metal parts are a metal's name or any #rrggbb (that color, made shiny).
const LEATHERS = [{ value: '#7a4a2e', name: 'Brown' }, { value: '#2b2326', name: 'Black' }, { value: '#e9dcc8', name: 'Cream' }, { value: '#e8a6bd', name: 'Pink' }];
const METALS = [{ value: 'gold', name: 'Gold' }, { value: 'silver', name: 'Silver' }, { value: 'rose', name: 'Rose gold' }];
export const COVER_PARTS = [
  { value: 'strap', name: 'Button strap', colors: LEATHERS },
  { value: 'corners', name: 'Metal corners', colors: METALS },
  { value: 'laces', name: 'Shoelaces', colors: [{ value: '#ffffff', name: 'White' }, { value: '#2b2326', name: 'Black' }, { value: '#f29bbb', name: 'Pink' }, { value: '#8fd8bf', name: 'Mint' }, { value: '#b9a3f0', name: 'Lilac' }, { value: '#ffd75e', name: 'Yellow' }] },
  { value: 'earphones', name: 'Earphones', colors: [{ value: '#f7f7f5', name: 'White' }, { value: '#2b2326', name: 'Black' }, { value: '#f6b8cd', name: 'Pink' }, { value: '#c9b6ff', name: 'Lilac' }] },
  { value: 'belt', name: 'Belt', colors: LEATHERS },
  { value: 'zipper', name: 'Zipper', colors: METALS },
];

// The parts that are on, each with a color it can have: one of its own, or any #rrggbb
// (the part's first color, if it's neither)
export function partsOf(cover) {
  const parts = {};
  for (const part of COVER_PARTS) {
    const color = cover.parts?.[part.value];
    if (color == null) continue;
    parts[part.value] = part.colors.some((c) => c.value === color) ? color : anyColor(color, part.colors[0].value);
  }
  return parts;
}

// A background under the pattern: your own photo ({ kind: 'photo', image: Blob }), or one of
// these ({ kind: 'scene', value }). On clear plastic it's the sheet slid in behind.
export const COVER_SCENES = [
  { value: 'clouds', name: 'Clouds' },
  { value: 'stars', name: 'Starry night' },
  { value: 'sunset', name: 'Sunset' },
  { value: 'rainbow', name: 'Rainbow' },
  { value: 'newspaper', name: 'Newspaper' },
  { value: 'confetti', name: 'Confetti' },
];

export function backgroundOf(cover) {
  const bg = cover.background;
  if (bg?.kind === 'photo' && bg.image instanceof Blob) return { kind: 'photo', image: bg.image };
  if (bg?.kind === 'scene' && COVER_SCENES.some((s) => s.value === bg.value)) return { kind: 'scene', value: bg.value };
  return null;
}

// The title: plain words (in a soft box), or the whole cover becomes a magazine (the window
// card as its photo, the name as its masthead, small lines of text around it). (Covers made
// with the title on tape, a sticker, torn paper… show it plain now.)
export const MAGAZINE_STYLES = [
  { value: 'magFashion', name: 'Fashion' },
  { value: 'magBold', name: 'Bold' },
  { value: 'magY2k', name: 'Y2K' },
  { value: 'magZine', name: 'Cut-out' },
  { value: 'magMinimal', name: 'Minimal' },
  { value: 'magNews', name: 'Newspaper' },
  { value: 'magScript', name: 'Script' },
  { value: 'magOutline', name: 'Outline' },
];

export const isMagazine = (cover) => MAGAZINE_STYLES.some((m) => m.value === cover.titleStyle);
export const LINE_MAX = 40; // a magazine's small lines

// The characters you see (an emoji or an accented letter is one, even if made of several)
function graphemes(text) {
  if (globalThis.Intl?.Segmenter) return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)].map((g) => g.segment);
  return [...text];
}

// A name drawn a piece at a time: read out whole (the pieces are only for the eyes)
function spellOut(el, name, className, spaceClass) {
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', name);
  el.append(...graphemes(name).map((char) => {
    const piece = document.createElement('span');
    piece.className = char.trim() ? className : `${className} ${spaceClass}`;
    piece.textContent = char; // plain text, never HTML
    piece.setAttribute('aria-hidden', 'true');
    return piece;
  }));
}

// A magazine's small lines: what you wrote, or made up from when the binder was made
const SEASONS = ['Winter', 'Winter', 'Spring', 'Spring', 'Spring', 'Summer', 'Summer', 'Summer', 'Autumn', 'Autumn', 'Autumn', 'Winter'];
export function magazineLines(binder, cover = coverOf(binder)) {
  const made = new Date(binder.createdAt || Date.now()); // (the very first binder's is 0: unknown)
  return {
    issue: cover.issue || `Vol. 01 · ${SEASONS[made.getMonth()]} ${made.getFullYear()}`,
    headline: cover.headline || 'The photocard issue',
  };
}

// The title's position (its centre, as fractions of the cover) and size (1 = normal)
export const DEFAULT_TITLE = { x: 0.5, y: 0.17, size: 1 };
export const TITLE_SIZE = { min: 0.6, max: 1.8 };

export function defaultCover(color = COVER_COLORS[0].value) {
  return {
    material: 'pastel', color, pattern: 'plain', border: 'none', font: 'rounded', titleStyle: 'simple', issue: '', headline: '',
    title: { ...DEFAULT_TITLE }, window: null, stickers: [], parts: {}, background: null,
  };
}

// The binder's cover settings, filling in anything missing (older binders had only a color)
export function coverOf(binder) {
  const cover = { ...defaultCover(binder.coverColor), ...(binder.cover ?? {}) };
  cover.material = RENAMED[cover.material] ?? cover.material;
  if (!MATERIALS.some((m) => m.value === cover.material)) cover.material = 'pastel';
  if (!COVER_PATTERNS.some((p) => p.value === cover.pattern)) cover.pattern = 'plain';
  // Gold corners used to be a border: now they're a part
  if (cover.border === 'corners') cover.parts = { corners: 'gold', ...(cover.parts ?? {}) };
  if (!COVER_BORDERS.some((b) => b.value === cover.border)) cover.border = 'none';
  cover.parts = partsOf(cover);
  cover.background = backgroundOf(cover);
  if (!isMagazine(cover)) cover.titleStyle = 'simple';
  // Covers saved before the title could move: above the window if there is one
  const startY = binder.cover?.window && !binder.cover?.title ? 0.1 : DEFAULT_TITLE.y;
  cover.title = { ...DEFAULT_TITLE, y: startY, ...(cover.title ?? {}) };
  if ('magShift' in cover) cover.magShift = magShiftOf(cover);
  return cover;
}

export function fontCss(font) {
  return (FONTS.find((f) => f.value === font) ?? FONTS[0]).css;
}

// Fill a cover element (already sized) with the design.
// cards: { id: card }, to show the window card. count: a line under the title, or null.
export function decorateCover(el, binder, cards = {}, { count = null } = {}) {
  const cover = coverOf(binder);
  el.classList.add('cover-design', `cover-design--${cover.material}`);
  el.style.setProperty('--cover-color', cover.color);
  if (cover.material === 'kraft') prepareKraft();
  el.classList.toggle('cover-design--dark', isDark(cover.color));

  const windowCard = cover.window ? cards[cover.window.cardId] : null;
  const magazine = isMagazine(cover);
  el.classList.toggle('cover-design--magazine', magazine);
  el.classList.toggle('cover-design--has-photo', magazine && !!windowCard?.front);

  const label = document.createElement('span');
  label.className = 'cover-design__label';
  if (magazine) magazineTitle(label, binder, cover, count);
  else journalTitle(label, binder.name, cover, count);
  placeTitle(label, cover.title);

  const parts = [];
  if (cover.background) parts.push(coverBackground(cover.background));
  else if (cover.material === 'clear') parts.push(clearSheet()); // (the plain sheet inside clear plastic)
  // The pattern (sized by the cover's width, so it looks the same on a small or big cover)
  if (patternShows(cover)) {
    const pattern = document.createElement('span');
    pattern.className = 'cover-design__pattern';
    pattern.style.background = patternBackground(cover.pattern, patternInk(cover.color, cover.pattern, cover.material), { scale: 0.22, unit: 'cqi' });
    parts.push(pattern);
  }
  if (cover.border !== 'none') parts.push(coverBorder(cover.border));
  el.classList.toggle('cover-design--stitched', cover.border === 'stitch'); // Matte leather: one seam, not two
  parts.push(label);
  if (windowCard?.front) {
    const win = document.createElement('span');
    // On a magazine: the cover photo, filling the cover
    win.className = `cover-design__window cover-design__window--${magazine ? 'photo' : cover.window.shape ?? 'rounded'}`;
    const img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    img.src = imageUrl(windowCard.front);
    win.append(img);
    parts.push(win);
  }

  const stickers = document.createElement('span');
  stickers.className = 'cover-design__stickers';
  stickers.append(...cover.stickers.map(createSticker));
  parts.push(stickers);
  if (Object.keys(cover.parts).length) parts.push(coverParts(cover.parts));

  el.prepend(...parts);
  return el;
}

// The background: your photo (filling the cover) or a scene drawn in CSS
function coverBackground(bg) {
  const el = document.createElement('span');
  el.className = `cover-design__background cover-design__background--${bg.kind === 'photo' ? 'photo' : bg.value}`;
  el.setAttribute('aria-hidden', 'true');
  if (bg.kind === 'photo') {
    const img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    img.src = imageUrl(bg.image);
    el.append(img);
  }
  return el;
}

// Clear plastic with no background: the sheet slid in behind it, in the cover's color
function clearSheet() {
  const el = document.createElement('span');
  el.className = 'cover-design__background cover-design__background--sheet';
  el.setAttribute('aria-hidden', 'true');
  return el;
}

// The binder's parts, on top of everything (drawn in CSS: decor.css). Each is a few pieces.
const PART_PIECES = {
  strap: ['band', 'button'],
  corners: ['tl', 'tr', 'br', 'bl'],
  laces: ['eyelets', 'bow'],
  earphones: ['wire', 'wire2', 'cord', 'bud', 'bud2'],
  belt: ['band', 'buckle', 'tip'],
  zipper: ['top', 'side', 'bottom', 'pull'],
};
const METAL_PARTS = new Set(['corners', 'zipper']);
function coverParts(parts) {
  const layer = document.createElement('span');
  layer.className = 'cover-design__parts';
  layer.setAttribute('aria-hidden', 'true');
  for (const [part, color] of Object.entries(parts)) {
    const el = document.createElement('span');
    el.className = `cover-part cover-part--${part}`;
    if (!color.startsWith('#')) el.classList.add(`cover-part--${color}`); // a metal: gold, silver, rose
    else if (METAL_PARTS.has(part)) {
      // Metal in any color: a light shine, the color, a dark edge
      el.style.setProperty('--m1', mixColor(color, '#ffffff', 0.7));
      el.style.setProperty('--m2', color);
      el.style.setProperty('--m3', mixColor(color, '#000000', 0.4));
    } else el.style.setProperty('--part', color);
    el.append(...PART_PIECES[part].map((piece) => {
      const bit = document.createElement('span');
      bit.className = `cover-part__${piece}`;
      return bit;
    }));
    layer.append(el);
  }
  return layer;
}

// The border: washi tape along each side, stitching, or a lace edge (drawn in CSS)
function coverBorder(border) {
  const el = document.createElement('span');
  el.className = `cover-design__border cover-design__border--${border}`;
  el.setAttribute('aria-hidden', 'true');
  const pieces = border === 'washi' ? ['top', 'right', 'bottom', 'left'] : [];
  el.append(...pieces.map((side) => {
    const piece = document.createElement('span');
    piece.className = `cover-design__border-piece cover-design__border-piece--${side}`;
    return piece;
  }));
  return el;
}

// The plain title: the name (and the card count)
function journalTitle(label, name, cover, count) {
  label.classList.add('cover-design__label--simple');
  const title = document.createElement('span');
  title.className = 'cover-design__title';
  title.style.fontFamily = fontCss(cover.font);
  title.textContent = name; // plain text, never HTML
  label.append(title);
  if (count) {
    const small = document.createElement('span');
    small.className = 'cover-design__count';
    small.textContent = count;
    label.append(small);
  }
}

// A magazine cover: the name as the masthead, the small lines (with the card count, if
// given), and each style's extras
function magazineTitle(label, binder, cover, count) {
  const style = cover.titleStyle;
  label.classList.add('cover-design__label--magazine', `cover-design__mag--${style}`);
  label.style.setProperty('--chars', Math.max(3, graphemes(binder.name).length)); // a long name gets smaller
  const { issue, headline } = magazineLines(binder, cover);
  const part = (className, text = '') => {
    const span = document.createElement('span');
    span.className = className;
    span.textContent = text; // plain text, never HTML
    return span;
  };
  const mast = part('cover-design__title cover-design__mast');
  if (style === 'magZine') {
    spellOut(mast, binder.name, 'cover-design__cutout', 'cover-design__cutout--space'); // every letter cut from a different page
  } else {
    mast.textContent = binder.name;
  }
  const issueEl = part('cover-design__issue', count ? `${issue} · ${count}` : issue);
  // Where the small line sits just under the name, it moves with the name
  if (ISSUE_FOLLOWS.has(style)) issueEl.classList.add('cover-design__issue--follows');
  label.append(mast, issueEl, part('cover-design__headline', headline));
  if (style === 'magY2k') label.append(part('cover-design__burst', 'NEW!'));
  if (style === 'magMinimal') label.append(part('cover-design__big-number', '01'));
  if (['magFashion', 'magBold', 'magOutline'].includes(style)) label.append(part('cover-design__barcode'));
  placeMagazine(label, cover);
}

// Magazine styles whose small line sits just under the name (it moves with the name)
const ISSUE_FOLLOWS = new Set(['magFashion', 'magBold', 'magY2k', 'magNews', 'magScript', 'magOutline']);

// How far a magazine's name has been moved from where its style puts it, in cover widths
// (so it looks the same on a small or big cover): numbers only, within about one cover
export function magShiftOf(cover) {
  const clamp = (n, limit) => (typeof n === 'number' && Number.isFinite(n) ? Math.min(limit, Math.max(-limit, n)) : 0);
  return { x: clamp(cover.magShift?.x, 1), y: clamp(cover.magShift?.y, 1.5) };
}

// Put a magazine's name (and the small line, if it follows) where it was moved
export function placeMagazine(label, cover) {
  const { x, y } = magShiftOf(cover);
  label.style.setProperty('--mag-dx', `${x}`);
  label.style.setProperty('--mag-dy', `${y}`);
}

// Put the title where it was dragged, at its size
export function placeTitle(label, title) {
  label.style.left = `${title.x * 100}%`;
  label.style.top = `${title.y * 100}%`;
  label.style.setProperty('--title-size', title.size);
}

// Is this color dark (so things on it should be light)?
export function isDark(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  if (Number.isNaN(n)) return false;
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 120;
}
