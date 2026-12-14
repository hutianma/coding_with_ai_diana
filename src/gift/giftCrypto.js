// Locking a gift before it's uploaded: AES-GCM with a new random key for every gift, done on
// the phone. Only the locked bytes go to the server; the key is written into the gift link
// after the "#", which browsers never send to any server. So nobody (us included) can see the
// photos without the link.
import { GiftError } from './giftFile.js';

const MAGIC = [0x50, 0x46, 0x47, 0x31]; // "PFG1": a locked Pocket Fandom gift
const IV_BYTES = 12;

const toBase64Url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function fromBase64Url(text) {
  const raw = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export function randomId(bytes = 16) {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(bytes)));
}

// A gift file → { locked: Blob, key: text for the link }
export async function lockGift(file) {
  const keyBytes = crypto.getRandomValues(new Uint8Array(32));
  const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, await file.arrayBuffer());
  return {
    locked: new Blob([new Uint8Array(MAGIC), iv, sealed], { type: 'application/octet-stream' }),
    key: toBase64Url(keyBytes),
  };
}

// Locked bytes and the key from the link → the gift file's bytes. Throws a GiftError if the
// key doesn't fit (a link cut short) or the bytes were changed.
export async function unlockGift(bytes, keyText) {
  const broken = new GiftError('This gift link is incomplete or the gift was damaged. Ask your friend to send the link again.');
  if (bytes.length < MAGIC.length + IV_BYTES + 16 || !MAGIC.every((b, i) => bytes[i] === b)) throw broken;
  let keyBytes;
  try {
    keyBytes = fromBase64Url(keyText);
  } catch {
    throw broken;
  }
  if (keyBytes.length !== 32) throw broken;
  try {
    const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt']);
    const iv = bytes.subarray(MAGIC.length, MAGIC.length + IV_BYTES);
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, bytes.subarray(MAGIC.length + IV_BYTES)));
  } catch {
    throw broken;
  }
}
