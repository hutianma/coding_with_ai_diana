// Opening a gift: choose the gift file, then unwrap it. Tap the box: the bow comes undone, the
// lid lifts off, the binder rises out and the note from your friend appears. "Keep it" puts
// the binder on your shelf (yours to edit); "Not now" leaves it (open the file again later).
// With Reduce Motion, the box simply fades to the binder.
import { openGift, GiftError, findBlobs } from './giftFile.js';
import { createGiftBox } from './giftBox.js';
import { decorateCover } from '../binder/CoverDesign.js';
import { createCard } from '../cards/Card.js';
import { createJournalSurface, createPiece } from '../journal/JournalPage.js';
import { countCards, plural } from '../binder/layout.js';
import { releaseImage } from '../cards/imageUrls.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Ask for a gift file, open it and unwrap it. onKeep(gift) must save it (and may throw).
// pickFile(): optional, for tests (normally the phone's file picker). Resolves to a File or null.
export async function openGiftFromFile({ onKeep, pickFile = choose }) {
  const file = await pickFile();
  if (!file) return null;
  let gift;
  try {
    gift = await openGift(file);
    checkDraws(gift);
  } catch (err) {
    if (gift) releasePictures(gift);
    alert(err instanceof GiftError ? err.message : 'This gift couldn\'t be opened. Ask your friend to send it again.');
    return null;
  }
  return openUnboxing(gift, { onKeep });
}

// Let go of a gift's pictures (when it isn't kept)
function releasePictures(gift) {
  const blobs = [];
  findBlobs([gift.binder, gift.cards, gift.merch], blobs);
  blobs.forEach(releaseImage);
}

// The phone's file picker, for one gift file. Resolves to the File, or null if none was chosen.
function choose() {
  document.querySelectorAll('input.gift-picker').forEach((old) => old.remove());
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.className = 'gift-picker';
    input.hidden = true;
    let done = false;
    const finish = (file) => {
      if (done) return;
      done = true;
      input.remove();
      resolve(file);
    };
    input.addEventListener('change', () => finish(input.files[0] ?? null));
    input.addEventListener('cancel', () => finish(null));
    // Browsers without the cancel event: back from the picker with no file chosen
    window.addEventListener('focus', () => setTimeout(() => { if (!input.files.length) finish(null); }, 1500), { once: true });
    document.body.append(input);
    input.click();
  });
}

// Draw everything in the gift once, off screen: something that can't be drawn would break
// the shelf or the binder later, so such a gift is refused now
function checkDraws({ binder, cards, merch }) {
  const things = { cards, merch };
  const box = document.createElement('div');
  decorateCover(box, binder, cards);
  for (const page of binder.pages) if (page.kind === 'journal') createJournalSurface(page, things);
  for (const card of Object.values(cards)) createCard(card);
  for (const id of Object.keys(merch)) createPiece({ id: 'check', kind: 'merch', merchId: id, x: 0.5, y: 0.5, scale: 1, rotation: 0 }, things);
  if (!binder.pages.length) throw new GiftError('This gift is empty.');
}

export function openUnboxing(gift, { onKeep }) {
  const { note, wrap, binder, cards } = gift;
  const dialog = document.createElement('dialog');
  dialog.className = 'unboxing';
  dialog.setAttribute('aria-labelledby', 'unboxing-title');
  dialog.innerHTML = `
    <h2 id="unboxing-title" class="unboxing__title"></h2>
    <button class="unboxing__box" type="button" aria-label="Open the gift"></button>
    <p class="unboxing__hint">Tap the box to open it</p>
    <div class="unboxing__note" hidden>
      <p class="unboxing__to"></p>
      <p class="unboxing__message"></p>
      <p class="unboxing__from"></p>
      <p class="unboxing__what"></p>
    </div>
    <p class="workshop__error" role="alert" hidden></p>
    <footer class="unboxing__footer">
      <button class="workshop__secondary unboxing__later" type="button">Not now</button>
      <button class="workshop__primary unboxing__keep" type="button" hidden>Keep it</button>
    </footer>
  `;
  const $ = (sel) => dialog.querySelector(sel);
  // Plain text, never HTML: these words come from someone else
  $('.unboxing__title').textContent = note.to ? `A gift for ${note.to}!` : 'A gift for you!';
  $('.unboxing__to').textContent = note.to ? `To ${note.to},` : '';
  $('.unboxing__message').textContent = note.message;
  $('.unboxing__from').textContent = note.from ? `From ${note.from} 💝` : '';
  $('.unboxing__what').textContent = `“${binder.name}” · ${plural(countCards(binder), 'card')}`;

  const box = createGiftBox(wrap);
  const cover = document.createElement('span');
  cover.className = 'gift-box__cover';
  decorateCover(cover, binder, cards);
  box.querySelector('.gift-box__inside').append(cover);
  const boxBtn = $('.unboxing__box');
  boxBtn.append(box);
  const keepBtn = $('.unboxing__keep');
  const laterBtn = $('.unboxing__later');
  const errorEl = $('.workshop__error');

  // Unwrap in steps (all at once with Reduce Motion)
  let opened = false;
  const timers = [];
  boxBtn.addEventListener('click', () => {
    if (opened) return;
    opened = true;
    boxBtn.setAttribute('aria-label', `The gift: ${binder.name}`);
    $('.unboxing__hint').hidden = true;
    const steps = [
      () => box.classList.add('is-untied'),
      () => box.classList.add('is-open'),
      () => box.classList.add('is-out'),
      () => {
        $('.unboxing__note').hidden = false;
        keepBtn.hidden = false;
        keepBtn.focus();
      },
    ];
    const gap = reducedMotion.matches ? 0 : 550;
    if (!gap) dialog.classList.add('is-still');
    steps.forEach((step, i) => timers.push(setTimeout(step, gap * i)));
  });

  let busy = false;
  keepBtn.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    keepBtn.disabled = true;
    laterBtn.disabled = true;
    errorEl.hidden = true;
    try {
      await onKeep(gift);
      close(true);
    } catch (err) {
      errorEl.textContent = `Couldn't keep the gift. ${err.message ?? ''}`.trim();
      errorEl.hidden = false;
    } finally {
      busy = false;
      keepBtn.disabled = false;
      laterBtn.disabled = false;
    }
  });

  // Not kept: let go of its pictures
  function close(kept) {
    timers.forEach(clearTimeout);
    if (!kept) releasePictures(gift);
    dialog.close();
    dialog.remove();
  }
  const later = () => { if (!busy) close(false); };
  laterBtn.addEventListener('click', later);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    later();
  });

  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}
