// Placing stickers on a surface: drag to move, pinch (or the buttons) to resize and
// turn, ✕ to remove. Used by the cover editor and the journal page editor, where the
// "stickers" can also be cards, badges, polaroids, washi tape and text.
import { createSticker, placeSticker } from './stickers.js';
import { makeId } from '../storage/ids.js';

export const MIN_SCALE = 0.3;
export const MAX_SCALE = 3;

// surface: the element the stickers sit on (position: relative).
// stickers: the array of placed stickers; it is changed in place.
// render(sticker): draws one (default: a sticker image); it may return null to skip one.
// onSelect(sticker | null): called when the selection changes.
// placeNew: 'edges' (around the edges, for covers) or 'scatter' (anywhere, for pages).
export function createStickerLayer(surface, stickers, { render = createSticker, onSelect = null, placeNew = 'edges' } = {}) {
  const layer = document.createElement('div');
  layer.className = 'sticker-layer';
  layer.tabIndex = -1; // somewhere for keyboard focus to go after removing a sticker
  surface.append(layer);

  const tools = document.createElement('div');
  tools.className = 'sticker-tools';
  tools.hidden = true;
  tools.innerHTML = `
    <button type="button" data-tool="smaller" aria-label="Make the sticker smaller">−</button>
    <button type="button" data-tool="bigger" aria-label="Make the sticker bigger">+</button>
    <button type="button" data-tool="left" aria-label="Turn the sticker left">⟲</button>
    <button type="button" data-tool="right" aria-label="Turn the sticker right">⟳</button>
    <button type="button" data-tool="front" aria-label="Bring the sticker to the front">⬆︎</button>
    <button type="button" data-tool="delete" aria-label="Remove the sticker">✕</button>
  `;

  let selectedId = null;

  function makeEl(sticker) {
    const el = render(sticker);
    if (!el) return null;
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', `${el.dataset.name ?? 'Sticker'}: drag to move`);
    el.classList.toggle('is-selected', sticker.id === selectedId);
    return el;
  }

  // Redraw every sticker; keep keyboard focus on the selected one if it had focus
  function draw({ focus = false } = {}) {
    layer.replaceChildren(...stickers.map(makeEl).filter(Boolean));
    tools.hidden = !selectedId;
    if (focus) (layer.querySelector(`[data-sticker-id="${selectedId}"]`) ?? layer).focus();
  }

  const byId = (id) => stickers.find((s) => s.id === id);

  function select(id) {
    const changed = id !== selectedId;
    selectedId = id;
    for (const el of layer.children) el.classList.toggle('is-selected', el.dataset.stickerId === id);
    tools.hidden = !id;
    if (changed) onSelect?.(byId(id) ?? null);
  }

  // resized: the size was changed on purpose (pinch, wheel, − / +), so that's the size wanted
  function update(sticker, { resized = false } = {}) {
    sticker.scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, sticker.scale));
    if (resized) wanted.set(sticker.id, sticker.scale);
    sticker.x = Math.min(1, Math.max(0, sticker.x));
    sticker.y = Math.min(1, Math.max(0, sticker.y));
    const el = layer.querySelector(`[data-sticker-id="${sticker.id}"]`);
    if (el) placeSticker(el, sticker);
    keepInside(el, sticker);
  }

  // A text stays on the paper: not bigger than the page, and not pushed past an edge (it's
  // moved back in). Measured, as how big a text is depends on its words, font and size.
  // Made smaller only for now: the size you chose is remembered (wanted), so when it fits
  // again (fewer words, turned back straight) it grows back.
  const wanted = new Map(); // sticker id → the size chosen
  function keepInside(el, sticker) {
    if (!el || el.dataset.width !== 'auto') return;
    const W = surface.clientWidth;
    const H = surface.clientHeight;
    if (!W || !H) return; // (not on screen yet)
    if (!wanted.has(sticker.id)) wanted.set(sticker.id, sticker.scale);
    if (sticker.scale !== wanted.get(sticker.id)) {
      sticker.scale = wanted.get(sticker.id);
      placeSticker(el, sticker);
    }
    const turn = (sticker.rotation * Math.PI) / 180;
    const [cos, sin] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
    const half = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      return [(w * cos + h * sin) / 2, (w * sin + h * cos) / 2];
    };
    let [hw, hh] = half();
    const fits = Math.min(W / (2 * hw), H / (2 * hh));
    if (fits < 1) {
      sticker.scale = Math.max(MIN_SCALE, sticker.scale * fits * 0.98);
      placeSticker(el, sticker);
      [hw, hh] = half();
    }
    const within = (v, h, size) => (2 * h >= size ? 0.5 : Math.min(1 - h / size, Math.max(h / size, v)));
    sticker.x = within(sticker.x, hw, W);
    sticker.y = within(sticker.y, hh, H);
    placeSticker(el, sticker);
    // A font still on its way (e.g. a Chinese one) can make it bigger: measure again then
    if (document.fonts?.status === 'loading') {
      document.fonts.ready.then(() => { if (el.isConnected) keepInside(el, sticker); });
    }
  }

  // ---------- Fingers and mouse ----------
  const pointers = new Map(); // pointerId → { x, y }
  let grabbed = null; // the sticker being moved

  layer.addEventListener('pointerdown', (event) => {
    // A second finger while one is holding a sticker: that's a pinch, wherever it lands
    if (grabbed && pointers.size === 1) {
      try { layer.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      return;
    }
    const el = event.target.closest('.sticker');
    if (!el) {
      select(null);
      return;
    }
    event.preventDefault();
    grabbed = byId(el.dataset.stickerId);
    select(grabbed.id);
    try { layer.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  });

  layer.addEventListener('pointermove', (event) => {
    const last = pointers.get(event.pointerId);
    if (!last || !grabbed) return;
    const rect = surface.getBoundingClientRect();
    if (pointers.size === 1) {
      grabbed.x += (event.clientX - last.x) / rect.width;
      grabbed.y += (event.clientY - last.y) / rect.height;
    } else if (pointers.size === 2) {
      // Pinch to resize, twist to turn
      const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)?.[1];
      if (other) {
        const before = { d: Math.hypot(last.x - other.x, last.y - other.y), a: Math.atan2(last.y - other.y, last.x - other.x) };
        const after = { d: Math.hypot(event.clientX - other.x, event.clientY - other.y), a: Math.atan2(event.clientY - other.y, event.clientX - other.x) };
        if (before.d > 0) grabbed.scale *= after.d / before.d;
        grabbed.rotation += ((after.a - before.a) * 180) / Math.PI;
      }
    }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    update(grabbed, { resized: pointers.size === 2 });
  });

  const release = (event) => {
    pointers.delete(event.pointerId);
    if (!pointers.size) grabbed = null;
  };
  layer.addEventListener('pointerup', release);
  layer.addEventListener('pointercancel', release);

  // Scroll wheel on a computer: resize the selected sticker
  layer.addEventListener('wheel', (event) => {
    const sticker = byId(selectedId);
    if (!sticker || !event.target.closest('.sticker')) return;
    event.preventDefault();
    sticker.scale *= Math.exp(-event.deltaY * 0.002);
    update(sticker, { resized: true });
  }, { passive: false });

  // ---------- Buttons (and keyboard) ----------
  tools.addEventListener('click', (event) => {
    const tool = event.target.closest('[data-tool]')?.dataset.tool;
    const sticker = byId(selectedId);
    if (!tool || !sticker) return;
    if (tool === 'smaller') sticker.scale /= 1.15;
    if (tool === 'bigger') sticker.scale *= 1.15;
    if (tool === 'left') sticker.rotation -= 15;
    if (tool === 'right') sticker.rotation += 15;
    if (tool === 'front' || tool === 'delete') {
      stickers.splice(stickers.indexOf(sticker), 1);
      if (tool === 'front') stickers.push(sticker);
      else select(null);
      draw({ focus: true });
      return;
    }
    update(sticker, { resized: tool === 'smaller' || tool === 'bigger' });
  });

  layer.addEventListener('focusin', (event) => {
    const el = event.target.closest('.sticker');
    if (el) select(el.dataset.stickerId);
  });

  // Arrow keys move the selected sticker; Delete removes it
  layer.addEventListener('keydown', (event) => {
    const sticker = byId(selectedId);
    if (!sticker) return;
    const step = event.shiftKey ? 0.05 : 0.01;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[event.key]) {
      event.preventDefault();
      sticker.x += moves[event.key][0];
      sticker.y += moves[event.key][1];
      update(sticker);
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      stickers.splice(stickers.indexOf(sticker), 1);
      select(null);
      draw({ focus: true });
    }
  });

  draw();

  return {
    tools, // put this element wherever the editor wants its sticker buttons

    get selected() { return byId(selectedId) ?? null; },

    // Let go of the selected sticker (e.g. when something on another layer is picked)
    deselect() { select(null); },

    // Add a sticker, a little tilted, and select it so it can be moved straight away.
    // kind 'image' / 'builtin' take the image / sticker name; other kinds take their fields.
    // Covers: somewhere around the edges (not on top of the middle). Pages: anywhere.
    add(kind, value) {
      const angle = Math.random() * Math.PI * 2;
      const where = placeNew === 'scatter'
        ? { x: 0.3 + Math.random() * 0.4, y: 0.25 + Math.random() * 0.5 }
        : { x: 0.5 + Math.cos(angle) * (0.25 + Math.random() * 0.1), y: 0.55 + Math.sin(angle) * (0.3 + Math.random() * 0.08) };
      const sticker = {
        id: makeId('sticker'),
        kind,
        ...(kind === 'image' ? { image: value } : kind === 'builtin' ? { name: value } : value),
        ...where,
        scale: 1,
        rotation: Math.round((Math.random() - 0.5) * (kind === 'text' ? 8 : 24)), // (words: only a little, to stay easy to read)
      };
      stickers.push(sticker);
      draw();
      select(sticker.id);
      update(sticker); // (a long text: kept on the page)
      return sticker;
    },

    // Put these stickers in place of all the ones there (e.g. from a cover template)
    replaceAll(list) {
      select(null);
      stickers.splice(0, stickers.length, ...list);
      draw();
    },

    // Keep every text on the paper (e.g. when the editor opens: older texts weren't)
    fitAll() {
      for (const sticker of stickers) keepInside(layer.querySelector(`[data-sticker-id="${sticker.id}"]`), sticker);
    },

    // Draw one sticker again after its look changed (e.g. a text was edited)
    redraw(sticker) {
      const old = layer.querySelector(`[data-sticker-id="${sticker.id}"]`);
      const el = makeEl(sticker);
      if (old && el) {
        old.replaceWith(el);
        keepInside(el, sticker); // (a text that got longer: kept on the page)
      }
    },
  };
}
