// Decorate a box: its name (on the shipping label), the cardboard's color, the tape,
// stickers, and what the bottom inside is lined with. A live preview at the top; Save keeps it, Cancel doesn't.
// A gacha machine is decorated here too: its name (on the name plate), the stand's color and
// stickers. And a CD player: its name, color, album art (a copy of one of your cards, or your
// own photo), what's printed on the disc, and stickers (on the album).
import { decorateBox, outsideOf, BOX_COLORS, BOX_TAPES, BOX_FILLS } from './BoxDesign.js';
import { GACHA_COLORS } from '../gacha/GachaDesign.js';
import { CD_COLORS, DISC_PRINTS } from '../cd/CdDesign.js';
import { isGacha, isCd } from '../storage/collection.js';
import { createCard } from '../cards/Card.js';
import { loadImage, unloadImage, shrinkSource } from '../workshop/imageTools.js';
import { createStickerLayer } from '../decor/StickerLayer.js';
import { createStickerPalette } from '../decor/stickerPalette.js';
import { addEditorTabs } from '../decor/editorTabs.js';
import { stickerImages } from '../decor/stickers.js';
import { imageUrl, releaseImage } from '../cards/imageUrls.js';
import { colorWheel, showColor, onColorWheel } from '../decor/colorWheel.js';

const NAME_MAX = 40;

