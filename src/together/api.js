// Talking to our Supabase project for Together (supabase/together.sql): signing in, the
// shared binders' tables, and their private photos.
//
// Each phone signs in on its own, without email or password (an "anonymous" sign-in): the
// sign-in is kept on this phone. Your name and color are what your friends see.
import { cloud, cloudReady } from '../cloud.js';
import { remember, recall } from '../storage/db.js';
import { anyColor } from '../decor/colorWheel.js';

const BUCKET = 'together';
const TIMEOUT_MS = 30000;

export class TogetherError extends Error {
  constructor(message, { status = 0, offline = false, body = '' } = {}) {
    super(message);
    this.name = 'TogetherError';
    this.status = status;
    this.offline = offline;
    this.body = body; // what the server said
  }
}

const OFFLINE = 'Couldn\'t reach the server. Check your internet connection and try again.';

// ---------- You ----------

export const MEMBER_COLORS = [
  { value: '#f08aa8', name: 'Pink' },
  { value: '#a68ae0', name: 'Lilac' },
  { value: '#6fb6e0', name: 'Sky' },
  { value: '#5fbf8f', name: 'Mint' },
  { value: '#e8b33c', name: 'Butter' },
  { value: '#e05a6d', name: 'Cherry' },
  { value: '#7d4e6d', name: 'Plum' },
  { value: '#8a8f99', name: 'Gray' },
];
export const NAME_MAX = 40;

let myName = null; // (kept here too, for ?memory, where remember/recall do nothing)
let myColor = null;

// Your name and color ({ name: '' } until you've chosen one)
export function me() {
  const name = myName ?? recall('togetherName') ?? '';
  const saved = myColor ?? recall('togetherColor');
  const color = anyColor(saved, MEMBER_COLORS[0].value);
  return { name, color, id: session?.user?.id ?? null };
}

export function setMe({ name, color }) {
  myName = cleanName(name);
  myColor = anyColor(color, MEMBER_COLORS[0].value); // any #rrggbb (lowercase, as the server wants)
  remember('togetherName', myName);
  remember('togetherColor', myColor);
}

// eslint-disable-next-line no-control-regex
export const cleanName = (text) => String(text ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, NAME_MAX);

// ---------- Signing in ----------

let session = null; // { access_token, refresh_token, expires_at (seconds), user: { id } }
let signingIn = null;

function loadSession() {
  if (session) return session;
  try {
    session = JSON.parse(recall('togetherSession') ?? 'null');
  } catch {
    session = null;
  }
  return session;
}

function keepSession(next) {
  session = {
    access_token: next.access_token,
    refresh_token: next.refresh_token,
    expires_at: next.expires_at ?? Math.floor(Date.now() / 1000) + (next.expires_in ?? 3600),
    user: { id: next.user?.id },
  };
  remember('togetherSession', JSON.stringify(session));
}

// For tests: forget the sign-in
export function signOut() {
  session = null;
  myName = null;
  myColor = null;
}

export const myId = () => loadSession()?.user?.id ?? null;

// A fresh sign-in token (for the live connection)
export async function accessToken() {
  await signIn();
  return session.access_token;
}

// Make sure this phone is signed in (signing in the first time). Resolves to your user id.
export function signIn() {
  signingIn ??= doSignIn().finally(() => { signingIn = null; });
  return signingIn;
}

async function doSignIn() {
  if (!cloudReady()) throw new TogetherError('Together isn\'t set up in this version of the app.');
  let current = loadSession();
  if (!(current?.expires_at > Date.now() / 1000 + 60)) {
    // Another tab (or the home-screen app) may have renewed it already: use that one
    const saved = recall('togetherSession');
    if (saved) {
      try { current = session = JSON.parse(saved); } catch { /* keep ours */ }
    }
  }
  if (current?.access_token && current.expires_at > Date.now() / 1000 + 60) return current.user.id;
  if (current?.refresh_token) {
    const response = await authCall('token?grant_type=refresh_token', { refresh_token: current.refresh_token });
    if (response.ok) {
      keepSession(await response.json());
      return session.user.id;
    }
    if (response.status >= 500) throw new TogetherError('The server isn\'t answering right now. Try again in a moment.', { status: response.status });
    // The sign-in can't be renewed (e.g. it was removed): start a new one below
  }
  const response = await authCall('signup', { data: {} });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    if (/anonymous/i.test(text)) throw new TogetherError('Together isn\'t switched on on the server yet.', { status: response.status });
    if (response.status === 429) throw new TogetherError('Too many sign-ins from this network. Try again in an hour.', { status: 429 });
    throw new TogetherError(`Couldn't sign in (${response.status}). Try again in a moment.`, { status: response.status });
  }
  keepSession(await response.json());
  return session.user.id;
}

