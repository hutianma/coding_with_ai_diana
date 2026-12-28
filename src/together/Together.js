// Together: the sheets for sharing a binder with friends, inviting them, and joining.
//   Share  — your name and color, then the binder (and its photos) go to the server
//   Invite — a link to send in a chat (#join=<code>, works for 7 days)
//   Join   — a friend taps the link: who invited them to what, their name and color, Join
import * as api from './api.js';
import { syncBinder, unshare } from './sync.js';
import { pushState, turnOnPush, turnOffPush } from './push.js';
import { randomId } from '../gift/giftCrypto.js';
import { inWeChat } from '../gift/Unboxing.js';
import { findLink, inIPhoneSafari, homeScreenTip } from '../app/links.js';
import { saveNewBinder } from '../storage/collection.js';
import { writeMany } from '../storage/db.js';
import { makeId } from '../storage/ids.js';
import { emptySlots } from '../binder/layout.js';
import { colorWheel, showColor, onColorWheel } from '../decor/colorWheel.js';

export const MAX_PEOPLE = 6;
const INVITE_DAYS = 7;
const CODE = /^[A-Za-z0-9_-]{22}$/;

// ---------- Links ----------

export function joinLink(code, base = location.origin + location.pathname) {
  const url = new URL(base);
  url.hash = `join=${code}`;
  return url.href;
}

// The invite code in a link's "#join=…", or null
export function readJoinLink(hash = location.hash) {
  const match = /^#join=(.*)$/.exec(hash);
  return match ? match[1] : null;
}

// ---------- A sheet ----------

const swatches = () => api.MEMBER_COLORS.map((c) => `
  <label class="swatch" style="--swatch:${c.value}">
    <input type="radio" name="color" value="${c.value}">
    <span class="visually-hidden">${c.name}</span>
  </label>`).join('');

function sheet(title, className = '') {
  const dialog = document.createElement('dialog');
  dialog.className = `workshop together-sheet ${className}`;
  dialog.setAttribute('aria-labelledby', 'together-title');
  dialog.innerHTML = `
    <header class="workshop__header">
      <h2 id="together-title" class="workshop__title"></h2>
      <button class="workshop__close" type="button" aria-label="Close">✕</button>
    </header>
    <div class="together-sheet__body"></div>
    <p class="together-sheet__status" role="status" hidden></p>
    <p class="workshop__error" role="alert" hidden></p>
    <footer class="workshop__footer">
      <button class="workshop__secondary together-sheet__cancel" type="button">Cancel</button>
      <button class="workshop__primary" type="button"></button>
    </footer>`;
  dialog.querySelector('.workshop__title').textContent = title;
  const $ = (sel) => dialog.querySelector(sel);
  let busy = false;
  const ui = {
    dialog,
    $,
    body: $('.together-sheet__body'),
    primary: $('.workshop__primary'),
    cancel: $('.together-sheet__cancel'),
    close() {
      dialog.close();
      dialog.remove();
    },
    status(text) {
      $('.together-sheet__status').textContent = text;
      $('.together-sheet__status').hidden = !text;
    },
    error(text) {
      $('.workshop__error').textContent = text;
      $('.workshop__error').hidden = !text;
    },
    busy(value) {
      busy = value;
      dialog.classList.toggle('is-busy', value);
      ui.primary.disabled = value;
      ui.cancel.disabled = value;
      $('.workshop__close').disabled = value;
      dialog.querySelectorAll('input').forEach((el) => { el.disabled = value; });
    },
    get isBusy() { return busy; },
  };
  const cancel = () => { if (!busy) ui.close(); };
  ui.cancel.addEventListener('click', cancel);
  $('.workshop__close').addEventListener('click', cancel);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    cancel();
  });
  document.body.append(dialog);
  dialog.showModal();
  return ui;
}

