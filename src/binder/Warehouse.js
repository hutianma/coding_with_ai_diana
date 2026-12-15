// The little warehouse: all your binders and boxes on metal shelves, three to a shelf. Binders
// stand facing you, boxes sit on the boards, each with a label on the shelf's edge (name and
// how many things are in it).
// Tap one to take it off the shelf (it comes forward); tap it again to open it. Tapping beside
// it puts it back. Hold one (about half a second) to pick it up, then drag it to another spot:
// the others move out of the way. (Or use ‹ Move › once it's taken out.) The order is kept.
// At the end there's a space for something new.
// door: start behind a roller shutter you pull up (or tap) to come in (when the app opens).
import { decorateCover, coverOf } from './CoverDesign.js';
import { countCards, plural } from './layout.js';
import { builtinUrl } from '../decor/stickers.js';
import { decorateBox, boxOf, countThings } from '../box/BoxDesign.js';
import { isBox } from '../storage/collection.js';
import { remember, recall } from '../storage/db.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
export const PER_SHELF = 3;
const MIN_SHELVES = 2; // (an empty warehouse still has shelves; more if they fit the screen)
const HOLD_MS = 450; // holding this long picks a thing up to move it

// The order you arranged things in: binder ids, first to last. (Kept here too, for when the
// browser doesn't keep it, e.g. in tests.)
let savedOrder = null;
function loadOrder() {
  if (!savedOrder) {
    try { savedOrder = JSON.parse(recall('order') ?? '[]'); } catch { savedOrder = []; }
    if (!Array.isArray(savedOrder)) savedOrder = [];
  }
  return savedOrder;
}
function saveOrder(ids) {
  savedOrder = [...ids];
  remember('order', JSON.stringify(savedOrder));
}

// The binders in the order you arranged them. Ones you haven't moved yet (e.g. new ones) go
// at the end, in the order they were made.
export function arranged(binders) {
  const order = loadOrder();
  const spot = (b) => { const i = order.indexOf(b.id); return i === -1 ? Infinity : i; };
  return binders.map((b, i) => ({ b, i })).sort((x, y) => spot(x.b) - spot(y.b) || x.i - y.i).map(({ b }) => b);
}

