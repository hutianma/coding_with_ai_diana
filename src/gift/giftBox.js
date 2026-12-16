// A wrapped gift box (drawn with CSS, see gift.css): wrapping paper in a color and pattern, a
// ribbon and a bow on the lid. Used for the preview when you send a gift and for unwrapping.
//
// <div class="gift-box">
//   <div class="gift-box__inside">  what's in it (rises out when the box opens)
//   <div class="gift-box__body">    the box, with a ribbon down the middle
//   <div class="gift-box__lid">     the lid, with the bow on top
import { patternBackground } from '../decor/patterns.js';
import { wrapOf } from './giftFile.js';
import { isLight } from '../decor/colorWheel.js';

const BOW = `
<svg class="gift-box__bow" viewBox="0 0 100 60" aria-hidden="true">
  <path class="gift-box__tail" d="M47 38 L30 60 L38 58 L41 64 L50 42Z"/>
  <path class="gift-box__tail" d="M53 38 L70 60 L62 58 L59 64 L50 42Z"/>
  <path class="gift-box__loop" d="M50 34 C38 10 8 4 10 22 C12 38 34 40 50 34Z"/>
  <path class="gift-box__loop" d="M50 34 C62 10 92 4 90 22 C88 38 66 40 50 34Z"/>
  <path class="gift-box__fold" d="M48 32 C38 18 22 14 18 22" fill="none"/>
  <path class="gift-box__fold" d="M52 32 C62 18 78 14 82 22" fill="none"/>
  <ellipse class="gift-box__knot" cx="50" cy="34" rx="8" ry="7"/>
</svg>`;

// The pattern's color on the paper: white shows on everything but the palest papers (cream,
// butter, or a pale one from the color wheel)
const patternInk = (color) => (isLight(color, 220) ? '#f4b6c8' : 'rgba(255,255,255,0.7)');

export function createGiftBox(wrap) {
  const box = document.createElement('div');
  box.className = 'gift-box';
  box.innerHTML = `
    <div class="gift-box__inside"></div>
    <div class="gift-box__body"></div>
    <div class="gift-box__lid">${BOW}</div>`;
  setWrap(box, wrap);
  return box;
}

// Change the wrapping paper and ribbon
export function setWrap(box, wrap) {
  const { color, pattern, ribbon } = wrapOf(wrap);
  box.style.setProperty('--paper', patternBackground(pattern, patternInk(color), { under: color, scale: 0.8 }));
  box.style.setProperty('--ribbon', ribbon);
}