// box: the box to decorate (not changed). onSave({ name, cover }) must save it (and may
// throw). isNew: a box that's being made. (Deleting it: 🗑 Delete on the shelf.)
// cards: { id: card }, to choose a CD's album art from.
export function openBoxEditor({ box, onSave, isNew = false, cards = {} }) {
  const gacha = isGacha(box);
  const cd = isCd(box);
  const start = outsideOf(box);
  const word = gacha ? 'machine' : cd ? 'CD' : 'box';
  const draft = { name: box.name, cover: { ...start, stickers: start.stickers.map((s) => ({ ...s })) } };
  // (pictures that may need letting go when it closes: stickers' and a CD's album art)
  const imagesOf = (cover) => [...stickerImages(cover.stickers), ...(cover.art instanceof Blob ? [cover.art] : [])];
  const startImages = new Set(imagesOf(start));
  const madeArt = new Set(); // album art made while it's open (copies of cards, your photos)
  const cardList = Object.values(cards).filter((c) => c.front instanceof Blob).sort((a, b) => a.createdAt - b.createdAt);

  const dialog = document.createElement('dialog');
  dialog.className = `workshop cover-editor box-editor${gacha ? ' box-editor--gacha' : ''}${cd ? ' box-editor--cd' : ''}`;
  dialog.setAttribute('aria-labelledby', 'box-editor-title');
  dialog.innerHTML = `
    <header class="workshop__header">
      <h2 id="box-editor-title" class="workshop__title">${isNew ? (gacha ? 'New gacha machine' : cd ? 'New CD player' : 'New box') : `Decorate the ${word}`}</h2>
      <button class="workshop__close" type="button" aria-label="Close">✕</button>
    </header>
    <div class="cover-editor__body">
      <div class="cover-editor__stage">
        <div class="cover-editor__preview box-editor__preview"><div class="box-editor__design"></div></div>
        <div class="cover-editor__sticker-tools"></div>
      </div>
      <div class="cover-editor__controls">
        <section class="cover-editor__panel" data-tab="${gacha ? 'Machine' : cd ? 'CD' : 'Box'}">
          <label class="workshop__text">
            <span>Name <small>(on the ${gacha ? 'name plate' : cd ? 'album' : 'label'})</small></span>
            <input type="text" name="name" maxlength="${NAME_MAX}" autocomplete="off">
          </label>
          ${cd ? `<fieldset class="swatches">
            <legend>Player</legend>
            ${CD_COLORS.map((c) => `
              <label class="swatch" style="--swatch:${c.value}">
                <input type="radio" name="color" value="${c.value}">
                <span class="visually-hidden">${c.name}</span>
              </label>`).join('')}
            ${colorWheel('color')}
          </fieldset>
          <fieldset class="patterns box-editor__art">
            <legend>Album art</legend>
            <label class="pattern"><input type="radio" name="art" value=""><span>None</span></label>
            <label class="pattern box-editor__art-chosen" hidden><input type="radio" name="art" value="picture"><span>Chosen</span></label>
            <label class="workshop__secondary box-editor__photo-button">
              ＋ Your photo
              <input type="file" accept="image/*" class="visually-hidden" name="art-photo">
            </label>
            <div class="box-editor__art-cards" role="group" aria-label="Or one of your cards"></div>
          </fieldset>
          <fieldset class="patterns">
            <legend>Disc</legend>
            ${DISC_PRINTS.map((d) => `
              <label class="pattern"><input type="radio" name="disc" value="${d.value}"><span>${d.name}</span></label>`).join('')}
          </fieldset>` : gacha ? `<fieldset class="swatches">
            <legend>Machine</legend>
            ${GACHA_COLORS.map((c) => `
              <label class="swatch" style="--swatch:${c.value}">
                <input type="radio" name="color" value="${c.value}">
                <span class="visually-hidden">${c.name}</span>
              </label>`).join('')}
            ${colorWheel('color')}
          </fieldset>` : `<fieldset class="swatches">
            <legend>Cardboard</legend>
            ${BOX_COLORS.map((c) => `
              <label class="swatch" style="--swatch:${c.value}">
                <input type="radio" name="color" value="${c.value}">
                <span class="visually-hidden">${c.name}</span>
              </label>`).join('')}
            ${colorWheel('color')}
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
  showColor(dialog, 'color', draft.cover.color);
  onColorWheel(dialog, 'color', (color) => {
    draft.cover.color = color;
    drawDesign();
  });
  check('tape', draft.cover.tape);
  check('fill', draft.cover.fill);

  // A CD's album art: none, a copy of one of your cards' fronts, or your own photo (made
  // smaller). The disc can show it (once there's art).
  let lastArt = draft.cover.art ?? null; // the art chosen last (still a choice after None)
  let artChoices = 0; // counts each choice, so a photo still being made can tell it came too late
  function showArt() {
    if (!cd) return;
    check('art', draft.cover.art ? 'picture' : '');
    $('.box-editor__art-chosen').hidden = !lastArt;
    if (lastArt) $('.box-editor__art-chosen').style.setProperty('--art', `url("${imageUrl(lastArt)}")`);
    const artDisc = dialog.querySelector('input[name="disc"][value="art"]');
    artDisc.disabled = !draft.cover.art;
    if (draft.cover.disc === 'art' && !draft.cover.art) draft.cover.disc = 'silver';
    check('disc', draft.cover.disc);
  }
  function useArt(picture) {
    artChoices += 1;
    madeArt.add(picture);
    lastArt = picture;
    draft.cover.art = picture;
    draft.cover.disc = 'art'; // (new art: on the disc too, to start with)
    showArt();
    drawDesign();
  }
  if (cd) {
    const cardsBox = $('.box-editor__art-cards');
    if (!cardList.length) cardsBox.hidden = true;
    cardsBox.append(...cardList.map((card) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'box-editor__art-card';
      btn.setAttribute('aria-label', `Use this card as the album art`);
      btn.append(createCard(card));
      // (a copy of the picture, so the album keeps it even if the card is changed or deleted)
      btn.addEventListener('click', () => useArt(new Blob([card.front], { type: card.front.type })));
      return btn;
    }));
    $('input[name="art-photo"]').addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      event.target.value = ''; // (the same photo can be picked again)
      if (!file || busy) return;
      setBusy(true);
      showError('');
      const asked = artChoices; // (something else chosen meanwhile: that wins)
      let img;
      try {
        img = await loadImage(file);
        const photo = await shrinkSource(img);
        if (dialog.isConnected && artChoices === asked) useArt(photo);
        else releaseImage(photo);
      } catch {
        showError("Couldn't use that photo. Try another one.");
      } finally {
        if (img) unloadImage(img);
        setBusy(false);
      }
    });
    showArt();
  }

  dialog.addEventListener('change', (event) => {
    const { name, value } = event.target;
    if (name === 'art') {
      artChoices += 1;
      draft.cover.art = value ? lastArt : null;
      showArt();
    }
    if (name === 'disc') draft.cover.disc = value;
    if (name === 'color') draft.cover.color = value;
    if (name === 'tape') draft.cover.tape = value;
    if (name === 'fill') draft.cover.fill = value;
    drawDesign();
  });

  const tabs = addEditorTabs(dialog, { label: gacha ? 'Machine settings' : cd ? 'CD settings' : 'Box settings' });

  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = !message;
  }
  function setBusy(value) {
    busy = value;
    dialog.querySelectorAll('.workshop__footer button').forEach((b) => { b.disabled = value; });
  }
  // Let go of pictures that are no longer used: after Save, the ones taken off; after
  // Cancel, the ones added now
  function close(saved = false) {
    const kept = new Set(imagesOf(saved ? draft.cover : start));
    for (const image of new Set([...startImages, ...madeArt, ...imagesOf(draft.cover)])) if (!kept.has(image)) releaseImage(image);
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
