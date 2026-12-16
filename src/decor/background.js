// Your own background behind the shelf (in the Daily theme): a color (one of these, any color
// from the color wheel, or your photo), a
// pattern over it, and whether the earphone cord and the twinkling stars are there.
// Set as CSS variables and data-shelf-* on <html>; themes.css draws it.
// Kept on this device: the choices with the small settings, your photo in the database.
import { remember, recall, get, writeMany } from '../storage/db.js';
import { imageUrl, releaseImage } from '../cards/imageUrls.js';
import { loadImage, unloadImage, shrinkSource } from '../workshop/imageTools.js';
import { pickPhotos } from '../workshop/pickPhotos.js';
import { PATTERNS, patternLayers, patternBackground } from './patterns.js';
import { isHex, isLight, mixColor, colorWheel, showColor, onColorWheel } from './colorWheel.js';

// Each color: its top and bottom (a soft fade) in light and in dark mode, and the color the
// pattern is drawn in. lightText: dark enough that the shelf's words turn light.
const DARK_INK = 'rgba(255, 255, 255, 0.07)';
export const BACKGROUND_COLORS = [
  { value: 'milk', label: 'Milk', light: ['#f6f4f3', '#e2dce6'], dark: ['#1d1b1e', '#2e2630'], ink: 'rgba(196, 122, 140, 0.16)' },
  { value: 'grayPink', label: 'Gray pink', light: ['#f7eaed', '#e5c9d0'], dark: ['#2a2024', '#3d2c33'], ink: 'rgba(176, 100, 122, 0.18)' },
  { value: 'mint', label: 'Mint', light: ['#eef7f3', '#cde8dd'], dark: ['#1a2320', '#24352f'], ink: 'rgba(80, 160, 130, 0.18)' },
  { value: 'matcha', label: 'Matcha', light: ['#f3f6eb', '#d6e1c0'], dark: ['#1d211a', '#2c3424'], ink: 'rgba(110, 140, 70, 0.18)' },
  { value: 'lavender', label: 'Lavender', light: ['#f3f1f8', '#dbd5ea'], dark: ['#1d1c23', '#2b2938'], ink: 'rgba(120, 100, 170, 0.16)' },
  { value: 'sky', label: 'Sky', light: ['#eef4f9', '#d1e1ef'], dark: ['#1a1f25', '#222e3b'], ink: 'rgba(80, 130, 180, 0.16)' },
  { value: 'milkTea', label: 'Milk tea', light: ['#f6f0ea', '#e2d2c2'], dark: ['#221e1b', '#352c25'], ink: 'rgba(150, 110, 70, 0.16)' },
  { value: 'plum', label: 'Plum', light: ['#8d5d7d', '#6b405d'], dark: ['#2a1d26', '#3f2838'], ink: 'rgba(255, 255, 255, 0.12)', lightText: true },
];

export const DEFAULT_BACKGROUND = { color: 'milk', pattern: 'dots', cord: true, stars: true, photo: false };
const PHOTO_ID = 'shelfPhoto';

let saved = { ...DEFAULT_BACKGROUND }; // what's chosen now
let savedPhoto = null; // your photo (a Blob), if there is one
let shownPhoto = null; // the photo on screen now (while trying things in the editor, maybe another)
let photoLoaded = Promise.resolve(); // your saved photo, read from the database at the start

