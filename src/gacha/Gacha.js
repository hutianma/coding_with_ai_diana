// A gacha machine on the screen. Turn the knob (drag it round, or tap it): the capsules in
// the dome jiggle and one rolls out of the chute. Tap it to twist it open (capsule.js). Each
// capsule comes out once, in a random order; when they've all been opened, Refill puts them
// back. Which ones you've opened is kept on this phone only (friends sharing the machine
// each play their own). With Reduce Motion nothing shakes or rolls: the capsule is just there.
import { decorateGacha, capsulesOf, gachaOf, capsuleColor, createCapsule, fillDome } from './GachaDesign.js';
import { openCapsule, openAllCapsules } from './capsule.js';
import { remember, recall } from '../storage/db.js';
import { plural } from '../binder/layout.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const TURN_TO_DROP = 300; // turning the knob this far (degrees) drops a capsule

// The capsules you've opened in a machine (on this phone): a Set of capsule ids. (Kept here
// too, for when the browser doesn't keep it, e.g. in tests.)
const openedCache = new Map();
// The capsule waiting in each machine's chute (its id), so it's still there when the machine
// is drawn again (e.g. a friend's change came in)
const inChute = new Map();
export function openedIn(machine) {
  if (!openedCache.has(machine.id)) {
    let list = [];
    try { list = JSON.parse(recall(`gacha:${machine.id}`) ?? '[]'); } catch { /* start again */ }
    openedCache.set(machine.id, new Set(Array.isArray(list) ? list : []));
  }
  return openedCache.get(machine.id);
}
function saveOpened(machine, opened) {
  openedCache.set(machine.id, opened);
  remember(`gacha:${machine.id}`, JSON.stringify([...opened]));
}