// Your name and color, in a sheet's body
function nameFields(ui, intro) {
  const you = api.me();
  ui.body.insertAdjacentHTML('beforeend', `
    <p class="together-sheet__intro"></p>
    <label class="workshop__text">
      <span>Your name <small>(your friends see it)</small></span>
      <input type="text" name="name" maxlength="${api.NAME_MAX}" autocomplete="nickname" placeholder="Your name">
    </label>
    <fieldset class="swatches">
      <legend>Your color</legend>
      ${swatches()}
      ${colorWheel('color')}
    </fieldset>`);
  ui.$('.together-sheet__intro').textContent = intro;
  const input = ui.$('[name="name"]');
  input.value = you.name;
  let chosen = you.color;
  showColor(ui.dialog, 'color', chosen);
  onColorWheel(ui.dialog, 'color', (color) => { chosen = color; });
  ui.dialog.querySelectorAll('input[name="color"]').forEach((radio) => {
    radio.addEventListener('change', () => { chosen = radio.value; });
  });
  return () => {
    const name = api.cleanName(input.value);
    if (!name) {
      ui.error('Write your name first, so your friends know who you are.');
      input.focus();
      return null;
    }
    api.setMe({ name, color: chosen });
    return api.me();
  };
}

// ---------- Share ----------

// Share a binder with friends. ctx: { binders, cards, merch }. onShared(binder) once it's
// shared (then the invite sheet opens).
export function openShareSheet({ binder, ctx, onShared, share = null }) {
  const ui = sheet('Share with friends');
  ui.primary.textContent = 'Share';
  const readMe = nameFields(ui, `You and up to ${MAX_PEOPLE - 1} friends can add cards, journal pages and stickers to “${binder.name}”, and see each other's changes.`);
  ui.body.insertAdjacentHTML('beforeend', `
    <p class="workshop__hint together-sheet__privacy">Its photos are uploaded to our server, privately: only the people you invite can see them.
    If you stop sharing, they're deleted from the server (everyone keeps their own copy).</p>`);

  ui.primary.addEventListener('click', async () => {
    if (ui.isBusy) return;
    ui.error('');
    if (!readMe()) return;
    ui.busy(true);
    ui.status('Sharing…');
    try {
      await api.signIn();
      const id = crypto.randomUUID ? crypto.randomUUID() : uuidFallback();
      await api.shareBinder(id);
      binder.shared = { id, owner: true, version: 0, base: { docKey: '{}', items: {} }, members: [] };
      await writeMany([{ store: 'binders', value: binder }]); // (kept, even if the upload doesn't finish)
      await syncBinder(binder, ctx, { onProgress: (text) => ui.status(text) });
    } catch (err) {
      ui.busy(false);
      ui.status('');
      if (binder.shared) {
        ui.error(`“${binder.name}” is shared, but not everything was uploaded yet. ${err.message} It goes on next time you open it.`);
        onShared?.(binder, { quiet: true });
      } else {
        ui.error(`Couldn't share it. ${err.message ?? ''}`.trim());
      }
      return;
    }
    ui.close();
    onShared?.(binder);
    openInviteSheet({ binder, share });
  });
}

function uuidFallback() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// ---------- Invite ----------

