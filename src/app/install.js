// Pocket Fandom as an app on the Home Screen: the offline helper (sw.js), a small hint to
// add it to the Home Screen (iPhone/iPad: the steps in Safari; Android: the browser's own
// Install), and a sheet with the steps and a QR code to share the app with a friend.
import { qrSvg } from './qr.js';
import { inWeChat } from '../gift/Unboxing.js';

export const APP_URL = 'https://hutianma.github.io/coding_with_ai_diana/';
const HIDDEN_KEY = 'pocket-fandom:install-hint-hidden';

// Where the app is running
// ios: an iPhone or iPad. wechat: inside WeChat or another app's own browser (Instagram,
// LINE…), which can't add it. otherBrowser: Chrome, Firefox… on an iPhone (not Safari).
export function detectPlace() {
  const ua = navigator.userAgent;
  return {
    ios: /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
    wechat: inWeChat() || /Instagram|FBAN|FBAV|Line\/|KAKAOTALK|Weibo|QQ\//i.test(ua),
    otherBrowser: /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua),
    installed: window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true,
  };
}

// The offline helper: not in tests (?memory) or while building on this computer (unless ?sw)
export function startOfflineHelper() {
  const params = new URLSearchParams(location.search);
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (!('serviceWorker' in navigator)) return;
  if (params.has('memory') || (local && !params.has('sw'))) {
    // (one started here earlier, with ?sw, stops: tests and building always get the newest files)
    if (local) navigator.serviceWorker.getRegistrations().then((all) => all.forEach((r) => r.unregister())).catch(() => {});
    return;
  }
  navigator.serviceWorker.register('./sw.js').catch(() => { /* the app still works online */ });
}

// Android (Chrome…) offers its own Install: kept for when you tap it
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
  document.dispatchEvent(new CustomEvent('pocket-fandom:can-install'));
});
window.addEventListener('appinstalled', () => {
  installPrompt = null;
  document.querySelector('.install-hint')?.remove();
});

// The hint at the bottom of the screen, a moment after the app opens: on an iPhone/iPad
// (or in WeChat) that hasn't added it yet, or where the browser can install it. ✕ hides it
// for good (the Theme menu still has 📲 Get the app). place: for tests.
export function showInstallHint({ place = detectPlace(), delay = 1500 } = {}) {
  if (place.installed || hiddenForGood()) return;
  const show = () => {
    if (document.querySelector('.install-hint') || hiddenForGood()) return;
    if (!place.ios && !place.wechat && !installPrompt) return;
    const hint = document.createElement('aside');
    hint.className = 'install-hint';
    hint.setAttribute('aria-label', 'Get the app');
    hint.innerHTML = `
      <img class="install-hint__icon" src="icons/apple-touch-icon.png" alt="">
      <p class="install-hint__text"></p>
      <button type="button" class="install-hint__how"></button>
      <button type="button" class="install-hint__close" aria-label="Don't show this again">✕</button>`;
    hint.querySelector('.install-hint__text').textContent = place.wechat
      ? `Open Pocket Fandom in ${place.ios ? 'Safari' : 'your browser'} to add it to your Home Screen`
      : 'Add Pocket Fandom to your Home Screen: it opens like an app, even offline';
    const how = hint.querySelector('.install-hint__how');
    how.textContent = installPrompt && !place.ios ? 'Install' : 'How';
    how.addEventListener('click', async () => {
      if (installPrompt && !place.ios) {
        const prompt = installPrompt;
        installPrompt = null; // (it can be shown once)
        how.textContent = 'How';
        try {
          await prompt.prompt();
          const { outcome } = await prompt.userChoice;
          if (outcome === 'accepted') hint.remove();
        } catch { /* the browser said no: How shows the steps instead */ }
        return;
      }
      openAppSheet({ place });
    });
    hint.querySelector('.install-hint__close').addEventListener('click', () => {
      try { localStorage.setItem(HIDDEN_KEY, '1'); } catch { /* shown again next time */ }
      hint.remove();
    });
    document.body.append(hint);
  };
  setTimeout(show, delay);
  document.addEventListener('pocket-fandom:can-install', show, { once: true });
}

function hiddenForGood() {
  try { return localStorage.getItem(HIDDEN_KEY) === '1'; } catch { return false; }
}

