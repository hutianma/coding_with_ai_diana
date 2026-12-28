// Reactions and comments in a shared binder (M26): what's kept on this phone, and changing it.
// (On screen: Reactions.js.)
//
// Each shared binder keeps the server's reactions and comments (binder.shared.talk), fetched
// with every sync (sync.js) and after you change something here. A "target" is what they're
// on: 'item:<id>' (a card or other thing) or 'page:<id>' (a journal page or letter).
//   talkSeen: { c, r } the newest comment and reaction already looked at for news
//   talkBase: the newest comment when this phone first saw them (older ones aren't "new")
//   talkRead: { target: newest comment id you've read there }
import * as api from './api.js';
import { writeMany } from '../storage/db.js';

const listeners = new Set();
// fn(binder): its reactions or comments changed (draw them again)
export function onTalk(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const changed = (binder) => listeners.forEach((fn) => fn(binder));
const save = (binder) => writeMany([{ store: 'binders', value: binder, fromSync: true }]);

// Bumped whenever you change something: what was fetched before that is out of date
const epochs = new Map(); // shared id → number
export const talkEpoch = (binder) => epochs.get(binder.shared?.id) ?? 0;
const bump = (binder) => epochs.set(binder.shared?.id, talkEpoch(binder) + 1);

// (yours, shown before the server has it)
const PENDING = Number.MAX_SAFE_INTEGER;

// ---------- From the server ----------

const okId = (n) => Number.isSafeInteger(Number(n)) && Number(n) > 0;
function cleanRows(rows) {
  const reactions = (Array.isArray(rows?.reactions) ? rows.reactions : [])
    .filter((r) => okId(r?.id) && api.TARGET.test(r.target ?? '') && typeof r.user_id === 'string' && api.EMOJIS.includes(r.emoji))
    .map((r) => ({ id: Number(r.id), target: r.target, user: r.user_id, emoji: r.emoji }));
  const comments = (Array.isArray(rows?.comments) ? rows.comments : [])
    .filter((c) => okId(c?.id) && api.TARGET.test(c.target ?? '') && typeof c.user_id === 'string' && typeof c.text === 'string')
    .map((c) => ({ id: Number(c.id), target: c.target, user: c.user_id, text: api.cleanComment(c.text), at: Date.parse(c.created_at) || 0 }))
    .filter((c) => c.text);
  return { reactions, comments };
}

const maxId = (list) => list.reduce((n, x) => (x.id === PENDING ? n : Math.max(n, x.id)), 0);
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// What you added in this binder (your things and pages), as targets
function yours(binder, me) {
  const out = new Set();
  for (const [id, who] of Object.entries(binder.shared?.addedBy ?? {})) if (who === me) out.add(`item:${id}`);
  // (a page made before the binder was shared has no addedBy: it's the owner's)
  for (const page of binder.pages ?? []) if ((page?.addedBy ?? binder.shared?.ownerId) === me) out.add(`page:${page.id}`);
  return out;
}

// Take the server's reactions and comments (fetched when talkEpoch was `epoch`: if you've
// changed something since, they're out of date and left alone). Friends' new ones for you go
// into binder.shared.inbox (comments on your things or where you commented; reactions to your
// things) and are returned. Not saved here (the caller saves the binder).
export function applyTalk(binder, rows, epoch) {
  if (!rows || !binder.shared || epoch !== talkEpoch(binder)) return [];
  const talk = cleanRows(rows);
  const me = api.myId();
  const seen = binder.shared.talkSeen;
  const news = [];
  if (seen) {
    const mine = yours(binder, me);
    const joined = new Set([...mine, ...talk.comments.filter((c) => c.user === me).map((c) => c.target)]);
    for (const c of talk.comments) {
      if (c.id > seen.c && c.user !== me && joined.has(c.target)) news.push({ id: `c${c.id}`, kind: 'comment', from: c.user, target: c.target, text: c.text });
    }
    for (const r of talk.reactions) {
      if (r.id > seen.r && r.user !== me && mine.has(r.target)) news.push({ id: `r${r.id}`, kind: 'reaction', from: r.user, target: r.target, emoji: r.emoji });
    }
  }
  const before = binder.shared.talk;
  binder.shared = {
    ...binder.shared,
    talk,
    talkSeen: { c: Math.max(seen?.c ?? 0, maxId(talk.comments)), r: Math.max(seen?.r ?? 0, maxId(talk.reactions)) },
    talkBase: binder.shared.talkBase ?? maxId(talk.comments),
    ...(news.length ? { inbox: [...(binder.shared.inbox ?? []), ...news].slice(-20) } : {}),
  };
  if (!same(before, talk)) changed(binder);
  return news;
}

// Fetch them again now (e.g. after you changed something)
export async function refreshTalk(binder) {
  if (!binder.shared) return;
  const epoch = talkEpoch(binder);
  const rows = await api.fetchTalk(binder.shared.id);
  if (!binder.shared) return;
  applyTalk(binder, rows, epoch);
  await save(binder);
}

// ---------- Reading them ----------

const people = (binder) => new Map((binder.shared?.members ?? []).map((m) => [m.id, m]));
const person = (who, id) => who.get(id) ?? { name: 'A friend', color: '#8a8f99' };
const pick = ({ name, color }) => ({ name, color });

// A friend's comment there you haven't read yet?
function isFresh(binder, target, comments, me) {
  const read = binder.shared?.talkRead?.[target] ?? binder.shared?.talkBase;
  if (read == null) return false;
  return comments.some((c) => c.target === target && c.user !== me && c.id > read && c.id !== PENDING);
}

// Everything on one target: { reactions: [{ emoji, count, mine, names }] (every emoji, in
// order), comments: [{ id, text, at, name, color, mine, pending }], fresh }
export function talkAbout(binder, target) {
  const talk = binder.shared?.talk ?? { reactions: [], comments: [] };
  const me = api.myId();
  const who = people(binder);
  const reactions = api.EMOJIS.map((emoji) => {
    const rows = talk.reactions.filter((r) => r.target === target && r.emoji === emoji);
    return { emoji, count: rows.length, mine: rows.some((r) => r.user === me), names: rows.map((r) => (r.user === me ? 'you' : person(who, r.user).name)) };
  });
  const comments = talk.comments.filter((c) => c.target === target).map((c) => ({
    id: c.id, text: c.text, at: c.at, mine: c.user === me, pending: c.id === PENDING, ...pick(person(who, c.user)),
  }));
  return { reactions, comments, fresh: isFresh(binder, target, talk.comments, me) };
}

// A short summary for each target that has any: Map(target → { comments, reactions, top
// (the most used emoji), fresh })
export function talkSummary(binder) {
  const talk = binder.shared?.talk;
  const out = new Map();
  if (!talk) return out;
  const me = api.myId();
  const counts = new Map(); // target → { emoji: n }
  const entry = (target) => {
    if (!out.has(target)) {
      out.set(target, { comments: 0, reactions: 0, top: api.EMOJIS[0], fresh: false });
      counts.set(target, {});
    }
    return out.get(target);
  };
  for (const r of talk.reactions) {
    entry(r.target).reactions += 1;
    const c = counts.get(r.target);
    c[r.emoji] = (c[r.emoji] ?? 0) + 1;
  }
  for (const c of talk.comments) entry(c.target).comments += 1;
  for (const [target, e] of out) {
    const c = counts.get(target);
    e.top = api.EMOJIS.reduce((best, emoji) => ((c[emoji] ?? 0) > (c[best] ?? 0) ? emoji : best), api.EMOJIS[0]);
    e.fresh = isFresh(binder, target, talk.comments, me);
  }
  return out;
}

// You've read the comments there
export async function markRead(binder, target) {
  const talk = binder.shared?.talk;
  if (!talk) return;
  const newest = maxId(talk.comments.filter((c) => c.target === target));
  if (!newest || (binder.shared.talkRead?.[target] ?? 0) >= newest) return;
  // (only targets that still have comments are kept)
  const still = new Set(talk.comments.map((c) => c.target));
  const read = Object.fromEntries(Object.entries(binder.shared.talkRead ?? {}).filter(([t]) => still.has(t)));
  binder.shared = { ...binder.shared, talkRead: { ...read, [target]: newest } };
  changed(binder);
  await save(binder);
}

// ---------- Changing them (shown here at once, then sent) ----------

async function change(binder, edit, send) {
  if (!binder.shared) throw new api.TogetherError('This binder isn\'t shared any more.');
  const talk = binder.shared.talk ?? { reactions: [], comments: [] };
  bump(binder);
  binder.shared = { ...binder.shared, talk: edit({ reactions: [...talk.reactions], comments: [...talk.comments] }) };
  changed(binder);
  let result;
  try {
    result = await send();
  } catch (err) {
    bump(binder);
    if (binder.shared) binder.shared = { ...binder.shared, talk }; // (as it was)
    changed(binder);
    refreshTalk(binder).catch(() => {});
    throw err;
  }
  bump(binder); // (anything fetched while it was being sent is out of date)
  refreshTalk(binder).catch(() => {});
  return result;
}

const has = (binder, target, emoji, me) => (binder.shared?.talk?.reactions ?? []).some((r) => r.target === target && r.emoji === emoji && r.user === me);

const sending = new Set(); // (an emoji being sent: taps on it wait, so they can't cross)

// Your emoji on it, or off again if it was there. Resolves to true (now on) or false.
export async function toggleReaction(binder, target, emoji) {
  if (!api.TARGET.test(target) || !api.EMOJIS.includes(emoji) || !binder.shared) return false;
  const me = api.myId();
  const key = `${binder.shared.id} ${target} ${emoji}`;
  if (sending.has(key)) return has(binder, target, emoji, me);
  const on = !has(binder, target, emoji, me);
  sending.add(key);
  try {
    await change(binder,
      (talk) => ({ ...talk, reactions: on
        ? [...talk.reactions, { id: PENDING, target, user: me, emoji }]
        : talk.reactions.filter((r) => !(r.target === target && r.emoji === emoji && r.user === me)) }),
      () => (on ? api.addReaction(binder.shared.id, target, emoji) : api.removeReaction(binder.shared.id, target, emoji)));
  } finally {
    sending.delete(key);
  }
  return on;
}

// Resolves to the new comment's id. Friends it's for are notified (where they turned it on).
export async function addComment(binder, target, text) {
  const clean = api.cleanComment(text);
  if (!clean || !api.TARGET.test(target)) return null;
  const me = api.myId();
  const id = await change(binder,
    (talk) => ({ ...talk, comments: [...talk.comments, { id: PENDING, target, user: me, text: clean, at: Date.now() }] }),
    () => api.addComment(binder.shared.id, target, clean));
  if (id != null) api.pushComment(id);
  return id;
}

export async function deleteComment(binder, commentId) {
  await change(binder,
    (talk) => ({ ...talk, comments: talk.comments.filter((c) => c.id !== commentId) }),
    () => api.deleteComment(commentId));
}
