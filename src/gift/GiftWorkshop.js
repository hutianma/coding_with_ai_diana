// Send a binder as a gift: write who it's for and from and a short message, choose the
// wrapping paper and ribbon. "Wrap gift" packs the gift file; then "Send gift" shares it
// (AirDrop, a chat app, email…) or, where sharing files isn't possible, saves it to send
// yourself. (Two taps because a phone only opens the share sheet straight after a tap, and
// packing the pictures can take a few seconds.)
import { packGift, giftContents, giftSize, giftProblem, defaultWrap, wrapOf, WRAP_COLORS, WRAP_PATTERNS, RIBBON_COLORS, NOTE_MAX, MESSAGE_MAX, GIFT_MAX_BYTES } from './giftFile.js';
import { createGiftBox, setWrap } from './giftBox.js';
import { decorateCover } from '../binder/CoverDesign.js';
import { countCards, plural } from '../binder/layout.js';
import { remember, recall } from '../storage/db.js';

const swatches = (name, list) => list.map((c) => `
  <label class="swatch" style="--swatch:${c.value}">
    <input type="radio" name="${name}" value="${c.value}">
    <span class="visually-hidden">${c.name}</span>
  </label>`).join('');

const radios = (name, list) => list.map((x) => `
  <label class="pattern"><input type="radio" name="${name}" value="${x.value}"><span>${x.label}</span></label>`).join('');

