// Make or edit an ita bag: choose the bag, its material and color, the fabric behind the
// window, put your things in the window (drag, pinch, or Neat rows / Scatter), hang charms
// and add stickers. A live preview at the top; Save keeps it, Cancel doesn't.
import {
  createItaBag, createBagPiece, arrangeThings, canShowInBag, itaBagOf, itaBagRatio, newItaBag,
  BAG_STYLES, MATERIALS, BAG_COLORS, INSERT_COLORS, INSERT_PATTERNS, BAG_CHARMS, MAX_CHARMS, MAX_ITEMS, NAME_MAX,
} from './ItaBag.js';
import { charmSvg, createCardSleeve, sleeveName } from './CardSleeve.js';
import { badgeName } from './Badge.js';
import { polaroidName } from './Polaroid.js';
import { createStickerLayer } from '../decor/StickerLayer.js';
import { createStickerPalette } from '../decor/stickerPalette.js';
import { stickerImages } from '../decor/stickers.js';
import { imageUrl, releaseImage } from '../cards/imageUrls.js';
import { makeId } from '../storage/ids.js';
import { colorWheel, showColor, onColorWheel, oncePerFrame } from '../decor/colorWheel.js';

const radios = (name, list) => list.map((x) => `
  <label class="pattern"><input type="radio" name="${name}" value="${x.value}"><span>${x.name ?? x.label}</span></label>`).join('');

const swatches = (name, list) => list.map((c) => `
  <label class="swatch" style="--swatch:${c.value}">
    <input type="radio" name="${name}" value="${c.value}">
    <span class="visually-hidden">${c.name}</span>
  </label>`).join('');

