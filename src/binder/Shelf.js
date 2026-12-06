// The bookshelf: all your binders standing in a row, in 3D. The one in the middle turns to
// face you; the others stand sideways, showing their spines (name and number of cards), and
// get fainter and blurrier further away. Swipe or drag the row (or use the arrows, the dots or
// ← → keys) to look along it. Tap the middle one to pull it out and open it. At the end there's
// a space for a new binder.
import { decorateCover, coverOf, isDark } from './CoverDesign.js';
import { countCards, plural } from './layout.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// binders: in shelf order. cards: { id: card } (for cover windows).
// current: the binder to start at. onOpen(binder): open it. onNew(): make a new binder.
// fadeIn: fade the shelf in.
export function mountShelf(root, { binders, cards, current = null, onOpen, onNew, fadeIn = true }) {
  const view = document.createElement('div');
  view.className = fadeIn ? 'shelf-view' : 'shelf-view shelf-view--still';
  view.innerHTML = `
    <header class="toolbar">
      <span></span>
      <h1 class="toolbar__title shelf-view__title">My binders</h1>
      <span></span>
    </header>
    <div class="shelf">
      <ul class="shelf__track" aria-label="Your binders"></ul>
      <div class="shelf__floor" aria-hidden="true"></div>
      <div class="shelf__dots" aria-hidden="true"></div>
    </div>
    <nav class="page-nav" aria-label="Look along the shelf">
      <button class="page-nav__btn" type="button" data-dir="prev" aria-label="Previous binder">‹</button>
      <span class="page-nav__label" aria-live="polite"></span>
      <button class="page-nav__btn" type="button" data-dir="next" aria-label="Next binder">›</button>
    </nav>
  `;
  const track = view.querySelector('.shelf__track');
  const label = view.querySelector('.page-nav__label');
  const prevBtn = view.querySelector('[data-dir="prev"]');
  const nextBtn = view.querySelector('[data-dir="next"]');

  // ---------- The binders, and a space for a new one ----------
  const slots = binders.map((binder) => {
    const li = document.createElement('li');
    li.className = 'shelf__slot';
    const count = plural(countCards(binder), 'card');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'shelf__binder';
    btn.setAttribute('aria-label', `Open binder: ${binder.name}, ${count}`);
    // A box with thickness: the cover in front, a spine on each side. More cards: a fatter binder.
    btn.style.setProperty('--fat', Math.min(1, countCards(binder) / 60).toFixed(2));
    const cover = document.createElement('span');
    cover.className = 'shelf__cover';
    decorateCover(cover, binder, cards);
    const color = coverOf(binder).color;
    const spines = ['left', 'right'].map((side) => {
      const spine = document.createElement('span');
      spine.className = `shelf__spine shelf__spine--${side}`;
      spine.classList.toggle('is-dark', isDark(color));
      spine.style.setProperty('--cover-color', color);
      const spineName = document.createElement('span');
      spineName.className = 'shelf__spine-name';
      spineName.textContent = binder.name; // plain text, never HTML
      const spineCount = document.createElement('span');
      spineCount.className = 'shelf__spine-count';
      spineCount.textContent = countCards(binder);
      spine.append(spineName, spineCount);
      return spine;
    });
    btn.append(cover, ...spines);
    btn.addEventListener('click', () => choose(li, () => pullOut(btn, () => onOpen(binder))));
    const name = document.createElement('p');
    name.className = 'shelf__name';
    name.textContent = binder.name; // plain text, never HTML
    const small = document.createElement('p');
    small.className = 'shelf__count';
    small.textContent = count;
    li.append(btn, name, small);
    return li;
  });
  const newSlot = document.createElement('li');
  newSlot.className = 'shelf__slot';
  newSlot.innerHTML = `
    <button type="button" class="shelf__new"><span aria-hidden="true">＋</span>New binder</button>
    <p class="shelf__name">&nbsp;</p><p class="shelf__count">&nbsp;</p>`;
  newSlot.querySelector('button').addEventListener('click', () => choose(newSlot, onNew));
  slots.push(newSlot);
  track.append(...slots);

  // Dots on the right, one per binder (too many to be useful: none)
  const dotBox = view.querySelector('.shelf__dots');
  const dots = slots.length > 1 && slots.length <= 12 ? slots.map((slot, i) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.tabIndex = -1; // the arrows and ← → do this for the keyboard
    dot.className = 'shelf__dot';
    dot.addEventListener('click', () => scrollToSlot(i));
    return dot;
  }) : [];
  dotBox.append(...dots);

  // ---------- Which one is in the middle ----------
  let centered = Math.max(0, binders.indexOf(current));
  let frame = 0;

  // How far each binder is from the middle, in binders: --d goes from -1 (left) to 1 (right),
  // --near from 1 (in the middle) to 0 (one away), --far from 0 up to 3. The CSS turns,
  // shrinks and fades them from these. Further away is blurrier, and further back.
  function measure() {
    frame = 0;
    const mid = track.scrollLeft + track.clientWidth / 2;
    let best = 0;
    let bestDistance = Infinity;
    slots.forEach((slot, i) => {
      const center = slot.offsetLeft + slot.offsetWidth / 2;
      const d = (center - mid) / slot.offsetWidth;
      if (Math.abs(d) < bestDistance) {
        best = i;
        bestDistance = Math.abs(d);
      }
      const far = Math.min(3, Math.abs(d));
      slot.style.setProperty('--d', Math.max(-1, Math.min(1, d)).toFixed(3));
      slot.style.setProperty('--near', (1 - Math.min(1, far)).toFixed(3));
      slot.style.setProperty('--far', far.toFixed(3));
      slot.style.zIndex = String(100 - Math.round(far * 10));
      // Blur in whole pixels: a new blur means drawing the binder again, so not every frame
      const blur = Math.min(3, Math.round((far - 0.6) * 1.6));
      const filter = blur > 0 ? `blur(${blur}px)` : '';
      if (slot.style.filter !== filter) slot.style.filter = filter;
    });
    return best;
  }
  // Swiping: whichever binder is nearest the middle is the middle one. (Not while gliding
  // to a binder that was chosen: that one is the middle one already.)
  let glideTo = null; // where a glide is going (scrollLeft), or null
  let glideTimer = 0;
  // The glide is over (or was never started): snapping can come back on after a mouse drag
  function glideDone() {
    glideTo = null;
    if (!mouseDrag) track.classList.remove('is-dragging');
  }
  track.addEventListener('scroll', () => {
    frame ||= requestAnimationFrame(() => {
      const best = measure();
      if (glideTo !== null && Math.abs(track.scrollLeft - glideTo) > 2) return;
      glideDone();
      if (best !== centered) {
        centered = best;
        updateNav();
      }
    });
  }, { passive: true });
  // A finger or wheel takes over from a glide
  for (const type of ['pointerdown', 'wheel', 'touchstart']) {
    track.addEventListener(type, () => { glideTo = null; }, { passive: true });
  }

  // ---------- Sliding with a mouse ----------
  // Fingers and trackpads slide the shelf already. A mouse can drag it too: it settles on
  // the nearest binder when you let go, and the drag doesn't count as a tap on a binder.
  let mouseDrag = null;
  let justDragged = false; // a drag just ended: the click that comes with letting go isn't a tap
  track.addEventListener('pointerdown', (event) => {
    justDragged = false;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    mouseDrag = { id: event.pointerId, x: event.clientX, left: track.scrollLeft, moved: false };
  });
  track.addEventListener('pointermove', (event) => {
    if (!mouseDrag || event.pointerId !== mouseDrag.id) return;
    if (!event.buttons) { // let go somewhere else, without us hearing about it
      mouseDrag = null;
      return;
    }
    const dx = event.clientX - mouseDrag.x;
    if (!mouseDrag.moved) {
      if (Math.abs(dx) < 5) return; // still a click
      mouseDrag.moved = true;
      track.classList.add('is-dragging'); // no snapping while it follows the mouse
      try { track.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }
    }
    track.scrollLeft = mouseDrag.left - dx;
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

  function updateNav() {
    label.textContent = centered < binders.length ? `${centered + 1} of ${binders.length}` : 'New binder';
    prevBtn.disabled = centered === 0;
    nextBtn.disabled = centered === slots.length - 1;
    slots.forEach((slot, i) => slot.classList.toggle('is-centered', i === centered));
    dots.forEach((dot, i) => dot.classList.toggle('is-current', i === centered));
  }

  // Bring a binder to the middle. It counts as the middle one straight away (so a second
  // tap opens it, even before the scrolling has finished).
  function scrollToSlot(i, smooth = true) {
    centered = Math.max(0, Math.min(slots.length - 1, i));
    const slot = slots[centered];
    const left = slot.offsetLeft + slot.offsetWidth / 2 - track.clientWidth / 2;
    const glide = smooth && !reducedMotion.matches;
    if (glide) {
      glideTo = Math.max(0, Math.min(track.scrollWidth - track.clientWidth, left));
      clearTimeout(glideTimer);
      glideTimer = setTimeout(glideDone, 1000); // in case it never quite arrives
    }
    track.scrollTo({ left, behavior: glide ? 'smooth' : 'auto' });
    updateNav();
    if (!glide) {
      measure();
      glideDone();
    }
  }

  // Tapping one that isn't in the middle brings it to the middle; tapping the middle one uses it
  function choose(slot, use) {
    const i = slots.indexOf(slot);
    if (i !== centered) {
      scrollToSlot(i);
      return;
    }
    use();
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
    // From where it stands (turned a little, maybe). Not halfway through a turn: stop that first.
    btn.style.transition = 'none';
    const from = getComputedStyle(btn).transform;
    const base = from === 'none' ? '' : from;
    btn.animate([
      { transform: `${base} translateY(0)` },
      { transform: `${base} translateY(-4%) scale(1.06)`, offset: 0.45 },
      { transform: `${base} translateY(-2%) scale(1.25)`, opacity: 0 },
    ], { duration: 420, easing: 'cubic-bezier(.3, .7, .3, 1)', fill: 'forwards' }).finished.then(done, done);
    setTimeout(done, 600); // open even if the animation never finishes (e.g. a background tab)
  }

  prevBtn.addEventListener('click', () => scrollToSlot(centered - 1));
  nextBtn.addEventListener('click', () => scrollToSlot(centered + 1));
  track.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const i = centered + (event.key === 'ArrowRight' ? 1 : -1);
    if (i < 0 || i >= slots.length) return;
    scrollToSlot(i);
    slots[i].querySelector('button').focus({ preventScroll: true });
  });

  root.replaceChildren(view);
  scrollToSlot(centered, false);
  // A new screen size (e.g. turning the phone): sizes change, so put the middle one back
  let lastWidth = track.clientWidth;
  const resized = new ResizeObserver(() => {
    if (track.clientWidth === lastWidth) return;
    lastWidth = track.clientWidth;
    scrollToSlot(centered, false);
  });
  resized.observe(track);

  return {
    destroy() {
      cancelAnimationFrame(frame);
      clearTimeout(glideTimer);
      resized.disconnect();
      view.remove();
    },
  };
}
