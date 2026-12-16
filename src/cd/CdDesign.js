// A CD player's look. On the shelf it's the album: a clear CD case with the album art inside
// and the disc peeking out of the top. Saved as binder.cover:
// { kind: 'cd', color, art, disc, stickers }
//   color: the player's color (any #rrggbb)
//   art: the album art, a picture (Blob: a copy of a card's front, or your own photo), or null
//   disc: what's printed on the disc: 'art' (the album art), 'silver', 'rainbow' or 'pastel'
// Each card and piece of merch in it is a track; its letters are the album's booklet.
// All drawn in CSS (cd.css), our own design.
import { createSticker } from '../decor/stickers.js';
import { imageUrl } from '../cards/imageUrls.js';
import { plural } from '../binder/layout.js';
import { floorOf, lettersOf } from '../storage/collection.js';
import { anyColor, isLight } from '../decor/colorWheel.js';

export const CD_COLORS = [
  { value: '#b9c4e8', name: 'Periwinkle' },
  { value: '#f4b6cc', name: 'Pink' },
  { value: '#eef0f2', name: 'Silver white' },
  { value: '#a8dcc8', name: 'Mint' },
  { value: '#ffd977', name: 'Yellow' },
  { value: '#3a3740', name: 'Black' },
];

export const DISC_PRINTS = [
  { value: 'art', name: 'Album art' },
  { value: 'silver', name: 'Silver' },
  { value: 'rainbow', name: 'Rainbow' },
  { value: 'pastel', name: 'Pastel' },
];

export function defaultCdCover() {
  return { kind: 'cd', color: CD_COLORS[0].value, art: null, disc: 'silver', stickers: [] };
}

// The player's outside, filling in anything missing (no art: the disc can't show it)
export function cdOf(binder) {
  const cover = { ...defaultCdCover(), ...(binder.cover ?? {}), kind: 'cd' };
  cover.color = anyColor(cover.color, CD_COLORS[0].value);
  if (!(cover.art instanceof Blob)) cover.art = null;
  if (!DISC_PRINTS.some((d) => d.value === cover.disc) || (cover.disc === 'art' && !cover.art)) cover.disc = 'silver';
  if (!Array.isArray(cover.stickers)) cover.stickers = [];
  return cover;
}

// The tracks, in order: each card and piece of merch on its bottom, { id, item }
export function tracksOf(binder) {
  return floorOf(binder).items.filter((item) => item.kind === 'card' || item.kind === 'merch')
    .map((item, i) => ({ id: item.id ?? `${item.kind}:${item.cardId ?? item.merchId}:${i}`, item }));
}

export const tracksLabel = (binder) => plural(tracksOf(binder).length, 'track');

export function bookletPages(binder) {
  return lettersOf(binder);
}

// The disc: printed (album art, silver, rainbow or pastel), a clear ring round a hole
export function createDisc(cd) {
  const disc = document.createElement('span');
  disc.className = `cd-disc cd-disc--${cd.disc}`;
  disc.setAttribute('aria-hidden', 'true');
  disc.style.setProperty('--cd-color', cd.color);
  if (cd.disc === 'art' && cd.art) disc.style.setProperty('--art', `url("${imageUrl(cd.art)}")`);
  disc.innerHTML = '<span class="cd-disc__shine"></span><span class="cd-disc__hub"></span>';
  return disc;
}

// The album art in the case: the picture, or (none chosen) the name on the player's color
export function createArt(cd, name) {
  const art = document.createElement('span');
  art.className = 'cd-art';
  if (cd.art) {
    art.classList.add('cd-art--picture');
    art.style.backgroundImage = `url("${imageUrl(cd.art)}")`;
  } else {
    art.classList.toggle('cd-art--light', isLight(cd.color, 150));
    const title = document.createElement('span');
    title.className = 'cd-art__title';
    title.textContent = name; // plain text, never HTML
    art.append(title);
  }
  return art;
}

// Fill an element (already sized, 1 : 1.45) with the album standing up: the disc peeking out
// of the top of its case. count: show how many tracks (anything truthy), or null.
// stickers: false to leave them off (the editor draws them itself, so they can be moved).
export function decorateCd(el, binder, { count = null, stickers = true } = {}) {
  const cd = cdOf(binder);
  el.classList.add('cd-face');
  el.style.setProperty('--cd-color', cd.color);

  const disc = createDisc(cd);
  disc.classList.add('cd-face__disc');

  const box = document.createElement('span');
  box.className = 'cd-face__case';
  const art = createArt(cd, binder.name);
  const hinge = document.createElement('span');
  hinge.className = 'cd-face__hinge';
  const gloss = document.createElement('span');
  gloss.className = 'cd-face__gloss';
  box.append(art, hinge, gloss);
  for (const part of [hinge, gloss]) part.setAttribute('aria-hidden', 'true');

  // The name (and number of tracks) on a sticker on the case, like a shop's. (Without a
  // picture the art shows the name already: just the number, if it's wanted.)
  const label = document.createElement('span');
  label.className = 'cd-face__label';
  if (cd.art) {
    const name = document.createElement('span');
    name.className = 'cd-face__name';
    name.textContent = binder.name; // plain text, never HTML
    label.append(name);
  }
  if (count) {
    const small = document.createElement('span');
    small.className = 'cd-face__count';
    small.textContent = tracksLabel(binder);
    label.append(small);
  }
  if (label.childElementCount) box.append(label);

  const parts = [disc, box];
  if (stickers) {
    const layer = document.createElement('span');
    layer.className = 'cd-face__stickers';
    layer.append(...cd.stickers.map(createSticker));
    parts.push(layer);
  }
  el.prepend(...parts);
  return el;
}