async function authCall(path, body) {
  try {
    return await timed(fetch(`${cloud().url}/auth/v1/${path}`, {
      method: 'POST',
      headers: { apikey: cloud().anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }));
  } catch {
    throw new TogetherError(OFFLINE, { offline: true });
  }
}

function timed(promise) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timed out')), TIMEOUT_MS)),
  ]);
}

// ---------- Requests ----------

// A request to the server, signed in. path: after the project address, e.g. '/rest/v1/…'.
// Resolves to the Response (ok), or throws a TogetherError.
async function call(path, { method = 'GET', body, headers = {}, raw = false } = {}, retried = false) {
  await signIn();
  let response;
  try {
    response = await timed(fetch(`${cloud().url}${path}`, {
      method,
      cache: 'no-store',
      headers: {
        apikey: cloud().anonKey,
        Authorization: `Bearer ${session.access_token}`,
        ...(body !== undefined && !raw ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    }));
  } catch {
    throw new TogetherError(OFFLINE, { offline: true });
  }
  if (response.status === 401 && !retried) {
    session.expires_at = 0; // renew the sign-in and try once more
    return call(path, { method, body, headers, raw }, true);
  }
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new TogetherError(serverMessage(text) ?? `Something went wrong on the server (${response.status}). Try again in a moment.`, { status: response.status, body: text });
  }
  return response;
}

// The messages our database functions raise are written for people: pass them on
function serverMessage(text) {
  try {
    const message = JSON.parse(text)?.message;
    return /^(This invite has expired|This binder is full|You can share at most)/.test(message ?? '') ? message : null;
  } catch {
    return null;
  }
}

const table = (name, query = '') => `/rest/v1/${name}${query ? `?${query}` : ''}`;
const eq = (value) => `eq.${encodeURIComponent(value)}`;

export async function rpc(name, args) {
  const response = await call(`/rest/v1/rpc/${name}`, { method: 'POST', body: args });
  return response.json();
}

// ---------- Shared binders ----------

// Share a binder: it's made on the server with you as its owner. Resolves to its id.
export async function shareBinder(id) {
  const { name, color } = me();
  return rpc('together_share', { p_id: id, p_name: name, p_color: color });
}

// The binder's design, things and members: { data, version, items: [{ id, kind, data, hash }],
// members: [{ user_id, name, color }] }, or null if it isn't shared with you (any more)
export async function fetchBinder(id) {
  const [rows, items, members] = await Promise.all([
    call(table('together_binders', `id=${eq(id)}&select=data,version,owner`)).then((r) => r.json()),
    call(table('together_items', `binder_id=${eq(id)}&select=id,kind,data,hash,added_by`)).then((r) => r.json()),
    call(table('together_members', `binder_id=${eq(id)}&select=user_id,name,color&order=joined_at`)).then((r) => r.json()),
  ]);
  if (!rows.length) return null;
  return { ...rows[0], items, members };
}

// Save the binder's design, if nobody else changed it since `version`. Resolves to the new
// version, or null if someone else did (then fetch it again and merge).
export async function saveDesign(id, data, version) {
  const response = await call(table('together_binders', `id=${eq(id)}&version=${eq(version)}&select=version`), {
    method: 'PATCH',
    body: { data, version: version + 1 },
    headers: { Prefer: 'return=representation' },
  });
  const rows = await response.json();
  return rows.length ? rows[0].version : null;
}

export async function saveItems(id, items) {
  if (!items.length) return;
  await call(table('together_items', 'on_conflict=binder_id,id'), {
    method: 'POST',
    body: items.map((item) => ({ binder_id: id, id: item.id, kind: item.kind, data: item.data, hash: item.hash })),
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
  });
}

export async function removeItems(id, ids) {
  for (let i = 0; i < ids.length; i += 50) {
    const list = ids.slice(i, i + 50).map((x) => `"${x}"`).join(',');
    await call(table('together_items', `binder_id=${eq(id)}&id=in.(${encodeURIComponent(list)})`), { method: 'DELETE' });
  }
}

export async function makeInvite(id, code) {
  await call(table('together_invites'), { method: 'POST', body: { code, binder_id: id }, headers: { Prefer: 'return=minimal' } });
}

// What an invite is for: { binder_name, from_name, members, full_up }, or null if it expired
export async function inviteInfo(code) {
  const rows = await rpc('together_invite_info', { p_code: code });
  return rows[0] ?? null;
}

// Join with an invite. Resolves to the binder's id.
export async function join(code) {
  const { name, color } = me();
  return rpc('together_join', { p_code: code, p_name: name, p_color: color });
}

// Your name and color in one shared binder (as your friends see them)
export async function updateMe(id) {
  const { name, color } = me();
  const response = await call(table('together_members', `binder_id=${eq(id)}&user_id=${eq(myId())}&select=name`), { method: 'PATCH', body: { name, color }, headers: { Prefer: 'return=representation' } });
  if (!(await response.json()).length) throw new TogetherError('This phone isn\'t in this binder any more (it may have had to sign in again).');
}

export async function leave(id) {
  await call(table('together_members', `binder_id=${eq(id)}&user_id=${eq(myId())}`), { method: 'DELETE' });
}

// Stop sharing (the owner): its photos, then the binder (with its things and members)
export async function stopSharing(id) {
  const names = await listPhotos(id);
  for (let i = 0; i < names.length; i += 100) {
    await call(`/storage/v1/object/${BUCKET}`, { method: 'DELETE', body: { prefixes: names.slice(i, i + 100) } });
  }
  await call(table('together_binders', `id=${eq(id)}`), { method: 'DELETE' });
}

// ---------- Photos ----------

// Upload a photo to the binder's folder (path: '<binder id>/<sha-256>'). A photo that's
// already there counts as uploaded.
export async function uploadPhoto(path, blob) {
  // A photo Safari can't read any more says so, instead of looking like no internet
  try {
    await blob.slice(0, 1).arrayBuffer();
  } catch (err) {
    throw photoUnreadable(err);
  }
  try {
    await call(`/storage/v1/object/${BUCKET}/${path}`, {
      method: 'POST',
      body: blob,
      raw: true,
      headers: { 'Content-Type': blob.type || 'application/octet-stream', 'x-upsert': 'false' },
    });
  } catch (err) {
    if (err.status === 409 || (err.status === 400 && /exists|duplicate/i.test(err.body))) return;
    // Sending failed partway: maybe the photo, not the internet
    if (err.offline && !(await blob.arrayBuffer().then(() => true, () => false))) throw photoUnreadable(err);
    throw err;
  }
}

// A photo on this phone that couldn't be read (marked, so a sync can read it again from storage)
export function photoUnreadable(err) {
  const marked = new Error(err?.message || 'A photo couldn\'t be read.');
  marked.photoUnreadable = true;
  return marked;
}

export async function downloadPhoto(path) {
  const response = await call(`/storage/v1/object/authenticated/${BUCKET}/${path}`);
  return new Uint8Array(await response.arrayBuffer());
}

async function listPhotos(id) {
  const names = [];
  for (let offset = 0; ; offset += 1000) {
    const response = await call(`/storage/v1/object/list/${BUCKET}`, { method: 'POST', body: { prefix: id, limit: 1000, offset } });
    const list = await response.json();
    names.push(...list.filter((f) => f.name).map((f) => `${id}/${f.name}`));
    if (list.length < 1000) return names;
  }
}

// ---------- News and notifications (M25, supabase/together-notify.sql) ----------

export const MESSAGE_MAX = 100;
// eslint-disable-next-line no-control-regex
export const cleanMessage = (text) => [...String(text ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim()].slice(0, MESSAGE_MAX).join('');

// Tell your friends what you added: counts { cards, things, pages }, message (or ''). Resolves
// to the news' id.
export async function tellFriends(id, { counts, message = '' }) {
  const text = cleanMessage(message);
  try {
    const response = await call(table('together_news', 'select=id'), {
      method: 'POST',
      body: { binder_id: id, message: text || null, counts },
      headers: { Prefer: 'return=representation' },
    });
    return (await response.json())[0]?.id ?? null;
  } catch (err) {
    const said = (() => { try { return JSON.parse(err.body ?? '')?.message ?? ''; } catch { return ''; } })();
    if (/^(Wait a moment|You've told your friends a lot)/.test(said)) throw new TogetherError(said, { status: err.status });
    if (err.status === 404 || /together_news/.test(err.body ?? '')) throw new TogetherError('Telling friends isn\'t switched on on the server yet.', { status: err.status });
    throw err;
  }
}

// News in a binder from others: after `afterId` (oldest first, at most 20), or with no
// afterId only the newest one (to know where to start). [{ id, from_user, message, counts }]
// Resolves to null if news isn't set up on the server yet (or couldn't be read just now).
export async function fetchNews(id, afterId = null) {
  const query = afterId == null
    ? `binder_id=${eq(id)}&select=id,from_user,message,counts&order=id.desc&limit=1`
    : `binder_id=${eq(id)}&id=gt.${Number(afterId)}&select=id,from_user,message,counts&order=id&limit=20`;
  try {
    return await (await call(table('together_news', query))).json();
  } catch (err) {
    if (err.offline) throw err;
    return null; // (not set up yet, or a hiccup: news can wait)
  }
}

// Ask the server to notify friends' phones about a news (best effort: false if it couldn't)
export async function pushNews(newsId) {
  try {
    await call('/functions/v1/together-push', { method: 'POST', body: { news: newsId } });
    return true;
  } catch {
    return false;
  }
}

// The key phones need to ask for notifications, or null if they aren't set up on the server
export async function pushKey() {
  try {
    const response = await timed(fetch(`${cloud().url}/functions/v1/together-push`, { headers: { apikey: cloud().anonKey }, cache: 'no-store' }));
    if (!response.ok) return null;
    const key = (await response.json())?.publicKey;
    return typeof key === 'string' && /^[A-Za-z0-9_-]{80,100}$/.test(key) ? key : null;
  } catch {
    return null;
  }
}

// This phone's push address (a PushSubscription's JSON), kept on the server for friends' news
export async function savePushAddress({ endpoint, keys }) {
  await call(table('together_push', 'on_conflict=endpoint'), {
    method: 'POST',
    body: { endpoint, p256dh: keys.p256dh, auth: keys.auth },
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
  });
}

export async function removePushAddress(endpoint) {
  await call(table('together_push', `endpoint=${eq(endpoint)}`), { method: 'DELETE' });
}

// Notifications about this binder on or off (for you, on every phone)
export async function setMuted(id, muted) {
  await call(table('together_members', `binder_id=${eq(id)}&user_id=${eq(myId())}`), { method: 'PATCH', body: { muted } });
}

export async function isMuted(id) {
  try {
    const rows = await (await call(table('together_members', `binder_id=${eq(id)}&user_id=${eq(myId())}&select=muted`))).json();
    return rows[0]?.muted === true;
  } catch (err) {
    if (err.offline) throw err;
    return false;
  }
}

// ---------- Reactions and comments (M26, supabase/together-talk.sql) ----------

export const EMOJIS = ['❤️', '😍', '😂', '🥺', '👏', '🔥'];
export const COMMENT_MAX = 200;
// eslint-disable-next-line no-control-regex
export const cleanComment = (text) => [...String(text ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/\n{3,}/g, '\n\n').trim()].slice(0, COMMENT_MAX).join('');
export const TARGET = /^(item|page):[A-Za-z0-9_-]{1,80}$/;

// All reactions and comments in a binder: { reactions: [{ id, target, user_id, emoji }],
// comments: [{ id, target, user_id, text, created_at }] }, or null if they aren't set up on
// the server yet (or couldn't be read just now)
export async function fetchTalk(id) {
  try {
    const [reactions, comments] = await Promise.all([
      // (the newest ones, if there are ever more than that)
      call(table('together_reactions', `binder_id=${eq(id)}&select=id,target,user_id,emoji&order=id.desc&limit=3000`)).then((r) => r.json()),
      call(table('together_comments', `binder_id=${eq(id)}&select=id,target,user_id,text,created_at&order=id.desc&limit=1000`)).then((r) => r.json()),
    ]);
    return { reactions: reactions.reverse(), comments: comments.reverse() };
  } catch (err) {
    if (err.offline) throw err;
    return null;
  }
}

// What the server said about talking (its limits), or a friendly line if it isn't set up
function talkError(err) {
  const said = (() => { try { return JSON.parse(err.body ?? '')?.message ?? ''; } catch { return ''; } })();
  if (/^(Wait a moment|You've (commented|reacted) a lot)/.test(said)) return new TogetherError(said, { status: err.status });
  if (err.status === 404 || /together_(reactions|comments)/.test(err.body ?? '')) return new TogetherError('Reactions and comments aren\'t switched on on the server yet.', { status: err.status });
  return err;
}

export async function addReaction(id, target, emoji) {
  try {
    await call(table('together_reactions', 'on_conflict=binder_id,target,user_id,emoji'), {
      method: 'POST',
      body: { binder_id: id, target, emoji },
      headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
    });
  } catch (err) {
    throw talkError(err);
  }
}

export async function removeReaction(id, target, emoji) {
  try {
    await call(table('together_reactions', `binder_id=${eq(id)}&target=${eq(target)}&user_id=${eq(myId())}&emoji=${eq(emoji)}`), { method: 'DELETE' });
  } catch (err) {
    throw talkError(err);
  }
}

// Resolves to the comment's id
export async function addComment(id, target, text) {
  try {
    const response = await call(table('together_comments', 'select=id'), {
      method: 'POST',
      body: { binder_id: id, target, text: cleanComment(text) },
      headers: { Prefer: 'return=representation' },
    });
    return (await response.json())[0]?.id ?? null;
  } catch (err) {
    throw talkError(err);
  }
}

export async function deleteComment(commentId) {
  try {
    await call(table('together_comments', `id=eq.${Number(commentId)}&user_id=${eq(myId())}`), { method: 'DELETE' });
  } catch (err) {
    throw talkError(err);
  }
}

// Ask the server to notify the people a comment is for (best effort)
export async function pushComment(commentId) {
  try {
    await call('/functions/v1/together-push', { method: 'POST', body: { comment: commentId } });
    return true;
  } catch {
    return false;
  }
}