// binders: as loaded. cards: { id: card } (for cover windows).
// current: the binder to start at (it's the one the caption is about). onOpen(binder): open it.
// onNew(): make a new binder or box. fadeIn: fade in. onTheme(): choose the app's theme.
// onGift(binder) / onTogether(binder): buttons at the top (binder: the one chosen, or null).
// onIdle(): a drag, or the shutter, has just finished (see isBusy()).
export function mountShelf(root, { binders: all, cards, current = null, onOpen, onNew, onTheme = null, onGift = null, onTogether = null, fadeIn = true, door = false, onIdle = () => {} }) {
  let binders = arranged(all);
  const view = document.createElement('div');
  view.className = fadeIn ? 'shelf-view' : 'shelf-view shelf-view--still';
  view.innerHTML = `
    <header class="toolbar">
      <span class="shelf-view__start"></span>
      <h1 class="toolbar__title shelf-view__title"><img class="shelf-view__mascot" data-for="daily" alt="" src="${builtinUrl('bunny')}"><img class="shelf-view__mascot" data-for="christmas" alt="" src="${builtinUrl('santaBunny')}">My warehouse</h1>
      <span class="shelf-view__end"></span>
    </header>
    <div class="shelf">
      <div class="rack">
        <div class="rack__boards" aria-hidden="true"></div>
        <ul class="rack__things" aria-label="Your binders and boxes"></ul>
      </div>
    </div>
    <div class="shelf__caption">
      <p class="shelf__name"></p>
      <p class="shelf__count"></p>
      <p class="shelf__hint">Tap to take it off the shelf · hold to move it</p>
      <div class="shelf__move" hidden>
        <button type="button" class="shelf__move-btn" data-move="-1">‹ Move</button>
        <button type="button" class="shelf__open">Open</button>
        <button type="button" class="shelf__move-btn" data-move="1">Move ›</button>
      </div>
      <p class="shelf__said" aria-live="polite"></p>
    </div>
  `;
  const $ = (sel) => view.querySelector(sel);
  if (onTheme) {
    const themeBtn = document.createElement('button');
    themeBtn.type = 'button';
    themeBtn.className = 'toolbar__theme';
    themeBtn.textContent = 'Theme';
    themeBtn.addEventListener('click', onTheme);
    $('.shelf-view__end').append(themeBtn);
  }
  for (const [on, cls, icon, text] of [[onGift, 'shelf-view__gift', '🎁', 'Gift'], [onTogether, 'shelf-view__gift shelf-view__together', '🤝', 'Share']]) {
    if (!on) continue;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = cls;
    btn.innerHTML = `<span aria-hidden="true">${icon}</span> <span class="shelf-view__label">${text}</span>`; // (narrow phones: only the icon)
    btn.addEventListener('click', () => on(binders[centered] ?? null)); // null: the space for something new
    $('.shelf-view__start').append(btn);
  }
  const scroller = $('.shelf');
  const rack = $('.rack');
  const list = $('.rack__things');
  const boards = $('.rack__boards');

  // ---------- The things, and a space for a new one ----------
  const slots = new Map(); // binder → its <li>
  function makeSlot(binder) {
    const li = document.createElement('li');
    li.className = 'shelf__slot';
    const box = isBox(binder);
    const number = box ? countThings(binder) : countCards(binder);
    const count = plural(number, box ? 'thing' : 'card');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = box ? 'shelf__binder shelf__binder--box' : 'shelf__binder';
    btn.dataset.label = `${binder.name}, ${count}`; // "Take out" or "Open" goes in front (updateNav)
    // More cards: a fatter binder (its top edge shows more)
    btn.style.setProperty('--fat', box ? '1' : Math.min(1, number / 60).toFixed(2));
    const color = box ? boxOf(binder).color : coverOf(binder).color;
    li.style.setProperty('--cover-color', color); // (for its top and its label too)
    const top = document.createElement('span');
    top.className = 'shelf__top'; // its top, seen from a little above
    top.setAttribute('aria-hidden', 'true');
    const cover = document.createElement('span');
    cover.className = 'shelf__cover';
    if (box) decorateBox(cover, binder, { count });
    else decorateCover(cover, binder, cards);
    if (binder.gift) {
      const tag = document.createElement('span');
      tag.className = 'shelf__gift-tag';
      tag.textContent = binder.gift.from ? `🎁 From ${binder.gift.from}` : '🎁 Gift'; // plain text
      cover.append(tag);
    }
    if (binder.shared) {
      const tag = document.createElement('span');
      tag.className = 'shelf__gift-tag shelf__shared-tag';
      tag.textContent = '🤝 Shared';
      cover.append(tag);
    }
    const shadow = document.createElement('span');
    shadow.className = 'shelf__shadow';
    shadow.setAttribute('aria-hidden', 'true');
    btn.append(shadow, top, cover);
    // The label on the shelf's edge, under it
    const label = document.createElement('span');
    label.className = 'shelf__label';
    label.setAttribute('aria-hidden', 'true');
    const labelName = document.createElement('span');
    labelName.className = 'shelf__label-name';
    labelName.textContent = binder.name; // plain text, never HTML
    const labelCount = document.createElement('span');
    labelCount.className = 'shelf__label-count';
    labelCount.textContent = number;
    label.append(labelName, labelCount);
    btn.addEventListener('click', (event) => {
      if (swallowClick) { event.preventDefault(); return; }
      choose(binder, () => pullOut(btn, () => onOpen(binder)));
    });
    li.append(btn, label);
    return li;
  }
  for (const binder of binders) slots.set(binder, makeSlot(binder));
  const newSlot = document.createElement('li');
  newSlot.className = 'shelf__slot shelf__slot--new';
  newSlot.innerHTML = `
    <button type="button" class="shelf__new" data-label="New binder or box">
      <span class="shelf__new-face"><span aria-hidden="true">＋</span>New binder<small>or box</small></span>
    </button>`;
  newSlot.querySelector('button').addEventListener('click', () => choose(null, onNew));
  list.append(...binders.map((b) => slots.get(b)), newSlot);

  // ---------- Where everything goes ----------
  // Spot i: shelf floor(i / 3), place i % 3. CSS turns --col and --row into a position.
  function layout() {
    // (The spots first: measuring below draws the page, and a thing drawn before it has its
    // spot would slide into it)
    [...binders.map((b) => slots.get(b)), newSlot].forEach((li, i) => {
      li.style.setProperty('--col', i % PER_SHELF);
      li.style.setProperty('--row', Math.floor(i / PER_SHELF));
    });
    // Enough shelves for everything, and at least as many as fit (so the rack reaches up the wall)
    const rowH = newSlot.offsetHeight || 1;
    const fit = Math.floor((scroller.clientHeight - 20) / rowH);
    const shelves = Math.max(MIN_SHELVES, fit, Math.ceil((binders.length + 1) / PER_SHELF));
    rack.style.setProperty('--shelves', shelves);
    if (boards.children.length !== shelves) {
      boards.replaceChildren(...Array.from({ length: shelves }, () => {
        const board = document.createElement('span');
        board.className = 'rack__board';
        return board;
      }));
    }
  }

  // ---------- Which one is chosen ----------
  let centered = Math.max(0, binders.indexOf(current)); // binders.length: the new space
  let out = false; // the chosen one is taken off the shelf

  function slotAt(i) {
    return i < binders.length ? slots.get(binders[i]) : newSlot;
  }

  function setOut(value) {
    out = value;
    updateNav();
  }

  function updateNav() {
    const binder = binders[centered];
    $('.shelf__name').textContent = binder ? binder.name : 'Something new'; // plain text, never HTML
    const from = binder?.gift ? ` · ${binder.gift.from ? `a gift from ${binder.gift.from}` : 'a gift'}` : '';
    const friends = (binder?.shared?.members ?? []).filter((m) => m.id !== binder.shared.meId).map((m) => m.name);
    const shared = binder?.shared ? ` · ${friends.length ? `shared with ${friends.join(', ')}` : 'shared'}` : '';
    const contents = binder && (isBox(binder) ? plural(countThings(binder), 'thing') : plural(countCards(binder), 'card'));
    $('.shelf__count').textContent = binder ? contents + from + shared : 'a binder or a box';
    const chosenOut = out && !!binder;
    $('.shelf__hint').hidden = chosenOut;
    $('.shelf__move').hidden = !chosenOut;
    if (chosenOut) {
      $('[data-move="-1"]').disabled = centered === 0;
      $('[data-move="1"]').disabled = centered === binders.length - 1;
    }
    [...binders.map((b) => slots.get(b)), newSlot].forEach((li, i) => {
      li.classList.toggle('is-centered', i === centered);
      li.classList.toggle('is-out', i === centered && out);
      const btn = li.querySelector('button');
      btn.setAttribute('aria-label', `${i === centered && out ? 'Open' : 'Take out'}: ${btn.dataset.label}`);
    });
    view.classList.toggle('has-out', out);
  }

  // Tapping something takes it off the shelf; tapping the one that's out uses it
  function choose(binder, use) {
    const i = binder ? binders.indexOf(binder) : binders.length;
    if (i === centered && (out || !binder)) {
      use();
      return;
    }
    centered = i;
    setOut(true);
    bringIntoView(slotAt(i));
  }

  // Scroll just enough to see its whole shelf
  function bringIntoView(li, smooth = true) {
    const top = li.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
    const bottom = top + li.offsetHeight;
    let to = scroller.scrollTop;
    if (bottom > to + scroller.clientHeight) to = bottom - scroller.clientHeight;
    if (top < to) to = top;
    if (to !== scroller.scrollTop) scroller.scrollTo({ top: to, behavior: smooth && !reducedMotion.matches ? 'smooth' : 'auto' });
  }

  // Tapping beside the one that's out (anywhere but a button) puts it back
  view.addEventListener('click', (event) => {
    if (!event.target.closest('button') && out) setOut(false);
  });

  // Take it off the shelf (it comes towards you), then open it
  let opening = false;
  function pullOut(btn, open) {
    if (opening) return;
    opening = true;
    if (reducedMotion.matches) {
      open();
      return;
    }
    view.classList.add('is-opening');
    btn.closest('.shelf__slot').classList.add('is-pulled');
    let opened = false;
    const done = () => {
      if (opened || !view.isConnected) return;
      opened = true;
      open();
    };
    btn.animate([
      { transform: 'translateY(-6%) scale(1.12)' },
      { transform: 'translateY(-10%) scale(1.3)', offset: 0.45 },
      { transform: 'translateY(-8%) scale(1.6)', opacity: 0 },
    ], { duration: 420, easing: 'cubic-bezier(.3, .7, .3, 1)', fill: 'forwards' }).finished.then(done, done);
    setTimeout(done, 600); // open even if the animation never finishes (e.g. a background tab)
  }

  // ---------- Moving things around ----------
  function moveTo(binder, to) {
    const from = binders.indexOf(binder);
    to = Math.max(0, Math.min(binders.length - 1, to));
    if (from === to) return false;
    binders = [...binders];
    binders.splice(from, 1);
    binders.splice(to, 0, binder);
    if (centered === from) centered = to;
    layout();
    return true;
  }
  function placed(binder) {
    saveOrder(binders.map((b) => b.id));
    const i = binders.indexOf(binder);
    $('.shelf__said').textContent = `Moved to shelf ${Math.floor(i / PER_SHELF) + 1}, spot ${(i % PER_SHELF) + 1}`;
  }
  for (const btn of view.querySelectorAll('[data-move]')) {
    btn.addEventListener('click', () => {
      const binder = binders[centered];
      if (!binder || !moveTo(binder, centered + Number(btn.dataset.move))) return;
      placed(binder);
      updateNav();
      bringIntoView(slots.get(binder));
    });
  }
  $('.shelf__open').addEventListener('click', () => {
    const binder = binders[centered];
    if (binder) pullOut(slots.get(binder).querySelector('button'), () => onOpen(binder));
  });

  // Hold, then drag. Before the hold is up, moving the finger scrolls instead.
  let hold = null; // { binder, li, id, x, y, timer }
  let drag = null; // { binder, li, id, dx, dy, x, y }
  let swallowClick = false; // a drag just ended: the click that comes with letting go isn't a tap
  let scrollFrame = 0;
  list.addEventListener('pointerdown', (event) => {
    if (drag || opening || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const li = event.target.closest('.shelf__slot');
    const binder = [...slots].find(([, el]) => el === li)?.[0];
    if (!binder) return;
    swallowClick = false;
    hold = { binder, li, id: event.pointerId, x: event.clientX, y: event.clientY };
    hold.timer = setTimeout(() => startDrag(event.pointerId), HOLD_MS);
  });
  function cancelHold() {
    if (hold) clearTimeout(hold.timer);
    hold = null;
  }
  function startDrag(pointerId) {
    if (!hold || hold.id !== pointerId) return;
    const { binder, li, x, y } = hold;
    hold = null;
    const box = li.getBoundingClientRect();
    drag = { binder, li, id: pointerId, dx: x - box.left, dy: y - box.top, x, y };
    swallowClick = true;
    centered = binders.indexOf(binder);
    out = false;
    updateNav();
    li.classList.add('is-dragging'); // (its CSS also stops the browser panning)
    view.classList.add('is-arranging');
    try { list.setPointerCapture(pointerId); } catch { /* the finger's already gone */ }
    navigator.vibrate?.(12);
    follow();
    scrollFrame = requestAnimationFrame(edgeScroll);
  }
  // The thing follows the finger; the spot under the finger is where it goes
  function follow() {
    const r = list.getBoundingClientRect(); // (where the spots are measured from)
    const left = drag.x - drag.dx - r.left;
    const top = drag.y - drag.dy - r.top;
    drag.li.style.setProperty('--drag-x', `${left}px`);
    drag.li.style.setProperty('--drag-y', `${top}px`);
    const post = parseFloat(getComputedStyle(view).getPropertyValue('--post')) || 0; // (the cells start after the post)
    const cellW = (r.width - 2 * post) / PER_SHELF;
    const cellH = drag.li.offsetHeight;
    const col = Math.max(0, Math.min(PER_SHELF - 1, Math.floor((drag.x - r.left - post) / cellW)));
    const row = Math.max(0, Math.floor((drag.y - r.top) / cellH));
    moveTo(drag.binder, row * PER_SHELF + col);
  }
  // Near the top or bottom: the shelves scroll, faster the nearer it is
  function edgeScroll() {
    if (!drag) return;
    const r = scroller.getBoundingClientRect();
    const edge = 60;
    const speed = drag.y < r.top + edge ? -(r.top + edge - drag.y) : drag.y > r.bottom - edge ? drag.y - (r.bottom - edge) : 0;
    if (speed) {
      scroller.scrollTop += Math.max(-16, Math.min(16, speed / 3));
      follow();
    }
    scrollFrame = requestAnimationFrame(edgeScroll);
  }
  list.addEventListener('pointermove', (event) => {
    if (hold && event.pointerId === hold.id && Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > 10) cancelHold(); // (a little wobble is fine)
    if (!drag || event.pointerId !== drag.id) return;
    drag.x = event.clientX;
    drag.y = event.clientY;
    follow();
  });
  const endDrag = (event) => {
    if (hold && event.pointerId === hold.id) cancelHold();
    if (!drag || event.pointerId !== drag.id) return;
    const { binder, li } = drag;
    drag = null;
    cancelAnimationFrame(scrollFrame);
    li.classList.remove('is-dragging');
    view.classList.remove('is-arranging');
    li.style.removeProperty('--drag-x');
    li.style.removeProperty('--drag-y');
    placed(binder);
    updateNav();
    // Only the click that comes with letting go (iPhone sends it a little later)
    setTimeout(() => { swallowClick = false; }, 400);
    if (view.isConnected) onIdle();
  };
  list.addEventListener('pointerup', endDrag);
  list.addEventListener('pointercancel', endDrag);
  // While dragging, the finger doesn't scroll the page (iPhone Safari needs this)
  const noScroll = (event) => { if (drag) event.preventDefault(); };
  view.addEventListener('touchmove', noScroll, { passive: false });
  // No "copy / look up" menu on a long press
  view.addEventListener('contextmenu', (event) => { if (event.target.closest('.rack')) event.preventDefault(); });

  const KEYS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -PER_SHELF, ArrowDown: PER_SHELF };
  list.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setOut(false);
    if (!KEYS[event.key]) return;
    event.preventDefault();
    const i = Math.max(0, Math.min(binders.length, centered + KEYS[event.key]));
    centered = i;
    setOut(false);
    slotAt(i).querySelector('button').focus();
    bringIntoView(slotAt(i));
  });

  root.replaceChildren(view);
  layout();
  // A new screen size (e.g. turning the phone): maybe more or fewer shelves fit
  let lastHeight = scroller.clientHeight;
  const resized = new ResizeObserver(() => {
    if (scroller.clientHeight === lastHeight) return;
    lastHeight = scroller.clientHeight;
    layout();
  });
  resized.observe(scroller);
  updateNav();
  bringIntoView(slotAt(centered), false);

  const shutter = door && !reducedMotion.matches ? rollerShutter(view, () => { if (view.isConnected) onIdle(); }) : null;

  return {
    // Busy: something's being dragged, or the shutter is still down (drawing the warehouse
    // again now would drop it)
    isBusy: () => !!drag || !!shutter?.isConnected,
    destroy() {
      cancelHold();
      cancelAnimationFrame(scrollFrame);
      resized.disconnect();
      shutter?.remove();
      view.remove();
    },
  };
}

