// together-push (M25): sends lock-screen notifications to friends in a shared binder.
//
// Runs on our Supabase project as an Edge Function. To put it there (once): Supabase
// dashboard → Edge Functions → Deploy a new function → Via Editor → name it
// "together-push" → replace the example with this whole file → Deploy. Then, in the
// function's Details, turn OFF "Verify JWT with legacy secret" (this file checks who is
// calling by itself). It needs supabase/together-notify.sql to have been run first.
//
//   GET  → { publicKey }: the key phones need to ask for notifications (made the first time)
//   POST { news: <id> } (signed in as the sender) → notifies the binder's other members about
//        that news, once, if it's theirs and new (under 10 minutes old). → { sent }
//   POST { comment: <id> } (M26, signed in as its writer) → notifies whoever added what it's
//        on and earlier commenters there, once, if it's new. → { sent }
//        (needs supabase/together-talk.sql)
//
// It uses the server's own key (SUPABASE_SERVICE_ROLE_KEY, which Supabase gives every
// function: it's never written in this file) to read friends' push addresses, and the
// signing key in together_push_keys. Notifications are encrypted for each phone (RFC 8291)
// and signed (VAPID, RFC 8292) with the browser's own crypto: no libraries.

const NEWS_MINUTES = 10;
const TTL_SECONDS = 24 * 60 * 60;
const APP_URL = 'https://hutianma.github.io/coding_with_ai_diana/';
const PUSH_HOSTS = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)\//;

const subtle = crypto.subtle;
const utf8 = (text: string) => new TextEncoder().encode(text);
// (bytes as the crypto functions' types want them: TypeScript's newer types are stricter)
const buf = (bytes: Uint8Array) => bytes as unknown as ArrayBuffer;

// ---------- Bytes ----------

export function b64url(bytes: Uint8Array): string {
  let text = '';
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64url(text: string): Uint8Array {
  const plain = text.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(plain + '='.repeat((4 - (plain.length % 4)) % 4));
  return Uint8Array.from(raw, (ch) => ch.charCodeAt(0));
}

export function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

async function hmac(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const k = await subtle.importKey('raw', buf(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await subtle.sign('HMAC', k, buf(data)));
}

// A P-256 key pair from its raw public key (65 bytes) and private number (32 bytes)
export function jwkFor(publicRaw: Uint8Array, d: Uint8Array | null = null): JsonWebKey {
  const jwk: JsonWebKey = { kty: 'EC', crv: 'P-256', x: b64url(publicRaw.slice(1, 33)), y: b64url(publicRaw.slice(33, 65)), ext: true };
  if (d) jwk.d = b64url(d);
  return jwk;
}

// ---------- Encrypting a message for one phone (RFC 8291, "aes128gcm") ----------
// sender: { publicRaw, privateKey } (a fresh ECDH key pair each time; given only in tests),
// salt: 16 random bytes (given only in tests)

export async function encrypt(
  plaintext: Uint8Array,
  p256dh: string,
  authSecret: string,
  { sender = null, salt = null }: { sender?: { publicRaw: Uint8Array; privateKey: CryptoKey } | null; salt?: Uint8Array | null } = {},
): Promise<Uint8Array> {
  const uaPublic = fromB64url(p256dh);
  const auth = fromB64url(authSecret);
  if (uaPublic.length !== 65 || auth.length < 16) throw new Error('bad subscription keys');
  let me = sender;
  if (!me) {
    const pair = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
    me = { publicRaw: new Uint8Array(await subtle.exportKey('raw', pair.publicKey)), privateKey: pair.privateKey };
  }
  const uaKey = await subtle.importKey('raw', buf(uaPublic), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: uaKey }, me.privateKey, 256));
  const prkKey = await hmac(auth, ecdh);
  const keyInfo = concat(utf8('WebPush: info\0'), uaPublic, me.publicRaw);
  const ikm = await hmac(prkKey, concat(keyInfo, Uint8Array.of(1)));
  const s = salt ?? crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(s, ikm);
  const cek = (await hmac(prk, concat(utf8('Content-Encoding: aes128gcm\0'), Uint8Array.of(1)))).slice(0, 16);
  const nonce = (await hmac(prk, concat(utf8('Content-Encoding: nonce\0'), Uint8Array.of(1)))).slice(0, 12);
  const key = await subtle.importKey('raw', buf(cek), 'AES-GCM', false, ['encrypt']);
  const sealed = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: buf(nonce) }, key, buf(concat(plaintext, Uint8Array.of(2)))));
  const header = new Uint8Array(21);
  header.set(s, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = 65;
  return concat(header, me.publicRaw, sealed);
}

// ---------- Signing (VAPID, RFC 8292) ----------

export async function vapidAuth(endpoint: string, keys: { publicKey: string; privateJwk: JsonWebKey }, now = Date.now()): Promise<string> {
  const head = b64url(utf8(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64url(utf8(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: APP_URL })));
  const key = await subtle.importKey('jwk', keys.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const signature = new Uint8Array(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, buf(utf8(`${head}.${body}`))));
  return `vapid t=${head}.${body}.${b64url(signature)}, k=${keys.publicKey}`;
}