// 📲 Get the app: how to add it to the Home Screen, and a QR code for friends
export function openAppSheet({ place = detectPlace() } = {}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'workshop together-sheet app-sheet';
  dialog.setAttribute('aria-labelledby', 'app-sheet-title');
  dialog.innerHTML = `
    <header class="workshop__header">
      <h2 id="app-sheet-title" class="workshop__title">📲 Get the app</h2>
      <button class="workshop__close" type="button" aria-label="Close">✕</button>
    </header>
    <div class="together-sheet__body">
      <section class="app-sheet__part app-sheet__install">
        <h3 class="app-sheet__heading"></h3>
        <ol class="app-sheet__steps"></ol>
        <p class="workshop__hint app-sheet__note">On an iPhone or iPad, the app on your Home Screen keeps its own things,
          apart from Safari's: what you made in Safari stays there. To move a binder, send it to yourself as a gift in Safari
          (🎁 Gift → Send → Save as file instead), then open that file in the app (＋ New → Open a gift).</p>
      </section>
      <section class="app-sheet__part">
        <h3 class="app-sheet__heading">Share it with a friend</h3>
        <p class="workshop__hint">They scan this with their phone's camera, then add it to their Home Screen too.</p>
        <div class="app-sheet__qr"></div>
        <p class="app-sheet__link"></p>
        <button type="button" class="workshop__secondary app-sheet__share">Send the link</button>
        <p class="together-sheet__status" role="status" hidden></p>
      </section>
    </div>
    <footer class="workshop__footer">
      <button class="workshop__primary" type="button">Done</button>
    </footer>`;
  const $ = (sel) => dialog.querySelector(sel);
  const steps = (list) => $('.app-sheet__steps').replaceChildren(...list.map((html) => {
    const li = document.createElement('li');
    li.innerHTML = html; // (our own text and icons only)
    return li;
  }));
  $('.app-sheet__note').hidden = !place.ios;
  if (place.installed) {
    $('.app-sheet__heading').textContent = 'It\'s on your Home Screen ✓';
    $('.app-sheet__steps').hidden = true;
  } else if (place.wechat) {
    $('.app-sheet__heading').textContent = 'Add it to your Home Screen';
    steps([
      `Tap <b>···</b> at the top right`,
      `Choose <b>Open in ${place.ios ? 'Safari' : 'browser'}</b>`,
      `Then follow the steps there`,
    ]);
  } else if (place.ios) {
    $('.app-sheet__heading').textContent = 'Add it to your Home Screen';
    steps([
      place.otherBrowser
        ? `Tap ${SHARE_ICON} <b>Share</b> (next to the address; or open this page in Safari)`
        : `Tap ${SHARE_ICON} <b>Share</b> in Safari (at the bottom, or next to the address)`,
      `Scroll down and tap <b>Add to Home Screen</b> ${ADD_ICON}`,
      `Tap <b>Add</b>. Pocket Fandom is now on your Home Screen, and opens like an app`,
    ]);
  } else {
    $('.app-sheet__heading').textContent = 'Add it to your Home Screen';
    steps([
      `Open your browser's menu (<b>⋮</b>)`,
      `Tap <b>Install app</b> or <b>Add to Home screen</b>`,
    ]);
  }
  $('.app-sheet__qr').append(qrSvg(APP_URL, { label: `QR code for ${APP_URL}` }));
  $('.app-sheet__link').textContent = APP_URL;
  const status = (text) => {
    $('.together-sheet__status').textContent = text;
    $('.together-sheet__status').hidden = !text;
  };
  $('.app-sheet__share').addEventListener('click', async () => {
    status('');
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Pocket Fandom', text: 'Make photocards from your own photos ♡', url: APP_URL });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return; // you closed the share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(APP_URL);
      status('Link copied. Paste it in a message to your friend.');
    } catch {
      status('Copy the link above and send it to your friend.');
    }
  });
  const close = () => { dialog.close(); dialog.remove(); };
  $('.workshop__close').addEventListener('click', close);
  $('.workshop__primary').addEventListener('click', close);
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); close(); });
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

// Small drawings of Safari's buttons, so the steps are easy to follow
const SHARE_ICON = `<svg class="app-sheet__icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ADD_ICON = `<svg class="app-sheet__icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
