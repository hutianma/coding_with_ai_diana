// Ready-made cover designs to start from (in the cover editor and for a new binder). A
// template sets the cover's look: material, color, pattern, title style, font, where the
// title sits, and its stickers (all drawn for this app). Your binder's name, window card and pockets stay.
import { makeId } from '../storage/ids.js';

// Stickers: [name, x, y, scale, rotation] (x, y: the sticker's centre on the cover, 0–1)
export const COVER_TEMPLATES = [
  {
    value: 'milkDots', name: 'Milk Dots',
    cover: { titleStyle: 'washi', material: 'pastel', color: '#f7f3ee', pattern: 'dots', font: 'rounded', title: { x: 0.5, y: 0.17, size: 1 } },
    stickers: [['bunny', 0.74, 0.76, 1.3, -6], ['silverStar', 0.24, 0.6, 0.6, 12], ['silverStar', 0.3, 0.86, 0.4, -10]],
  },
  {
    value: 'mintGingham', name: 'Mint Gingham',
    cover: { titleStyle: 'nameSticker', material: 'pastel', color: '#b9e8c8', pattern: 'gingham', font: 'cute', title: { x: 0.5, y: 0.24, size: 1 } },
    stickers: [['ribbonBow', 0.5, 0.08, 0.9, 0], ['penHeart', 0.74, 0.8, 0.9, 10], ['penCloud', 0.28, 0.66, 0.8, -6]],
  },
  {
    value: 'plumNight', name: 'Plum Night',
    cover: { titleStyle: 'ribbon', material: 'pu', color: '#7d4e6d', pattern: 'stars', font: 'elegant', title: { x: 0.5, y: 0.2, size: 1.1 } },
    stickers: [['silverStar', 0.74, 0.74, 1.1, 10], ['starTrio', 0.27, 0.84, 0.9, -6]],
  },
  {
    value: 'matchaLatte', name: 'Matcha Latte',
    cover: { titleStyle: 'tornPaper', material: 'pastel', color: '#c5d6a8', pattern: 'stripes', font: 'handwritten', title: { x: 0.5, y: 0.17, size: 1 } },
    stickers: [['penHeart', 0.72, 0.78, 1.1, 8], ['plumCherry', 0.28, 0.64, 0.8, -8]],
  },
  {
    value: 'earphones', name: 'Earphones',
    cover: { titleStyle: 'labelMaker', material: 'frosted', color: '#cfd2d8', pattern: 'stars', font: 'rounded', title: { x: 0.5, y: 0.15, size: 0.9 } },
    stickers: [['earphones', 0.66, 0.68, 1.6, 8], ['silverStar', 0.22, 0.84, 0.6, -10]],
  },
  {
    value: 'pearlRibbon', name: 'Pearl Ribbon',
    cover: { titleStyle: 'letters', material: 'pearl', color: '#f2b8cc', pattern: 'hearts', font: 'classic', title: { x: 0.5, y: 0.2, size: 1 } },
    stickers: [['ribbonBow', 0.5, 0.62, 1.5, -4], ['bunnyPeek', 0.78, 0.9, 0.9, 0]],
  },
  {
    value: 'fashionIssue', name: 'Fashion Issue',
    cover: { titleStyle: 'magFashion', material: 'pastel', color: '#f7f3ee', pattern: 'plain', font: 'classic', title: { x: 0.5, y: 0.17, size: 1 } },
    stickers: [['silverStar', 0.84, 0.36, 0.45, 12]],
  },
  {
    value: 'y2kTeen', name: 'Y2K Teen',
    cover: { titleStyle: 'magY2k', material: 'glitter', color: '#d9d2ea', pattern: 'stars', font: 'rounded', title: { x: 0.5, y: 0.17, size: 1 } },
    stickers: [['penHeart', 0.2, 0.42, 0.55, -12], ['starTrio', 0.82, 0.62, 0.6, 8]],
  },
  {
    value: 'crayonTree', name: 'Crayon Tree', christmas: true,
    cover: { titleStyle: 'kraftTag', material: 'pastel', color: '#2f5a46', pattern: 'dots', font: 'cute', title: { x: 0.5, y: 0.15, size: 1 } },
    stickers: [['tree', 0.5, 0.62, 2, 0], ['snowflake', 0.18, 0.86, 0.6, -12], ['snowflake', 0.84, 0.4, 0.5, 10]],
  },
  {
    value: 'snowyGift', name: 'Snowy Gift', christmas: true,
    cover: { titleStyle: 'puffy', material: 'glitter', color: '#f7f3ee', pattern: 'stars', font: 'cute', title: { x: 0.5, y: 0.17, size: 1 } },
    stickers: [['gift', 0.7, 0.74, 1.4, 6], ['candyCane', 0.26, 0.7, 1, -14], ['santaBunny', 0.3, 0.92, 0.7, 0]],
  },
];

// The template's look as cover settings (new stickers each time), to put over a cover
export function templateCover(value) {
  const template = COVER_TEMPLATES.find((t) => t.value === value);
  if (!template) return null;
  return {
    issue: '', headline: '', // a magazine's small lines: made up
    ...template.cover,
    title: { ...template.cover.title },
    stickers: template.stickers.map(([name, x, y, scale, rotation]) => ({ id: makeId('sticker'), kind: 'builtin', name, x, y, scale, rotation })),
  };
}