export async function newKeys(): Promise<{ publicKey: string; privateJwk: JsonWebKey }> {
  const pair = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
  return {
    publicKey: b64url(new Uint8Array(await subtle.exportKey('raw', pair.publicKey))),
    privateJwk: await subtle.exportKey('jwk', pair.privateKey),
  };
}

// "Mina added 2 cards and a journal page" (counts: { cards, things, pages })
export function describe(name: string, counts: Record<string, unknown>): string {
  const n = (key: string) => Math.max(0, Math.min(999, Math.floor(Number(counts?.[key]) || 0)));
  const say = (count: number, one: string, many: string) => (count === 1 ? `a ${one}` : `${count} ${many}`);
  const parts = [];
  if (n('cards')) parts.push(say(n('cards'), 'card', 'cards'));
  if (n('things')) parts.push(n('things') === 1 ? 'a thing' : `${n('things')} things`);
  if (n('pages')) parts.push(say(n('pages'), 'journal page', 'journal pages'));
  if (!parts.length) return `${name} added something`;
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
  return `${name} added ${list}`;
}

// ---------- The server ----------

type Env = { url: string; serviceKey: string };

function env(): Env | null {
  const get = (name: string) => (globalThis as any).Deno?.env.get(name) ?? '';
  let serviceKey = get('SUPABASE_SERVICE_ROLE_KEY');
  if (!serviceKey) {
    try { serviceKey = Object.values(JSON.parse(get('SUPABASE_SECRET_KEYS') || '{}'))[0] as string ?? ''; } catch { /* none */ }
  }
  const url = get('SUPABASE_URL');
  return url && serviceKey ? { url, serviceKey } : null;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

async function db(e: Env, path: string, init: RequestInit = {}): Promise<any> {
  const response = await fetch(`${e.url}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: e.serviceKey, Authorization: `Bearer ${e.serviceKey}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  if (!response.ok) throw new Error(`database ${response.status}: ${await response.text()}`);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

async function signingKeys(e: Env): Promise<{ publicKey: string; privateJwk: JsonWebKey }> {
  const read = async () => (await db(e, 'together_push_keys?id=eq.1&select=public_key,private_jwk'))[0];
  let row = await read();
  if (!row) {
    const made = await newKeys();
    // (two first calls at once: the one saved first is kept)
    await db(e, 'together_push_keys?on_conflict=id', {
      method: 'POST',
      body: JSON.stringify({ id: 1, public_key: made.publicKey, private_jwk: made.privateJwk }),
      headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
    });
    row = await read();
  }
  return { publicKey: row.public_key, privateJwk: row.private_jwk };
}

async function sendOne(e: Env, sub: { endpoint: string; p256dh: string; auth: string }, payload: string, keys: { publicKey: string; privateJwk: JsonWebKey }): Promise<boolean> {
  if (!PUSH_HOSTS.test(sub.endpoint)) return false;
  try {
    const body = await encrypt(utf8(payload), sub.p256dh, sub.auth);
    const response = await fetch(sub.endpoint, {
      method: 'POST',
      headers: {
        Authorization: await vapidAuth(sub.endpoint, keys),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(TTL_SECONDS),
        Urgency: 'normal',
      },
      body: buf(body),
    });
    // Gone (the phone turned notifications off, or the app was removed): forget it
    if (response.status === 404 || response.status === 410) {
      await db(e, `together_push?endpoint=eq.${encodeURIComponent(sub.endpoint)}`, { method: 'DELETE' });
    }
    return response.ok;
  } catch {
    return false;
  }
}

// A new comment (M26): tell whoever added the thing (or page) it's on, and anyone who
// commented there before, except the one who wrote it and anyone who turned this binder's
// notifications off. Only once, only the writer's own, only if it's new. Resolves to how many
// phones were told.
async function notifyComment(e: Env, userId: string, commentId: number): Promise<number> {
  const since = new Date(Date.now() - NEWS_MINUTES * 60000).toISOString();
  const claimed = await db(e, `together_comments?id=eq.${commentId}&user_id=eq.${userId}&pushed_at=is.null&created_at=gt.${encodeURIComponent(since)}&select=binder_id,target,text`, {
    method: 'PATCH',
    body: JSON.stringify({ pushed_at: new Date().toISOString() }),
    headers: { Prefer: 'return=representation' },
  });
  const comment = claimed?.[0];
  if (!comment || !/^(item|page):[A-Za-z0-9_-]{1,80}$/.test(comment.target)) return 0;
  const [kind, id] = [comment.target.slice(0, 4), comment.target.slice(5)];
  const [binders, members, earlier, owner] = await Promise.all([
    db(e, `together_binders?id=eq.${comment.binder_id}&select=owner,name:data->>name${kind === 'page' ? ',pages:data->pages' : ''}`),
    db(e, `together_members?binder_id=eq.${comment.binder_id}&select=user_id,name,muted`),
    db(e, `together_comments?binder_id=eq.${comment.binder_id}&target=eq.${encodeURIComponent(comment.target)}&id=lt.${commentId}&select=user_id&limit=200`),
    kind === 'item' ? db(e, `together_items?binder_id=eq.${comment.binder_id}&id=eq.${encodeURIComponent(id)}&select=added_by`) : Promise.resolve([]),
  ]);
  const sender = members.find((m: any) => m.user_id === userId);
  if (!sender) return 0;
  const pages = Array.isArray(binders?.[0]?.pages) ? binders[0].pages : [];
  // (a page made before the binder was shared has no addedBy: it's the owner's)
  const page = pages.find((p: any) => p?.id === id);
  const thing = kind === 'item' ? owner?.[0]?.added_by : page ? (page.addedBy ?? binders?.[0]?.owner) : null;
  const wanted = new Set([thing, ...earlier.map((c: any) => c.user_id)]);
  const people = members.filter((m: any) => wanted.has(m.user_id) && m.user_id !== userId && !m.muted).map((m: any) => m.user_id);
  if (!people.length) return 0;
  const subs = await db(e, `together_push?user_id=in.(${people.join(',')})&select=endpoint,p256dh,auth`);
  if (!subs.length) return 0;
  const payload = JSON.stringify({
    title: String(binders?.[0]?.name ?? 'A shared binder').slice(0, 40),
    body: `💬 ${sender.name}: ${String(comment.text).slice(0, 140)}`,
    binder: comment.binder_id,
  });
  const keys = await signingKeys(e);
  const results = await Promise.all(subs.slice(0, 60).map((sub: any) => sendOne(e, sub, payload, keys)));
  return results.filter(Boolean).length;
}

export async function handle(request: Request): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const e = env();
  if (!e) return reply({ error: 'not set up' }, 503);
  try {
    if (request.method === 'GET') return reply({ publicKey: (await signingKeys(e)).publicKey });
    if (request.method !== 'POST') return reply({ error: 'no' }, 405);

    // Who is asking (their own sign-in)
    const who = await fetch(`${e.url}/auth/v1/user`, {
      headers: { apikey: request.headers.get('apikey') ?? '', Authorization: request.headers.get('Authorization') ?? '' },
    });
    if (!who.ok) return reply({ error: 'not signed in' }, 401);
    const userId = (await who.json())?.id;
    const body = await request.json().catch(() => ({}));
    if (body?.comment != null) {
      const commentId = Number(body.comment);
      if (!userId || !Number.isSafeInteger(commentId) || commentId <= 0) return reply({ error: 'bad request' }, 400);
      return reply({ sent: await notifyComment(e, userId, commentId) });
    }
    const newsId = Number(body?.news);
    if (!userId || !Number.isSafeInteger(newsId) || newsId <= 0) return reply({ error: 'bad request' }, 400);

    // Their news, new, and not sent yet: mark it sent (so it's only ever sent once)
    const since = new Date(Date.now() - NEWS_MINUTES * 60000).toISOString();
    const claimed = await db(e, `together_news?id=eq.${newsId}&from_user=eq.${userId}&pushed_at=is.null&created_at=gt.${encodeURIComponent(since)}&select=binder_id,message,counts`, {
      method: 'PATCH',
      body: JSON.stringify({ pushed_at: new Date().toISOString() }),
      headers: { Prefer: 'return=representation' },
    });
    const news = claimed?.[0];
    if (!news) return reply({ sent: 0 });

    const [binders, members] = await Promise.all([
      db(e, `together_binders?id=eq.${news.binder_id}&select=name:data->>name`),
      db(e, `together_members?binder_id=eq.${news.binder_id}&select=user_id,name,muted`),
    ]);
    const sender = members.find((m: any) => m.user_id === userId);
    if (!sender) return reply({ sent: 0 });
    const friends = members.filter((m: any) => m.user_id !== userId && !m.muted).map((m: any) => m.user_id);
    if (!friends.length) return reply({ sent: 0 });
    const subs = await db(e, `together_push?user_id=in.(${friends.join(',')})&select=endpoint,p256dh,auth`);
    if (!subs.length) return reply({ sent: 0 });

    const title = String(binders?.[0]?.name ?? 'A shared binder').slice(0, 40);
    const message = typeof news.message === 'string' && news.message ? news.message.slice(0, 100) : null;
    const payload = JSON.stringify({
      title,
      body: message ? `${sender.name}: ${message}` : `${describe(sender.name, news.counts)} 🤝`,
      binder: news.binder_id,
    });
    const keys = await signingKeys(e);
    const results = await Promise.all(subs.slice(0, 60).map((sub: any) => sendOne(e, sub, payload, keys)));
    return reply({ sent: results.filter(Boolean).length });
  } catch (err) {
    console.error(err);
    return reply({ error: 'something went wrong' }, 500);
  }
}

if ((globalThis as any).Deno) (globalThis as any).Deno.serve(handle);
