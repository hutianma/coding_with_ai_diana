// Lock-screen notifications (M25): asking this phone for them, and telling our server where to
// send friends' news (supabase/functions/together-push). On iPhone they only work in the app
// on the Home Screen (iOS 16.4 or newer), and only after you tap "Turn on" and allow them.
import * as api from './api.js';
import { inIPhoneSafari } from '../app/links.js';

const READY_MS = 8000;

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

// 'on' | 'off' (can be turned on) | 'blocked' (you said no: only Settings can change it) |
// 'home-screen' (iPhone Safari: add the app to your Home Screen first) | 'unsupported'
export async function pushState() {
  if (!supported()) return inIPhoneSafari() ? 'home-screen' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  if (Notification.permission !== 'granted') return 'off';
  return (await subscription()) ? 'on' : 'off';
}

async function registration() {
  const ready = navigator.serviceWorker.ready;
  const late = new Promise((resolve) => setTimeout(() => resolve(null), READY_MS));
  return Promise.race([ready, late]);
}

async function subscription() {
  try {
    return (await (await registration())?.pushManager.getSubscription()) ?? null;
  } catch {
    return null;
  }
}

const bytes = (b64url) => {
  const plain = b64url.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(plain + '='.repeat((4 - (plain.length % 4)) % 4)), (ch) => ch.charCodeAt(0));
};
const sameKey = (sub, key) => {
  const had = sub.options?.applicationServerKey;
  if (!had) return true; // (can't tell: keep it)
  const a = new Uint8Array(had);
  const b = bytes(key);
  return a.length === b.length && a.every((x, i) => x === b[i]);
};

// Turn notifications on for this phone. Call it straight from a tap (iPhone asks only then).
// Throws a TogetherError saying what's wrong.
export async function turnOnPush() {
  if (!supported()) {
    throw new api.TogetherError(inIPhoneSafari()
      ? 'On iPhone, notifications only work in the app on your Home Screen. Add it first (Share → Add to Home Screen), then open it from there.'
      : 'This browser can\'t show notifications.');
  }
  // (first thing, while it's still your tap)
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new api.TogetherError(permission === 'denied'
      ? 'Notifications are blocked for this app. You can allow them in your phone\'s Settings → Notifications.'
      : 'Notifications weren\'t allowed. Tap Turn on again to choose “Allow”.');
  }
  const key = await api.pushKey();
  if (!key) throw new api.TogetherError('Notifications aren\'t switched on on the server yet.');
  const reg = await registration();
  if (!reg) throw new api.TogetherError('The app isn\'t ready for notifications yet. Close it, open it again, and try once more.');
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub, key)) {
    await sub.unsubscribe().catch(() => {});
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
  try {
    await api.savePushAddress(sub.toJSON());
  } catch (err) {
    if (err.offline) throw err;
    // Kept for an earlier sign-in on this phone: ask for a new address, once
    await sub.unsubscribe().catch(() => {});
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
    await api.savePushAddress(sub.toJSON());
  }
}

export async function turnOffPush() {
  const sub = await subscription();
  if (!sub) return;
  const { endpoint } = sub;
  await sub.unsubscribe().catch(() => {});
  await api.removePushAddress(endpoint).catch(() => {}); // (the server forgets it by itself too)
}

// When the app opens: remind the server where this phone's notifications go (the address can
// change by itself). Quiet: nothing is shown if it doesn't work.
export async function refreshPush() {
  if (!supported() || Notification.permission !== 'granted') return;
  const sub = await subscription();
  if (sub) await api.savePushAddress(sub.toJSON()).catch(() => {});
}

// ---------- The number on the app's icon (where the phone shows one) ----------
// sw.js adds one for each notification, even while the app is closed; the app sets it to what
// you still haven't seen. Both keep it in the same place (BADGE_CACHE), so each goes on from
// the other's number.
export const BADGE_CACHE = 'pf-badge';
const BADGE_KEY = 'badge-count';

export async function showBadge(count) {
  const n = Math.max(0, Math.min(999, Math.floor(Number(count) || 0)));
  try {
    const cache = await caches.open(BADGE_CACHE);
    await cache.put(BADGE_KEY, new Response(String(n)));
  } catch { /* (no storage for it: the icon still shows it) */ }
  try {
    if (n) await navigator.setAppBadge?.(n);
    else await navigator.clearAppBadge?.();
  } catch { /* (this phone or browser shows no number) */ }
}
