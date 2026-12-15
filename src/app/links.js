// Links from friends: an invite (…#join=…) or a gift (…#gift=…).
// On iPhone a link always opens in Safari, even when you use Pocket Fandom from your Home
// Screen, and the Home Screen app keeps its own things (Safari's binders aren't in it). So:
// you can paste a link in the app (🤝 Share or 🎁 Gift → Paste a link), and Safari says how.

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
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const otherBrowser = /MicroMessenger|CriOS|FxiOS|EdgiOS|OPiOS|Instagram|FBAN|FBAV|KAKAOTALK|Line\//i.test(ua);
  return apple && !installed && !otherBrowser;
}

// The note for Safari: how to get this into the Home Screen app instead, with Copy link.
// kind: 'join' or 'gift'. href: the whole link.
export function homeScreenTip(kind, href) {
  const tip = document.createElement('p');
  tip.className = 'unboxing__tip home-tip';
  const where = kind === 'join' ? '🤝 Share' : '🎁 Gift';
  tip.textContent = `Using Pocket Fandom from your Home Screen? Links always open in Safari, which keeps its own things. To get this in the app: copy the link, open the app, then ${where} → Paste a link. `;
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.className = 'home-tip__copy';
  copy.textContent = 'Copy link';
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(href);
      copy.textContent = 'Copied ✓';
    } catch {
      copy.textContent = 'Couldn\'t copy: copy it from the chat';
    }
  });
  tip.append(copy);
  return tip;
}
