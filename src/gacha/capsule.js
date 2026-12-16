// Opening a capsule from a gacha machine: it comes up big and its two halves twist apart.
// A card or a piece of merch inside pops out and grows (the usual viewer). A letter inside
// is crumpled into a paper ball: tap it and it's smoothed out into the letter (still creased).
// Also All capsules: everything in the machine, the opened ones showing what they were.
// With Reduce Motion nothing twists or flies: each step is just there.
import { createCapsule, capsuleColor } from './GachaDesign.js';
import { openCardViewer } from '../cards/CardViewer.js';
import { openMerchViewer } from '../merch/viewMerch.js';
import { openLetter } from '../box/letter.js';
import { createCard } from '../cards/Card.js';
import { createPiece } from '../journal/JournalPage.js';
import { plural } from '../binder/layout.js';
import { paperBall } from '../decor/crumple.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, reducedMotion.matches ? 0 : ms); });

const whoAdded = (marks, id) => marks?.things?.[id] ?? marks?.pages?.[id] ?? null;

// Show what was in a capsule: a card or merch in its viewer, a letter unfolded.
// capsule: from capsulesOf. from: the element it comes out of. returnFocus: where focus goes
// when it's closed (if not back to `from`, e.g. because that's gone by then).
function showInside(capsule, from, { things, marks, onEditLetter, returnFocus = null }) {
  if (capsule.letter) {
    openLetter(capsule.letter, capsule.index, things, returnFocus ?? from, { onEdit: onEditLetter ? () => onEditLetter(capsule.index) : null, crumpled: true });
    return;
  }
  if (returnFocus) {
    // The viewer grows from where `from` is now, and gives focus back to returnFocus
    const rect = from.getBoundingClientRect();
    from = { getBoundingClientRect: () => rect, isConnected: false, focus: () => returnFocus.focus() };
  }
  const { item } = capsule;
  const who = whoAdded(marks, item.cardId ?? item.merchId);
  const note = who ? `Added by ${who.name}` : '';
  if (item.kind === 'card') {
    const card = things.cards[item.cardId];
    if (card) openCardViewer(card, from, { note });
  } else {
    const thing = things.merch[item.merchId];
    if (thing) openMerchViewer(thing, from, { cards: things.cards, note });
  }
}

// capsule: from capsulesOf. color: its color. from: the capsule in the chute (it grows from
// there). returnFocus: where focus goes afterwards. onOpened(): it's been twisted open
// (counted as opened, even if you close it now).
export function openCapsule(capsule, { color, from = null, returnFocus = null, things, marks = null, onEditLetter = null, onOpened = () => {} }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'gacha-open';
  dialog.setAttribute('aria-label', 'A capsule');
  dialog.innerHTML = `
    <div class="gacha-open__stage">
      <span class="gacha-open__capsule" aria-hidden="true">
        <span class="gacha-open__half gacha-open__half--top"></span>
        <span class="gacha-open__half gacha-open__half--bottom"></span>
      </span>
    </div>
    <p class="gacha-open__hint" aria-live="polite">Twisting it open…</p>
    <button class="toolbar__action gacha-open__close" type="button">Close</button>
  `;
  const $ = (sel) => dialog.querySelector(sel);
  const stage = $('.gacha-open__stage');
  stage.style.setProperty('--c', color);
  let done = false;
  const close = (focus = true) => {
    if (done) return;
    done = true;
    dialog.close();
    dialog.remove();
    if (focus) returnFocus?.focus();
  };
  $('.gacha-open__close').addEventListener('click', () => close());
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  document.body.append(dialog);
  dialog.showModal();

  // It comes up from the chute, then twists open
  const fromRect = from?.getBoundingClientRect();
  const toRect = $('.gacha-open__capsule').getBoundingClientRect();
  if (fromRect?.width && toRect.width && !reducedMotion.matches) {
    const dx = fromRect.left + fromRect.width / 2 - (toRect.left + toRect.width / 2);
    const dy = fromRect.top + fromRect.height / 2 - (toRect.top + toRect.height / 2);
    stage.style.setProperty('--from', `translate(${dx}px, ${dy}px) scale(${fromRect.width / toRect.width})`);
    stage.classList.add('is-rising');
  }

  (async () => {
    await wait(420);
    if (done) return;
    stage.classList.add('is-twisting');
    onOpened();
    await wait(650);
    if (done) return;
    stage.classList.add('is-open');
    if (!capsule.letter) {
      // A card or merch: straight into its viewer, growing out of the capsule
      showInside(capsule, $('.gacha-open__capsule'), { things, marks, onEditLetter, returnFocus });
      close(false); // (the viewer has focus now)
      return;
    }
    // A letter: a crumpled paper ball, to smooth out
    const ball = document.createElement('button');
    ball.type = 'button';
    ball.className = 'paper-ball';
    ball.setAttribute('aria-label', 'Smooth out the paper ball');
    ball.append(paperBall(400, capsule.id)); // (each letter its own crumple)
    stage.append(ball);
    $('.gacha-open__hint').textContent = 'A crumpled letter! Tap it to smooth it out.';
    ball.focus();
    ball.addEventListener('click', async () => {
      ball.disabled = true;
      ball.classList.add('is-smoothing');
      await wait(520);
      if (done) return;
      close(false);
      showInside(capsule, from, { things, marks, onEditLetter, returnFocus });
    }, { once: true });
  })();
  return dialog;
}

