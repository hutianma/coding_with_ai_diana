// The bookshelf: all your binders in a stack, in 3D, edges out (name and number of cards).
// Swipe or drag it up and down (or use the arrows, the dots or the arrow keys) to look through
// it; the one in the middle sticks out a little. Tap a binder to take it out of the stack: it
// turns to face you, and the others move out of its way (and blur). Tap it again to open it.
// Swiping, or tapping beside it, puts it back. At the end there's a space for a new binder.
import { decorateCover, coverOf, isDark } from './CoverDesign.js';
import { countCards, plural } from './layout.js';
import { builtinUrl } from '../decor/stickers.js';
import { decorateBox, boxOf, countThings } from '../box/BoxDesign.js';
import { isBox } from '../storage/collection.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// binders: in shelf order. cards: { id: card } (for cover windows).
// current: the binder to start at. onOpen(binder): open it. onNew(): make a new binder.
// fadeIn: fade the shelf in. onTheme(): choose the app's theme (a button at the top).
// onGift(binder): send or open a gift (a button at the top; binder: the one in the middle).
// onTogether(binder): share it with friends, invite… (a button at the top, like onGift).
export function mountShelf(root, { binders, cards, current = null, onOpen, onNew, onTheme = null, onGift = null, onTogether = null, fadeIn = true }) {
  const view = document.createElement('div');
  view.className = fadeIn ? 'shelf-view' : 'shelf-view shelf-view--still';
  view.innerHTML = `
    <header class="toolbar">
      <span class="shelf-view__start"></span>
      <h1 class="toolbar__title shelf-view__title"><img class="shelf-view__mascot" data-for="daily" alt="" src="${builtinUrl('bunny')}"><img class="shelf-view__mascot" data-for="christmas" alt="" src="${builtinUrl('santaBunny')}">My binders</h1>
      <span class="shelf-view__end"></span>
    </header>
    <div class="shelf">
      <ul class="shelf__track" aria-label="Your binders"></ul>
      <div class="shelf__dots" aria-hidden="true"></div>
    </div>
    <div class="shelf__caption" aria-hidden="true">
      <p class="shelf__name"></p>
      <p class="shelf__count"></p>
    </div>
    <nav class="page-nav" aria-label="Look through the shelf">
      <button class="page-nav__btn" type="button" data-dir="prev" aria-label="Previous binder">‹</button>
      <span class="page-nav__label" aria-live="polite"></span>
      <button class="page-nav__btn" type="button" data-dir="next" aria-label="Next binder">›</button>
    </nav>
  `;
  if (onTheme) {
    const themeBtn = document.createElement('button');
    themeBtn.type = 'button';
    themeBtn.className = 'toolbar__theme';
    themeBtn.textContent = 'Theme';
    themeBtn.addEventListener('click', onTheme);
    view.querySelector('.shelf-view__end').append(themeBtn);
  }
  if (onGift) {
    const giftBtn = document.createElement('button');
    giftBtn.type = 'button';
    giftBtn.className = 'shelf-view__gift';
    giftBtn.innerHTML = '<span aria-hidden="true">🎁</span> <span class="shelf-view__label">Gift</span>'; // (narrow phones: only 🎁)
    giftBtn.addEventListener('click', () => onGift(binders[centered] ?? null)); // null: the New binder space
    view.querySelector('.shelf-view__start').append(giftBtn);
  }
  if (onTogether) {
    const togetherBtn = document.createElement('button');
    togetherBtn.type = 'button';
    togetherBtn.className = 'shelf-view__gift shelf-view__together';
    togetherBtn.innerHTML = '<span aria-hidden="true">🤝</span> <span class="shelf-view__label">Share</span>';
    togetherBtn.addEventListener('click', () => onTogether(binders[centered] ?? null));
    view.querySelector('.shelf-view__start').append(togetherBtn);
  }
  const track = view.querySelector('.shelf__track');
  const label = view.querySelector('.page-nav__label');
  const captionName = view.querySelector('.shelf__name');
  const captionCount = view.querySelector('.shelf__count');
  const prevBtn = view.querySelector('[data-dir="prev"]');
  const nextBtn = view.querySelector('[data-dir="next"]');

  // ---------- The binders, and a space for a new one ----------
  const slots = binders.map((binder) => {
    const li = document.createElement('li');
    li.className = 'shelf__slot';
    const box = isBox(binder);
    const number = box ? countThings(binder) : countCards(binder);
    const count = plural(number, box ? 'thing' : 'card');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = box ? 'shelf__binder shelf__binder--box' : 'shelf__binder';
    btn.dataset.label = `${binder.name}, ${count}`; // "Take out" or "Open" goes in front (updateNav)
    // A block with thickness: the cover in front, an edge at the top and the bottom. More
    // cards: a fatter binder. A box is always deep.
    btn.style.setProperty('--fat', box ? '1' : Math.min(1, number / 60).toFixed(2));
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
    const color = box ? boxOf(binder).color : coverOf(binder).color;
    const spines = edges((spine) => {
      spine.classList.toggle('is-dark', isDark(color));
      spine.style.setProperty('--cover-color', color);
      const spineName = document.createElement('span');
      spineName.className = 'shelf__spine-name';
      spineName.textContent = binder.name; // plain text, never HTML
      const spineCount = document.createElement('span');
      spineCount.className = 'shelf__spine-count';
      spineCount.textContent = number;
      spine.append(spineName, spineCount);
      return spine;
    });
    btn.append(cover, ...spines);
    btn.addEventListener('click', () => choose(li, () => pullOut(btn, () => onOpen(binder))));
    li.append(btn);
    return li;
  });
  const newSlot = document.createElement('li');
  newSlot.className = 'shelf__slot';
  newSlot.innerHTML = `
    <button type="button" class="shelf__new" data-label="New binder">
      <span class="shelf__new-face"><span aria-hidden="true">＋</span>New binder<small>or box</small></span>
    </button>`;
  const newBtn = newSlot.querySelector('button');
  newBtn.append(...edges((spine) => {
    spine.classList.add('shelf__spine--new');
    spine.textContent = '＋ New binder or box';
  }));
  newBtn.addEventListener('click', () => choose(newSlot, onNew));
  slots.push(newSlot);
  track.append(...slots);

  // A box's two edges (top and bottom), filled in by fill(edge)
  function edges(fill) {
    return ['top', 'bottom'].map((side) => {
      const spine = document.createElement('span');
      spine.className = `shelf__spine shelf__spine--${side}`;
      spine.setAttribute('aria-hidden', 'true');
      fill(spine);
      return spine;
    });
  }

  // Dots on the right, one per binder (too many to be useful: none)
  const dotBox = view.querySelector('.shelf__dots');
  const dots = slots.length > 1 && slots.length <= 12 ? slots.map((slot, i) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.tabIndex = -1; // the arrows and ↑ ↓ do this for the keyboard
    dot.className = 'shelf__dot';
    dot.addEventListener('click', () => browse(i));
    return dot;
  }) : [];
  dotBox.append(...dots);

  // ---------- Which one is in the middle ----------
  let centered = Math.max(0, binders.indexOf(current));
  let frame = 0;
  let out = false; // the middle one is taken out of the stack (facing you)
  let switchTimer = 0;

  // Take the middle binder out of the stack, or put it back. (A slower turn while it does.)
  function setOut(value) {
    if (out === value) return;
    out = value;
    track.classList.toggle('is-out', value);
    if (!reducedMotion.matches) {
      track.classList.add('is-switching');
      clearTimeout(switchTimer);
      switchTimer = setTimeout(() => track.classList.remove('is-switching'), 500);
    }
    measure();
    updateNav();
  }

  // How far each binder is from the middle, in binders: --d goes from -1 (above) to 1 (below),
  // --near from 1 (in the middle) to 0 (one away), --far from 0 up to 3. The CSS turns,
  // shrinks and fades them from these. With one taken out, the others blur further away.
  function measure() {
    frame = 0;
    const mid = track.scrollTop + track.clientHeight / 2;
    let best = 0;
    let bestDistance = Infinity;
    slots.forEach((slot, i) => {
      const center = slot.offsetTop + slot.offsetHeight / 2;
      const d = (center - mid) / slot.offsetHeight;
      if (Math.abs(d) < bestDistance) {
        best = i;
        bestDistance = Math.abs(d);
      }
      const far = Math.min(3, Math.abs(d));
      slot.style.setProperty('--d', Math.max(-1, Math.min(1, d)).toFixed(3));
      slot.style.setProperty('--near', (1 - Math.min(1, far)).toFixed(3));
      slot.style.setProperty('--far', far.toFixed(3));
      slot.style.zIndex = String(100 - Math.round(far * 10));
      slot.classList.toggle('is-front', far < 0.1); // has arrived in the middle
      // Blur in whole pixels: a new blur means drawing the binder again, so not every frame
      const blur = out ? Math.min(3, Math.round((far - 0.6) * 1.6)) : 0;
      const filter = blur > 0 ? `blur(${blur}px)` : '';
      if (slot.style.filter !== filter) slot.style.filter = filter;
    });
    return best;
  }
  // Swiping: whichever binder is nearest the middle is the middle one. (Not while gliding
  // to a binder that was chosen: that one is the middle one already.)
  let glideTo = null; // where a glide is going (scrollTop), or null
  let glideTimer = 0;
  // The glide is over (or was never started): snapping can come back on after a mouse drag
  function glideDone() {
    glideTo = null;
    if (!mouseDrag) track.classList.remove('is-dragging');
  }
  track.addEventListener('scroll', () => {
    frame ||= requestAnimationFrame(() => {
      const best = measure();
      if (glideTo !== null && Math.abs(track.scrollTop - glideTo) > 2) return;
      glideDone();
      if (best !== centered) {
        centered = best;
        setOut(false); // swiped on: the one that was out goes back
        updateNav();
      }
    });
  }, { passive: true });
  // A finger or wheel takes over from a glide
  // (Except a quick second tap on the binder it's gliding to: that tap opens it.)
  for (const type of ['pointerdown', 'wheel', 'touchstart']) {
    track.addEventListener(type, (event) => {
      if (type !== 'wheel' && event.target.closest('.shelf__slot') === slots[centered]) return;
      glideTo = null;
    }, { passive: true });
  }

  // ---------- Sliding with a mouse ----------
  // Fingers and trackpads slide the shelf already. A mouse can drag it too: it settles on
  // the nearest binder when you let go, and the drag doesn't count as a tap on a binder.
  let mouseDrag = null;
  let justDragged = false; // a drag just ended: the click that comes with letting go isn't a tap
  track.addEventListener('pointerdown', (event) => {
    justDragged = false;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    mouseDrag = { id: event.pointerId, y: event.clientY, top: track.scrollTop, moved: false };
  });
  track.addEventListener('pointermove', (event) => {
    if (!mouseDrag || event.pointerId !== mouseDrag.id) return;
    if (!event.buttons) { // let go somewhere else, without us hearing about it
      mouseDrag = null;
      return;
    }
    const dy = event.clientY - mouseDrag.y;
    if (!mouseDrag.moved) {
      if (Math.abs(dy) < 5) return; // still a click
      mouseDrag.moved = true;
      track.classList.add('is-dragging'); // no snapping while it follows the mouse
      setOut(false);
      try { track.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }
    }
    track.scrollTop = mouseDrag.top - dy;
  });
  const endMouseDrag = (event) => {
    if (!mouseDrag || event.pointerId !== mouseDrag.id) return;
    const moved = mouseDrag.moved;
    mouseDrag = null;
    if (!moved) return;
    justDragged = true;
    setTimeout(() => { justDragged = false; }, 0); // only the click that comes right after
    // Glide to the nearest binder; snapping comes back on once it's there (glideDone)
    scrollToSlot(measure());
  };
  track.addEventListener('pointerup', endMouseDrag);
  track.addEventListener('pointercancel', endMouseDrag);
  track.addEventListener('click', (event) => {
    if (!justDragged) return;
    justDragged = false;
    event.stopPropagation();
    event.preventDefault();
  }, true);
  // Tapping beside the binder that's out (anywhere but a button) puts it back
  view.addEventListener('click', (event) => {
    if (!event.target.closest('button')) setOut(false);
  });

  function updateNav() {
    const binder = binders[centered];
    label.textContent = binder ? `${centered + 1} of ${binders.length}` : 'New binder';
    captionName.textContent = binder ? binder.name : ''; // plain text, never HTML
    const from = binder?.gift ? ` · ${binder.gift.from ? `a gift from ${binder.gift.from}` : 'a gift'}` : '';
    const friends = (binder?.shared?.members ?? []).filter((m) => m.id !== binder.shared.meId).map((m) => m.name);
    const shared = binder?.shared ? ` · ${friends.length ? `shared with ${friends.join(', ')}` : 'shared'}` : '';
    const contents = binder && (isBox(binder) ? plural(countThings(binder), 'thing') : plural(countCards(binder), 'card'));
    captionCount.textContent = binder ? contents + from + shared : '';
    prevBtn.disabled = centered === 0;
    nextBtn.disabled = centered === slots.length - 1;
    slots.forEach((slot, i) => {
      slot.classList.toggle('is-centered', i === centered);
      const btn = slot.querySelector('button');
      const open = i === centered && out;
      btn.setAttribute('aria-label', `${open ? 'Open' : 'Take out'}: ${btn.dataset.label}`);
    });
    dots.forEach((dot, i) => dot.classList.toggle('is-current', i === centered));
  }

  // Bring a binder to the middle. It counts as the middle one straight away (so a second
  // tap uses it, even before the scrolling has finished).
  function scrollToSlot(i, smooth = true) {
    centered = Math.max(0, Math.min(slots.length - 1, i));
    const slot = slots[centered];
    const top = slot.offsetTop + slot.offsetHeight / 2 - track.clientHeight / 2;
    const glide = smooth && !reducedMotion.matches;
    if (glide) {
      glideTo = Math.max(0, Math.min(track.scrollHeight - track.clientHeight, top));
      clearTimeout(glideTimer);
      glideTimer = setTimeout(glideDone, 1000); // in case it never quite arrives
    }
    track.scrollTo({ top, behavior: glide ? 'smooth' : 'auto' });
    updateNav();
    if (!glide) {
      measure();
      glideDone();
    }
  }

  // Look through the stack: go to a binder, with none taken out
  function browse(i) {
    scrollToSlot(i);
    setOut(false);
  }

  // Tapping a binder in the stack takes it out (bringing it to the middle); tapping the one
  // that's out uses it
  function choose(slot, use) {
    const i = slots.indexOf(slot);
    if (i !== centered) scrollToSlot(i);
    else if (out) {
      use();
      return;
    }
    setOut(true);
  }

  // Pull the binder off the shelf (it lifts towards you), then open it
  let opening = false;
  function pullOut(btn, open) {
    if (opening) return;
    opening = true;
    if (reducedMotion.matches) {
      open();
      return;
    }
    view.classList.add('is-opening');
    btn.classList.add('is-pulled');
    let opened = false;
    const done = () => {
      if (opened || !view.isConnected) return;
      opened = true;
      open();
    };
    // From where it is now (maybe halfway through turning to face you), then stop the turn
    const from = getComputedStyle(btn).transform;
    btn.style.transition = 'none';
    const base = from === 'none' ? '' : from;
    btn.animate([
      { transform: `${base} translateY(0)` },
      { transform: `${base} translateY(-4%) scale(1.06)`, offset: 0.45 },
      { transform: `${base} translateY(-2%) scale(1.25)`, opacity: 0 },
    ], { duration: 420, easing: 'cubic-bezier(.3, .7, .3, 1)', fill: 'forwards' }).finished.then(done, done);
    setTimeout(done, 600); // open even if the animation never finishes (e.g. a background tab)
  }

  prevBtn.addEventListener('click', () => browse(centered - 1));
  nextBtn.addEventListener('click', () => browse(centered + 1));
  const STEPS = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 };
  track.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setOut(false);
    if (!STEPS[event.key]) return;
    event.preventDefault();
    const i = centered + STEPS[event.key];
    if (i < 0 || i >= slots.length) return;
    browse(i);
    slots[i].querySelector('button').focus({ preventScroll: true });
  });

  root.replaceChildren(view);
  scrollToSlot(centered, false);
  // A new screen size (e.g. turning the phone): sizes change, so put the middle one back
  let lastSize = `${track.clientWidth}x${track.clientHeight}`;
  const resized = new ResizeObserver(() => {
    const size = `${track.clientWidth}x${track.clientHeight}`;
    if (size === lastSize) return;
    lastSize = size;
    scrollToSlot(centered, false);
  });
  resized.observe(track);

  return {
    destroy() {
      cancelAnimationFrame(frame);
      clearTimeout(glideTimer);
      clearTimeout(switchTimer);
      resized.disconnect();
      view.remove();
    },
  };
}