// Make an invite link and send it. share(data): optional, for tests (normally the share sheet).
export function openInviteSheet({ binder, share = null }) {
  const ui = sheet('Invite a friend');
  ui.primary.textContent = 'Send invite';
  ui.cancel.textContent = 'Done';
  const people = binder.shared?.members?.length || 1;
  ui.body.innerHTML = `
    <p class="together-sheet__intro"></p>
    <p class="workshop__hint">Your friend taps the link to join (it works for ${INVITE_DAYS} days). At most ${MAX_PEOPLE} people can be in a binder.</p>
    <button class="workshop__secondary together-sheet__copy" type="button" hidden>Copy link</button>`;
  ui.$('.together-sheet__intro').textContent = `Send a link to a friend, and they can add things to “${binder.name}” with you. (${people} of ${MAX_PEOPLE} people now.)`;
  const copyBtn = ui.$('.together-sheet__copy');
  let link = null;
  ui.primary.disabled = true;
  ui.status('Making an invite…');

  (async () => {
    try {
      const code = randomId(16);
      await api.makeInvite(binder.shared.id, code);
      link = joinLink(code);
      ui.status('Ready! Tap Send invite and choose a chat.');
      ui.primary.disabled = false;
      copyBtn.hidden = false;
    } catch (err) {
      ui.status('');
      ui.error(`Couldn't make an invite. ${err.message ?? ''}`.trim());
    }
  })();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      ui.status('Link copied! Paste it in a chat with your friend.');
    } catch {
      ui.status(`Copy this link and send it to your friend: ${link}`);
    }
  };
  copyBtn.addEventListener('click', copy);
  ui.primary.addEventListener('click', async () => {
    if (!link) return;
    const { name } = api.me();
    const data = { title: 'Pocket Fandom', text: `🤝 ${name || 'A friend'} invited you to fill “${binder.name}” together in Pocket Fandom! Tap to join:`, url: link };
    const sending = share ? share(data) : navigator.share ? navigator.share(data) : null;
    if (!sending) {
      await copy();
      return;
    }
    try {
      await sending;
      ui.close();
    } catch (err) {
      if (err.name !== 'AbortError') ui.error('Couldn\'t open the share sheet. Tap Copy link and paste it in a chat instead.');
    }
  });
}

// ---------- Join ----------

const WECHAT_NOTE = 'You\'re in WeChat. To keep this binder in your own Pocket Fandom, first tap ··· (top right) → Open in Safari (在浏览器打开).';

// A friend tapped an invite link. ctx: { binders, cards, merch }. onJoined(binder): open it.
// href: the whole link (for Copy link, in Safari on iPhone)
export async function openJoinSheet(code, { ctx, onJoined, href = null }) {
  const ui = sheet('Join a binder', 'together-sheet--join');
  ui.primary.textContent = 'Join';
  ui.primary.hidden = true;
  ui.status('Looking at the invite…');
  let info;
  try {
    if (!CODE.test(code ?? '')) throw new api.TogetherError('This invite link is incomplete. Ask your friend to send it again.');
    await api.signIn();
    info = await api.inviteInfo(code);
    if (!info) throw new api.TogetherError(`This invite has expired (invites work for ${INVITE_DAYS} days). Ask your friend to send a new one.`);
    if (info.full_up) throw new api.TogetherError(`“${info.binder_name}” is full: at most ${MAX_PEOPLE} people can be in a binder.`);
  } catch (err) {
    ui.status('');
    ui.error(err.message ?? 'This invite couldn\'t be opened.');
    ui.cancel.textContent = 'Close';
    return;
  }
  ui.status('');
  ui.primary.hidden = false;
  const readMe = nameFields(ui, `${info.from_name} invited you to fill “${info.binder_name}” together. (${info.members} of ${MAX_PEOPLE} people so far.)`);
  if (inWeChat()) ui.body.insertAdjacentHTML('afterbegin', '<p class="unboxing__tip"></p>');
  ui.$('.unboxing__tip')?.append(WECHAT_NOTE);
  if (href && inIPhoneSafari()) {
    ui.body.prepend(homeScreenTip('join', href));
    ui.primary.textContent = 'Join in Safari instead'; // (the app is the other way, above)
  }

  ui.primary.addEventListener('click', async () => {
    if (ui.isBusy) return;
    ui.error('');
    if (!readMe()) return;
    ui.busy(true);
    ui.status('Joining…');
    let binder;
    try {
      const id = await api.join(code);
      binder = ctx.binders.find((b) => b.shared?.id === id);
      if (!binder) {
        binder = {
          id: makeId('binder'),
          name: info.binder_name,
          coverColor: '#f2b8cc',
          layout: '2x2',
          pages: [{ id: makeId('page'), slots: emptySlots('2x2') }],
          createdAt: Date.now(),
          shared: { id, owner: false, version: 0, base: null, members: [] },
        };
        await saveNewBinder(ctx.binders, binder);
      }
      await syncBinder(binder, ctx, { fresh: !binder.shared.base, onProgress: (text) => ui.status(text) });
    } catch (err) {
      ui.busy(false);
      ui.status('');
      ui.error(binder
        ? `You joined, but not everything arrived yet. ${err.message} It goes on next time you open it.`
        : `Couldn't join. ${err.message ?? ''}`.trim());
      if (binder) ui.primary.textContent = 'Open it';
      if (binder) ui.primary.onclick = () => { ui.close(); onJoined(binder); };
      return;
    }
    ui.close();
    onJoined(binder);
  });
}

