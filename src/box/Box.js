// An open box on the screen. It starts closed and taped up: pull the tab down the tear line
// (or tap Open) to tear the tape, and the flaps swing open. Inside, your things lie on
// crinkle paper (or bubble wrap, or nothing): tap one to pick it up. The letters are clipped inside the top flap, which
// opens right back like a lid: tap one to unfold it. Close the box and
// it's taped up again (tear it open next time). With Reduce Motion, it opens without moving.
import { openBoxCd } from '../cd/CdPlayer.js';
import { decorateBox, thingsLabel, boxOf, floorToShow } from './BoxDesign.js';
import { floorOf, lettersOf } from '../storage/collection.js';
import { createJournalSurface } from '../journal/JournalPage.js';
import { openCardViewer } from '../cards/CardViewer.js';
import { openMerchViewer } from '../merch/viewMerch.js';
import { openLetter } from './letter.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const OPEN_AT = 0.6; // let go after tearing this far down, and it tears the rest itself

// box.cards / box.merch: { id: thing }, for what's inside.
// startOpen: already open (e.g. after arranging it). toolbarEnd / notice: as in mountBinder.
// onShelf(): back to the shelf. onEditBox(): decorate the outside (while it's closed).
// onArrange(): put things in and move them around. onNewLetter(): write a letter for the box.
// onEditLetter(index): change letter number index (0 = the first). marks: as in mountBinder.
export function mountBox(root, box, { startOpen = false, toolbarEnd = null, notice = null, fadeIn = true, onShelf = null, onEditBox = null, onArrange = null, onNewLetter = null, onEditLetter = null, onReloadSounds = null, marks = null } = {}) {
  const things = { cards: box.cards ?? {}, merch: box.merch ?? {} };
  const view = document.createElement('div');
  view.className = fadeIn ? 'box-view' : 'box-view box-view--still';
  view.innerHTML = `
    <header class="toolbar">
      <span class="toolbar__start">
        <button class="toolbar__shelf" type="button">‹ Shelf</button>
        <button class="toolbar__action toolbar__edit" type="button" aria-label="Decorate the box">✎ Edit</button>
      </span>
      <span class="toolbar__title"></span>
      <span></span>
    </header>
    <div class="box-stage">
      <div class="box-scene">
        <div class="box-inside">
          <div class="box-floor"></div>
          <span class="box-wall box-wall--top" aria-hidden="true"></span>
          <span class="box-wall box-wall--left" aria-hidden="true"></span>
          <span class="box-wall box-wall--right" aria-hidden="true"></span>
          <span class="box-wall box-wall--bottom" aria-hidden="true"></span>
        </div>
        ${['top', 'bottom', 'left', 'right'].map((side) => `<div class="box-flap box-flap--${side}"><span class="box-flap__front" aria-hidden="true"></span><span class="box-flap__back"></span><span class="box-flap__edge" aria-hidden="true"></span></div>`).join('')}
        <span class="box-tear" aria-hidden="true"></span>
        <button class="box-seal" type="button"></button>
      </div>
    </div>
    <div class="box-actions">
      <div class="box-actions__closed">
        <p class="box-actions__hint">Pull the tab down to tear it open</p>
        <button class="toolbar__action toolbar__action--primary box-actions__open" type="button">✂ Open</button>
      </div>
      <div class="box-actions__opened">
        <button class="toolbar__action box-actions__arrange" type="button">✎ Arrange</button>
        <button class="toolbar__action box-actions__letter" type="button">✉ Letter</button>
        <button class="toolbar__action box-actions__close" type="button">Close box</button>
      </div>
    </div>
  `;
  const $ = (sel) => view.querySelector(sel);
  $('.toolbar__title').textContent = box.name; // plain text, never HTML
  if (toolbarEnd) $('.toolbar').lastElementChild.replaceWith(toolbarEnd);
  if (notice) $('.toolbar').after(notice);
  const scene = $('.box-scene');
  scene.style.setProperty('--box-color', boxOf(box).color);
  const seal = $('.box-seal');
  seal.setAttribute('aria-label', `Tear open the box: ${box.name}`);

  // The outside, on the flaps: each long flap shows its half (cut along the middle), so the
  // tape and anything stuck across the middle are split when it opens
  const count = thingsLabel(box);
  for (const side of ['left', 'right']) {
    const face = document.createElement('div');
    decorateBox(face, box, { count });
    $(`.box-flap--${side} .box-flap__front`).append(face);
  }

  // The inside: the bottom with everything on it, and the folded letters
  const surface = createJournalSurface(floorToShow(box), things);
  for (const thing of surface.querySelectorAll('[data-card-id], [data-merch-id], [data-cd-item]')) {
    const piece = thing.closest('.piece');
    thing.tabIndex = -1;
    thing.setAttribute('role', 'button');
    thing.setAttribute('aria-label', `Pick up ${piece.dataset.name}`);
    const who = marks?.things?.[thing.dataset.cardId ?? thing.dataset.merchId];
    if (who) piece.append(markDot(who));
  }
  marks?.chips?.(surface); // (how many reactions and comments each has: M26)
  $('.box-floor').append(surface);
  const letters = lettersOf(box);
  const clipped = document.createElement('div');
  clipped.className = 'box-letters';
  $('.box-flap--top .box-flap__back').append(clipped);
  clipped.append(...letters.map((page, i) => {
    const letter = document.createElement('button');
    letter.type = 'button';
    letter.className = 'box-letter';
    letter.tabIndex = -1;
    letter.setAttribute('aria-label', `Unfold letter ${i + 1}`);
    // Clipped in a row across the lid, three at a time; more go on top, each row a little
    // lower and further over, so every letter still shows a bit to tap (a new spot for 20 rows)
    const layer = Math.floor(i / 3);
    letter.style.left = `${6 + (i % 3) * 31 + (layer % 4) * 2.5}%`;
    letter.style.top = `${14 + (layer % 5) * 7}%`;
    letter.style.setProperty('--turn', `${[-5, 3, -2, 6, -4][i % 5]}deg`);
    const clip = document.createElement('span');
    clip.className = 'box-letter__clip';
    clip.setAttribute('aria-hidden', 'true');
    letter.append(clip);
    const who = marks?.pages?.[page.id]; // a friend's letter has a dot in their color
    if (who) {
      letter.append(markDot(who));
      letter.setAttribute('aria-label', `Unfold letter ${i + 1}, from ${who.name}`);
    }
    letter.addEventListener('click', () => openLetter(page, i, things, letter, { onEdit: onEditLetter ? () => onEditLetter(i) : null }));
    return letter;
  }));
  if (!countAll()) {
    const empty = document.createElement('p');
    empty.className = 'box-empty';
    empty.textContent = 'Empty! Tap ✎ Arrange to put things in.';
    $('.box-inside').append(empty);
  }
  function countAll() {
    return floorOf(box).items.length + letters.length;
  }

  // ---------- Open and close ----------
  let open = false;
  let tear = 0; // how far down the tape is torn (0–1)
  const setTear = (value) => {
    tear = value;
    scene.style.setProperty('--tear', tear.toFixed(3));
  };

  function setOpen(value, { animate = true } = {}) {
    open = value;
    scene.classList.toggle('is-still', !animate);
    scene.classList.toggle('is-open', open);
    view.classList.toggle('is-open', open);
    $('.box-actions__closed').hidden = open;
    $('.box-actions__opened').hidden = !open;
    $('.toolbar__edit').hidden = open || !onEditBox;
    seal.hidden = open;
    // Inside things can be reached only while it's open
    for (const el of view.querySelectorAll('.box-inside [role="button"], .box-letter')) el.tabIndex = open ? 0 : -1;
    $('.box-inside').inert = !open;
    clipped.inert = !open;
    if (!open) setTear(0); // taped up again
  }

  // Tear the rest of the way (quickly), then open
  function tearOpen() {
    if (open) return;
    if (reducedMotion.matches) {
      setTear(1);
      setOpen(true);
      return;
    }
    const from = tear;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / 380);
      setTear(from + (1 - from) * t);
      if (t < 1) requestAnimationFrame(step);
      else setOpen(true);
    };
    requestAnimationFrame(step);
  }

  // Pulling the tab: press on the tape (a finger's width either side of the middle) and drag
  // down. A tap anywhere on the box opens it too.
  let pull = null;
  scene.addEventListener('pointerdown', (event) => {
    if (open || event.button > 0) return;
    const r = scene.getBoundingClientRect();
    const onTape = Math.abs(event.clientX - (r.left + r.width / 2)) <= Math.max(r.width * 0.12, 22);
    pull = { id: event.pointerId, top: r.top, height: r.height, startY: event.clientY, start: tear, moved: false, onTape };
    try { scene.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }
    event.preventDefault();
  });
  scene.addEventListener('pointermove', (event) => {
    if (!pull || event.pointerId !== pull.id) return;
    const down = (event.clientY - pull.startY) / pull.height;
    if (Math.abs(event.clientY - pull.startY) > 6) pull.moved = true;
    if (pull.onTape) setTear(Math.min(1, Math.max(pull.start, pull.start + down)));
  });
  const letGo = (event) => {
    if (!pull || event.pointerId !== pull.id) return;
    const moved = pull.moved;
    pull = null;
    if (tear >= OPEN_AT || !moved) tearOpen(); // torn far enough, or a tap
    else setTear(0);
  };
  scene.addEventListener('pointerup', letGo);
  scene.addEventListener('pointercancel', (event) => {
    if (pull && event.pointerId === pull.id) { pull = null; setTear(0); }
  });
  seal.addEventListener('click', (event) => {
    if (event.detail === 0) tearOpen(); // keyboard / VoiceOver (a pointer is handled above)
  });

  $('.box-actions__open').addEventListener('click', tearOpen);
  $('.box-actions__close').addEventListener('click', () => {
    setOpen(false);
    seal.focus();
  });
  const arrangeBtn = $('.box-actions__arrange');
  arrangeBtn.hidden = !onArrange;
  arrangeBtn.addEventListener('click', () => onArrange?.());
  const letterBtn = $('.box-actions__letter');
  letterBtn.hidden = !onNewLetter;
  letterBtn.addEventListener('click', () => onNewLetter?.());
  $('.toolbar__shelf').hidden = !onShelf;
  $('.toolbar__shelf').addEventListener('click', () => onShelf?.());
  $('.toolbar__edit').addEventListener('click', () => { if (!open) onEditBox?.(); });

  // ---------- Picking things up ----------
  function pickUp(el) {
    if ('cdItem' in el.dataset) { // a CD: its little player (M27)
      const item = floorToShow(box).items.find((i) => i.kind === 'cd' && (i.id ?? '') === el.dataset.cdItem);
      if (item) openBoxCd(item, el, { onReloadSounds });
      return;
    }
    const who = marks?.things?.[el.dataset.cardId ?? el.dataset.merchId];
    const note = who ? `Added by ${who.name}` : '';
    if (el.dataset.cardId) {
      const card = things.cards[el.dataset.cardId];
      if (card) openCardViewer(card, el, { note });
    } else {
      const item = things.merch[el.dataset.merchId];
      if (item) openMerchViewer(item, el, { cards: things.cards, note });
    }
  }
  const PICKABLE = '.box-floor [data-card-id], .box-floor [data-merch-id], .box-floor [data-cd-item]';
  $('.box-inside').addEventListener('click', (event) => {
    if (!open) return;
    const el = event.target.closest?.(PICKABLE);
    if (el) pickUp(el);
  });
  $('.box-inside').addEventListener('keydown', (event) => {
    if (!open || (event.key !== 'Enter' && event.key !== ' ')) return;
    const el = event.target.closest?.(PICKABLE);
    if (el) {
      event.preventDefault();
      pickUp(el);
    }
  });

  root.replaceChildren(view);
  setOpen(startOpen, { animate: false });
  if (startOpen) setTear(1);
  requestAnimationFrame(() => scene.classList.remove('is-still'));

  return {
    get page() { return open ? 1 : 0; }, // (1: open, so it stays open when drawn again)
    get lastPage() { return open ? 1 : 0; },
    get isOpen() { return open; },
    open: tearOpen,
    destroy() {
      view.remove();
    },
  };
}

function markDot(who) {
  const dot = document.createElement('span');
  dot.className = 'added-by';
  dot.style.setProperty('--who', who.color);
  dot.title = `Added by ${who.name}`; // (plain text)
  dot.setAttribute('aria-hidden', 'true');
  return dot;
}
