// Decorate a journal page: choose the paper, then add your cards, badges, polaroids,
// stickers, washi tape and text, and move, resize and turn them on the page.
// A live preview at the top; Save keeps it, Cancel doesn't.
import { decorateCd } from '../cd/CdDesign.js';
import { cdCopy } from '../cd/songs.js';
import { createJournalSurface, createPiece, canShow, paperOf, alignOf, PAPERS, TAPES, TEXT_COLORS, TEXT_MAX, TEXT_ALIGNS } from './JournalPage.js';
import { PENS, penOf } from '../decor/pens.js';
import { colorWheel, showColor, onColorWheel } from '../decor/colorWheel.js';
import { createStickerLayer } from '../decor/StickerLayer.js';
import { createStickerPalette } from '../decor/stickerPalette.js';
import { addEditorTabs } from '../decor/editorTabs.js';
import { stickerImages } from '../decor/stickers.js';
import { FONTS } from '../binder/CoverDesign.js';
import { imageUrl, releaseImage } from '../cards/imageUrls.js';
import { createCardSleeve, sleeveName } from '../merch/CardSleeve.js';

// page: the journal page to edit (a new one, or one from the binder; it isn't changed).
// cards / merch: { id: thing }, to choose from.
// onSave(page) must save it (and may throw if saving fails).
// onDelete(): delete the page (only offered for a page that's already in the binder).
// box: it's the bottom of a box (no paper to choose: it's crinkle paper), or a letter in one.
// box 'machine': the inside of a gacha machine (only cards and merch: each is a capsule).
export function openJournalEditor({ page, cards = {}, merch = {}, cds = [], isNew = false, onSave, onDelete = null, box = null }) {
  const things = { cards, merch };
  const thingsOnly = box === 'machine'; // (only cards and merch go in)
  const bottom = box === 'bottom' || thingsOnly; // (no paper to choose)
  // Work on a copy; nothing changes until Save. Things whose card / badge / polaroid can't
  // be found (e.g. they didn't load this time) are kept aside and saved again unchanged:
  // deleting a card or badge already takes it off every page.
  const draft = {
    ...page,
    paper: paperOf(page),
    // (a text from before you could line it up was centered: it's that, and now wraps)
    items: page.items.filter((item) => canShow(item, things))
      .map((item) => (item.kind === 'text' ? { align: alignOf(item), ...item } : { ...item })),
  };
  // Kept as they are: a card or thing that can't be shown now (e.g. it didn't load), and any
  // kind of thing this copy of the app doesn't know (from a newer one, e.g. a friend's)
  const KNOWN = ['builtin', 'image', 'tape', 'text', 'card', 'merch', 'cd'];
  const keptAside = page.items.filter((item) => !canShow(item, things) && (item.kind === 'card' || item.kind === 'merch' || !KNOWN.includes(item.kind)));
  const startImages = new Set(stickerImages(page.items));
  const cardList = Object.values(cards).filter((c) => c.front).sort((a, b) => a.createdAt - b.createdAt);
  const merchList = Object.values(merch).filter((m) => m.image || m.kind === 'sleeve').sort((a, b) => a.createdAt - b.createdAt);
  const textStyle = { font: FONTS[0].value, color: TEXT_COLORS[0].value, align: 'left', pen: 'normal' };

  const dialog = document.createElement('dialog');
  dialog.className = 'workshop cover-editor journal-editor';
  dialog.setAttribute('aria-labelledby', 'journal-editor-title');
  dialog.innerHTML = `
    <header class="workshop__header">
      <h2 id="journal-editor-title" class="workshop__title">${{ bottom: 'Fill the box', machine: 'Fill the gacha machine', letter: isNew ? 'New letter' : 'Edit letter' }[box] ?? (isNew ? 'New journal page' : 'Edit journal page')}</h2>
      <button class="workshop__close" type="button" aria-label="Close">✕</button>
    </header>
    <div class="cover-editor__body">
      <div class="cover-editor__stage">
        <div class="journal-editor__preview"></div>
        <div class="cover-editor__sticker-tools"></div>
      </div>
      <div class="cover-editor__controls">
        ${bottom ? '' : `<section class="cover-editor__panel" data-tab="Paper">
          <fieldset class="patterns">
            <legend>Paper</legend>
            ${PAPERS.filter((p) => !p.hidden).map((p) => `
              <label class="pattern"><input type="radio" name="paper" value="${p.value}"><span>${p.name}</span></label>`).join('')}
          </fieldset>
        </section>`}
        <section class="cover-editor__panel" data-tab="My stuff">
          <fieldset>
            <legend>Your photocards <small>(tap to add)</small></legend>
            <div class="journal-editor__things" data-list="cards"></div>
          </fieldset>
          <fieldset>
            <legend>Your badges, polaroids &amp; sleeves</legend>
            <div class="journal-editor__things" data-list="merch"></div>
          </fieldset>
          ${box === 'bottom' ? `<fieldset>
            <legend>💿 A CD <small>(a copy of one on your shelf, with its songs)</small></legend>
            <div class="journal-editor__things" data-list="cds"></div>
          </fieldset>` : ''}
        </section>
        <section class="cover-editor__panel" data-tab="Stickers">
          <fieldset>
            <legend>Stickers</legend>
            <div class="journal-editor__palette"></div>
          </fieldset>
          <fieldset>
            <legend>Washi tape</legend>
            <div class="journal-editor__tapes">
              ${TAPES.map((t) => `
                <button type="button" class="journal-editor__tape" data-tape="${t.value}" aria-label="Add ${t.name} washi tape"><span class="tape tape--${t.value}"></span></button>`).join('')}
            </div>
          </fieldset>
        </section>
        <section class="cover-editor__panel" data-tab="Text">
          <fieldset class="journal-editor__text">
            <legend>Text</legend>
            <textarea name="text" rows="2" maxlength="${TEXT_MAX}" placeholder="Write something…" aria-label="Text"></textarea>
            <button type="button" class="workshop__secondary journal-editor__add-text">＋ Add text</button>
            <p class="workshop__hint journal-editor__text-hint">Tap a text on the page to change it</p>
            <div class="patterns fonts">
              ${FONTS.map((f) => `
                <label class="pattern"><input type="radio" name="font" value="${f.value}"><span style="font-family:${f.css.replace(/"/g, '&quot;')}">${f.name}</span></label>`).join('')}
            </div>
            <div class="patterns journal-editor__aligns" role="radiogroup" aria-label="Line up the text">
              ${TEXT_ALIGNS.map((a) => `
                <label class="pattern"><input type="radio" name="text-align" value="${a.value}"><span><span aria-hidden="true">${a.icon}</span> ${a.name}</span></label>`).join('')}
            </div>
            <div class="patterns journal-editor__pens" role="radiogroup" aria-label="Write with">
              ${PENS.map((p) => `
                <label class="pattern"><input type="radio" name="pen" value="${p.value}"><span>${p.name}</span></label>`).join('')}
            </div>
            <div class="swatches">
              ${TEXT_COLORS.map((c) => `
                <label class="swatch" style="--swatch:${c.value}">
                  <input type="radio" name="text-color" value="${c.value}">
                  <span class="visually-hidden">${c.name}</span>
                </label>`).join('')}
              ${colorWheel('text-color', 'Any text color')}
            </div>
          </fieldset>
        </section>
      </div>
    </div>
    <p class="workshop__error" role="alert" hidden></p>
    <footer class="workshop__footer">
      ${onDelete ? `<button class="workshop__secondary journal-editor__delete" type="button">${box === 'letter' ? 'Delete letter' : 'Delete page'}</button>` : ''}
      <button class="workshop__secondary journal-editor__cancel" type="button">Cancel</button>
      <button class="workshop__primary" type="button">${{ bottom: 'Save box', machine: 'Save machine', letter: 'Save letter' }[box] ?? 'Save page'}</button>
    </footer>
  `;
  const $ = (sel) => dialog.querySelector(sel);
  const preview = $('.journal-editor__preview');
  const errorEl = $('.workshop__error');
  const textInput = $('textarea[name="text"]');
  let busy = false;
  // A gacha machine holds only cards and merch: no stickers or text to add (kept out of sight)
  if (thingsOnly) {
    const unused = document.createElement('div');
    unused.hidden = true;
    unused.append(...dialog.querySelectorAll('[data-tab="Stickers"], [data-tab="Text"]'));
    dialog.append(unused);
  }
  // On phones: the page stays at the top, the settings are tabs (Paper, My stuff, Stickers, Text)
  const tabs = addEditorTabs(dialog, { label: 'Journal page settings' });
  const TEXT_TAB = bottom ? 2 : 3;
  // A text tapped on the page (not dragged): its settings come into view
  let tapStart = null;
  preview.addEventListener('pointerdown', (event) => { tapStart = { x: event.clientX, y: event.clientY }; }, { capture: true });
  preview.addEventListener('pointerup', (event) => {
    const tapped = tapStart && Math.hypot(event.clientX - tapStart.x, event.clientY - tapStart.y) < 8;
    tapStart = null;
    if (tapped && layer.selected?.kind === 'text') tabs.show(TEXT_TAB);
  }, { capture: true });

  // ---------- Preview ----------
  // The paper is drawn here; everything on it is drawn by the sticker layer, so it can be moved
  const surface = createJournalSurface({ paper: draft.paper, items: [] }, things);
  preview.append(surface);
  const drawPaper = () => { surface.className = `journal-surface journal-paper--${paperOf(draft)}`; };

  // An emptied text (while you type a new one) shows as "…", so it doesn't vanish
  const layer = createStickerLayer(surface, draft.items, {
    render: (item) => createPiece(item.kind === 'text' && !item.text.trim() ? { ...item, text: '…' } : item, things),
    placeNew: 'scatter',
    onSelect: showTextFor,
  });
  $('.cover-editor__sticker-tools').append(layer.tools);

  // ---------- Paper ----------
  const paperInput = dialog.querySelector(`input[name="paper"][value="${draft.paper}"]`);
  if (paperInput) paperInput.checked = true;
  dialog.addEventListener('change', (event) => {
    const { name, value } = event.target;
    if (name === 'paper') {
      draft.paper = value;
      drawPaper();
    }
    const styleKey = { font: 'font', 'text-color': 'color', 'text-align': 'align', pen: 'pen' }[name];
    if (styleKey) setTextStyle(styleKey, value);
  });
  onColorWheel(dialog, 'text-color', (color) => setTextStyle('color', color));
  function setTextStyle(key, value) {
    textStyle[key] = value;
    const selected = layer.selected;
    if (selected?.kind === 'text') {
      Object.assign(selected, textStyle);
      layer.redraw(selected);
    }
  }

  // ---------- Your things ----------
  const cardsBox = dialog.querySelector('[data-list="cards"]');
  cardsBox.append(...cardList.map((card, i) => thingButton(
    'card', imageUrl(card.front), card.back?.text || `Card ${i + 1}`,
    () => layer.add('card', { cardId: card.id }),
  )));
  if (!cardList.length) cardsBox.append(hint('Make a photocard first to put it here.'));

  const merchBox = dialog.querySelector('[data-list="merch"]');
  const MERCH_NAMES = { badge: 'Badge', polaroid: 'Polaroid' };
  merchBox.append(...merchList.map((item, i) => thingButton(
    item.kind,
    item.kind === 'sleeve' ? createCardSleeve(item, cards[item.cardId], { stickers: false }) : imageUrl(item.image),
    `${item.kind === 'sleeve' ? sleeveName(item) : MERCH_NAMES[item.kind] ?? 'Polaroid'} ${i + 1}`,
    () => layer.add('merch', { merchId: item.id }),
  )));
  if (!merchList.length) merchBox.append(hint('Make a badge, polaroid or card sleeve first to put it here.'));

  // A CD from your shelf (in a box only): a copy goes in, its look and songs (cd/songs.js)
  const cdsBox = dialog.querySelector('[data-list="cds"]');
  if (cdsBox) {
    cdsBox.append(...cds.map((cd) => {
      const face = decorateCd(document.createElement('span'), cd, { stickers: false });
      return thingButton('cd', face, `the CD “${cd.name}”`, () => layer.add('cd', { cd: cdCopy(cd) }));
    }));
    if (!cds.length) cdsBox.append(hint('Make a CD player on your shelf first to put a copy of it here.'));
  }

  // picture: an image URL, or a drawing (a sleeve)
  function thingButton(kind, picture, name, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `journal-editor__thing journal-editor__thing--${kind}`;
    btn.setAttribute('aria-label', `Add ${name}`);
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

  // ---------- Stickers and tape ----------
  $('.journal-editor__palette').replaceWith(createStickerPalette(layer, { setBusy, showError, isOpen: () => dialog.isConnected }));

  $('.journal-editor__tapes').addEventListener('click', (event) => {
    const btn = event.target.closest('[data-tape]');
    if (btn) layer.add('tape', { pattern: btn.dataset.tape });
  });

  // ---------- Text ----------
  // With a text selected on the page, the box and choices change it; otherwise they're
  // for the next text you add
  let textWasSelected = false;
  function showTextFor(item) {
    const isText = item?.kind === 'text';
    if (isText) {
      textInput.value = item.text;
      textStyle.font = item.font ?? FONTS[0].value;
      textStyle.color = item.color ?? TEXT_COLORS[0].value;
      textStyle.align = alignOf(item);
      textStyle.pen = penOf(item);
    } else if (textWasSelected) {
      textInput.value = ''; // ready for a new text (not a copy of the one you just left)
    }
    textWasSelected = isText;
    checkTextStyle();
    textInput.setAttribute('aria-label', isText ? 'Change the selected text' : 'Text');
  }

  function checkTextStyle() {
    const font = dialog.querySelector(`input[name="font"][value="${textStyle.font}"]`);
    if (font) font.checked = true;
    showColor(dialog, 'text-color', textStyle.color);
    dialog.querySelector(`input[name="text-align"][value="${textStyle.align}"]`).checked = true;
    dialog.querySelector(`input[name="pen"][value="${textStyle.pen}"]`).checked = true;
  }
  checkTextStyle();

  textInput.addEventListener('input', () => {
    const selected = layer.selected;
    if (selected?.kind !== 'text') return;
    selected.text = textInput.value.slice(0, TEXT_MAX);
    layer.redraw(selected); // an emptied text is left out when the page is saved
  });

  $('.journal-editor__add-text').addEventListener('click', () => {
    const text = textInput.value.slice(0, TEXT_MAX);
    if (!text.trim()) {
      textInput.focus();
      return;
    }
    // Typing changed the selected text already; "Add" always makes a new one
    layer.add('text', { text, ...textStyle });
  });

  // ---------- Save / cancel / delete ----------
  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = !message;
  }

  function setBusy(value) {
    busy = value;
    dialog.querySelectorAll('.workshop__footer button').forEach((b) => { b.disabled = value; });
  }

  // Let go of sticker images that are no longer used (to free memory): after Save, the
  // ones taken off the page; after Cancel, the ones added in this session
  function close(kept) {
    const keep = new Set(kept);
    for (const image of new Set([...startImages, ...stickerImages(draft.items)])) {
      if (!keep.has(image)) releaseImage(image);
    }
    tabs.stop();
    dialog.close();
    dialog.remove();
  }

  $('.workshop__primary').addEventListener('click', async () => {
    if (busy) return;
    setBusy(true);
    showError('');
    try {
      // A copy, so later changes in this (closing) editor can't reach the saved page.
      // Emptied texts are left out.
      const items = [...keptAside, ...draft.items.filter((item) => canShow(item, things))].map((item) => ({ ...item }));
      // (Starting from the page keeps what the editor doesn't change, like box and addedBy)
      await onSave({ ...page, id: draft.id, kind: 'journal', paper: draft.paper, items });
      close(stickerImages(items));
    } catch (err) {
      showError(`Couldn't save the page. ${err.message ?? ''}`.trim());
    } finally {
      setBusy(false);
    }
  });

  $('.journal-editor__delete')?.addEventListener('click', async () => {
    if (busy) return;
    // eslint-disable-next-line no-alert
    if (!confirm(`Delete this ${box === 'letter' ? 'letter' : 'journal page'}? Your cards, badges and polaroids stay in your collection.`)) return;
    setBusy(true);
    showError('');
    try {
      await onDelete();
      close([]);
    } catch (err) {
      showError(`Couldn't delete the page. ${err.message ?? ''}`.trim());
    } finally {
      setBusy(false);
    }
  });

  const cancel = () => { if (!busy) close(startImages); };
  $('.journal-editor__cancel').addEventListener('click', cancel);
  $('.workshop__close').addEventListener('click', cancel);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    cancel();
  });

  document.body.append(dialog);
  dialog.showModal();
  layer.fitAll(); // (texts saved before they were kept on the paper)
  return dialog;
}
