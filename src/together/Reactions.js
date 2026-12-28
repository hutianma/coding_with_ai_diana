// Reactions and comments (M26), on screen:
//   • createTalkBar: a row of emojis to tap and "💬 Comments", under a thing you picked up or a
//     letter you unfolded;
//   • openTalkSheet: the comments (and the emojis) in a sheet, with a box to write one;
//   • talkChip / patchTalkChips: the little "💬 2" on things and pages that have some.
import * as api from './api.js';
import { talkAbout, talkSummary, toggleReaction, addComment, deleteComment, markRead, onTalk } from './talk.js';

// "now", "5 min", "3 h", "2 d", or the date
export function when(at, now = Date.now()) {
  const s = Math.max(0, (now - at) / 1000);
  if (!at) return '';
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d`;
  return new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

const names = (list) => (list.length > 2 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list.join(' and '));

// The emoji buttons for a target (drawn again by fill())
function emojiRow(binder, target, onError) {
  const row = document.createElement('div');
  row.className = 'talk-emojis';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'Reactions');
  const fill = (info) => {
    row.replaceChildren(...info.reactions.map(({ emoji, count, mine, names: who }) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'talk-emoji';
      btn.dataset.emoji = emoji;
      btn.setAttribute('aria-pressed', String(mine));
      btn.setAttribute('aria-label', count ? `${emoji} ${count}${mine ? ', including you' : ''}` : emoji);
      btn.title = count ? names(who) : '';
      const face = document.createElement('span');
      face.className = 'talk-emoji__face';
      face.setAttribute('aria-hidden', 'true');
      face.textContent = emoji;
      btn.append(face);
      if (count) {
        const n = document.createElement('span');
        n.className = 'talk-emoji__count';
        n.setAttribute('aria-hidden', 'true');
        n.textContent = String(count);
        btn.append(n);
      }
      return btn;
    }));
  };
  row.addEventListener('click', async (event) => {
    const btn = event.target.closest('.talk-emoji');
    if (!btn) return;
    onError('');
    try {
      const on = await toggleReaction(binder, target, btn.dataset.emoji);
      if (on) row.querySelector(`[data-emoji="${btn.dataset.emoji}"]`)?.classList.add('is-popping');
    } catch (err) {
      onError(err.message ?? 'Couldn\'t send it.');
    }
  });
  return { el: row, fill };
}

// Under a thing you picked up (or a letter): the emojis and "💬 Comments". title: what it is
// (the sheet's title). Stops following changes when it leaves the page.
export function createTalkBar(binder, target, { title = 'Comments' } = {}) {
  const el = document.createElement('div');
  el.className = 'talk-bar';
  const error = document.createElement('p');
  error.className = 'talk-bar__error';
  error.setAttribute('role', 'alert');
  error.hidden = true;
  const showError = (text) => { error.textContent = text; error.hidden = !text; };
  const emojis = emojiRow(binder, target, showError);
  const open = document.createElement('button');
  open.type = 'button';
  open.className = 'talk-bar__comments';
  open.addEventListener('click', () => openTalkSheet(binder, target, { title, returnFocus: open }));
  el.append(emojis.el, open, error);

  const draw = () => {
    const info = talkAbout(binder, target);
    emojis.fill(info);
    const n = info.comments.length;
    open.textContent = n ? `💬 ${n} comment${n === 1 ? '' : 's'}${info.fresh ? ' · new' : ''}` : '💬 Comment';
    open.classList.toggle('is-fresh', info.fresh);
  };
  draw();
  const stop = onTalk((which) => {
    if (!el.isConnected && el.dataset.shown) return stop();
    if (which === binder) draw();
  });
  requestAnimationFrame(() => { el.dataset.shown = '1'; });
  return el;
}

// The comments on a target, in a sheet: read them, write one, delete your own.
export function openTalkSheet(binder, target, { title = 'Comments', returnFocus = null } = {}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'workshop together-sheet talk-sheet';
  dialog.setAttribute('aria-labelledby', 'talk-title');
  dialog.innerHTML = `
    <header class="workshop__header">
      <h2 id="talk-title" class="workshop__title"></h2>
      <button class="workshop__close" type="button" aria-label="Close">✕</button>
    </header>
    <div class="together-sheet__body talk-sheet__body">
      <ol class="talk-sheet__list" aria-label="Comments"></ol>
      <p class="talk-sheet__empty">No comments yet. Say something nice!</p>
    </div>
    <p class="workshop__error" role="alert" hidden></p>
    <form class="talk-sheet__form">
      <textarea name="text" rows="2" maxlength="${api.COMMENT_MAX}" enterkeyhint="send" placeholder="Write a comment…" aria-label="Your comment"></textarea>
      <button class="workshop__primary talk-sheet__send" type="submit">Send</button>
    </form>`;
  dialog.querySelector('.workshop__title').textContent = title;
  const $ = (sel) => dialog.querySelector(sel);
  const errorEl = $('.workshop__error');
  const showError = (text) => { errorEl.textContent = text; errorEl.hidden = !text; };
  const emojis = emojiRow(binder, target, showError);
  $('.talk-sheet__body').prepend(emojis.el);
  const list = $('.talk-sheet__list');
  const input = $('textarea');
  const form = $('.talk-sheet__form');

  let shownIds = '';
  const draw = () => {
    if (!binder.shared) return close();
    const info = talkAbout(binder, target);
    emojis.fill(info);
    $('.talk-sheet__empty').hidden = info.comments.length > 0;
    const ids = info.comments.map((c) => `${c.id}${c.pending ? 'p' : ''}`).join();
    if (ids !== shownIds) {
      const atEnd = list.parentElement.scrollHeight - list.parentElement.scrollTop - list.parentElement.clientHeight < 40;
      list.replaceChildren(...info.comments.map(commentItem));
      if (atEnd || !shownIds) list.lastElementChild?.scrollIntoView?.({ block: 'nearest' });
      shownIds = ids;
    }
    if (info.fresh) markRead(binder, target).catch(() => {});
  };
  const commentItem = (c) => {
    const li = document.createElement('li');
    li.className = 'talk-comment';
    li.classList.toggle('is-mine', c.mine);
    li.classList.toggle('is-pending', c.pending);
    li.style.setProperty('--who', c.color);
    const head = document.createElement('p');
    head.className = 'talk-comment__head';
    const name = document.createElement('b');
    name.textContent = c.mine ? `${c.name} (you)` : c.name;
    const time = document.createElement('time');
    time.textContent = c.pending ? 'sending…' : when(c.at);
    if (c.at) time.dateTime = new Date(c.at).toISOString();
    head.append(name, ' ', time);
    const text = document.createElement('p');
    text.className = 'talk-comment__text';
    text.textContent = c.text; // plain text
    li.append(head, text);
    if (c.mine && !c.pending) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'talk-comment__delete';
      del.textContent = 'Delete';
      del.setAttribute('aria-label', 'Delete your comment');
      del.addEventListener('click', async () => {
        if (!del.classList.contains('is-sure')) {
          del.classList.add('is-sure');
          del.textContent = 'Delete it?';
          return;
        }
        del.disabled = true;
        showError('');
        try {
          await deleteComment(binder, c.id);
        } catch (err) {
          del.disabled = false;
          showError(`Couldn't delete it. ${err.message ?? ''}`.trim());
        }
      });
      li.append(del);
    }
    return li;
  };

  let sending = false;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = api.cleanComment(input.value);
    if (!text || sending) return;
    sending = true;
    showError('');
    input.value = '';
    try {
      await addComment(binder, target, text);
    } catch (err) {
      if (!input.value) input.value = text; // (so it isn't lost)
      showError(`Couldn't send it. ${err.message ?? ''}`.trim());
    }
    sending = false;
  });
  // Enter sends (Shift+Enter: a new line); on phones the keyboard's send key does the same
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });

  const stop = onTalk((which) => { if (which === binder) draw(); });
  function close() {
    stop();
    if (dialog.open) dialog.close();
    dialog.remove();
    returnFocus?.focus?.();
  }
  $('.workshop__close').addEventListener('click', close);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  document.body.append(dialog);
  dialog.showModal();
  draw();
  return { dialog, close };
}

