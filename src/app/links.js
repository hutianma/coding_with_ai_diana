// Links from friends: an invite (…#join=…) or a gift (…#gift=…).
// On iPhone a link always opens in Safari, even when you use Pocket Fandom from your Home
// Screen, and the Home Screen app keeps its own things (Safari's binders aren't in it). So:
// you can paste a link in the app (🔗 Paste link at the top, or 🤝 Share or 🎁 Gift → Paste a
// link), and Safari says how.

// The "#join=…" or "#gift=…" in what was pasted (a whole link, or only its end), or null.
// (Only the letters a link's codes are made of: a bracket or "。" after it isn't part of it.)
export function findLink(text) {
  const match = /#(?:join|gift)=[A-Za-z0-9_.-]+/.exec(text ?? '');
  return match ? match[0] : null;
}

// In Safari on an iPhone or iPad, not the Home Screen app (and not WeChat)
export function inIPhoneSafari() {
  const ua = navigator.userAgent;
  const apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const installed = inHomeScreenApp();
  const otherBrowser = /MicroMessenger|CriOS|FxiOS|EdgiOS|OPiOS|Instagram|FBAN|FBAV|KAKAOTALK|Line\//i.test(ua);
  return apple && !installed && !otherBrowser;
}

// The note for Safari, first thing in the sheet: how to get this into the Home Screen app
// instead (two steps: Copy link, then 🔗 at the top of the app). kind: 'join' or 'gift'.
// href: the whole link.
export function homeScreenTip(kind, href) {
  const tip = document.createElement('div');
  tip.className = 'unboxing__tip home-tip';
  const what = kind === 'join' ? 'this shared binder' : 'this gift';
  tip.innerHTML = `
    <p class="home-tip__title">📱 Using Pocket Fandom from your Home Screen?</p>
    <p>Links always open here in Safari, which keeps its own things. To get ${what} in the app:</p>
    <ol class="home-tip__steps">
      <li><button type="button" class="home-tip__copy">Copy link</button></li>
      <li>Open the app and tap <b>🔗 Paste link</b> at the top</li>
    </ol>`;
  const copy = tip.querySelector('.home-tip__copy');
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(href);
      copy.textContent = 'Copied ✓';
    } catch {
      copy.textContent = 'Couldn\'t copy: copy it from the chat';
    }
  });
  return tip;
}

// In the Home Screen app (not a browser tab)
export function inHomeScreenApp() {
  return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}