// Halfway between two colors (#rrggbb)
function mix(a, b) {
  const part = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round((part(a, i) + part(b, i)) / 2).toString(16).padStart(2, '0')).join('')}`;
}

// A color from the color wheel (#rrggbb), made into one like those above: a soft fade into
// it (light mode), a very dark version of it (dark mode), the pattern in a darker shade
function wheelColor(hex) {
  const light = isLight(mixColor(hex, '#ffffff', 0.15));
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(mixColor(hex, '#000000', 0.45).slice(i, i + 2), 16));
  return {
    value: hex,
    label: 'Your color',
    light: [mixColor(hex, '#ffffff', 0.3), hex],
    dark: [mixColor(hex, '#000000', 0.85), mixColor(hex, '#000000', 0.72)],
    ink: light ? `rgba(${r}, ${g}, ${b}, 0.18)` : 'rgba(255, 255, 255, 0.12)',
    lightText: !light && !isLight(mixColor(hex, '#ffffff', 0.5)),
  };
}

const colorOf = (value) => BACKGROUND_COLORS.find((c) => c.value === value)
  ?? (isHex(value) ? wheelColor(value.toLowerCase()) : BACKGROUND_COLORS[0]);

// Show these choices (and this photo, or none) behind the shelf
export function showBackground(choice, photo) {
  const root = document.documentElement;
  const color = colorOf(choice.color);
  const set = (name, value) => root.style.setProperty(name, value);
  for (const mode of ['light', 'dark']) {
    const [top, end] = color[mode];
    const m = mode[0];
    set(`--bg-top-${m}`, top);
    set(`--bg-mid-${m}`, mix(top, end));
    set(`--bg-end-${m}`, end);
    const ink = photo ? (mode === 'light' ? 'rgba(255, 255, 255, 0.35)' : DARK_INK) : mode === 'light' ? color.ink : DARK_INK;
    set(`--pattern-${m}`, patternLayers(choice.pattern, ink).image);
  }
  const { size, position } = patternLayers(choice.pattern, '#000');
  set('--pattern-size', size);
  set('--pattern-pos', position);
  const flag = (name, on) => { if (on) root.dataset[name] = ''; else delete root.dataset[name]; };
  flag('shelfLightText', color.lightText && !photo);
  flag('shelfNoCord', !choice.cord);
  flag('shelfNoStars', !choice.stars);
  // Your photo: a layer behind everything (made once, then only its picture changes)
  if (shownPhoto && shownPhoto !== photo && shownPhoto !== savedPhoto) releaseImage(shownPhoto);
  shownPhoto = photo;
  let layer = document.querySelector('.shelf-photo');
  if (photo && !layer) {
    layer = document.createElement('div');
    layer.className = 'shelf-photo';
    layer.setAttribute('aria-hidden', 'true');
    document.body.prepend(layer);
  }
  if (layer) layer.style.setProperty('--shelf-photo', photo ? `url("${imageUrl(photo)}")` : 'none');
  flag('shelfPhoto', !!photo);
}

// On start: the background you chose last time (your photo arrives a moment later)
export async function loadBackground() {
  try {
    saved = { ...DEFAULT_BACKGROUND, ...JSON.parse(recall('shelfBackground') ?? '{}') };
  } catch {
    saved = { ...DEFAULT_BACKGROUND };
  }
  showBackground(saved, null);
  if (!saved.photo) return;
  photoLoaded = get('settings', PHOTO_ID).then((record) => record?.image ?? null, () => null).then((photo) => {
    savedPhoto = photo;
    showBackground(saved, savedPhoto);
  });
  await photoLoaded;
}

// Keep these choices and this photo (or none)
async function saveBackground(choice, photo) {
  if (photo !== savedPhoto) {
    await writeMany([photo ? { store: 'settings', value: { id: PHOTO_ID, image: photo } } : { store: 'settings', deleteId: PHOTO_ID }]);
    if (savedPhoto) releaseImage(savedPhoto);
    savedPhoto = photo;
  }
  saved = { ...choice, photo: !!photo };
  remember('shelfBackground', JSON.stringify(saved));
}

// A short description, for the Theme menu: "Mint · Gingham", "Your photo · Polka dots"
export function describeBackground() {
  const base = savedPhoto ? 'Your photo' : colorOf(saved.color).label;
  return `${base} · ${PATTERNS.find((p) => p.value === saved.pattern)?.label ?? 'Plain'}`;
}

// ---------- The window to choose it ----------

// Changes show on the shelf straight away; Cancel puts back what was there. onSave() after
// it's kept. (It waits for your saved photo first, if it's still being read.)
export async function openBackgroundEditor({ onSave = () => {} } = {}) {
  await photoLoaded;
  let draft = { ...saved };
  let choices = 0; // counts every choice, so a photo still being made can tell it came too late
  let photo = savedPhoto;
  const dialog = document.createElement('dialog');
  dialog.className = 'make-menu background-editor';
  dialog.setAttribute('aria-label', 'Background');
  const swatch = (c) => `linear-gradient(160deg, ${c.light[0]}, ${c.light[1]})`;
  dialog.innerHTML = `
    <p class="make-menu__title">Background</p>
    <p class="background-editor__label" id="bg-color">Color</p>
    <div class="background-editor__row" role="group" aria-labelledby="bg-color">
      ${BACKGROUND_COLORS.map((c) => `<button type="button" class="background-editor__swatch" data-color="${c.value}" aria-label="${c.label}" style="background:${swatch(c)}"></button>`).join('')}
      ${colorWheel('bg-color')}
      <button type="button" class="background-editor__swatch background-editor__photo" data-photo aria-label="Your photo">📷</button>
    </div>
    <p class="background-editor__label" id="bg-pattern">Pattern</p>
    <div class="background-editor__row" role="group" aria-labelledby="bg-pattern">
      ${PATTERNS.map((p) => `<button type="button" class="background-editor__swatch background-editor__pattern" data-pattern="${p.value}" aria-label="${p.label}"></button>`).join('')}
    </div>
    <label class="background-editor__toggle"><input type="checkbox" name="cord"> Earphone cord</label>
    <label class="background-editor__toggle"><input type="checkbox" name="stars"> Twinkling stars</label>
    <p class="background-editor__hint">Your photo stays on this device.</p>
    <p class="background-editor__error" role="alert"></p>
    <div class="background-editor__actions">
      <button type="button" class="make-menu__cancel background-editor__reset">Reset</button>
      <button type="button" class="make-menu__cancel background-editor__cancel">Cancel</button>
      <button type="button" class="workshop__primary">Save</button>
    </div>`;
  const error = dialog.querySelector('.background-editor__error');
  const saveButton = dialog.querySelector('.workshop__primary');
  const photoButton = dialog.querySelector('[data-photo]');

  // Show the draft on the shelf, and which buttons are chosen
  const refresh = () => {
    showBackground(draft, photo);
    for (const b of dialog.querySelectorAll('[data-color]')) b.setAttribute('aria-pressed', String(!photo && b.dataset.color === draft.color));
    showColor(dialog, 'bg-color', !photo && isHex(draft.color) ? draft.color : null);
    photoButton.setAttribute('aria-pressed', String(!!photo));
    photoButton.style.backgroundImage = photo ? `url("${imageUrl(photo)}")` : '';
    photoButton.textContent = photo ? '' : '📷';
    // Each pattern shown on the color chosen (a little smaller, and a little stronger to see)
    const color = colorOf(draft.color);
    const ink = color.ink.replace(/[\d.]+\)$/, '0.45)');
    for (const b of dialog.querySelectorAll('[data-pattern]')) {
      b.style.background = patternBackground(b.dataset.pattern, ink, { scale: 0.6, under: swatch(color) });
      b.setAttribute('aria-pressed', String(b.dataset.pattern === draft.pattern));
    }
    dialog.querySelector('[name="cord"]').checked = draft.cord;
    dialog.querySelector('[name="stars"]').checked = draft.stars;
  };

  dialog.addEventListener('click', async (event) => {
    const button = event.target.closest('button');
    if (button) choices += 1;
    if (button?.dataset.color) {
      draft.color = button.dataset.color;
      photo = null; // a color instead of your photo
    } else if (button?.dataset.pattern) {
      draft.pattern = button.dataset.pattern;
    } else if (button === photoButton) {
      const [file] = await pickPhotos();
      const asked = choices; // something else chosen meanwhile: that wins
      if (!file || !dialog.open) return;
      saveButton.disabled = true;
      let img = null;
      try {
        img = await loadImage(file);
        const picked = await shrinkSource(img);
        if (dialog.open && choices === asked) photo = picked;
        error.textContent = '';
      } catch (err) {
        error.textContent = err.message;
      } finally {
        unloadImage(img);
        saveButton.disabled = false;
      }
    } else if (button?.classList.contains('background-editor__reset')) {
      draft = { ...DEFAULT_BACKGROUND };
      photo = null;
    } else return;
    if (dialog.open) refresh();
  });
  dialog.addEventListener('change', (event) => {
    if (event.target.type !== 'checkbox') return;
    draft[event.target.name] = event.target.checked;
    refresh();
  });
  onColorWheel(dialog, 'bg-color', (color) => {
    choices += 1;
    draft.color = color;
    photo = null; // a color instead of your photo
    refresh();
  });

  const close = () => { dialog.close(); dialog.remove(); };
  const cancel = () => {
    close();
    showBackground(saved, savedPhoto);
  };
  saveButton.addEventListener('click', async () => {
    saveButton.disabled = true;
    try {
      await saveBackground(draft, photo);
      close();
      onSave();
    } catch (err) {
      error.textContent = `Couldn't save: ${err.message}`;
      saveButton.disabled = false;
    }
  });
  dialog.querySelector('.background-editor__cancel').addEventListener('click', cancel);
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); cancel(); });
  document.body.append(dialog);
  refresh();
  dialog.showModal();
  dialog.querySelector('[aria-pressed="true"]')?.focus(); // start on what's chosen now
}