export function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// binder: the binder to send. cards / merch: { id: thing }.
// share(file): optional, for tests (normally the phone's share sheet).
export function openGiftWorkshop({ binder, cards = {}, merch = {}, share = null }) {
  const contents = giftContents(binder, cards, merch);
  const size = giftSize(binder, cards, merch);
  const draft = { to: '', from: recall('giftFrom') ?? '', message: '', wrap: defaultWrap() };

  const dialog = document.createElement('dialog');
  dialog.className = 'workshop cover-editor gift-editor';
  dialog.setAttribute('aria-labelledby', 'gift-editor-title');
  dialog.innerHTML = `
    <header class="workshop__header">
      <h2 id="gift-editor-title" class="workshop__title">Send as a gift</h2>
      <button class="workshop__close" type="button" aria-label="Close">✕</button>
    </header>
    <div class="cover-editor__body">
      <div class="cover-editor__stage">
        <div class="gift-editor__preview"></div>
        <p class="gift-editor__what"></p>
      </div>
      <div class="cover-editor__controls">
        <label class="workshop__text">
          <span>To</span>
          <input type="text" name="to" maxlength="${NOTE_MAX}" autocomplete="off" placeholder="Your friend's name">
        </label>
        <label class="workshop__text">
          <span>From</span>
          <input type="text" name="from" maxlength="${NOTE_MAX}" autocomplete="off" placeholder="Your name">
        </label>
        <label class="workshop__text">
          <span>Message <small>(optional)</small></span>
          <textarea name="message" rows="3" maxlength="${MESSAGE_MAX}" placeholder="Happy birthday! 🎂"></textarea>
        </label>
        <fieldset class="swatches">
          <legend>Wrapping paper</legend>
          ${swatches('color', WRAP_COLORS)}
        </fieldset>
        <fieldset class="patterns">
          <legend>Pattern</legend>
          ${radios('pattern', WRAP_PATTERNS)}
        </fieldset>
        <fieldset class="swatches">
          <legend>Ribbon</legend>
          ${swatches('ribbon', RIBBON_COLORS)}
        </fieldset>
        <p class="workshop__hint gift-editor__how">
          Your friend opens it in Pocket Fandom with <b>＋ New → Open a gift</b> and gets their own copy to keep and edit.
          In WeChat, send it as a <b>File</b>, not as a photo.
        </p>
      </div>
    </div>
    <p class="gift-editor__done" role="status" hidden></p>
    <p class="workshop__error" role="alert" hidden></p>
    <footer class="workshop__footer">
      <button class="workshop__secondary gift-editor__cancel" type="button">Cancel</button>
      <button class="workshop__primary" type="button">Wrap gift</button>
    </footer>
  `;
  const $ = (sel) => dialog.querySelector(sel);
  const errorEl = $('.workshop__error');
  const doneEl = $('.gift-editor__done');
  const sendBtn = $('.workshop__primary');
  const cancelBtn = $('.gift-editor__cancel');

  // The wrapped box, with the binder's cover peeking out of it (as it will when it's opened)
  const box = createGiftBox(draft.wrap);
  const cover = document.createElement('span');
  cover.className = 'gift-box__cover';
  decorateCover(cover, binder, cards);
  box.querySelector('.gift-box__inside').append(cover);
  const tag = document.createElement('span');
  tag.className = 'gift-box__tag';
  box.append(tag);
  $('.gift-editor__preview').append(box);
  const journalPages = binder.pages.filter((p) => p.kind === 'journal').length;
  const what = [plural(countCards(binder), 'card')];
  if (journalPages) what.push(plural(journalPages, 'journal page'));
  if (contents.merch.length) what.push(`${plural(contents.merch.length, 'piece')} of merch`);
  $('.gift-editor__what').textContent = `“${binder.name}”: ${what.join(', ')} · about ${formatSize(size)}`;

  const fields = { to: $('[name="to"]'), from: $('[name="from"]'), message: $('[name="message"]') };
  fields.from.value = draft.from;
  const drawTag = () => {
    tag.textContent = draft.to.trim() ? `To ${draft.to.trim()}` : 'For you';
  };
  drawTag();
  for (const [key, input] of Object.entries(fields)) {
    input.addEventListener('input', () => {
      draft[key] = input.value;
      if (key === 'to') drawTag();
      unwrap();
    });
  }

  const pick = (name, value) => {
    const input = dialog.querySelector(`input[name="${name}"][value="${value}"]`);
    if (input) input.checked = true;
  };
  pick('color', draft.wrap.color);
  pick('pattern', draft.wrap.pattern);
  pick('ribbon', draft.wrap.ribbon);
  dialog.addEventListener('change', (event) => {
    const { name, value } = event.target;
    if (!['color', 'pattern', 'ribbon'].includes(name)) return;
    draft.wrap = wrapOf({ ...draft.wrap, [name]: value });
    setWrap(box, draft.wrap);
    unwrap();
  });

  const showError = (text) => {
    errorEl.textContent = text;
    errorEl.hidden = !text;
  };
  const problem = size > GIFT_MAX_BYTES
    ? `This binder is too big to send as one gift (about ${formatSize(size)}; the most is ${formatSize(GIFT_MAX_BYTES)}).`
    : giftProblem(binder, cards, merch);
  if (problem) {
    showError(problem);
    sendBtn.disabled = true;
  }

  // The packed gift file, ready to send (packed again after any change)
  let packed = null;
  const showDone = (text) => {
    doneEl.textContent = text;
    doneEl.hidden = !text;
  };
  function unwrap() {
    if (!packed) return;
    packed = null;
    sendBtn.textContent = 'Wrap gift';
    showDone('');
  }

  let busy = false;
  const setBusy = (value) => {
    busy = value;
    dialog.classList.toggle('is-busy', value);
    sendBtn.disabled = value || Boolean(problem);
    cancelBtn.disabled = value;
  };

  const close = () => {
    dialog.close();
    dialog.remove();
  };

  sendBtn.addEventListener('click', async () => {
    if (busy) return;
    showError('');
    if (packed) {
      // Straight after the tap (nothing awaited first), so the phone opens the share sheet
      const sending = sendFile(packed, share);
      setBusy(true);
      try {
        const how = await sending;
        if (how === 'cancelled') return; // closed the share sheet: still here to try again
        if (how === 'shared') {
          close();
          return;
        }
        // Saved instead of shared: say where it went
        showDone('The gift file was saved (on iPhone: the Files app → Downloads). Send that file to your friend.');
        cancelBtn.textContent = 'Done';
      } catch (err) {
        showError(`Couldn't send the gift. ${err.message ?? ''}`.trim());
      } finally {
        setBusy(false);
      }
      return;
    }
    setBusy(true);
    showDone('');
    try {
      packed = await packGift({
        binder, cards, merch,
        note: { to: draft.to, from: draft.from, message: draft.message },
        wrap: draft.wrap,
      });
      if (draft.from.trim()) remember('giftFrom', draft.from.trim());
      sendBtn.textContent = 'Send gift';
      showDone(`Wrapped! (${formatSize(packed.size)}) Tap Send gift to send it.`);
    } catch (err) {
      packed = null;
      showError(`Couldn't wrap the gift. ${err.message ?? ''}`.trim());
    } finally {
      setBusy(false);
    }
  });

  const cancel = () => { if (!busy) close(); };
  cancelBtn.addEventListener('click', cancel);
  $('.workshop__close').addEventListener('click', cancel);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    cancel();
  });

  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

// Share the file with the phone's share sheet if it can share files, otherwise save it.
// Resolves to 'shared', 'cancelled' or 'saved'. (navigator.share is called before anything is
// awaited, so it still counts as straight after the tap.)
async function sendFile(file, share) {
  if (share) {
    await share(file);
    return 'shared';
  }
  const data = { files: [file], title: 'A Pocket Fandom gift' };
  if (navigator.canShare?.(data)) {
    try {
      await navigator.share(data);
      return 'shared';
    } catch (err) {
      if (err.name === 'AbortError') return 'cancelled';
      // Sharing failed for another reason: save it instead
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'saved';
}