// ---------- The little "💬 2" on things and pages ----------

// A chip for a summary entry ({ comments, reactions, top, fresh }), or null for none
export function talkChip(entry) {
  if (!entry || (!entry.comments && !entry.reactions)) return null;
  const chip = document.createElement('span');
  chip.className = 'talk-chip';
  chip.classList.toggle('is-fresh', entry.fresh);
  chip.setAttribute('aria-hidden', 'true');
  chip.textContent = entry.comments ? `💬${entry.comments}` : `${entry.top}${entry.reactions}`;
  return chip;
}

// Put the chips on everything shown in `root` again (things: [data-card-id] / [data-merch-id];
// pages: [data-talk-page]), from the binder's current reactions and comments
export function patchTalkChips(root, binder) {
  if (!root) return;
  const summary = binder?.shared ? talkSummary(binder) : new Map();
  root.querySelectorAll('.talk-chip').forEach((chip) => chip.remove());
  for (const el of root.querySelectorAll('[data-card-id], [data-merch-id]')) {
    if (el.closest('.talk-sheet, .viewer, .letter-view')) continue;
    const chip = talkChip(summary.get(`item:${el.dataset.cardId ?? el.dataset.merchId}`));
    if (chip) (el.closest('.piece') ?? el).append(chip);
  }
  for (const btn of root.querySelectorAll('[data-talk-page]')) {
    const entry = summary.get(`page:${btn.dataset.talkPage}`);
    btn.classList.toggle('is-fresh', Boolean(entry?.fresh));
    const count = btn.querySelector('.page-talk__count');
    if (count) count.textContent = entry ? String(entry.comments || entry.reactions || '') : '';
  }
}