// ---------- Leaving ----------

// Leave a binder (a friend) or stop sharing it (its owner). Asks first. Resolves to true if done.
// ask: the question to ask first, instead of the usual one (e.g. when it's being deleted too)
export async function leaveOrStop(binder, ask = null) {
  const owner = binder.shared?.owner;
  const question = ask ?? (owner
    ? `Stop sharing “${binder.name}”? It and its photos are deleted from the server. Everyone keeps their own copy, but changes won't reach each other any more.`
    : `Leave “${binder.name}”? You keep your own copy, but you won't see your friends' changes any more.`);
  if (!confirm(question)) return false;
  try {
    if (owner) await api.stopSharing(binder.shared.id);
    else await api.leave(binder.shared.id);
  } catch (err) {
    alert(`${owner ? 'Couldn\'t stop sharing' : 'Couldn\'t leave'}. ${err.message ?? ''}`.trim());
    return false;
  }
  await unshare(binder);
  return true;
}

// ---------- A short message at the bottom ----------

let toastTimer = null;
export function showToast(text) {
  let toast = document.querySelector('.together-toast');
  if (!toast) {
    toast = document.createElement('p');
    toast.className = 'together-toast';
    toast.setAttribute('role', 'status');
    document.body.append(toast);
  }
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4000);
}

// ---------- Who's in ----------

// The people in a shared binder (with their colors), and your name and color to change
export function openMembersSheet({ binder, onSaved = () => {} }) {
  const shared = binder.shared;
  const ui = sheet(`Who's in “${binder.name}”`);
  ui.primary.textContent = 'Save';
  const list = document.createElement('ul');
  list.className = 'together-members';
  for (const member of shared.members ?? []) {
    const li = document.createElement('li');
    li.className = 'together-members__person';
    li.style.setProperty('--who', member.color);
    const tags = [member.id === shared.meId ? 'you' : '', member.id === shared.ownerId ? 'started it' : ''].filter(Boolean);
    li.textContent = member.name + (tags.length ? ` (${tags.join(', ')})` : ''); // plain text
    list.append(li);
  }
  ui.body.append(list);
  const readMe = nameFields(ui, 'How your friends see you here (the dot on what you add has your color):');
  ui.primary.addEventListener('click', async () => {
    if (ui.isBusy) return;
    ui.error('');
    const you = readMe();
    if (!you) return;
    ui.busy(true);
    ui.status('Saving…');
    try {
      await api.updateMe(shared.id);
      const now = binder.shared ?? shared; // (a sync may have changed it meanwhile)
      binder.shared = { ...now, members: (now.members ?? []).map((m) => (m.id === now.meId ? { ...m, name: you.name, color: you.color } : m)) };
      await writeMany([{ store: 'binders', value: binder }]);
    } catch (err) {
      ui.busy(false);
      ui.status('');
      ui.error(`Couldn't save it. ${err.message ?? ''}`.trim());
      return;
    }
    ui.close();
    onSaved(binder);
  });
}

// ---------- Notifications (M25) ----------

const PUSH_NOTES = {
  on: '🔔 On for this phone: friends\' news shows on your lock screen, even when the app is closed.',
  off: 'Get a notification on this phone when a friend tells you what they added, even when the app is closed.',
  blocked: 'Notifications are blocked for this app. You can allow them in your phone\'s Settings → Notifications.',
  'home-screen': 'On iPhone, notifications only work in the app on your Home Screen (iOS 16.4 or newer). Add it first: Share → Add to Home Screen, then open it from there and come back here.',
  unsupported: 'This browser can\'t show notifications.',
};