// machine.cards / machine.merch: { id: thing }, for what's inside. toolbarEnd / notice: as
// in mountBinder. onShelf(): back to the shelf. onEditBox(): decorate the machine.
// onArrange(): put things in and take them out. onNewLetter(): write a letter for it.
// onEditLetter(index): change letter number index. marks: as in mountBinder.
export function mountGacha(root, machine, { toolbarEnd = null, notice = null, fadeIn = true, onShelf = null, onEditBox = null, onArrange = null, onNewLetter = null, onEditLetter = null, marks = null } = {}) {
  const things = { cards: machine.cards ?? {}, merch: machine.merch ?? {} };
  const palette = gachaOf(machine).capsules;
  // (a thing that can't be found, e.g. it didn't load this time, isn't a capsule for now)
  const capsules = capsulesOf(machine).filter((c) => c.letter || (c.item.kind === 'card' ? things.cards[c.item.cardId] : things.merch[c.item.merchId]));
  // Opened capsules: always as kept (another drawing of this machine may have opened one)
  const opened = { has: (id) => openedIn(machine).has(id), get size() { return capsules.filter((c) => openedIn(machine).has(c.id)).length; } };
  let out = capsules.find((c) => c.id === inChute.get(machine.id) && !opened.has(c.id)) ?? null; // the capsule in the chute, waiting to be opened

  const view = document.createElement('div');
  view.className = fadeIn ? 'gacha-view' : 'gacha-view gacha-view--still';
  view.innerHTML = `
    <header class="toolbar">
      <span class="toolbar__start">
        <button class="toolbar__shelf" type="button">‹ Shelf</button>
        <button class="toolbar__action toolbar__edit" type="button" aria-label="Decorate the machine">✎ Edit</button>
      </span>
      <span class="toolbar__title"></span>
      <span></span>
    </header>
    <div class="gacha-stage"><div class="gacha-machine"></div></div>
    <div class="gacha-actions">
      <p class="gacha-actions__hint" aria-live="polite"></p>
      <div class="gacha-actions__buttons">
        <button class="toolbar__action toolbar__action--primary gacha-actions__refill" type="button" hidden>↻ Refill</button>
        <button class="toolbar__action gacha-actions__all" type="button"></button>
        <button class="toolbar__action gacha-actions__fill" type="button">＋ Fill</button>
        <button class="toolbar__action gacha-actions__letter" type="button">✉ Letter</button>
      </div>
    </div>
  `;
  const $ = (sel) => view.querySelector(sel);
  $('.toolbar__title').textContent = machine.name; // plain text, never HTML
  if (toolbarEnd) $('.toolbar').lastElementChild.replaceWith(toolbarEnd);
  if (notice) $('.toolbar').after(notice);

  const face = $('.gacha-machine');
  decorateGacha(face, machine, { capsules: [] });
  const pile = face.querySelector('.gacha-face__pile');
  const knob = face.querySelector('.gacha-face__knob');
  // The knob you turn, over the drawn one; the capsule comes out in front of the chute
  const knobBtn = document.createElement('button');
  knobBtn.type = 'button';
  knobBtn.className = 'gacha-knob';
  knobBtn.setAttribute('aria-label', 'Turn the knob');
  face.append(knobBtn);

  const hint = $('.gacha-actions__hint');
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
  const refillBtn = $('.gacha-actions__refill');
  const remaining = () => capsules.filter((c) => !opened.has(c.id) && c.id !== out?.id);
  const canTurn = () => !turning && !out && remaining().length > 0;

  function update() {
    fillDome(pile, remaining().map((c) => c.id), palette);
    const left = remaining().length;
    if (!capsules.length) hint.textContent = 'Empty! Tap ＋ Fill to put things in.';
    else if (out) hint.textContent = 'Tap the capsule to open it!';
    else if (!left) hint.textContent = 'You\'ve opened them all! ↻ Refill to play again.';
    else hint.textContent = `Turn the knob · ${plural(left, 'capsule')} left`;
    knobBtn.setAttribute('aria-disabled', String(!canTurn() && !turning));
    refillBtn.hidden = !capsules.length || left > 0 || !!out;
    $('.gacha-actions__all').textContent = `All capsules (${opened.size}/${capsules.length})`;
  }

  // ---------- Turning the knob ----------
  let turning = false; // (the knob is going round by itself)
  const setTurn = (deg) => knob.style.setProperty('--turn', `${deg}deg`);
  // Go round to the end (or back to the start) by itself
  function turnTo(deg, then) {
    if (reducedMotion.matches) {
      setTurn(0);
      then?.();
      return;
    }
    knob.classList.add('is-turning');
    setTurn(deg);
    later(() => {
      knob.classList.remove('is-turning');
      setTurn(0); // (360° looks the same as 0°)
      then?.();
    }, 520);
  }

  function turnAndDrop() {
    if (!canTurn()) return;
    turning = true;
    turnTo(360, drop);
  }

  // One capsule (at random) rolls out of the chute
  function drop() {
    turning = false;
    const left = remaining();
    if (!left.length) return update();
    out = left[Math.floor(Math.random() * left.length)];
    inChute.set(machine.id, out.id);
    update();
    const btn = showOut(!reducedMotion.matches);
    if (!reducedMotion.matches) {
      face.classList.add('is-shaking');
      later(() => face.classList.remove('is-shaking'), 650);
    }
    if (knobBtn.matches(':focus-visible')) btn.focus(); // (keyboard: on to the capsule)
  }

  // The capsule in the chute (rolling out, or already there)
  function showOut(rolling) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = rolling ? 'gacha-out is-dropping' : 'gacha-out';
    btn.setAttribute('aria-label', 'Open the capsule');
    btn.append(createCapsule(capsuleColor(out.id, palette)));
    btn.addEventListener('click', () => open(btn));
    face.append(btn);
    return btn;
  }

  function open(btn) {
    const capsule = out;
    if (!capsule) return;
    openCapsule(capsule, {
      color: capsuleColor(capsule.id, palette),
      from: btn,
      returnFocus: knobBtn, // (the capsule in the chute is gone by then)
      things,
      marks,
      onEditLetter,
      onOpened: () => {
        saveOpened(machine, new Set([...openedIn(machine), capsule.id]));
        if (inChute.get(machine.id) === capsule.id) inChute.delete(machine.id);
        out = null;
        btn.remove();
        update();
      },
    });
  }

  // Dragging the knob round (clockwise), or a tap: it turns by itself
  let drag = null;
  knobBtn.addEventListener('pointerdown', (event) => {
    if (event.button > 0 || !canTurn()) return;
    const r = knobBtn.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    drag = { id: event.pointerId, cx, cy, last: Math.atan2(event.clientY - cy, event.clientX - cx), total: 0, moved: 0 };
    try { knobBtn.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }
    event.preventDefault();
  });
  knobBtn.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const angle = Math.atan2(event.clientY - drag.cy, event.clientX - drag.cx);
    let step = ((angle - drag.last) * 180) / Math.PI;
    if (step > 180) step -= 360;
    if (step < -180) step += 360;
    drag.last = angle;
    drag.moved += Math.abs(step);
    drag.total = Math.max(0, Math.min(360, drag.total + step));
    setTurn(drag.total);
    if (drag.total >= TURN_TO_DROP) {
      drag = null;
      turning = true;
      turnTo(360, drop);
    }
  });
  const letGo = (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const { moved } = drag;
    drag = null;
    if (moved < 25) {
      setTurn(0);
      turnAndDrop(); // a tap
    } else {
      turnTo(0, null); // not far enough: it springs back
    }
  };
  knobBtn.addEventListener('pointerup', letGo);
  knobBtn.addEventListener('pointercancel', (event) => {
    if (drag && event.pointerId === drag.id) { drag = null; setTurn(0); }
  });
  knobBtn.addEventListener('click', (event) => {
    if (event.detail === 0) turnAndDrop(); // keyboard / VoiceOver (a pointer is handled above)
  });

  // ---------- The buttons ----------
  refillBtn.addEventListener('click', () => {
    saveOpened(machine, new Set());
    update();
    knobBtn.focus();
  });
  $('.gacha-actions__all').addEventListener('click', () => openAllCapsules({
    capsules, opened, palette, things, marks, onArrange, onNewLetter, onEditLetter,
  }));
  const fillBtn = $('.gacha-actions__fill');
  fillBtn.hidden = !onArrange;
  fillBtn.addEventListener('click', () => onArrange?.());
  const letterBtn = $('.gacha-actions__letter');
  letterBtn.hidden = !onNewLetter;
  letterBtn.addEventListener('click', () => onNewLetter?.());
  $('.toolbar__shelf').hidden = !onShelf;
  $('.toolbar__shelf').addEventListener('click', () => onShelf?.());
  $('.toolbar__edit').hidden = !onEditBox;
  $('.toolbar__edit').addEventListener('click', () => onEditBox?.());

  root.replaceChildren(view);
  update();
  if (out) showOut(false); // (still waiting there from before)

  return {
    get page() { return 0; },
    get lastPage() { return 0; },
    turn: turnAndDrop,
    destroy() {
      for (const t of timers) clearTimeout(t);
      view.remove();
    },
  };
}