// ---------- The roller shutter ----------
// In front of the warehouse when the app opens. Push it up (or tap it, or press Enter) and it
// rolls up into its drum at the top; let go before a quarter of the way and it drops back.
function rollerShutter(view, onGone) {
  const el = document.createElement('div');
  el.className = 'shutter';
  el.innerHTML = `
    <div class="shutter__drum" aria-hidden="true"></div>
    <div class="shutter__window">
      <div class="shutter__door">
        <div class="shutter__sign" aria-hidden="true"><img alt="" src="${builtinUrl('bunny')}"><span>Pocket Fandom</span><small>storage · unit 01</small></div>
        <button type="button" class="shutter__pull" aria-label="Pull up the shutter"><span aria-hidden="true">↑</span> Pull up</button>
        <div class="shutter__bar" aria-hidden="true"><span class="shutter__handle"></span></div>
      </div>
    </div>`;
  view.inert = true;
  view.after(el);
  const door = el.querySelector('.shutter__door');
  const pull = el.querySelector('.shutter__pull');
  pull.focus({ preventScroll: true });
  let up = 0; // 0 closed … 1 rolled up
  let press = null;
  let done = false;
  const set = (value) => {
    up = Math.max(0, Math.min(1, value));
    el.style.setProperty('--up', up.toFixed(3));
  };
  set(0);
  function finish() {
    if (done) return;
    done = true;
    view.inert = false;
    el.classList.add('is-gone');
    setTimeout(() => {
      el.remove();
      onGone();
    }, 350);
  }
  // Roll to 1 (open) or back to 0
  let rolling = 0; // which roll is going (a new one stops the last)
  let rollingTo = null;
  function roll(to) {
    const me = ++rolling;
    rollingTo = to;
    const from = up;
    const start = performance.now();
    const ms = 650 * Math.abs(to - from) + 120;
    const step = (now) => {
      if (me !== rolling) return;
      const t = Math.min(1, (now - start) / ms);
      const eased = to > from ? 1 - (1 - t) ** 3 : t * t * (3 - 2 * t);
      set(from + (to - from) * eased);
      if (t < 1) requestAnimationFrame(step);
      else if (to === 1) finish();
    };
    requestAnimationFrame(step);
    setTimeout(() => { if (to === 1 && me === rolling) { set(1); finish(); } }, ms + 400); // (a background tab)
  }
  el.addEventListener('pointerdown', (event) => {
    if (done || rollingTo === 1) return; // (already on its way up)
    rolling++; // (catching it as it drops back: it stops there)
    press = { id: event.pointerId, y: event.clientY, from: up, t: performance.now(), moved: false };
    try { el.setPointerCapture(event.pointerId); } catch { /* fine */ }
  });
  el.addEventListener('pointermove', (event) => {
    if (!press || event.pointerId !== press.id) return;
    const dy = press.y - event.clientY;
    if (Math.abs(dy) > 6) press.moved = true;
    if (press.moved) set(press.from + dy / door.offsetHeight);
  });
  const release = (event) => {
    if (!press || event.pointerId !== press.id) return;
    const { moved, t, from } = press;
    press = null;
    const fast = up - from > 0.08 && (up - from) / Math.max(1, performance.now() - t) > 0.0015; // a quick flick up
    if (!moved || up > 0.25 || fast) roll(1);
    else roll(0);
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  pull.addEventListener('click', (event) => {
    if (event.detail === 0 && rollingTo !== 1) roll(1); // Enter or Space (a tap is handled by pointerup)
  });
  return el;
}
