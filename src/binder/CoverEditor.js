// Design your binder's cover: name and font (or a magazine cover), the binder's parts (a
// button strap, metal corners, shoelaces, earphones, a belt, a zipper), material, color,
// background (your photo or a scene), pattern and border, a window with one of your cards,
// and stickers. A live preview at the top; Save keeps it, Cancel doesn't.
import {
  decorateCover, coverOf, placeTitle, placeMagazine, magShiftOf, isMagazine, magazineLines,
  MATERIALS, COVER_COLORS, COVER_PATTERNS, COVER_BORDERS, FONTS, WINDOW_SHAPES, TITLE_SIZE, MAGAZINE_STYLES, LINE_MAX, COVER_PARTS, COVER_SCENES,
} from './CoverDesign.js';
import { createStickerLayer } from '../decor/StickerLayer.js';
import { createStickerPalette } from '../decor/stickerPalette.js';
import { addEditorTabs } from '../decor/editorTabs.js';
import { stickerImages } from '../decor/stickers.js';
import { imageUrl, releaseImage } from '../cards/imageUrls.js';
import { countCards, plural } from './layout.js';
import { loadImage, unloadImage, shrinkSource } from '../workshop/imageTools.js';

const NAME_MAX = 40;

// onSave({ name, cover, layout }) must save it (and may throw if saving fails).
// isNew: a binder that's being made (its pockets, 2×2 or 3×3, can be chosen only now).
export function openCoverEditor({ binder, cards = {}, onSave, isNew = false }) {
  // Work on a copy; nothing changes until Save
  const start = coverOf(binder);
  const cardList = Object.values(cards).filter((c) => c.front).sort((a, b) => a.createdAt - b.createdAt);
  // A window card that has since been deleted counts as no window
  const startWindow = start.window && cards[start.window.cardId] ? { ...start.window } : null;
  const draft = {
    name: binder.name,
    layout: binder.layout ?? '2x2',
    cover: {
      ...start, title: { ...start.title }, window: startWindow, stickers: start.stickers.map((s) => ({ ...s })),
      parts: { ...start.parts }, background: start.background ? { ...start.background } : null,
    },
  };
  const cardCount = plural(binder.pages ? countCards(binder) : 0, 'card');
  // Your own pictures on the cover: sticker images and a background photo
  const imagesOf = (cover) => [...stickerImages(cover.stickers), ...(cover.background?.kind === 'photo' ? [cover.background.image] : [])];
  const startImages = new Set(imagesOf(start));
  const droppedImages = new Set(); // background photos you've since swapped for another

  const dialog = document.createElement('dialog');
  dialog.className = 'workshop cover-editor';
  dialog.setAttribute('aria-labelledby', 'cover-editor-title');
  dialog.innerHTML = `
    <header class="workshop__header">
      <h2 id="cover-editor-title" class="workshop__title">${isNew ? 'New binder' : 'Edit cover'}</h2>
      <button class="workshop__close" type="button" aria-label="Close">✕</button>
    </header>
    <div class="cover-editor__body">
      <div class="cover-editor__stage">
        <div class="cover-editor__preview"><div class="cover-editor__design"></div></div>
        <div class="cover-editor__sticker-tools"></div>
      </div>
      <div class="cover-editor__controls">
        <section class="cover-editor__panel" data-tab="Title">
          <label class="workshop__text">
            <span>Name</span>
            <input type="text" name="name" maxlength="${NAME_MAX}" autocomplete="off">
          </label>
          ${isNew ? `<fieldset class="patterns">
            <legend>Pockets</legend>
            <label class="pattern"><input type="radio" name="layout" value="2x2"><span>2 × 2 <small>(4 a page)</small></span></label>
            <label class="pattern"><input type="radio" name="layout" value="3x3"><span>3 × 3 <small>(9 a page)</small></span></label>
          </fieldset>` : ''}
          <p class="workshop__hint cover-editor__drag-hint">Drag the title on the cover to move it</p>
          <label class="workshop__zoom">
            <span>Title size</span>
            <input type="range" name="title-size" min="${TITLE_SIZE.min}" max="${TITLE_SIZE.max}" step="0.05">
          </label>
          <fieldset class="patterns fonts">
            <legend>Font <small class="cover-editor__font-note">(the magazine style picks its own)</small></legend>
            ${FONTS.map((f) => `
              <label class="pattern"><input type="radio" name="font" value="${f.value}"><span style="font-family:${f.css.replace(/"/g, '&quot;')}">${f.name}</span></label>`).join('')}
          </fieldset>
          <fieldset class="patterns cover-editor__magazines">
            <legend>Magazine cover <small>(your window card becomes the cover photo)</small></legend>
            <label class="pattern"><input type="radio" name="titleStyle" value="simple"><span>None</span></label>
            ${MAGAZINE_STYLES.map((t) => `
              <label class="pattern"><input type="radio" name="titleStyle" value="${t.value}"><span>${t.name}</span></label>`).join('')}
          </fieldset>
          <div class="cover-editor__magazine-lines">
            <label class="workshop__text">
              <span>Small line</span>
              <input type="text" name="issue" maxlength="${LINE_MAX}" autocomplete="off">
            </label>
            <label class="workshop__text">
              <span>Cover line</span>
              <input type="text" name="headline" maxlength="${LINE_MAX}" autocomplete="off">
            </label>
          </div>
        </section>
        <section class="cover-editor__panel" data-tab="Parts">
          <fieldset class="cover-editor__parts">
            <legend>Parts <small>(tap to put on or take off, as many as you like)</small></legend>
            <div class="cover-parts">
              ${COVER_PARTS.map((p) => `
                <button type="button" class="cover-part-choice" data-part="${p.value}" aria-pressed="false">
                  <span class="cover-part-choice__cover"></span><span class="cover-part-choice__name">${p.name}</span>
                </button>`).join('')}
            </div>
            ${COVER_PARTS.map((p) => `
              <fieldset class="patterns cover-part-colors" data-part-colors="${p.value}" hidden>
                <legend>${p.name}</legend>
                ${p.colors.map((c) => `
                  <label class="pattern"><input type="radio" name="part-${p.value}" value="${c.value}"><span>${c.name}</span></label>`).join('')}
              </fieldset>`).join('')}
          </fieldset>
        </section>
        <section class="cover-editor__panel" data-tab="Look">
          <fieldset class="patterns">
            <legend>Material</legend>
            ${MATERIALS.map((m) => `
              <label class="pattern"><input type="radio" name="material" value="${m.value}"><span>${m.name}</span></label>`).join('')}
          </fieldset>
          <fieldset class="swatches">
            <legend>Color</legend>
            ${COVER_COLORS.map((c) => `
              <label class="swatch" style="--swatch:${c.value}">
                <input type="radio" name="color" value="${c.value}">
                <span class="visually-hidden">${c.name}</span>
              </label>`).join('')}
            <label class="swatch swatch--custom" title="Any color">
              <input type="color" name="custom-color" aria-label="Any color">
            </label>
          </fieldset>
          <fieldset class="patterns cover-editor__backgrounds">
            <legend>Background <small>(on clear plastic: the sheet inside)</small></legend>
            <label class="pattern"><input type="radio" name="background" value=""><span>None</span></label>
            <label class="pattern cover-editor__photo-choice" hidden><input type="radio" name="background" value="photo"><span>Your photo</span></label>
            ${COVER_SCENES.map((b) => `
              <label class="pattern"><input type="radio" name="background" value="${b.value}"><span>${b.name}</span></label>`).join('')}
            <label class="workshop__secondary cover-editor__photo-button">
              ＋ Your photo
              <input type="file" accept="image/*" class="visually-hidden" name="background-photo">
            </label>
          </fieldset>
          <fieldset class="patterns cover-editor__patterns">
            <legend>Pattern</legend>
            ${COVER_PATTERNS.map((p) => `
              <label class="pattern"><input type="radio" name="pattern" value="${p.value}"><span>${p.label}</span></label>`).join('')}
          </fieldset>
          <fieldset class="patterns cover-editor__borders">
            <legend>Border</legend>
            ${COVER_BORDERS.map((b) => `
              <label class="pattern"><input type="radio" name="border" value="${b.value}"><span>${b.name}</span></label>`).join('')}
          </fieldset>
        </section>
        <section class="cover-editor__panel" data-tab="Window">
          <fieldset class="cover-editor__window">
            <legend>Window <small class="cover-editor__window-note">(on a magazine: the cover photo)</small></legend>
            <div class="cover-editor__cards" role="radiogroup" aria-label="Card in the window"></div>
            <div class="patterns window-shapes">
              ${WINDOW_SHAPES.map((w) => `
                <label class="pattern"><input type="radio" name="shape" value="${w.value}"><span>${w.name}</span></label>`).join('')}
            </div>
          </fieldset>
        </section>
        <section class="cover-editor__panel" data-tab="Stickers">
          <fieldset class="cover-editor__stickers">
            <legend>Stickers <small>(tap to add, then drag on the cover)</small></legend>
            <div class="cover-editor__palette"></div>
          </fieldset>
        </section>
      </div>
    </div>
    <p class="workshop__error" role="alert" hidden></p>
    <footer class="workshop__footer">
      <button class="workshop__secondary cover-editor__cancel" type="button">Cancel</button>
      <button class="workshop__primary" type="button">${isNew ? 'Make binder' : 'Save cover'}</button>
    </footer>
  `;
  const $ = (sel) => dialog.querySelector(sel);
  const preview = $('.cover-editor__preview');
  const design = $('.cover-editor__design');
  const errorEl = $('.workshop__error');
  let busy = false;

  // ---------- Preview ----------
  function drawDesign() {
    design.className = 'cover-editor__design';
    design.replaceChildren();
    // Stickers are drawn by the sticker layer on top, so they can be moved
    // (with the card count, as on the binder, so a magazine's small line is as long as there)
    decorateCover(design, { name: draft.name || ' ', createdAt: binder.createdAt, cover: { ...draft.cover, stickers: [] } }, cards, { count: cardCount });
    // The title can be moved: dragged, or with the arrow keys (on a magazine: its name)
    const handle = titleHandle();
    handle.tabIndex = 0;
    handle.setAttribute('role', 'button');
    handle.setAttribute('aria-label', `${draft.name}. Title: drag, or use the arrow keys, to move it`);
    moveTitle(0, 0); // a longer name or another style may have pushed it past an edge
  }

  // What you grab to move the title: the title, or on a magazine its name (the masthead)
  function titleHandle() {
    return isMagazine(draft.cover) ? design.querySelector('.cover-design__mast') : design.querySelector('.cover-design__label');
  }
  // The parts that move together, each as drawn now: the title; on a magazine its name and,
  // where it sits under the name, the small line (just their words: their boxes can be as
  // wide as the cover)
  function titleParts() {
    if (!isMagazine(draft.cover)) return [design.querySelector('.cover-design__label').getBoundingClientRect()];
    return ['.cover-design__mast', '.cover-design__issue--follows'].map((sel) => {
      const el = design.querySelector(sel);
      if (!el) return null;
      const range = document.createRange();
      range.selectNodeContents(el);
      const r = range.getBoundingClientRect();
      return r.width ? r : el.getBoundingClientRect();
    }).filter((r) => r?.width);
  }

  // ---------- Moving the title ----------
  // The sticker layer sits on top, so catch presses on the title before it does. A finger
  // is bigger than a mouse: a press a little outside the title still grabs it.
  const SLOP = 12;
  let titleDrag = null;
  preview.addEventListener('pointerdown', (event) => {
    if (event.target.closest('.sticker')) return; // a sticker on top of the title is moved instead
    const slop = event.pointerType === 'mouse' ? 0 : SLOP;
    const onTitle = titleParts().some((r) => event.clientX >= r.left - slop && event.clientX <= r.right + slop
      && event.clientY >= r.top - slop && event.clientY <= r.bottom + slop);
    if (!onTitle) return;
    event.stopPropagation();
    event.preventDefault();
    titleDrag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    preview.classList.add('is-moving-title');
    try { preview.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }
  }, { capture: true });
  preview.addEventListener('pointermove', (event) => {
    if (!titleDrag || event.pointerId !== titleDrag.id) return;
    event.stopPropagation();
    const r = preview.getBoundingClientRect();
    moveTitle((event.clientX - titleDrag.x) / r.width, (event.clientY - titleDrag.y) / r.height);
    titleDrag.x = event.clientX;
    titleDrag.y = event.clientY;
  }, { capture: true });
  const endTitleDrag = (event) => {
    if (!titleDrag || event.pointerId !== titleDrag.id) return;
    event.stopPropagation();
    titleDrag = null;
    preview.classList.remove('is-moving-title');
  };
  preview.addEventListener('pointerup', endTitleDrag, { capture: true });
  preview.addEventListener('pointercancel', endTitleDrag, { capture: true });

  design.addEventListener('keydown', (event) => {
    if (event.target !== titleHandle()) return;
    const step = event.shiftKey ? 0.05 : 0.01;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (!moves[event.key]) return;
    event.preventDefault();
    moveTitle(...moves[event.key]);
  });

  // Move the title by part of the cover's width (dx) and height (dy), keeping all of it on
  // the cover (if it's bigger than the cover one way, it's centred that way)
  function moveTitle(dx, dy) {
    const box = preview.getBoundingClientRect();
    const parts = titleParts();
    if (!box.width || !parts.length) return; // not drawn yet
    const limit = (want, lows, highs) => {
      const low = Math.max(...lows); // how far it can go back before an edge leaves the cover
      const high = Math.min(...highs); // and forward
      return low > high ? (low + high) / 2 : Math.min(Math.max(want, low), high);
    };
    const fx = limit(dx * box.width, parts.map((r) => box.left - r.left), parts.map((r) => box.right - r.right));
    const fy = limit(dy * box.height, parts.map((r) => box.top - r.top), parts.map((r) => box.bottom - r.bottom));
    if (Math.abs(fx) < 0.01 && Math.abs(fy) < 0.01) return;
    if (isMagazine(draft.cover)) {
      // A magazine's name moves from where the style puts it (in cover widths)
      const shift = magShiftOf(draft.cover);
      draft.cover.magShift = { x: shift.x + fx / box.width, y: shift.y + fy / box.width };
      placeMagazine(design.querySelector('.cover-design__label'), draft.cover);
      return;
    }
    const t = draft.cover.title;
    t.x += fx / box.width;
    t.y += fy / box.height;
    placeTitle(design.querySelector('.cover-design__label'), t);
  }

  const stickerLayer = createStickerLayer(preview, draft.cover.stickers);
  $('.cover-editor__sticker-tools').append(stickerLayer.tools);

  // ---------- Settings ----------
  const nameInput = $('input[name="name"]');
  nameInput.value = draft.name;
  nameInput.addEventListener('input', () => {
    draft.name = nameInput.value.slice(0, NAME_MAX);
    drawDesign();
  });

  function check(name, value) {
    const input = dialog.querySelector(`input[name="${name}"][value="${value}"]`);
    if (input) input.checked = true;
    else dialog.querySelectorAll(`input[name="${name}"]`).forEach((i) => { i.checked = false; });
  }
  // Show the draft's settings in the controls
  function showSettings() {
    check('font', draft.cover.font);
    check('titleStyle', draft.cover.titleStyle);
    $('input[name="issue"]').value = draft.cover.issue;
    $('input[name="headline"]').value = draft.cover.headline;
    showMagazineParts();
    check('material', draft.cover.material);
    check('color', draft.cover.color);
    check('pattern', draft.cover.pattern);
    check('border', draft.cover.border);
    showBackground();
    showParts();
    $('input[name="title-size"]').value = draft.cover.title.size;
    $('input[name="custom-color"]').value = toHex(draft.cover.color);
  }
  // A magazine: its small lines (empty: made up, shown as the hint), no dragging the title,
  // no font choice, and the window card is the cover photo (no window shape)
  function showMagazineParts() {
    const magazine = isMagazine(draft.cover);
    const auto = magazineLines({ name: draft.name, createdAt: binder.createdAt }, { ...draft.cover, issue: '', headline: '' });
    $('input[name="issue"]').placeholder = auto.issue;
    $('input[name="headline"]').placeholder = auto.headline;
    $('.cover-editor__magazine-lines').hidden = !magazine;
    $('.cover-editor__window-note').hidden = !magazine;
    $('.fonts').disabled = magazine;
    $('.window-shapes').hidden = !draft.cover.window || magazine;
  }
  // Parts: each a button showing a little cover with just that part; pressed = on. When
  // it's on, its colors show under the buttons.
  function showParts() {
    for (const button of dialog.querySelectorAll('.cover-part-choice')) {
      const part = button.dataset.part;
      const on = part in draft.cover.parts;
      button.setAttribute('aria-pressed', String(on));
      dialog.querySelector(`[data-part-colors="${part}"]`).hidden = !on;
      if (on) check(`part-${part}`, draft.cover.parts[part]);
    }
  }
  for (const button of dialog.querySelectorAll('.cover-part-choice')) {
    const part = COVER_PARTS.find((p) => p.value === button.dataset.part);
    decorateCover(button.querySelector('.cover-part-choice__cover'), { name: '', cover: { material: 'pastel', color: '#e6e0ec', parts: { [part.value]: part.colors[0].value } } });
    button.addEventListener('click', () => {
      if (part.value in draft.cover.parts) delete draft.cover.parts[part.value];
      else draft.cover.parts[part.value] = part.colors[0].value;
      showParts();
      drawDesign();
    });
  }

  // Background: none, a scene, or your photo (made smaller, kept on this phone like your
  // cards). The last photo you picked stays a choice while the editor is open.
  let lastPhoto = draft.cover.background?.kind === 'photo' ? draft.cover.background.image : null;
  function showBackground() {
    const bg = draft.cover.background;
    $('.cover-editor__photo-choice').hidden = !lastPhoto;
    check('background', !bg ? '' : bg.kind === 'photo' ? 'photo' : bg.value);
  }
  $('input[name="background-photo"]').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // (the same photo can be picked again)
    if (!file || busy) return;
    setBusy(true);
    showError('');
    let img;
    try {
      img = await loadImage(file);
      const photo = await shrinkSource(img);
      if (!dialog.isConnected) return;
      if (lastPhoto && lastPhoto !== photo) droppedImages.add(lastPhoto);
      lastPhoto = photo;
      draft.cover.background = { kind: 'photo', image: photo };
      showBackground();
      drawDesign();
    } catch {
      showError("Couldn't use that photo. Try another one.");
    } finally {
      if (img) unloadImage(img);
      setBusy(false);
    }
  });

  check('layout', draft.layout);
  check('shape', draft.cover.window?.shape ?? 'rounded');
  showSettings();
  $('input[name="title-size"]').addEventListener('input', (event) => {
    draft.cover.title.size = Number(event.target.value);
    placeTitle(design.querySelector('.cover-design__label'), draft.cover.title);
    moveTitle(0, 0); // bigger: keep it on the cover
  });

  dialog.addEventListener('change', (event) => {
    const { name, value } = event.target;
    if (name === 'layout') draft.layout = value;
    if (name === 'font') draft.cover.font = value;
    if (name === 'material') draft.cover.material = value;
    if (name === 'background') {
      if (!value) draft.cover.background = null;
      else if (value !== 'photo') draft.cover.background = { kind: 'scene', value };
      else if (lastPhoto) draft.cover.background = { kind: 'photo', image: lastPhoto };
    }
    if (name.startsWith('part-')) draft.cover.parts[name.slice(5)] = value;
    if (name === 'pattern') draft.cover.pattern = value;
    if (name === 'border') draft.cover.border = value;
    if (name === 'titleStyle') {
      draft.cover.titleStyle = value;
      delete draft.cover.magShift; // each magazine puts its name in its own spot: start there
      showMagazineParts();
    }
    if (name === 'color' || name === 'custom-color') {
      draft.cover.color = value;
      if (name === 'custom-color') dialog.querySelectorAll('input[name="color"]').forEach((i) => { i.checked = false; });
    }
    if (name === 'shape' && draft.cover.window) draft.cover.window.shape = value;
    drawDesign();
  });
  for (const name of ['issue', 'headline']) {
    $(`input[name="${name}"]`).addEventListener('input', (event) => {
      draft.cover[name] = event.target.value.slice(0, LINE_MAX);
      drawDesign();
    });
  }
  $('input[name="custom-color"]').addEventListener('input', (event) => {
    draft.cover.color = event.target.value;
    drawDesign();
  });

  // Window: none, or one of your cards. Choosing one updates the buttons in place, so
  // keyboard / VoiceOver focus stays where it is.
  const cardsBox = $('.cover-editor__cards');
  function markCardChoice() {
    const current = draft.cover.window?.cardId ?? '';
    cardsBox.querySelectorAll('[role="radio"]').forEach((b) => {
      b.setAttribute('aria-checked', String((b.dataset.cardId ?? '') === current));
    });
    $('.window-shapes').hidden = !draft.cover.window || isMagazine(draft.cover);
  }
  function drawCardChoices() {
    const current = draft.cover.window?.cardId ?? null;
    const none = document.createElement('button');
    none.type = 'button';
    none.className = 'cover-editor__card cover-editor__card--none';
    none.setAttribute('role', 'radio');
    none.setAttribute('aria-checked', String(!current));
    none.textContent = 'None';
    none.addEventListener('click', () => {
      draft.cover.window = null;
      markCardChoice();
      drawDesign();
    });
    const items = cardList.map((card, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cover-editor__card';
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(card.id === current));
      btn.setAttribute('aria-label', card.back?.text || `Card ${i + 1}`);
      btn.dataset.cardId = card.id;
      const img = document.createElement('img');
      img.alt = '';
      img.src = imageUrl(card.front);
      btn.append(img);
      btn.addEventListener('click', () => {
        const shape = dialog.querySelector('input[name="shape"]:checked')?.value ?? 'rounded';
        draft.cover.window = { cardId: card.id, shape };
        markCardChoice();
        drawDesign();
      });
      return btn;
    });
    cardsBox.replaceChildren(none, ...items);
    if (!cardList.length) {
      const hint = document.createElement('p');
      hint.className = 'workshop__hint';
      hint.textContent = 'Make a photocard first to show it in the window.';
      cardsBox.append(hint);
    }
    $('.window-shapes').hidden = !draft.cover.window || isMagazine(draft.cover);
  }

  // Stickers
  $('.cover-editor__palette').replaceWith(createStickerPalette(stickerLayer, { setBusy, showError, isOpen: () => dialog.isConnected }));

  // ---------- Tabs (phones) ----------
  // The groups: Title, Parts, Look, Window, Stickers
  const tabs = addEditorTabs(dialog, { label: 'Cover settings' });

  // ---------- Save / cancel ----------
  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = !message;
  }

  function setBusy(value) {
    busy = value;
    dialog.querySelectorAll('.workshop__footer button').forEach((b) => { b.disabled = value; });
  }

  // Let go of your pictures that are no longer used (to free memory): after Save, the ones
  // taken off the cover; after Cancel, the ones added in this session
  function close(saved = false) {
    const kept = new Set(imagesOf(saved ? draft.cover : start));
    const all = new Set([...startImages, ...droppedImages, ...imagesOf(draft.cover), ...(lastPhoto ? [lastPhoto] : [])]);
    for (const image of all) if (!kept.has(image)) releaseImage(image);
    tabs.stop();
    dialog.close();
    dialog.remove();
  }

  $('.workshop__primary').addEventListener('click', async () => {
    if (busy) return;
    setBusy(true);
    showError('');
    try {
      // A copy, so later changes in this (closing) editor can't reach the saved cover
      const cover = {
        ...draft.cover, title: { ...draft.cover.title }, window: draft.cover.window ? { ...draft.cover.window } : null,
        stickers: draft.cover.stickers.map((s) => ({ ...s })), parts: { ...draft.cover.parts },
        background: draft.cover.background ? { ...draft.cover.background } : null,
      };
      await onSave({ name: draft.name.trim() || binder.name, cover, layout: draft.layout });
      close(true);
    } catch (err) {
      showError(`Couldn't save the cover. ${err.message ?? ''}`.trim());
    } finally {
      setBusy(false);
    }
  });
  $('.cover-editor__cancel').addEventListener('click', () => { if (!busy) close(); });
  $('.workshop__close').addEventListener('click', () => { if (!busy) close(); });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    if (!busy) close();
  });

  document.body.append(dialog);
  drawDesign();
  drawCardChoices();
  dialog.showModal();
  return dialog;
}

// <input type="color"> only takes #rrggbb
function toHex(color) {
  return /^#[0-9a-f]{6}$/i.test(color) ? color : '#f2b8cc';
}

