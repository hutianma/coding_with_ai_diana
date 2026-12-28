// A pretend Supabase server for the Together tests (never the real one): sign-ins, the
// together_* tables with the same rules as supabase/together.sql (only members see and change
// a binder), the RPCs, and the private "together" photo bucket. Like the real database, it
// gives JSON back with the keys in another order.
//
//   const server = createServer();
//   server.install(iframeWindow);   // that window's fetch (and WebSocket, for live changes) now
//                                   // talk to it (one sign-in per window)
//   server.realtimeDown = true; server.dropSockets();   // the live connection stops working
//   server.news, server.pushAddresses, server.pushCalls   // M25: news, phones' push addresses,
//                                                         // calls to the together-push function
//   server.reactions, server.comments   // M26 (server.talkOff = true: not set up on the server)
export const URL_BASE = 'https://pretend.supabase.co';

export function createServer() {
  const users = new Map(); // token → user id
  let n = 0;
  const db = { binders: new Map(), members: [], items: new Map(), invites: new Map() }; // items: binderId → Map(id → row)
  let newsId = 0;
  let talkId = 0;
  const photos = new Map(); // path → { bytes, type }
  const server = {
    db, photos, log: [], realCalls: [], offline: false, sockets: new Set(), realtimeDown: false,
    news: [], pushAddresses: [], pushCalls: [], newsGapMs: 0, pushKey: 'B' + 'A'.repeat(86), // (M25)
    reactions: [], comments: [], talkOff: false, // (M26)
    beforePatch: null, // (binder) => {}: runs once before the next design save (to make a race)
    onPhotoGet: null, // (path) => status or undefined: runs before each photo download
    dropSockets() {
      for (const socket of [...server.sockets]) socket.close();
    },
    install(win) {
      win.WebSocket = class FakeSocket {
        constructor(url) {
          this.url = url;
          this.readyState = 0;
          setTimeout(() => {
            if (server.realtimeDown || server.offline || !url.startsWith(URL_BASE.replace('https', 'wss'))) {
              this.readyState = 3;
              this.onclose?.({});
              return;
            }
            this.readyState = 1;
            server.sockets.add(this);
            this.onopen?.({});
          }, 10);
        }
        send(text) {
          const msg = JSON.parse(text);
          if (msg.topic === 'phoenix' && msg.event === 'heartbeat') {
            this.deliver({ topic: 'phoenix', event: 'phx_reply', ref: msg.ref, payload: { status: 'ok', response: {} } });
            return;
          }
          if (msg.event !== 'phx_join') return;
          this.uid = users.get(msg.payload.access_token);
          this.binderId = msg.topic.replace('realtime:together-', '');
          this.topic = msg.topic;
          this.joined = Boolean(this.uid && isMember(this.uid, this.binderId));
          this.deliver({ topic: msg.topic, event: 'phx_reply', ref: msg.ref, payload: { status: this.joined ? 'ok' : 'error', response: {} } });
        }
        deliver(msg) {
          setTimeout(() => this.onmessage?.({ data: JSON.stringify(msg) }), 5);
        }
        close() {
          if (this.readyState === 3) return;
          this.readyState = 3;
          server.sockets.delete(this);
          setTimeout(() => this.onclose?.({}), 5);
        }
      };
      const realFetch = win.fetch.bind(win);
      win.fetch = async (address, options = {}) => {
        const url = String(address);
        if (/supabase\.co/.test(url) && !url.startsWith(URL_BASE)) { // never the real server
          server.realCalls.push(url);
          throw new TypeError('Failed to fetch');
        }
        if (!url.startsWith(URL_BASE)) return realFetch(address, options);
        if (server.offline) throw new TypeError('Failed to fetch');
        await new Promise((r) => setTimeout(r, 5));
        const { status, body, type } = await handle(url.slice(URL_BASE.length), options);
        server.log.push(`${options.method ?? 'GET'} ${url.slice(URL_BASE.length).split('?')[0]} ${status}`);
        const text = body === undefined ? '' : type ? body : JSON.stringify(shuffle(body));
        return new win.Response(status === 204 ? null : text, { status, headers: { 'Content-Type': type ?? 'application/json' } });
      };
    },
    members: (binderId) => db.members.filter((m) => m.binder_id === binderId),
    itemsOf: (binderId) => [...(db.items.get(binderId)?.values() ?? [])],
  };

  const isMember = (uid, b) => db.members.some((m) => m.binder_id === b && m.user_id === uid);
  // Tell the members following this binder that something changed (as Realtime does)
  const notify = (binderId, table, record) => {
    for (const socket of server.sockets) {
      if (socket.joined && socket.binderId === binderId && isMember(socket.uid, binderId)) {
        socket.deliver({ topic: socket.topic, event: 'postgres_changes', payload: { ids: [1], data: { schema: 'public', table, type: 'UPDATE', record } } });
      }
    }
  };
  server.notify = notify;
  // Deletes reach every phone listening to that binder (Realtime can't filter or check them)
  const notifyDelete = (binderId, table, old) => {
    for (const socket of server.sockets) {
      if (socket.joined && socket.binderId === binderId) {
        socket.deliver({ topic: socket.topic, event: 'postgres_changes', payload: { ids: [2], data: { schema: 'public', table, type: 'DELETE', old_record: old } } });
      }
    }
  };
  const query = (url) => Object.fromEntries(new URL(URL_BASE + url).searchParams);
  const val = (v) => (v ?? '').replace(/^eq\./, '');
  const ok = (body, status = 200) => ({ status, body });
  const fail = (status, message, extra = {}) => ({ status, body: { message, ...extra } });

  async function handle(url, options) {
    const method = options.method ?? 'GET';
    const headers = options.headers ?? {};
    const path = url.split('?')[0];
    const q = query(url);
    const json = () => JSON.parse(options.body);

    if (path === '/auth/v1/signup' || path === '/auth/v1/token') {
      if (path === '/auth/v1/token') {
        const old = [...users.entries()].find(([t]) => `refresh-${t}` === json().refresh_token);
        if (!old) return fail(400, 'Invalid Refresh Token');
        const token = `tok-${++n}`;
        users.set(token, old[1]);
        return ok({ access_token: token, refresh_token: `refresh-${token}`, expires_in: 3600, user: { id: old[1] } });
      }
      const token = `tok-${++n}`;
      const id = crypto.randomUUID();
      users.set(token, id);
      return ok({ access_token: token, refresh_token: `refresh-${token}`, expires_in: 3600, user: { id } });
    }
    if (path === '/functions/v1/together-push' && method === 'GET') return ok(server.pushKey ? { publicKey: server.pushKey } : { error: 'not set up' }, server.pushKey ? 200 : 503);
    const uid = users.get(String(headers.Authorization ?? '').replace('Bearer ', ''));
    if (!uid) return fail(401, 'JWT expired');

    // ---------- RPCs ----------
    if (path === '/rest/v1/rpc/together_share') {
      const { p_id, p_name, p_color } = json();
      db.binders.set(p_id, { id: p_id, owner: uid, data: {}, version: 0 });
      db.members.push({ binder_id: p_id, user_id: uid, name: p_name, color: p_color, joined_at: Date.now() });
      db.items.set(p_id, new Map());
      return ok(p_id);
    }
    if (path === '/rest/v1/rpc/together_invite_info') {
      const invite = db.invites.get(json().p_code);
      if (!invite || invite.expires < Date.now() || !db.binders.has(invite.binder_id)) return ok([]);
      const b = db.binders.get(invite.binder_id);
      const from = db.members.find((m) => m.binder_id === b.id && m.user_id === invite.created_by);
      const count = server.members(b.id).length;
      return ok([{ binder_name: b.data.name ?? 'A binder', from_name: from?.name ?? 'A friend', members: count, full_up: count >= 6 }]);
    }
    if (path === '/rest/v1/rpc/together_join') {
      const { p_code, p_name, p_color } = json();
      const invite = db.invites.get(p_code);
      if (!invite || invite.expires < Date.now() || !db.binders.has(invite.binder_id)) return fail(400, 'This invite has expired.');
      if (isMember(uid, invite.binder_id)) return ok(invite.binder_id);
      if (server.members(invite.binder_id).length >= 6) return fail(400, 'This binder is full (6 people).');
      db.members.push({ binder_id: invite.binder_id, user_id: uid, name: p_name, color: p_color, joined_at: Date.now() });
      notify(invite.binder_id, 'together_members', { binder_id: invite.binder_id, user_id: uid });
      return ok(invite.binder_id);
    }

    // ---------- Tables ----------
    if (path === '/rest/v1/together_binders') {
      const id = val(q.id);
      const b = db.binders.get(id);
      const visible = b && isMember(uid, id);
      if (method === 'GET') return ok(visible ? [{ data: clone(b.data), version: b.version, owner: b.owner }] : []);
      if (method === 'PATCH') {
        if (!visible) return ok([]);
        if (server.beforePatch) { const run = server.beforePatch; server.beforePatch = null; run(b); }
        if (String(b.version) !== val(q.version)) return ok([]);
        const body = json();
        b.data = clone(body.data);
        b.version = body.version;
        notify(id, 'together_binders', { id, version: b.version, updated_by: uid });
        return ok([{ version: b.version }]);
      }
      if (method === 'DELETE') {
        if (b && b.owner === uid) {
          db.binders.delete(id);
          db.items.delete(id);
          db.members = db.members.filter((m) => m.binder_id !== id);
          for (const [code, inv] of db.invites) if (inv.binder_id === id) db.invites.delete(code);
          notifyDelete(id, 'together_binders', { id });
        }
        return { status: 204 };
      }
    }
    if (path === '/rest/v1/together_items') {
      if (method === 'POST') {
        const rows = json();
        for (const row of rows) {
          if (!isMember(uid, row.binder_id)) return fail(403, 'new row violates row-level security policy');
          if (!/^[A-Za-z0-9_-]{1,80}$/.test(row.id) || !['card', 'merch'].includes(row.kind)) return fail(400, 'check constraint');
        }
        for (const row of rows) {
          const map = db.items.get(row.binder_id);
          const old = map.get(row.id);
          map.set(row.id, { id: row.id, kind: row.kind, data: clone(row.data), hash: row.hash, added_by: old?.added_by ?? uid });
          notify(row.binder_id, 'together_items', { binder_id: row.binder_id, id: row.id, updated_by: uid });
        }
        return { status: 201 };
      }
      const b = val(q.binder_id);
      if (!isMember(uid, b)) return method === 'GET' ? ok([]) : { status: 204 };
      if (method === 'GET') return ok(server.itemsOf(b).map(clone));
      if (method === 'DELETE') {
        const ids = decodeURIComponent(q.id).replace(/^in\.\(|\)$/g, '').split(',').map((x) => x.replace(/^"|"$/g, ''));
        for (const id of ids) db.items.get(b)?.delete(id);
        // (its reactions and comments go too)
        server.reactions = server.reactions.filter((r) => !(r.binder_id === b && ids.includes(r.target.slice(5)) && r.target.startsWith('item:')));
        server.comments = server.comments.filter((c) => !(c.binder_id === b && ids.includes(c.target.slice(5)) && c.target.startsWith('item:')));
        notify(b, 'together_items', {});
        return { status: 204 };
      }
    }
    // ---------- News and notifications (M25, supabase/together-notify.sql) ----------
    if (path === '/rest/v1/together_news') {
      if (method === 'POST') {
        const row = json();
        if (!isMember(uid, row.binder_id)) return fail(403, 'new row violates row-level security policy');
        if (row.message != null && ([...row.message].length < 1 || [...row.message].length > 100)) return fail(400, 'check constraint');
        if (server.news.some((n) => n.binder_id === row.binder_id && n.from_user === uid && Date.now() - n.at < server.newsGapMs)) return fail(400, 'Wait a moment before telling your friends again.');
        const news = { id: ++newsId, binder_id: row.binder_id, from_user: uid, message: row.message ?? null, counts: clone(row.counts ?? {}), at: Date.now() };
        server.news.push(news);
        notify(row.binder_id, 'together_news', { id: news.id, binder_id: row.binder_id });
        return ok([{ id: news.id }], 201);
      }
      const b = val(q.binder_id);
      if (!isMember(uid, b)) return ok([]);
      let rows = server.news.filter((n) => n.binder_id === b);
      if (q.id) rows = rows.filter((n) => n.id > Number(q.id.replace('gt.', '')));
      rows.sort((x, y) => (q.order === 'id.desc' ? y.id - x.id : x.id - y.id));
      if (q.limit) rows = rows.slice(0, Number(q.limit));
      return ok(rows.map(({ id, from_user, message, counts }) => ({ id, from_user, message, counts })));
    }
    // ---------- Reactions and comments (M26, supabase/together-talk.sql) ----------
    if (path === '/rest/v1/together_reactions' || path === '/rest/v1/together_comments') {
      if (server.talkOff) return fail(404, `Could not find the table 'public.${path.slice(9)}' in the schema cache`, { code: 'PGRST205' });
      const isComment = path.endsWith('comments');
      const list = isComment ? server.comments : server.reactions;
      const TARGET = /^(item|page):[A-Za-z0-9_-]{1,80}$/;
      if (method === 'POST') {
        const row = json();
        if (!isMember(uid, row.binder_id)) return fail(403, 'new row violates row-level security policy');
        if (!TARGET.test(row.target ?? '')) return fail(400, 'check constraint');
        if (isComment) {
          if (typeof row.text !== 'string' || [...row.text].length < 1 || [...row.text].length > 200) return fail(400, 'check constraint');
          const c = { id: ++talkId, binder_id: row.binder_id, target: row.target, user_id: uid, text: row.text, created_at: new Date().toISOString() };
          list.push(c);
          notify(row.binder_id, 'together_comments', { id: c.id, binder_id: row.binder_id, user_id: uid });
          return ok([{ id: c.id }], 201);
        }
        if (!['❤️', '😍', '😂', '🥺', '👏', '🔥'].includes(row.emoji)) return fail(400, 'check constraint');
        if (!list.some((r) => r.binder_id === row.binder_id && r.target === row.target && r.user_id === uid && r.emoji === row.emoji)) {
          const r = { id: ++talkId, binder_id: row.binder_id, target: row.target, user_id: uid, emoji: row.emoji };
          list.push(r);
          notify(row.binder_id, 'together_reactions', { id: r.id, binder_id: row.binder_id, user_id: uid });
        }
        return { status: 201 };
      }
      if (method === 'DELETE') {
        const keep = (x) => !(x.user_id === uid && (q.id ? x.id === Number(q.id.replace('eq.', ''))
          : x.binder_id === val(q.binder_id) && x.target === decodeURIComponent(val(q.target)) && x.emoji === decodeURIComponent(val(q.emoji))));
        const gone = list.filter((x) => !keep(x));
        if (isComment) server.comments = server.comments.filter(keep);
        else server.reactions = server.reactions.filter(keep);
        // (like Realtime: a delete only says its id)
        for (const x of gone) notifyDelete(x.binder_id, path.slice(9), { id: x.id });
        return { status: 204 };
      }
      const b = val(q.binder_id);
      if (!isMember(uid, b)) return ok([]);
      const rows = list.filter((x) => x.binder_id === b).sort((x, y) => (q.order === 'id.desc' ? y.id - x.id : x.id - y.id));
      return ok(rows.map((x) => (isComment
        ? { id: x.id, target: x.target, user_id: x.user_id, text: x.text, created_at: x.created_at }
        : { id: x.id, target: x.target, user_id: x.user_id, emoji: x.emoji })));
    }
    if (path === '/rest/v1/together_push') {
      if (method === 'POST') {
        const row = json();
        const old = server.pushAddresses.find((r) => r.endpoint === row.endpoint);
        if (old && old.user_id !== uid) return fail(403, 'new row violates row-level security policy');
        if (old) Object.assign(old, row);
        else server.pushAddresses.push({ ...row, user_id: uid });
        return { status: 201 };
      }
      if (method === 'DELETE') {
        server.pushAddresses = server.pushAddresses.filter((r) => !(r.endpoint === val(q.endpoint) && r.user_id === uid));
        return { status: 204 };
      }
    }
    if (path === '/functions/v1/together-push') {
      server.pushCalls.push({ uid, body: options.body ? json() : null });
      return ok({ sent: 1 });
    }
    if (path === '/rest/v1/together_members' && q.select === 'muted') {
      const me = db.members.find((m) => m.binder_id === val(q.binder_id) && m.user_id === uid && val(q.user_id) === uid);
      return ok(me ? [{ muted: me.muted === true }] : []);
    }
    if (path === '/rest/v1/together_members' && method === 'PATCH' && 'muted' in json()) {
      const me = db.members.find((m) => m.binder_id === val(q.binder_id) && m.user_id === uid && val(q.user_id) === uid);
      if (me) me.muted = json().muted === true;
      return { status: 204 };
    }

    if (path === '/rest/v1/together_members') {
      const b = val(q.binder_id);
      if (method === 'GET') return ok(isMember(uid, b) ? server.members(b).map(({ user_id, name, color }) => ({ user_id, name, color })) : []);
      if (method === 'DELETE') {
        if (val(q.user_id) === uid) db.members = db.members.filter((m) => !(m.binder_id === b && m.user_id === uid));
        notifyDelete(b, 'together_members', { binder_id: b, user_id: uid });
        return { status: 204 };
      }
      if (method === 'PATCH') {
        const me = db.members.find((m) => m.binder_id === b && m.user_id === uid && val(q.user_id) === uid);
        if (me) Object.assign(me, { name: json().name, color: json().color });
        notify(b, 'together_members', { binder_id: b, user_id: uid });
        return ok(me ? [{ name: me.name }] : []);
      }
    }
    if (path === '/rest/v1/together_invites' && method === 'POST') {
      const { code, binder_id } = json();
      if (!isMember(uid, binder_id)) return fail(403, 'row-level security');
      db.invites.set(code, { binder_id, created_by: uid, expires: Date.now() + 7 * 86400000 });
      return { status: 201 };
    }

    // ---------- Photos ----------
    const canUse = (p) => /^[0-9a-f-]{36}\/[0-9a-f]{64}$/.test(p) && isMember(uid, p.split('/')[0]);
    if (path.startsWith('/storage/v1/object/together/') && method === 'POST') {
      const p = path.slice('/storage/v1/object/together/'.length);
      if (!canUse(p)) return fail(403, 'new row violates row-level security policy');
      if (photos.has(p)) return { status: 400, body: { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' } };
      const body = options.body;
      const bytes = typeof body.arrayBuffer === 'function' ? new Uint8Array(await body.arrayBuffer()) : new Uint8Array(body); // (a Blob, or bytes)
      photos.set(p, { bytes, type: headers['Content-Type'] });
      return ok({ Key: `together/${p}` });
    }
    if (path.startsWith('/storage/v1/object/authenticated/together/')) {
      const p = path.slice('/storage/v1/object/authenticated/together/'.length);
      const forced = server.onPhotoGet?.(p);
      if (forced) return fail(forced, 'pretend trouble');
      if (!canUse(p) || !photos.has(p)) return fail(400, 'Object not found', { statusCode: '404' });
      return { status: 200, body: photos.get(p).bytes, type: photos.get(p).type };
    }
    if (path === '/storage/v1/object/list/together') {
      const { prefix } = json();
      if (!isMember(uid, prefix)) return ok([]);
      return ok([...photos.keys()].filter((p) => p.startsWith(`${prefix}/`)).map((p) => ({ name: p.split('/')[1] })));
    }
    if (path === '/storage/v1/object/together' && method === 'DELETE') {
      for (const p of json().prefixes) if (canUse(p)) photos.delete(p);
      return ok([]);
    }
    return fail(404, `pretend server: no ${method} ${path}`);
  }
  return server;
}

const clone = (v) => JSON.parse(JSON.stringify(v));

// The keys in reverse order (as jsonb reorders them), all the way down
function shuffle(value) {
  if (Array.isArray(value)) return value.map(shuffle);
  if (value && typeof value === 'object' && !(value instanceof Uint8Array)) {
    return Object.fromEntries(Object.keys(value).reverse().map((k) => [k, shuffle(value[k])]));
  }
  return value;
}
