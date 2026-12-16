// Decorate a box: its name (on the shipping label), the cardboard's color, the tape,
// stickers, and what the bottom inside is lined with. A live preview at the top; Save keeps it, Cancel doesn't.
// A gacha machine is decorated here too: its name (on the name plate), the stand's color,
// the capsules' colors and stickers.
import { decorateBox, outsideOf, BOX_COLORS, BOX_TAPES, BOX_FILLS } from './BoxDesign.js';
import { GACHA_COLORS, GACHA_CAPSULES } from '../gacha/GachaDesign.js';
import { isGacha } from '../storage/collection.js';
import { createStickerLayer } from '../decor/StickerLayer.js';
import { createStickerPalette } from '../decor/stickerPalette.js';
import { addEditorTabs } from '../decor/editorTabs.js';
import { stickerImages } from '../decor/stickers.js';
import { releaseImage } from '../cards/imageUrls.js';

const NAME_MAX = 40;

// box: the box to decorate (not changed). onSave({ name, cover }) must save it (and may
// throw). isNew: a box that's being made. (Deleting it: 🗑 Delete on the shelf.)
export function openBoxEditor({ box, onSave, isNew = false }) {
  const gacha = isGacha(box);
  const start = outsideOf(box);
  const word = gacha ? 'machine' : 'box';
  const draft = { name: box.name, cover: { ...start, stickers: start.stickers.map((s) => ({ ...s })) } };
  const startImages = new Set(stickerImages(start.stickers));

  const dialog = document.createElement('dialog');
  dialog.className = gacha ? 'workshop cover-editor box-editor box-editor--gacha' : 'workshop cover-editor box-editor';
  dialog.setAttribute('aria-labelledby', 'box-editor-title');
  dialog.innerHTML = `
    <header class="workshop__header">
      <h2 id="box-editor-title" class="workshop__title">${isNew ? (gacha ? 'New gacha machine' : 'New box') : `Decorate the ${word}`}</h2>
      <button class="workshop__close" type="button" aria-label="Close">✕</button>
    </header>
    <div class="cover-editor__body">
      <div class="cover-editor__stage">
        <div class="cover-editor__preview box-editor__preview"><div class="box-editor__design"></div></div>
        <div class="cover-editor__sticker-tools"></div>
      </div>
      <div class="cover-editor__controls">
        <section class="cover-editor__panel" data-tab="${gacha ? 'Machine' : 'Box'}">
          <label class="workshop__text">
            <span>Name <small>(on the ${gacha ? 'name plate' : 'label'})</small></span>
            <input type="text" name="name" maxlength="${NAME_MAX}" autocomplete="off">
          </label>
          ${gacha ? `<fieldset class="swatches">
            <legend>Machine</legend>
            ${GACHA_COLORS.map((c) => `
              <label class="swatch" style="--swatch:${c.value}">
                <input type="radio" name="color" value="${c.value}">
                <span class="visually-hidden">${c.name}</span>
              </label>`).join('')}
          </fieldset>
          <fieldset class="patterns">
            <legend>Capsules</legend>
            ${GACHA_CAPSULES.map((c) => `
              <label class="pattern"><input type="radio" name="capsules" value="${c.value}"><span>${c.name}</span></label>`).join('')}
          </fieldset>` : `<fieldset class="swatches">
            <legend>Cardboard</legend>
            ${BOX_COLORS.map((c) => `
              <label class="swatch" style="--swatch:${c.value}">
                <input type="radio" name="color" value="${c.value}">
                <span class="visually-hidden">${c.name}</span>
              </label>`).join('')}
          </fieldset>
          <fieldset class="patterns">
            <legend>Tape</legend>
            ${BOX_TAPES.map((t) => `
              <label class="pattern"><input type="radio" name="tape" value="${t.value}"><span>${t.name}</span></label>`).join('')}
          </fieldset>
          <fieldset class="patterns">
            <legend>Inside <small>(what the bottom is lined with)</small></legend>
            ${BOX_FILLS.map((f) => `
              <label class="pattern"><input type="radio" name="fill" value="${f.value}"><span>${f.name}</span></label>`).join('')}
          </fieldset>`}
        </section>
        <section class="cover-editor__panel" data-tab="Stickers">
          <fieldset class="cover-editor__stickers">
            <legend>Stickers <small>(tap to add, then drag on the ${word})</small></legend>
            <div class="cover-editor__palette"></div>
          </fieldset>
        </section>
      </div>
    </div>
    <p class="workshop__error" role="alert" hidden></p>
    <footer class="workshop__footer">
      <button class="workshop__secondary box-editor__cancel" type="button">Cancel</button>
      <button class="workshop__primary" type="button">${isNew ? 'Make' : 'Save'} ${word}</button>
    </footer>
  `;
  const $ = (sel) => dialog.querySelector(sel);
  const preview = $('.box-editor__preview');
  const design = $('.box-editor__design');
  const errorEl = $('.workshop__error');
  let busy = false;

  function drawDesign() {
    design.className = 'box-editor__design';
    design.removeAttribute('style');
    design.replaceChildren();
    decorateBox(design, { ...box, name: draft.name || ' ', cover: draft.cover }, { stickers: false }); // the sticker layer draws them
  }

  const stickerLayer = createStickerLayer(preview, draft.cover.stickers);
  $('.cover-editor__sticker-tools').append(stickerLayer.tools);
  $('.cover-editor__palette').replaceWith(createStickerPalette(stickerLayer, { setBusy, showError, isOpen: () => dialog.isConnected }));

  const nameInput = $('input[name="name"]');
  nameInput.value = draft.name;
  nameInput.addEventListener('input', () => {
    draft.name = nameInput.value.slice(0, NAME_MAX);
    drawDesign();
  });
  const check = (name, value) => {
    const input = dialog.querySelector(`input[name="${name}"][value="${value}"]`);
    if (input) input.checked = true;
  };
  check('color', draft.cover.color);
  check('tape', draft.cover.tape);
  check('fill', draft.cover.fill);
  check('capsules', draft.cover.capsules);
  dialog.addEventListener('change', (event) => {
    const { name, value } = event.target;
    if (name === 'color') draft.cover.color = value;
    if (name === 'tape') draft.cover.tape = value;
    if (name === 'fill') draft.cover.fill = value;
    if (name === 'capsules') draft.cover.capsules = value;
    drawDesign();
  });

  const tabs = addEditorTabs(dialog, { label: gacha ? 'Machine settings' : 'Box settings' });

  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = !message;
  }
  function setBusy(value) {
    busy = value;
    dialog.querySelectorAll('.workshop__footer button').forEach((b) => { b.disabled = value; });
  }
  // Let go of sticker images that are no longer used: after Save, the ones taken off; after
  // Cancel, the ones added now
  function close(saved = false) {
    const kept = new Set(stickerImages(saved ? draft.cover.stickers : start.stickers));
    for (const image of new Set([...startImages, ...stickerImages(draft.cover.stickers)])) if (!kept.has(image)) releaseImage(image);
    tabs.stop();
    dialog.close();
    dialog.remove();
  }

  $('.workshop__primary').addEventListener('click', async () => {
    if (busy) return;
    setBusy(true);
    showError('');
    try {
      const cover = { ...draft.cover, stickers: draft.cover.stickers.map((s) => ({ ...s })) };
      await onSave({ name: draft.name.trim() || box.name, cover });
      close(true);
    } catch (err) {
      showError(`Couldn't save the ${word}. ${err.message ?? ''}`.trim());
    } finally {
      setBusy(false);
    }
  });
  $('.box-editor__cancel').addEventListener('click', () => { if (!busy) close(); });
  $('.workshop__close').addEventListener('click', () => { if (!busy) close(); });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    if (!busy) close();
  });

  document.body.append(dialog);
  drawDesign();
  dialog.showModal();
  return dialog;
}
