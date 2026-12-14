// Gift links: a locked gift (giftCrypto.js) is uploaded to our Supabase storage under a long
// random name, and the link carries that name, the key and when it stops working:
//   https://…/coding_with_ai_diana/#gift=<name>.<key>.<expires>
// Everything is after the "#", so it never reaches GitHub or Supabase in a web address. The
// server only ever has the locked bytes; it deletes them after 30 days (supabase/gift-links.sql).
// Nobody can list the gifts or replace one: only upload a new one, and download one by name.
import { CLOUD } from '../config.js';
import { GiftError } from './giftFile.js';
import { randomId } from './giftCrypto.js';

export const LINK_DAYS = 30;
// Supabase's free plan takes files up to 50 MB; locking adds 32 bytes
export const LINK_MAX_BYTES = 48 * 1024 * 1024;
const UPLOAD_TIMEOUT_MS = 5 * 60 * 1000;
const BUCKET = 'gifts';
const NAME = /^[A-Za-z0-9_-]{22}$/;
const KEY = /^[A-Za-z0-9_-]{43}$/;

let settings = { ...CLOUD };

// For tests: use another server (or none)
export function setCloud(next) {
  settings = { ...next };
}

export const cloudReady = () => Boolean(settings.url && settings.anonKey);

// ---------- The link ----------

export function giftLink(name, key, expires, base = location.origin + location.pathname) {
  const url = new URL(base);
  url.hash = `gift=${name}.${key}.${Math.floor(expires / 1000).toString(36)}`;
  return url.href;
}

// The gift in a link's "#…", or null if there isn't one: { name, key, expires } (expires is
// null if that part is missing or unreadable, e.g. a link cut short)
export function readGiftLink(hash = location.hash) {
  const match = /^#gift=([^.]*)\.([^.]*)(?:\.([0-9a-z]+))?$/.exec(hash);
  if (!match) return null;
  const [, name, key, expires] = match;
  const when = expires ? parseInt(expires, 36) * 1000 : NaN;
  return { name, key, expires: Number.isFinite(when) ? when : null };
}

export const linkLooksRight = (link) => NAME.test(link.name) && KEY.test(link.key);

// ---------- Up and down ----------

// Upload a locked gift. onProgress(fraction) while it goes; signal: an AbortSignal to stop it.
// Resolves to its name.
export function uploadGift(locked, { onProgress = () => {}, signal = null } = {}) {
  if (!cloudReady()) return Promise.reject(new Error('Gift links aren\'t set up yet.'));
  const name = randomId(16);
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${settings.url}/storage/v1/object/${BUCKET}/${name}`);
    xhr.timeout = UPLOAD_TIMEOUT_MS;
    xhr.setRequestHeader('apikey', settings.anonKey);
    xhr.setRequestHeader('Authorization', `Bearer ${settings.anonKey}`);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.upload.onprogress = (event) => { if (event.lengthComputable) onProgress(event.loaded / event.total); };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(name);
      else if (xhr.status === 413 || /too large|exceeded the maximum/i.test(xhr.responseText ?? '')) reject(new Error('The gift is too big to send as a link.'));
      else reject(new Error(`The upload didn't work (${xhr.status}). Try again in a moment.`));
    };
    xhr.onerror = () => reject(new Error('The upload didn\'t work. Check your internet connection and try again.'));
    xhr.ontimeout = xhr.onerror;
    xhr.onabort = () => reject(new DOMException('Stopped', 'AbortError'));
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(locked);
  });
}

// Download a locked gift by name → its bytes (a GiftError saying what's wrong otherwise)
export async function downloadGift(name) {
  if (!cloudReady()) throw new GiftError('Gift links don\'t work in this version of the app. Reload the page and try again.');
  if (!NAME.test(name)) throw new GiftError('This gift link is incomplete. Ask your friend to send it again.');
  let response;
  try {
    response = await fetch(`${settings.url}/storage/v1/object/public/${BUCKET}/${name}`, { cache: 'no-store' });
  } catch {
    throw new GiftError('Couldn\'t get the gift. Check your internet connection, then tap the link again.');
  }
  if (response.status === 400 || response.status === 404) throw new GiftError('This gift isn\'t there any more: gift links work for 30 days.');
  if (!response.ok) throw new GiftError(`Couldn't get the gift (${response.status}). Try again in a moment.`);
  return new Uint8Array(await response.arrayBuffer());
}
