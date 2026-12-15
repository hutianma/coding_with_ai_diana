// Opening a gift: from a gift link (tapped in a chat), or choose a gift file. Then unwrap it. Tap the box: the bow comes undone, the
// lid lifts off, the binder rises out and the note from your friend appears. "Keep it" puts
// the binder on your shelf (yours to edit); "Not now" leaves it (open the file again later).
// With Reduce Motion, the box simply fades to the binder.
import { openGift, GiftError, findBlobs } from './giftFile.js';
import { downloadGift, linkLooksRight } from './giftCloud.js';
import { unlockGift } from './giftCrypto.js';
import { createGiftBox } from './giftBox.js';
import { decorateCover } from '../binder/CoverDesign.js';
import { decorateBox, thingsLabel } from '../box/BoxDesign.js';
import { isBox } from '../storage/collection.js';
import { createCard } from '../cards/Card.js';
import { createJournalSurface, createPiece } from '../journal/JournalPage.js';
import { countCards, plural } from '../binder/layout.js';
import { releaseImage } from '../cards/imageUrls.js';
import { inIPhoneSafari, homeScreenTip } from '../app/links.js';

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

// Inside WeChat's own browser, what you keep stays inside WeChat (not in Safari's Pocket Fandom)
export const inWeChat = () => /MicroMessenger/i.test(navigator.userAgent);
const WECHAT_NOTE = 'You\'re in WeChat. To keep this binder in your own Pocket Fandom, first tap ··· (top right) → Open in Safari (在浏览器打开). If you keep it here, it stays inside WeChat.';

// Open a gift link: download the locked gift, unlock it with the key in the link, unwrap it.
// link: from readGiftLink. onKeep(gift) must save it. A small sheet says what's happening
// (and what's wrong, if something is).
// href: the whole link (for Copy link, in Safari on iPhone)
export async function openGiftFromLink(link, { onKeep, now = Date.now(), href = null }) {
  const sheet = document.createElement('dialog');
  sheet.className = 'unboxing unboxing--loading';
  sheet.setAttribute('aria-labelledby', 'gift-loading-title');
  sheet.innerHTML = `
    <h2 id="gift-loading-title" class="unboxing__title">🎁 Getting your gift…</h2>
    <p class="unboxing__hint" role="status">Unwrapping the paper takes a moment.</p>
    <footer class="unboxing__footer"><button class="workshop__secondary unboxing__later" type="button" hidden>Close</button></footer>`;
  const closeSheet = () => { sheet.close(); sheet.remove(); };
  sheet.querySelector('.unboxing__later').addEventListener('click', closeSheet);
  sheet.addEventListener('cancel', (event) => { event.preventDefault(); closeSheet(); });
  document.body.append(sheet);
  sheet.showModal();

  let gift;
  try {
    if (!linkLooksRight(link)) throw new GiftError('This gift link is incomplete. Ask your friend to send it again.');
    if (link.expires !== null && now > link.expires) throw new GiftError('This gift link has expired: gift links work for 30 days. Ask your friend to send it again.');
    const bytes = await downloadGift(link.name);
    const unlocked = await unlockGift(bytes, link.key);
    gift = await openGift(new File([unlocked], 'gift.json', { type: 'application/json' }));
    checkDraws(gift);
  } catch (err) {
    if (gift) releasePictures(gift);
    sheet.querySelector('.unboxing__title').textContent = 'This gift couldn\'t be opened';
    sheet.querySelector('.unboxing__hint').textContent = err instanceof GiftError ? err.message : 'Ask your friend to send the link again.';
    sheet.querySelector('.unboxing__later').hidden = false;
    sheet.querySelector('.unboxing__later').focus();
    return null;
  }
  closeSheet();
  return openUnboxing(gift, { onKeep, note: inWeChat() ? WECHAT_NOTE : '', homeTipFor: href && inIPhoneSafari() ? href : null });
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
  if (isBox(binder)) decorateBox(box, binder);
  else decorateCover(box, binder, cards);
  for (const page of binder.pages) if (page.kind === 'journal') createJournalSurface(page, things);
  for (const card of Object.values(cards)) createCard(card);
  for (const id of Object.keys(merch)) createPiece({ id: 'check', kind: 'merch', merchId: id, x: 0.5, y: 0.5, scale: 1, rotation: 0 }, things);
  if (!binder.pages.length) throw new GiftError('This gift is empty.');
}

// homeTipFor: in Safari on iPhone, the link (to say how to get it in the Home Screen app)
export function openUnboxing(gift, { onKeep, note: tip = '', homeTipFor = null }) {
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
    <p class="unboxing__tip" hidden></p>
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
  $('.unboxing__what').textContent = `“${binder.name}” · ${isBox(binder) ? thingsLabel(binder) : plural(countCards(binder), 'card')}`;
  $('.unboxing__tip').textContent = tip;
  $('.unboxing__tip').hidden = !tip;
  if (homeTipFor) $('.unboxing__tip').after(homeScreenTip('gift', homeTipFor));

  const box = createGiftBox(wrap);
  const cover = document.createElement('span');
  cover.className = 'gift-box__cover';
  if (isBox(binder)) decorateBox(cover, binder); // (a box peeks out as a box)
  else decorateCover(cover, binder, cards);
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
