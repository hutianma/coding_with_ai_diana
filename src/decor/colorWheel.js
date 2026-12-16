// The color wheel: one more swatch after the ready-made colors, for any color you like.
// It's an <input type="color"> (iPhone shows its own color picker) hidden over a rainbow
// circle. Once you pick a color with it, the circle shows that color in its middle.
//
// Use: put colorWheel(name) after the radio swatches named `name`, call showColor() to show
// the current color, and onColorWheel() to hear about a picked color.

export const isHex = (color) => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color);

// A saved color: any #rrggbb (lowercase), or the fallback
export const anyColor = (color, fallback) => (isHex(color) ? color.toLowerCase() : fallback);

export function colorWheel(name, label = 'Any color') {
  return `
    <label class="swatch swatch--custom" title="${label}">
      <input type="color" data-wheel="${name}" aria-label="${label}">
    </label>`;
}

const radios = (root, name) => root.querySelectorAll(`input[type="radio"][name="${name}"]`);
const wheelOf = (root, name) => root.querySelector(`input[data-wheel="${name}"]`);

function markWheel(wheel, color) {
  const label = wheel.closest('.swatch--custom');
  label.classList.toggle('is-picked', Boolean(color));
  if (color) label.style.setProperty('--picked', color);
}

// Shows `value`: its ready-made swatch checked, or (a color that isn't one of them) the wheel
export function showColor(root, name, value) {
  const color = String(value ?? '').toLowerCase();
  let preset = false;
  radios(root, name).forEach((input) => {
    input.checked = input.value.toLowerCase() === color;
    preset ||= input.checked;
  });
  const wheel = wheelOf(root, name);
  if (!wheel) return;
  if (isHex(color)) wheel.value = color;
  markWheel(wheel, !preset && isHex(color) ? color : null);
}

// onPick(color) runs for every color the wheel sends (dragging sends many: keep it light,
// or draw at most once a frame). Choosing a ready-made swatch afterwards un-marks the wheel.
export function onColorWheel(root, name, onPick) {
  const wheel = wheelOf(root, name);
  if (!wheel) return;
  wheel.addEventListener('input', () => {
    const color = wheel.value.toLowerCase();
    radios(root, name).forEach((input) => { input.checked = false; });
    markWheel(wheel, color);
    onPick(color);
  });
  radios(root, name).forEach((input) => {
    input.addEventListener('change', () => markWheel(wheel, null));
  });
}

// Draws at most once a frame, however often it's asked
export function oncePerFrame(draw) {
  let frame = 0;
  return () => {
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      draw();
    });
  };
}

// A #rrggbb color moved part of the way (t: 0–1) toward another: lighter toward #ffffff,
// darker toward #000000
export function mixColor(color, toward, t) {
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const a = rgb(color);
  const b = rgb(toward);
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

// A light color (shows up badly on white), from its #rrggbb. over: how bright (0–255) counts
// as light; higher means only the palest colors.
export function isLight(color, over = 200) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > over;
}