// All capsules: a grid of everything in the machine. Opened ones show what they were (tap
// to look again); the rest are still capsules. ＋ Fill and ✉ Letter as on the machine.
export function openAllCapsules({ capsules, opened, things, marks = null, onArrange = null, onNewLetter = null, onEditLetter = null }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'workshop gacha-all';
  dialog.setAttribute('aria-labelledby', 'gacha-all-title');
  dialog.innerHTML = `
    <header class="workshop__header">
      <h2 id="gacha-all-title" class="workshop__title">All capsules</h2>
      <button class="workshop__close" type="button" aria-label="Close">✕</button>
    </header>
    <p class="gacha-all__summary"></p>
    <ul class="gacha-all__grid"></ul>
    <footer class="workshop__footer">
      <button class="workshop__secondary gacha-all__letter" type="button">✉ Letter</button>
      <button class="workshop__primary gacha-all__fill" type="button" aria-label="Fill: put things in or take them out">＋ Fill</button>
    </footer>
  `;
  const $ = (sel) => dialog.querySelector(sel);
  const openCount = capsules.filter((c) => opened.has(c.id)).length;
  let summary = 'Nothing in it yet. Tap ＋ Fill to put things in.';
  if (capsules.length) summary = `${openCount} of ${plural(capsules.length, 'capsule')} opened.${openCount < capsules.length ? ' The rest are still a surprise!' : ''}`;
  $('.gacha-all__summary').textContent = summary;
  $('.gacha-all__grid').append(...capsules.map((capsule) => {
    const li = document.createElement('li');
    li.className = 'gacha-tile';
    if (!opened.has(capsule.id)) {
      li.classList.add('gacha-tile--closed');
      li.setAttribute('aria-label', 'A capsule you haven\'t opened yet');
      li.append(createCapsule(capsuleColor(capsule.id)));
      return li;
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gacha-tile__thing';
    if (capsule.letter) {
      btn.classList.add('gacha-tile__thing--letter');
      btn.textContent = '✉';
      btn.setAttribute('aria-label', `Letter ${capsule.index + 1}`);
    } else if (capsule.item.kind === 'card') {
      const card = things.cards[capsule.item.cardId];
      if (card) btn.append(createCard(card));
      btn.setAttribute('aria-label', 'Look at the card');
    } else {
      const piece = createPiece({ ...capsule.item, x: 0.5, y: 0.5, scale: 1, rotation: 0 }, things);
      if (piece) {
        btn.append(piece);
        btn.setAttribute('aria-label', `Look at ${piece.dataset.name}`);
      }
    }
    btn.addEventListener('click', () => showInside(capsule, btn, { things, marks, onEditLetter: onEditLetter && ((i) => { close(); onEditLetter(i); }) }));
    li.append(btn);
    return li;
  }));
  const close = () => {
    dialog.close();
    dialog.remove();
  };
  const fillBtn = $('.gacha-all__fill');
  fillBtn.hidden = !onArrange;
  fillBtn.addEventListener('click', () => { close(); onArrange(); });
  const letterBtn = $('.gacha-all__letter');
  letterBtn.hidden = !onNewLetter;
  letterBtn.addEventListener('click', () => { close(); onNewLetter(); });
  $('.workshop__close').addEventListener('click', close);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener('click', (event) => { if (event.target === dialog) close(); });
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}