// Lock-screen notifications on this phone, and whether you want them for this binder.
// (You see what's new when you open the app either way.)
export async function openNotifySheet({ binder }) {
  const ui = sheet('Notifications', 'notify-sheet');
  ui.body.innerHTML = `
    <p class="together-sheet__intro notify-sheet__state"></p>
    <label class="notify-sheet__binder">
      <input type="checkbox" name="binder" checked>
      <span></span>
    </label>
    <p class="workshop__hint">Whatever you choose, what friends added shows when you open the app.</p>
    <button class="workshop__secondary notify-sheet__off" type="button" hidden>Turn off on this phone</button>`;
  ui.$('.notify-sheet__binder span').textContent = `Notify me about “${binder.name}”`;
  const box = ui.$('input[name="binder"]');
  let state = 'unsupported';
  const draw = () => {
    ui.$('.notify-sheet__state').textContent = PUSH_NOTES[state];
    ui.primary.textContent = state === 'off' ? 'Turn on' : 'Done';
    ui.$('.notify-sheet__off').hidden = state !== 'on';
    ui.$('.notify-sheet__binder').hidden = !['on', 'off'].includes(state);
  };
  draw();
  ui.busy(true);
  ui.status('Checking…');
  try {
    state = await pushState();
    box.checked = !(await api.isMuted(binder.shared.id));
  } catch (err) {
    ui.error(err.message ?? '');
  }
  ui.busy(false);
  ui.status('');
  draw();
  const wanted = box.checked; // (as it was on the server)
  const saveMuted = async () => {
    if (box.checked === wanted || !binder.shared) return;
    await api.setMuted(binder.shared.id, !box.checked);
  };

  ui.primary.addEventListener('click', async () => {
    if (ui.isBusy) return;
    ui.error('');
    if (state !== 'off') {
      ui.busy(true);
      try {
        await saveMuted();
      } catch (err) {
        ui.busy(false);
        ui.error(`Couldn't save it. ${err.message ?? ''}`.trim());
        return;
      }
      ui.close();
      return;
    }
    ui.busy(true);
    ui.status('Turning on…');
    try {
      await turnOnPush(); // (asks the phone first thing, while it's still your tap)
      await saveMuted();
      state = 'on';
      ui.busy(false);
      ui.status('');
      draw();
      showToast('🔔 Notifications are on for this phone.');
    } catch (err) {
      ui.busy(false);
      ui.status('');
      state = await pushState().catch(() => state);
      draw();
      ui.error(err.message ?? 'Couldn\'t turn them on.');
    }
  });
  ui.$('.notify-sheet__off').addEventListener('click', async () => {
    if (ui.isBusy) return;
    ui.busy(true);
    await turnOffPush();
    state = await pushState().catch(() => 'off');
    ui.busy(false);
    draw();
    showToast('Notifications are off for this phone.');
  });
  return ui;
}

// Paste a link a friend sent (an invite or a gift): on iPhone links open in Safari, which
// keeps its own things, so this is how one gets into the Home Screen app.
// onLink(hash): the "#join=…" or "#gift=…" found in it; false if it can't be opened.
export function openPasteSheet({ onLink }) {
  const ui = sheet('Paste a link', 'paste-sheet');
  ui.body.innerHTML = `
    <p class="together-sheet__intro">An invite or a gift link a friend sent you. (On iPhone, links open in Safari, which keeps its own things: paste one here to get it in this app.)</p>
    <label class="workshop__text">
      <span>The link</span>
      <input type="url" name="link" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://…#join=…">
    </label>`;
  const input = ui.$('input[name="link"]');
  ui.primary.textContent = 'Open';
  const open = () => {
    const link = findLink(input.value);
    // (Closed first: the invite or gift opens a sheet of its own)
    if (link) ui.close();
    if (!link || onLink(link) === false) {
      if (link) { document.body.append(ui.dialog); ui.dialog.showModal(); }
      ui.error('That isn\'t an invite or a gift link. Copy the whole link from the chat and paste it here.');
    }
  };
  ui.primary.addEventListener('click', open);
  input.addEventListener('keydown', (event) => { if (event.key === 'Enter') open(); });
  input.focus();
  return ui;
}