// existing: the bag to edit (it isn't changed), or null for a new one.
// cards / merch: { id: thing }, to choose from.
// onSave(bag, previous) must save it (and may throw if saving fails).
// (Deleting a bag is done from My stuff.)
export function openItaBagWorkshop({ existing = null, cards = {}, merch = {}, onSave }) {
  const things = { cards, merch };
  const start = itaBagOf(existing ?? newItaBag());
  // Work on a copy; nothing changes until Save. Things whose card / badge can't be found
  // are kept aside and saved again unchanged (deleting a thing takes it out of bags anyway).
  const draft = {
    ...start,
    insert: { ...start.insert },
    items: start.items.filter((item) => canShowInBag(item, things)).map((item) => ({ ...item })),
    charms: [...start.charms],
    stickers: start.stickers.map((s) => ({ ...s })),
  };
  const keptAside = start.items.filter((item) => !canShowInBag(item, things));
  const startImages = new Set(stickerImages(start.stickers));
  const byDate = (a, b) => a.createdAt - b.createdAt;
  const cardList = Object.values(cards).filter((c) => c.front).sort(byDate);
  const merchList = Object.values(merch).filter((m) => m.image || m.kind === 'sleeve').filter((m) => m.kind !== 'itabag').sort(byDate);

  const dialog = document.createElement('dialog');
  dialog.className = 'workshop cover-editor ita-bag-editor';
  dialog.setAttribute('aria-labelledby', 'ita-bag-editor-title');
  dialog.innerHTML = `
    <header class="workshop__header">
      <h2 id="ita-bag-editor-title" class="workshop__title">${existing ? 'Edit ita bag' : 'New ita bag'}</h2>
      <button class="workshop__close" type="button" aria-label="Close">✕</button>
    </header>
    <div class="cover-editor__body">
      <div class="cover-editor__stage">
        <div class="ita-bag-editor__preview"></div>
        <div class="cover-editor__sticker-tools"></div>
      </div>
      <div class="cover-editor__controls">
        <label class="workshop__text">
          <span>Name</span>
          <input class="ita-bag-editor__name" type="text" name="name" maxlength="${NAME_MAX}" autocomplete="off" placeholder="My ita bag">
        </label>
        <fieldset class="patterns">
          <legend>Bag</legend>
          ${radios('style', BAG_STYLES)}
        </fieldset>
        <fieldset class="patterns">
          <legend>Material</legend>
          ${radios('material', MATERIALS)}
        </fieldset>
        <fieldset class="swatches">
          <legend>Color</legend>
          ${swatches('color', BAG_COLORS)}
          ${colorWheel('color')}
        </fieldset>
        <fieldset>
          <legend>Your photocards <small>(tap to put one in the window)</small></legend>
          <div class="journal-editor__things" data-list="cards"></div>
        </fieldset>
        <fieldset>
          <legend>Your badges, polaroids &amp; sleeves</legend>
          <div class="journal-editor__things" data-list="merch"></div>
          <div class="ita-bag-editor__arrange">
            <button type="button" class="workshop__secondary" data-arrange="rows">Neat rows</button>
            <button type="button" class="workshop__secondary" data-arrange="scatter">Scatter</button>
          </div>
          <p class="workshop__hint ita-bag-editor__full" hidden>The window is full (${MAX_ITEMS} things).</p>
        </fieldset>
        <fieldset class="swatches">
          <legend>Inside the window</legend>
          ${swatches('insert-color', INSERT_COLORS)}
          ${colorWheel('insert-color', 'Any insert color')}
        </fieldset>
        <fieldset class="patterns">
          <legend>Fabric pattern</legend>
          ${radios('insert-pattern', INSERT_PATTERNS)}
        </fieldset>
        <fieldset>
          <legend>Charms <small>(up to ${MAX_CHARMS})</small></legend>
          <div class="ita-bag-editor__charms">
            ${BAG_CHARMS.map((c) => `
              <label class="ita-bag-editor__charm">
                <input type="checkbox" class="visually-hidden" name="charm" value="${c.value}" aria-label="${c.name} charm">
                ${charmSvg(c.value)}
              </label>`).join('')}
          </div>
        </fieldset>
        <fieldset class="cover-editor__stickers">
          <legend>Stickers <small>(tap to add, then drag on the bag)</small></legend>
          <div class="ita-bag-editor__palette"></div>
        </fieldset>
      </div>
    </div>
    <p class="workshop__error" role="alert" hidden></p>
    <footer class="workshop__footer">
      <button class="workshop__secondary ita-bag-editor__cancel" type="button">Cancel</button>
      <button class="workshop__primary" type="button">Save bag</button>
    </footer>
  `;
  const $ = (sel) => dialog.querySelector(sel);
  const preview = $('.ita-bag-editor__preview');
  const errorEl = $('.workshop__error');
  const saveBtn = $('.workshop__primary');
  let busy = false;

  // ---------- Preview ----------
  // The bag is drawn again on every change. The window and the sticker layer are kept (and
  // moved into the new drawing), so the things on them can be moved.
  const windowEl = document.createElement('div');
  const stickersEl = document.createElement('div');
  function draw() {
    const bag = createItaBag(draft, things, { windowEl, stickersEl });
    bag.removeAttribute('role');
    bag.removeAttribute('aria-label');
    preview.style.setProperty('--ratio', itaBagRatio(draft));
    preview.replaceChildren(bag);
  }
  draw();

  const itemsLayer = createStickerLayer(windowEl, draft.items, {
    render: (item) => createBagPiece(item, things, draft.style),
    placeNew: 'scatter',
    onSelect: (item) => { if (item) stickerLayer.deselect(); },
  });
  const stickerLayer = createStickerLayer(stickersEl, draft.stickers, {
    onSelect: (sticker) => { if (sticker) itemsLayer.deselect(); },
  });
  // The sticker layer covers the whole bag, window too, but only stickers catch taps, so
  // things in the window can be grabbed. While a sticker is held, the whole layer listens,
  // so a second finger anywhere can pinch it.
  const held = new Set();
  stickersEl.addEventListener('pointerdown', (event) => {
    if (!held.size && !event.target.closest('.sticker')) return;
    held.add(event.pointerId);
    stickersEl.classList.add('is-active');
  }, true);
  const letGo = (event) => {
    held.delete(event.pointerId);
    if (!held.size) stickersEl.classList.remove('is-active');
  };
  stickersEl.addEventListener('pointerup', letGo);
  stickersEl.addEventListener('pointercancel', letGo);
  // A tap anywhere else lets go of the selected sticker
  preview.addEventListener('pointerdown', (event) => {
    if (!held.size && !stickersEl.contains(event.target)) stickerLayer.deselect();
  }, true);
  $('.cover-editor__sticker-tools').append(itemsLayer.tools, stickerLayer.tools);

  // ---------- Choices ----------
  const check = (name, value) => {
    const input = dialog.querySelector(`input[name="${name}"][value="${value}"]`);
    if (input) input.checked = true;
  };
  check('style', draft.style);
  check('material', draft.material);
  showColor(dialog, 'color', draft.color);
  showColor(dialog, 'insert-color', draft.insert.color);
  // Dragging through a color wheel sends many colors: redraw the bag at most once a frame
  const drawSoon = oncePerFrame(() => draw());
  onColorWheel(dialog, 'color', (color) => {
    draft.color = color;
    drawSoon();
  });
  onColorWheel(dialog, 'insert-color', (color) => {
    draft.insert.color = color;
    drawSoon();
  });
  check('insert-pattern', draft.insert.pattern);
  const nameInput = $('input[name="name"]');
  nameInput.value = draft.name;

  const charmBoxes = [...dialog.querySelectorAll('input[name="charm"]')];
  function showCharms() {
    for (const box of charmBoxes) {
      box.checked = draft.charms.includes(box.value);
      box.disabled = !box.checked && draft.charms.length >= MAX_CHARMS;
    }
  }
  showCharms();

  nameInput.addEventListener('input', () => { draft.name = nameInput.value.slice(0, NAME_MAX); });

  dialog.addEventListener('change', (event) => {
    const { name, value, checked } = event.target;
    if (name === 'style' || name === 'material' || name === 'color') draft[name] = value;
    else if (name === 'insert-color') draft.insert.color = value;
    else if (name === 'insert-pattern') draft.insert.pattern = value;
    else if (name === 'charm') {
      draft.charms = checked ? [...draft.charms, value].slice(0, MAX_CHARMS) : draft.charms.filter((c) => c !== value);
      showCharms();
    } else return;
    draw();
    // A different bag has a different window: things there are drawn at its size
    if (name === 'style') itemsLayer.replaceAll([...draft.items]);
  });

  // ---------- Your things ----------
  const fullHint = $('.ita-bag-editor__full');
  function add(kind, value) {
    const full = keptAside.length + draft.items.length >= MAX_ITEMS;
    fullHint.hidden = !full;
    if (!full) itemsLayer.add(kind, value);
  }

  const cardsBox = dialog.querySelector('[data-list="cards"]');
  cardsBox.append(...cardList.map((card, i) => thingButton(
    'card', imageUrl(card.front), card.back?.text || `Card ${i + 1}`,
    () => add('card', { cardId: card.id }),
  )));
  if (!cardList.length) cardsBox.append(hint('Make a photocard first to put it here.'));

  const merchBox = dialog.querySelector('[data-list="merch"]');
  const nameOf = (item) => (item.kind === 'sleeve' ? sleeveName(item) : item.kind === 'badge' ? badgeName(item) : polaroidName(item));
  merchBox.append(...merchList.map((item, i) => thingButton(
    item.kind,
    item.kind === 'sleeve' ? createCardSleeve(item, cards[item.cardId], { stickers: false }) : imageUrl(item.image),
    `${nameOf(item)} ${i + 1}`,
    () => add('merch', { merchId: item.id }),
  )));
  if (!merchList.length) merchBox.append(hint('Make a badge, polaroid or card sleeve first to put it here.'));

  // picture: an image URL, or a drawing (a sleeve)
  function thingButton(kind, picture, name, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `journal-editor__thing journal-editor__thing--${kind}`;
    btn.setAttribute('aria-label', `Put ${name} in the window`);
    if (typeof picture === 'string') {
      const img = document.createElement('img');
      img.alt = '';
      img.src = picture;
      btn.append(img);
    } else {
      picture.removeAttribute('role');
      btn.append(picture);
    }
    btn.addEventListener('click', onClick);
    return btn;
  }

  function hint(text) {
    const p = document.createElement('p');
    p.className = 'workshop__hint';
    p.textContent = text;
    return p;
  }

  // Neat rows / Scatter: everything in the window, as big as fits
  $('.ita-bag-editor__arrange').addEventListener('click', (event) => {
    const how = event.target.closest('[data-arrange]')?.dataset.arrange;
    if (!how || !draft.items.length) return;
    itemsLayer.replaceAll(arrangeThings(draft.items, things, draft.style, how));
  });

  // ---------- Stickers ----------
  $('.ita-bag-editor__palette').replaceWith(createStickerPalette(stickerLayer, { setBusy, showError, isOpen: () => dialog.isConnected }));

  // ---------- Save / cancel ----------
  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = !message;
  }

  function setBusy(value) {
    busy = value;
    dialog.querySelectorAll('.workshop__footer button').forEach((b) => { b.disabled = value; });
  }

  // Let go of sticker images that are no longer used (to free memory): after Save, the
  // ones taken off; after Cancel, the ones added in this session
  function close(kept) {
    const keep = new Set(kept);
    for (const image of new Set([...startImages, ...stickerImages(draft.stickers)])) {
      if (!keep.has(image)) releaseImage(image);
    }
    dialog.close();
    dialog.remove();
  }

  saveBtn.addEventListener('click', async () => {
    if (busy) return;
    setBusy(true);
    showError('');
    try {
      const bag = {
        ...draft,
        id: existing?.id ?? makeId('bag'),
        kind: 'itabag',
        name: draft.name.trim(),
        createdAt: existing?.createdAt ?? Date.now(),
        insert: { ...draft.insert },
        items: [...keptAside, ...draft.items].map((item) => ({ ...item })),
        charms: [...draft.charms],
        stickers: draft.stickers.map((s) => ({ ...s })),
      };
      await onSave(bag, existing);
      close(stickerImages(bag.stickers));
    } catch (err) {
      showError(`Couldn't save the bag. ${err.message ?? ''}`.trim());
    } finally {
      setBusy(false);
    }
  });

  const cancel = () => { if (!busy) close(startImages); };
  $('.ita-bag-editor__cancel').addEventListener('click', cancel);
  $('.workshop__close').addEventListener('click', cancel);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    cancel();
  });

  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}
