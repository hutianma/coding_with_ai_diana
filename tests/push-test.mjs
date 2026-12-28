// Tests for the together-push Edge Function (M25): encrypting a notification exactly as the
// standard's own example does (RFC 8291, Appendix A), signing it (VAPID), the wording, and
// the server's steps with a pretend database and pretend push services (never the real ones).
// Run:  node tests/push-test.mjs   (from the project folder; Node 23 or newer reads the .ts file)
//       → every line should say PASS.
import { encrypt, vapidAuth, newKeys, describe, handle, b64url, fromB64url, jwkFor, concat } from '../supabase/functions/together-push/index.ts';

const results = [];
const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : '  ← ' + extra}`);
const subtle = crypto.subtle;

// ---------- Encryption: the RFC 8291 example ----------
const rfc = {
  plaintext: 'When I grow up, I want to be a watermelon',
  asPublic: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  uaPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  body: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};
const asRaw = fromB64url(rfc.asPublic);
const asKey = await subtle.importKey('jwk', jwkFor(asRaw, fromB64url(rfc.asPrivate)), { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
const body = await encrypt(new TextEncoder().encode(rfc.plaintext), rfc.uaPublic, rfc.auth, { sender: { publicRaw: asRaw, privateKey: asKey }, salt: fromB64url(rfc.salt) });
check('encryption gives exactly the bytes of the standard\'s example (RFC 8291)', b64url(body) === rfc.body, b64url(body));

// What a phone does with it: decrypt (written here from the standard, separately)
async function decrypt(bytes, uaPublicB64, uaPrivateB64, authB64) {
  const hmac = async (key, data) => new Uint8Array(await subtle.sign('HMAC', await subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), data));
  const salt = bytes.slice(0, 16);
  const idlen = bytes[20];
  const asPub = bytes.slice(21, 21 + idlen);
  const sealed = bytes.slice(21 + idlen);
  const uaPublic = fromB64url(uaPublicB64);
  const priv = await subtle.importKey('jwk', jwkFor(uaPublic, fromB64url(uaPrivateB64)), { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  const pub = await subtle.importKey('raw', asPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: pub }, priv, 256));
  const te = new TextEncoder();
  const ikm = await hmac(await hmac(fromB64url(authB64), ecdh), concat(te.encode('WebPush: info\0'), uaPublic, asPub, Uint8Array.of(1)));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(te.encode('Content-Encoding: aes128gcm\0'), Uint8Array.of(1)))).slice(0, 16);
  const nonce = (await hmac(prk, concat(te.encode('Content-Encoding: nonce\0'), Uint8Array.of(1)))).slice(0, 12);
  const plain = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: nonce }, await subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']), sealed));
  if (plain[plain.length - 1] !== 2) throw new Error('no padding delimiter');
  return new TextDecoder().decode(plain.slice(0, -1));
}
check('the standard\'s example decrypts back to the message', await decrypt(fromB64url(rfc.body), rfc.uaPublic, rfc.uaPrivate, rfc.auth) === rfc.plaintext);

// A new phone, a fresh key and salt each time
const phone = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
const phonePublic = b64url(new Uint8Array(await subtle.exportKey('raw', phone.publicKey)));
const phonePrivate = (await subtle.exportKey('jwk', phone.privateKey)).d;
const phoneAuth = b64url(crypto.getRandomValues(new Uint8Array(16)));
const message = JSON.stringify({ title: 'Our binder', body: 'Mina: 快看我们的新卡！🥹' });
const one = await encrypt(new TextEncoder().encode(message), phonePublic, phoneAuth);
const two = await encrypt(new TextEncoder().encode(message), phonePublic, phoneAuth);
check('a notification decrypts on the phone it was for (Chinese and emoji too)', await decrypt(one, phonePublic, phonePrivate, phoneAuth) === message);
check('each notification is encrypted differently (fresh key and salt)', b64url(one) !== b64url(two) && b64url(one.slice(0, 16)) !== b64url(two.slice(0, 16)));
let wrongPhone = false;
try {
  const other = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  await decrypt(one, b64url(new Uint8Array(await subtle.exportKey('raw', other.publicKey))), (await subtle.exportKey('jwk', other.privateKey)).d, phoneAuth);
} catch { wrongPhone = true; }
check('another phone can\'t read it', wrongPhone);
let badKeys = false;
try { await encrypt(new Uint8Array(1), 'abc', phoneAuth); } catch { badKeys = true; }
check('a push address with broken keys is refused', badKeys);

// ---------- Signing (VAPID) ----------
const keys = await newKeys();
const header = await vapidAuth('https://web.push.apple.com/QWERTY', keys, Date.UTC(2026, 11, 27));
const [, token, k] = /^vapid t=([^,]+), k=(.+)$/.exec(header) ?? [];
const [h, p, s] = (token ?? '..').split('.');
const claims = JSON.parse(new TextDecoder().decode(fromB64url(p)));
const verifyKey = await subtle.importKey('raw', fromB64url(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
check('the signature is checkable with the public key phones were given', await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, verifyKey, fromB64url(s), new TextEncoder().encode(`${h}.${p}`)));
check('it\'s for that push service, lasts 12 hours, and says who sends it (the app, no email)',
  claims.aud === 'https://web.push.apple.com' && claims.exp === Date.UTC(2026, 11, 27) / 1000 + 12 * 3600 && claims.sub.startsWith('https://') && JSON.parse(new TextDecoder().decode(fromB64url(h))).alg === 'ES256',
  JSON.stringify(claims));
check('the public key is a 65-byte P-256 key', fromB64url(keys.publicKey).length === 65 && fromB64url(keys.publicKey)[0] === 4);

// ---------- Wording ----------
check('wording: one card', describe('Mina', { cards: 1 }) === 'Mina added a card');
check('wording: several kinds', describe('Mina', { cards: 2, things: 1, pages: 3 }) === 'Mina added 2 cards, a thing and 3 journal pages', describe('Mina', { cards: 2, things: 1, pages: 3 }));
check('wording: nothing counted, or nonsense counts', describe('Jun', {}) === 'Jun added something' && describe('Jun', { cards: -4, pages: 'x' }) === 'Jun added something');

// ---------- The server, with a pretend database and push services ----------
const SENDER = '11111111-1111-1111-1111-111111111111';
const FRIEND = '22222222-2222-2222-2222-222222222222';
const MUTED = '33333333-3333-3333-3333-333333333333';
const BINDER = '44444444-4444-4444-4444-444444444444';
const store = {
  keys: [],
  news: [{ id: 7, binder_id: BINDER, from_user: SENDER, message: '快看我们的新卡！🥹', counts: { cards: 2 }, created_at: Date.now() - 1000, pushed_at: null },
    { id: 8, binder_id: BINDER, from_user: SENDER, message: null, counts: { cards: 1 }, created_at: Date.now() - 3600000, pushed_at: null }],
  members: [{ user_id: SENDER, name: 'Diana', muted: false }, { user_id: FRIEND, name: 'Mina', muted: false }, { user_id: MUTED, name: 'Jun', muted: true }],
  push: [
    { user_id: FRIEND, endpoint: 'https://web.push.apple.com/friend-phone', p256dh: phonePublic, auth: phoneAuth },
    { user_id: FRIEND, endpoint: 'https://fcm.googleapis.com/fcm/send/gone', p256dh: phonePublic, auth: phoneAuth },
    { user_id: MUTED, endpoint: 'https://web.push.apple.com/muted-phone', p256dh: phonePublic, auth: phoneAuth },
    { user_id: SENDER, endpoint: 'https://web.push.apple.com/my-phone', p256dh: phonePublic, auth: phoneAuth },
  ],
};
const delivered = [];
const serverCalls = [];
globalThis.Deno = { env: { get: (name) => ({ SUPABASE_URL: 'https://pretend.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'pretend-server-key' })[name] } };
globalThis.fetch = async (address, init = {}) => {
  const url = new URL(String(address));
  const method = init.method ?? 'GET';
  const json = (value, status = 200) => new Response(JSON.stringify(value), { status });
  if (url.host === 'pretend.supabase.co') {
    serverCalls.push(`${method} ${url.pathname}`);
    if (url.pathname === '/auth/v1/user') return init.headers.Authorization === 'Bearer diana-token' ? json({ id: SENDER }) : json({ msg: 'bad jwt' }, 401);
    if (init.headers.apikey !== 'pretend-server-key') return json({ message: 'no' }, 401);
    const q = url.searchParams;
    const table = url.pathname.replace('/rest/v1/', '');
    if (table === 'together_push_keys') {
      if (method === 'POST') { if (!store.keys.length) store.keys.push(JSON.parse(init.body)); return new Response('', { status: 201 }); }
      return json(store.keys.map((r) => ({ public_key: r.public_key, private_jwk: r.private_jwk })));
    }
    if (table === 'together_news' && method === 'PATCH') {
      const since = Date.parse(decodeURIComponent(q.get('created_at').replace('gt.', '')));
      const rows = store.news.filter((n) => `eq.${n.id}` === q.get('id') && `eq.${n.from_user}` === q.get('from_user') && n.pushed_at === null && n.created_at > since);
      rows.forEach((n) => { n.pushed_at = JSON.parse(init.body).pushed_at; });
      return json(rows.map(({ binder_id, message: m, counts }) => ({ binder_id, message: m, counts })));
    }
    if (table === 'together_binders') return json([{ name: 'Our binder', ...(/pages/.test(q.get('select')) ? { owner: FRIEND, pages: [{ id: 'p1', addedBy: FRIEND }, { id: 'p2' }] } : {}) }]);
    // (M26)
    if (table === 'together_comments' && method === 'PATCH') {
      const since = Date.parse(decodeURIComponent(q.get('created_at').replace('gt.', '')));
      const rows = store.comments.filter((c) => `eq.${c.id}` === q.get('id') && `eq.${c.user_id}` === q.get('user_id') && c.pushed_at === null && c.created_at > since);
      rows.forEach((c) => { c.pushed_at = JSON.parse(init.body).pushed_at; });
      return json(rows.map(({ binder_id, target, text }) => ({ binder_id, target, text })));
    }
    if (table === 'together_comments') {
      const before = Number(q.get('id').replace('lt.', ''));
      return json(store.comments.filter((c) => `eq.${c.target}` === q.get('target') && c.id < before).map(({ user_id }) => ({ user_id })));
    }
    if (table === 'together_items') return json(q.get('id') === 'eq.card-1' ? [{ added_by: FRIEND }] : []);
    if (table === 'together_members') return json(store.members);
    if (table === 'together_push' && method === 'GET') {
      const ids = q.get('user_id').replace(/^in\.\(|\)$/g, '').split(',');
      return json(store.push.filter((r) => ids.includes(r.user_id)).map(({ endpoint, p256dh, auth }) => ({ endpoint, p256dh, auth })));
    }
    if (table === 'together_push' && method === 'DELETE') {
      const endpoint = q.get('endpoint').replace('eq.', '');
      store.push = store.push.filter((r) => r.endpoint !== endpoint);
      return new Response('', { status: 204 });
    }
    return json({ message: 'pretend: unknown' }, 404);
  }
  // A push service
  delivered.push({ url: String(address), headers: init.headers, body: init.body });
  return new Response('', { status: url.pathname.endsWith('/gone') ? 410 : 201 });
};

const call = (method, body, token = 'diana-token') => handle(new Request('https://pretend.supabase.co/functions/v1/together-push', {
  method,
  headers: { apikey: 'sb_publishable_test', Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  body: body ? JSON.stringify(body) : undefined,
}));

const got = await (await call('GET')).json();
check('GET gives the public key (made and kept the first time)', got.publicKey && store.keys.length === 1 && store.keys[0].public_key === got.publicKey);
check('asking again gives the same key', (await (await call('GET')).json()).publicKey === got.publicKey && store.keys.length === 1);
check('someone not signed in can\'t send', (await call('POST', { news: 7 }, 'nobody')).status === 401 && !delivered.length);
check('a nonsense request is refused', (await call('POST', { news: 'x' })).status === 400);

const sent = await (await call('POST', { news: 7 })).json();
check('the news goes to the friend\'s phone (not the sender\'s own, nor a friend who muted the binder)',
  delivered.length === 2 && delivered.every((d) => !/my-phone|muted-phone/.test(d.url)), delivered.map((d) => d.url).join(' '));
check('one phone got it (the other push address was gone)', sent.sent === 1, JSON.stringify(sent));
check('a push address that\'s gone is forgotten', !store.push.some((r) => r.endpoint.endsWith('/gone')));
const apple = delivered.find((d) => d.url.includes('friend-phone'));
const payload = JSON.parse(await decrypt(apple.body, phonePublic, phonePrivate, phoneAuth));
check('the friend\'s phone reads the binder\'s name and the message, with who sent it',
  payload.title === 'Our binder' && payload.body === 'Diana: 快看我们的新卡！🥹' && payload.binder === BINDER, JSON.stringify(payload));
check('it\'s signed and encrypted the standard way', /^vapid t=.+, k=/.test(apple.headers.Authorization) && apple.headers['Content-Encoding'] === 'aes128gcm' && Number(apple.headers.TTL) > 0);
delivered.length = 0;
check('the same news is never sent twice', (await (await call('POST', { news: 7 })).json()).sent === 0 && !delivered.length);
check('old news (over 10 minutes) isn\'t sent', (await (await call('POST', { news: 8 })).json()).sent === 0 && !delivered.length);
store.news.push({ id: 9, binder_id: BINDER, from_user: FRIEND, message: 'hi', counts: {}, created_at: Date.now(), pushed_at: null });
check('nobody can send someone else\'s news', (await (await call('POST', { news: 9 })).json()).sent === 0 && !delivered.length);
store.news.push({ id: 10, binder_id: BINDER, from_user: SENDER, message: null, counts: { cards: 1, pages: 1 }, created_at: Date.now(), pushed_at: null });
await call('POST', { news: 10 });
const plain = JSON.parse(await decrypt(delivered[0].body, phonePublic, phonePrivate, phoneAuth));
check('without a message, it says what was added', plain.body === 'Diana added a card and a journal page 🤝', plain.body);

// ---------- Comments (M26) ----------
const THIRD = '55555555-5555-5555-5555-555555555555';
store.members.push({ user_id: THIRD, name: 'Jun 2', muted: false });
store.push.push({ user_id: THIRD, endpoint: 'https://web.push.apple.com/third-phone', p256dh: phonePublic, auth: phoneAuth });
store.comments = [
  { id: 20, binder_id: BINDER, target: 'item:card-1', user_id: THIRD, text: 'love it', created_at: Date.now() - 5000, pushed_at: null },
  { id: 21, binder_id: BINDER, target: 'item:card-1', user_id: SENDER, text: '好可爱！', created_at: Date.now() - 1000, pushed_at: null },
  { id: 22, binder_id: BINDER, target: 'page:p1', user_id: SENDER, text: 'nice page', created_at: Date.now() - 1000, pushed_at: null },
  { id: 23, binder_id: BINDER, target: 'item:card-1', user_id: SENDER, text: 'old', created_at: Date.now() - 3600000, pushed_at: null },
];
delivered.length = 0;
const told = await (await call('POST', { comment: 21 })).json();
check('a comment goes to whoever added the thing and to earlier commenters there (not you, not a muted friend)',
  told.sent === 2 && delivered.map((d) => d.url.split('/').pop()).sort().join() === 'friend-phone,third-phone', delivered.map((d) => d.url).join(' '));
const said = JSON.parse(await decrypt(delivered[0].body, phonePublic, phonePrivate, phoneAuth));
check('…saying who wrote what, in which binder', said.title === 'Our binder' && said.body === '💬 Diana: 好可爱！' && said.binder === BINDER, JSON.stringify(said));
delivered.length = 0;
check('the same comment is never sent twice', (await (await call('POST', { comment: 21 })).json()).sent === 0 && !delivered.length);
check('an old comment isn\'t sent', (await (await call('POST', { comment: 23 })).json()).sent === 0 && !delivered.length);
check('nobody can send someone else\'s comment', (await (await call('POST', { comment: 20 })).json()).sent === 0 && !delivered.length);
const onPage = await (await call('POST', { comment: 22 })).json();
check('a comment on a journal page goes to whoever made the page', onPage.sent === 1 && delivered.length === 1 && delivered[0].url.endsWith('friend-phone'), delivered.map((d) => d.url).join(' '));
store.comments.push({ id: 24, binder_id: BINDER, target: 'page:p2', user_id: SENDER, text: 'old page', created_at: Date.now() - 1000, pushed_at: null });
delivered.length = 0;
const oldPage = await (await call('POST', { comment: 24 })).json();
check('a page made before sharing (no addedBy) counts as the owner\'s', oldPage.sent === 1 && delivered[0]?.url.endsWith('friend-phone'), JSON.stringify(oldPage));
check('a nonsense comment request is refused', (await call('POST', { comment: 'x' })).status === 400);
check('the browser can ask (CORS)', (await call('OPTIONS')).headers.get('Access-Control-Allow-Origin') === '*');
const before = globalThis.Deno;
globalThis.Deno = { env: { get: () => '' } };
check('without the server key it says it isn\'t set up', (await call('GET')).status === 503);
globalThis.Deno = before;
check('it never talked to the real server', serverCalls.every((c) => c) && delivered.every((d) => !/supabase\.co/.test(d.url)));

console.log(results.join('\n'));
console.log(`\n${results.filter((r) => r.startsWith('PASS')).length} passed, ${results.filter((r) => r.startsWith('FAIL')).length} failed`);
process.exitCode = results.some((r) => r.startsWith('FAIL')) ? 1 : 0;
