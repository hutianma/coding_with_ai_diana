// The little warehouse: all your binders and boxes on metal shelves. Binders stand side by
// side like books, spine out (name and number of cards on the spine; more cards: a fatter
// spine); boxes and gacha machines sit facing you, with a label on the shelf's edge. When a shelf is full, the
// next thing goes on the shelf below.
// Tap a binder to pull it off the shelf: the ones next to the gap fall over against their
// neighbour. Tap it again: it turns to show its cover and opens. Tapping beside it puts it
// back (and the others stand up again). Hold one (about half a second) to pick it up, then
// drag it to another spot: the others move out of the way. (Or ‹ Move › once it's out.) The
// order is kept. At the end there's a space for something new.
// door: start behind a roller shutter you pull up (or tap) to come in (when the app opens).
import { decorateCover, coverOf } from './CoverDesign.js';
import { countCards, plural } from './layout.js';
import { builtinUrl } from '../decor/stickers.js';
import { decorateBox, outsideOf, countThings } from '../box/BoxDesign.js';
import { isBox, isGacha, isCd } from '../storage/collection.js';
import { tracksOf } from '../cd/CdDesign.js';
import { remember, recall } from '../storage/db.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
// The rack's sizes. (Set here, and given to shelf.css as --rack-w, --book-h and --post, so
// both always agree.)
const BOOK_H = 0.4; // a binder's height, times the rack's width
const POST = 14; // the posts' width (px)
const INSET = 8; // room between a post and the first thing on a shelf (px)
const NEW_W = 44; // the space for something new (px)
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
// onPaste(): 🔗 Paste link at the top (the Home Screen app: a link a friend sent).
// onDelete(binder): 🗑 Delete under the one that's out (it asks, deletes, draws this again).
// onIdle(): a drag, or the shutter, has just finished (see isBusy()).
export function mountShelf(root, { binders: all, cards, current = null, onOpen, onNew, onTheme = null, onGift = null, onTogether = null, onPaste = null, onDelete = null, fadeIn = true, door = false, onIdle = () => {} }) {
  let binders = arranged(all);
  for (const layer of document.querySelectorAll('.shelf-fly')) layer.remove(); // (back before a binder got there)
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
      <button type="button" class="shelf__delete" hidden>🗑 Delete</button>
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
  for (const [on, cls, icon, text] of [[onGift, 'shelf-view__gift', '🎁', 'Gift'], [onTogether, 'shelf-view__gift shelf-view__together', '🤝', 'Share'], [onPaste, 'shelf-view__gift shelf-view__paste', '🔗', 'Paste link']]) {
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
    const number = isCd(binder) ? tracksOf(binder).length : box ? countThings(binder) : countCards(binder);
    const count = plural(number, isCd(binder) ? 'track' : box ? 'thing' : 'card');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = box ? 'shelf__binder shelf__binder--box' : 'shelf__binder shelf__binder--book';
    if (isGacha(binder)) btn.classList.add('shelf__binder--gacha'); // (kept like a box, drawn as a machine)
    if (isCd(binder)) btn.classList.add('shelf__binder--cd'); // (kept like a box, drawn as an album)
    btn.dataset.label = `${binder.name}, ${count}`; // "Take out" or "Open" goes in front (updateNav)
    // Something new from friends (a shared binder, M25): a red dot until you open it
    if (binder.shared && (binder.shared.unseen || binder.shared.inbox?.length)) {
      btn.dataset.label += ', new from friends';
      const dot = document.createElement('span');
      dot.className = 'shelf__news';
      dot.setAttribute('aria-hidden', 'true');
      li.append(dot);
    }
    // More cards: a fatter binder (a wider spine)
    const fat = box ? 1 : Math.min(1, number / 60);
    sizes.set(binder, fat);
    const color = box ? outsideOf(binder).color : coverOf(binder).color;
    li.style.setProperty('--cover-color', color); // (for its top, spine and label too)
    const top = document.createElement('span');
    top.className = 'shelf__top'; // its top, seen from a little above
    top.setAttribute('aria-hidden', 'true');
    // A box: its front. A binder: its cover is its side (it shows when it turns to open).
    const cover = document.createElement('span');
    cover.className = 'shelf__cover';
    if (box) decorateBox(cover, binder, { count });
    else decorateCover(cover, binder, cards);
    const shadow = document.createElement('span');
    shadow.className = 'shelf__shadow';
    shadow.setAttribute('aria-hidden', 'true');
    // The name and number: a box's on a label on the shelf's edge, a binder's on its spine
    const label = document.createElement('span');
    label.className = box ? 'shelf__label' : 'shelf__spine-label';
    label.setAttribute('aria-hidden', 'true');
    const labelName = document.createElement('span');
    labelName.className = 'shelf__label-name';
    labelName.textContent = binder.name; // plain text, never HTML
    const labelCount = document.createElement('span');
    labelCount.className = 'shelf__label-count';
    labelCount.textContent = number;
    label.append(labelName, labelCount);
    if (box) {
      btn.append(shadow, top, cover);
      li.append(btn, label);
    } else {
      // The spine: the cover's color, a label window, a finger hole to pull it out by
      const spine = document.createElement('span');
      spine.className = `shelf__spine shelf__spine--${coverOf(binder).material ?? 'plain'}`;
      spine.setAttribute('aria-hidden', 'true');
      const ring = document.createElement('span');
      ring.className = 'shelf__ring';
      spine.append(label, ring);
      btn.append(shadow, top, spine, cover);
      li.append(btn);
    }
    // A gift or a shared binder: a little tag hanging from it
    const tags = [];
    if (binder.gift) tags.push(['shelf__gift-tag', binder.gift.from ? `🎁 From ${binder.gift.from}` : '🎁 Gift']); // plain text
    if (binder.shared) tags.push(['shelf__gift-tag shelf__shared-tag', '🤝 Shared']);
    li.classList.toggle('has-tag', tags.length > 0); // (in front of its neighbours: the tag hangs over them)
    for (const [cls, text] of tags) {
      const tag = document.createElement('span');
      tag.className = cls;
      tag.textContent = text;
      (box ? cover : btn).append(tag);
    }
    btn.addEventListener('click', (event) => {
      if (swallowClick) { event.preventDefault(); return; }
      choose(binder, () => pullOut(btn, () => onOpen(binder)));
    });
    return li;
  }
  const sizes = new Map(); // binder → how fat it is (0–1)
  for (const binder of binders) slots.set(binder, makeSlot(binder));
  const newSlot = document.createElement('li');
  newSlot.className = 'shelf__slot shelf__slot--new';
  newSlot.innerHTML = `
    <button type="button" class="shelf__new" data-label="New binder or box" aria-label="New binder or box">
      <span class="shelf__new-face" aria-hidden="true"><span>＋</span>New</span>
    </button>`;
  newSlot.querySelector('button').addEventListener('click', () => choose(null, onNew));
  list.append(...binders.map((b) => slots.get(b)), newSlot);

  // ---------- Where everything goes ----------
  // Side by side along each shelf (binders touching, a little room around boxes); what
  // doesn't fit goes on the next shelf. Each spot: --x and --w (px) and --row (its shelf).
  const spots = new Map(); // <li> → { row, x, w }
  let bookH = 0;
  // instant: no sliding into the spots (when the warehouse opens, or the screen changes)
  function layout({ instant = false } = {}) {
    if (instant) view.classList.add('is-placing');
    // (From the page's width, not measured: measuring draws the page)
    const rackW = Math.min(document.documentElement.clientWidth - 20, 540);
    bookH = rackW * BOOK_H;
    view.style.setProperty('--rack-w', `${rackW}px`);
    view.style.setProperty('--book-h', `${bookH.toFixed(1)}px`);
    view.style.setProperty('--post', `${POST}px`);
    view.style.setProperty('--inset', `${INSET}px`);
    const room = rackW - 2 * POST - 2 * INSET;
    let row = 0;
    let x = 0;
    let last = null;
    const place = (li, w, kind) => {
      const gap = last === 'book' && kind === 'book' ? 0 : 6;
      if (x > 0 && x + gap + w > room) { row++; x = 0; } else if (x > 0) x += gap;
      li.style.setProperty('--x', `${x.toFixed(1)}px`);
      li.style.setProperty('--w', `${w.toFixed(1)}px`);
      li.style.setProperty('--row', row);
      spots.set(li, { row, x, w });
      x += w;
      last = kind;
    };
    for (const b of binders) {
      if (isBox(b)) place(slots.get(b), bookH / 1.45, 'box');
      else place(slots.get(b), Math.max(26, bookH * (0.16 + 0.1 * sizes.get(b))), 'book');
    }
    place(newSlot, NEW_W, 'new');
    // Enough shelves for everything, and at least as many as fit (so the rack reaches up the wall)
    const rowH = newSlot.offsetHeight || 1;
    const fit = Math.floor((scroller.clientHeight - 20 - bookH * 0.22) / rowH); // (less the room above the top shelf: --rack-top)
    const shelves = Math.max(MIN_SHELVES, fit, row + 1);
    rack.style.setProperty('--shelves', shelves);
    view.classList.remove('is-placing'); // (the spots are drawn now: later moves slide)
    if (boards.children.length !== shelves) {
      boards.replaceChildren(...Array.from({ length: shelves }, () => {
        const board = document.createElement('span');
        board.className = 'rack__board';
        return board;
      }));
    }
  }

  // Where binder i is: its shelf, and its place along it (from 1)
  function whereIs(i) {
    const at = spots.get(slotAt(i));
    const place = [...binders.map((b) => slots.get(b)), newSlot].slice(0, i).filter((li) => spots.get(li).row === at.row).length + 1;
    return { shelf: at.row + 1, place };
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
    const contents = binder && (isCd(binder) ? plural(tracksOf(binder).length, 'track') : isBox(binder) ? plural(countThings(binder), 'thing') : plural(countCards(binder), 'card'));
    $('.shelf__count').textContent = binder ? contents + from + shared : 'a binder or a box';
    const chosenOut = out && !!binder;
    $('.shelf__hint').hidden = chosenOut;
    $('.shelf__move').hidden = !chosenOut;
    $('.shelf__delete').hidden = !chosenOut || !onDelete;
    if (chosenOut) $('.shelf__delete').setAttribute('aria-label', `Delete ${binder.name}`);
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
    lean(chosenOut && !isBox(binder) ? centered : -1);
  }

  // A binder pulled out leaves a gap: the binders next to it on that shelf fall over into it,
  // until they rest on the one across the gap (the ones after it lean back; at the end of a
  // row, the ones before it lean forward). gapAt -1: everything stands up straight.
  function lean(gapAt) {
    const leaning = new Map(); // <li> → degrees (minus: towards the start of the shelf)
    if (gapAt >= 0) {
      const row = spots.get(slotAt(gapAt)).row;
      const books = (from, step) => {
        const found = [];
        for (let i = from; i >= 0 && i < binders.length; i += step) {
          if (isBox(binders[i]) || spots.get(slotAt(i)).row !== row) break;
          found.push(slots.get(binders[i]));
        }
        return found;
      };
      const after = books(gapAt + 1, 1);
      const before = books(gapAt - 1, -1);
      const gap = spots.get(slotAt(gapAt)).w;
      const angle = (Math.asin(Math.min(0.9, gap / bookH)) * 180) / Math.PI;
      if (after.length) after.forEach((li) => leaning.set(li, -angle));
      else before.forEach((li) => leaning.set(li, angle));
    }
    for (const li of slots.values()) {
      const deg = leaning.get(li);
      li.classList.toggle('is-leaning', deg !== undefined);
      li.classList.toggle('is-leaning-forward', deg > 0);
      if (deg !== undefined) li.style.setProperty('--lean', `${deg.toFixed(1)}deg`);
      else li.style.removeProperty('--lean');
    }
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
    flyOpen(btn, open);
  }

  // It flies off the shelf to where it will be once open, in one go, while the warehouse
  // fades away behind it: a binder turns to show its cover on the way; a box is lifted in
  // an arc and put down, seen from above (its lid goes out of sight).
  // It all happens in a layer over the whole screen: the warehouse, moved there as it is;
  // over it, the open page's background, fading in; in front, a copy of the thing, flying
  // (the shelf would cut it off). It opens underneath, unseen until the copy is there.
  // The copy is drawn at the size it ends up and starts shrunk to its size on the shelf, so
  // it's sharp all the way (a phone draws a moving thing once, at its starting size, and
  // just stretches that: one drawn small and grown looks blurry until the real one shows).
  let flying = null; // (that layer)
  function flyOpen(btn, open) {
    const box = btn.classList.contains('shelf__binder--box');
    const li = btn.closest('.shelf__slot');
    const from = li.getBoundingClientRect();
    const here = view.getBoundingClientRect();
    const scrolled = scroller.scrollTop;
    const start = getComputedStyle(btn).transform; // (it may still be on its way out)
    const layer = document.createElement('div');
    layer.className = 'shelf-fly';
    layer.setAttribute('aria-hidden', 'true');
    const sizes = getComputedStyle(li);
    for (const name of ['--book-h', '--beam-h', '--deck-h', '--row-h']) layer.style.setProperty(name, sizes.getPropertyValue(name));
    const fade = document.createElement('div');
    fade.className = 'shelf-fly__fade';
    const copy = li.cloneNode(true);
    copy.classList.remove('is-leaning', 'is-leaning-forward', 'is-centered');
    copy.classList.add('is-out');
    copy.querySelector(':scope > .shelf__label')?.remove(); // (a box's label stays on the shelf's edge)
    Object.assign(copy.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
    const thing = copy.querySelector('.shelf__binder');
    thing.style.transition = 'none'; // (only ever moved by flying)
    thing.style.transform = start;
    btn.style.visibility = 'hidden'; // (not its spot: a box's label stays on the shelf's edge)
    view.classList.add('shelf-view--still'); // (moving it mustn't fade it in again)
    Object.assign(view.style, { position: 'absolute', left: `${here.left}px`, top: `${here.top}px`, width: `${here.width}px`, height: `${here.height}px`, margin: '0', zIndex: '0' }); // (everything in it stays under the background)
    layer.append(view, fade, copy);
    document.body.append(layer);
    scroller.scrollTop = scrolled; // (moving it scrolls it back to the top)
    flying = layer;
    const end = box ? 'none' : 'translate3d(0, -30%, 60px) rotateY(-90deg)';

    // Open it underneath (the shelf goes away), unseen and untouchable for now
    open();
    const opened = document.querySelector(box ? '.box-view' : '.binder-view');
    const target = opened?.querySelector(box ? '.box-scene' : '.leaf--cover');
    if (opened) {
      opened.classList.add(box ? 'box-view--still' : 'binder-view--still'); // (no fading in of its own)
      opened.style.opacity = '0'; // (not visibility: a binder's pages set their own)
      opened.inert = true;
    }
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (opened) {
        opened.style.opacity = '';
        opened.inert = false;
      }
      view.remove(); // (the page stops looking like the warehouse, under the background)
      layer.style.pointerEvents = 'none';
      layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).finished.then(() => layer.remove(), () => layer.remove());
      setTimeout(() => layer.remove(), 400);
    };
    if (!target) {
      finish();
      return;
    }
    // Where its front is and ends up (turned, before flying), and where it needs to go
    const front = () => copy.querySelector('.shelf__cover').getBoundingClientRect();
    // Where everything on its front is, as parts of the front (to check it's drawn the same big)
    // (only things with a size, as it is first measured, turned to face you: a hidden one has
    // none, wherever it is)
    let shown = null;
    const layout = () => {
      const f = front();
      shown ??= [...copy.querySelectorAll('.shelf__cover *')].filter((el) => el.getClientRects().length && el.getBoundingClientRect().width > 0);
      return shown.map((el) => {
        const r = el.getBoundingClientRect();
        return [(r.left - f.left) / f.width, (r.top - f.top) / f.height, r.width / f.width, r.height / f.height];
      });
    };
    const begun = front();
    thing.style.transform = end;
    const at = front();
    const layoutAt = layout();
    thing.style.transform = start;
    const to = target.getBoundingClientRect();
    const x = at.left + at.width / 2 - from.left; // (its middle, in the copy)
    const y = at.top + at.height / 2 - from.top;
    const toX = to.left + to.width / 2;
    const toY = to.top + to.height / 2;
    // Drawn big: the copy is zoomed in a frame placed so its front lands on the target
    const frame = document.createElement('div');
    frame.className = 'shelf-fly__thing';
    copy.style.transition = 'none';
    copy.replaceWith(frame);
    frame.append(copy);
    // Words on a cover are sized to it (cqi); drawn big, Safari makes those twice as big
    // (the cover came out jumbled until the real one showed), so they keep the size they
    // are now, in px, which every browser zooms the same
    for (const el of copy.querySelectorAll('*')) el.style.fontSize = getComputedStyle(el).fontSize;
    let zoom = 1;
    const place = (k) => {
      zoom = k;
      Object.assign(frame.style, {
        left: `${toX - x * k}px`, top: `${toY - y * k}px`, width: `${from.width * k}px`, height: `${from.height * k}px`,
        transformOrigin: `${x * k}px ${y * k}px`,
      });
      Object.assign(copy.style, { left: '0', top: '0', zoom: k === 1 ? '' : String(k) });
    };
    const landed = () => `scale(${to.width / at.width / zoom}, ${to.height / at.height / zoom})`;
    // Check it really lands there, with everything on its front where it was, drawn big (if
    // this browser zooms in some other way, it's drawn at its shelf size and grown instead:
    // a little blurry, but right)
    place(Math.min(6, to.height / at.height));
    frame.style.transform = landed();
    thing.style.transform = end;
    const big = front();
    const near = (a, b) => Math.abs(a - b) < 4;
    const right = near(big.left + big.width / 2, toX) && near(big.top + big.height / 2, toY) && near(big.height, to.height)
      && layout().every((box, i) => box.every((v, j) => !(Math.abs(v - layoutAt[i][j]) > 0.05)));
    if (!right) place(1);
    // Where it starts: just where it is on the shelf (measured, so nothing jumps)
    let away = { x: at.left + at.width / 2 - toX, y: at.top + at.height / 2 - toY };
    const shelfSize = `scale(${1 / zoom})`;
    frame.style.transform = `translate(${away.x}px, ${away.y}px) ${shelfSize}`;
    thing.style.transform = start;
    const now = front();
    away = { x: away.x + begun.left + begun.width / 2 - (now.left + now.width / 2), y: away.y + begun.top + begun.height / 2 - (now.top + now.height / 2) };
    frame.style.transform = '';
    const timing = { duration: box ? 700 : 640, easing: 'cubic-bezier(.45, 0, .2, 1)', fill: 'forwards' };
    // Near the end (a box: once it's down, at 0.9) the page becomes the open one, under the copy,
    // and the copy melts into it (they're drawn a little differently: no sudden swap)
    const swapAt = timing.duration * (box ? 0.9 : 0.8);
    const melt = timing.duration - swapAt + 120;
    fade.animate([{ opacity: 0 }, { opacity: 1 }], { duration: swapAt, easing: 'ease-in', fill: 'forwards' });
    let swapped = false;
    const swap = () => {
      if (swapped) return;
      swapped = true;
      finished = true; // (finish() isn't needed any more)
      view.remove(); // (the page stops looking like the warehouse)
      fade.remove();
      if (opened) {
        opened.style.opacity = '';
        opened.inert = false;
        opened.animate([{ opacity: 0 }, { opacity: 1 }], { duration: melt, easing: 'ease-out' });
      }
      layer.style.pointerEvents = 'none';
      frame.animate([{ opacity: 1 }, { opacity: 0 }], { duration: melt, easing: 'ease-in', fill: 'forwards' });
      setTimeout(() => layer.remove(), melt + 40);
    };
    let flight;
    if (box) {
      // Up in an arc, tipping a little, then put down with a small bump
      const half = (1 + 1 / zoom) / 2;
      frame.animate([
        { transform: `translate(${away.x}px, ${away.y}px) ${shelfSize}`, easing: 'cubic-bezier(.3, 0, .4, 1)' },
        { transform: `translate(${away.x * 0.45}px, ${away.y * 0.45 - Math.max(40, Math.abs(away.y) * 0.25)}px) scale(${half * 1.06}) rotate(-4deg)`, offset: 0.55, easing: 'cubic-bezier(.5, 0, .7, 1)' },
        { transform: `scale(${(to.width / at.width / zoom) * 1.04}, ${(to.height / at.height / zoom) * 1.04})`, offset: 0.78, easing: 'ease-out' },
        { transform: landed(), offset: 0.9 },
        { transform: landed() },
      ], { duration: timing.duration, fill: 'forwards' });
      flight = thing.animate([{ transform: start }, { transform: end }], timing);
      for (const part of copy.querySelectorAll('.shelf__top, .shelf__shadow')) part.animate([{ opacity: getComputedStyle(part).opacity }, { opacity: 0 }], { ...timing, duration: timing.duration * 0.6 });
    } else {
      frame.animate([{ transform: `translate(${away.x}px, ${away.y}px) ${shelfSize}` }, { transform: landed() }], timing);
      flight = thing.animate([{ transform: start }, { transform: end }], timing);
    }
    flight.ready.then(() => setTimeout(swap, swapAt)); // (counted from when it really starts moving)
    flight.finished.then(swap, swap); // (if the timer is late)
    setTimeout(swap, timing.duration + 300); // (if it never gets going, e.g. a background tab)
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
    const { shelf, place } = whereIs(binders.indexOf(binder));
    $('.shelf__said').textContent = `Moved to shelf ${shelf}, spot ${place}`;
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
  // Delete the one that's out (main.js asks first, and draws the warehouse again)
  $('.shelf__delete').addEventListener('click', () => {
    if (binders[centered]) onDelete?.(binders[centered]);
  });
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
    // The shelf under the finger, and the first thing on it whose middle is past the finger:
    // it goes in front of that one (or at the end of the shelf)
    const fingerX = drag.x - r.left - POST - INSET;
    const row = Math.max(0, Math.floor((drag.y - r.top) / drag.li.offsetHeight));
    const from = binders.indexOf(drag.binder);
    let to = null;
    let lastOnRow = null;
    binders.forEach((b, i) => {
      if (b === drag.binder) return;
      const at = spots.get(slots.get(b));
      if (at.row !== row) return;
      lastOnRow = i;
      if (to === null && fingerX < at.x + at.w / 2) to = i;
    });
    if (to === null) {
      if (lastOnRow !== null) to = lastOnRow + 1;
      else to = row >= spots.get(newSlot).row ? binders.length : null; // (by the new space or below: the end)
    }
    if (to === null) return;
    moveTo(drag.binder, to > from ? to - 1 : to);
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

  // ← →: the one next to it. ↑ ↓: the nearest one on the shelf above or below.
  function nextTo(i, key) {
    if (key === 'ArrowLeft') return i - 1;
    if (key === 'ArrowRight') return i + 1;
    const at = spots.get(slotAt(i));
    const row = at.row + (key === 'ArrowUp' ? -1 : 1);
    let best = i;
    let bestD = Infinity;
    for (let j = 0; j <= binders.length; j++) {
      const s2 = spots.get(slotAt(j));
      const d = Math.abs(s2.x + s2.w / 2 - (at.x + at.w / 2));
      if (s2.row === row && d < bestD) { best = j; bestD = d; }
    }
    return best;
  }
  const KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
  list.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setOut(false);
    if (!KEYS.has(event.key)) return;
    event.preventDefault();
    const i = Math.max(0, Math.min(binders.length, nextTo(centered, event.key)));
    centered = i;
    setOut(false);
    slotAt(i).querySelector('button').focus();
    bringIntoView(slotAt(i));
  });

  root.replaceChildren(view);
  layout({ instant: true });
  // A new screen size (e.g. turning the phone): maybe more or fewer shelves fit
  let lastSize = `${scroller.clientWidth}x${scroller.clientHeight}`;
  const resized = new ResizeObserver(() => {
    const size = `${scroller.clientWidth}x${scroller.clientHeight}`;
    if (size === lastSize) return;
    lastSize = size;
    layout({ instant: true });
    updateNav();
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
      if (!flying) view.remove(); // (flying: it goes with its layer, when the binder gets there)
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
