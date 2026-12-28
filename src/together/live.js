// Hearing about friends' changes the moment they happen: a live connection to Supabase
// Realtime (a websocket) for the shared binder you have open. The server only tells a binder's
// members (supabase/together.sql, "Live changes"). It's a nudge: the app then syncs.
// If the connection doesn't work (some networks block it), the app checks every 30 seconds.
import { cloud } from '../cloud.js';
import * as api from './api.js';

let pollMs = 30000;
const HEARTBEAT_MS = 25000;
const TOKEN_MS = 10 * 60 * 1000; // send a fresh sign-in token this often

// For tests: check more often when the live connection isn't working
export function setPollInterval(ms) {
  pollMs = ms;
}

// Follow one shared binder. onChange(): something changed (sync now). onState(state):
// 'live' (connected) or 'polling' (checking every 30 s). owns(table, id): is this reaction or
// comment (a deleted one only says its id) in this binder? Returns { close() }.
export function followBinder(sharedId, { onChange, onState = () => {}, owns = () => false }) {
  const topic = `realtime:together-${sharedId}`;
  let ws = null;
  let ref = 0;
  let joinRef = null;
  let joined = false;
  let closed = false;
  let retries = 0;
  let timers = [];
  let poll = null;
  let retryTimer = null;
  let heartbeatRef = null;
  let answered = () => {};

  const send = (msgTopic, event, payload, msgRef = String(++ref)) => {
    if (ws?.readyState === 1) ws.send(JSON.stringify({ topic: msgTopic, event, payload, ref: msgRef, join_ref: joinRef }));
    return msgRef;
  };

  const startPolling = () => {
    if (poll || closed) return;
    onState('polling');
    poll = setInterval(() => { if (!document.hidden) onChange(); }, pollMs);
  };
  const stopPolling = () => {
    clearInterval(poll);
    poll = null;
  };

  async function open() {
    if (closed) return;
    let token;
    try {
      token = await api.accessToken();
    } catch {
      startPolling();
      retryLater();
      return;
    }
    if (closed) return; // (closed while signing in)
    const url = `${cloud().url.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(cloud().anonKey)}&vsn=1.0.0`;
    try {
      ws = new WebSocket(url);
    } catch {
      startPolling();
      retryLater();
      return;
    }
    ws.onopen = () => {
      if (closed) {
        ws.close();
        return;
      }
      joinRef = String(++ref);
      const filter = (table, column) => ({ event: '*', schema: 'public', table, filter: `${column}=eq.${sharedId}` });
      send(topic, 'phx_join', {
        config: {
          broadcast: { self: false },
          presence: { key: '' },
          postgres_changes: [
            filter('together_binders', 'id'), filter('together_items', 'binder_id'), filter('together_members', 'binder_id'),
            filter('together_news', 'binder_id'), // (M25: a friend told you something)
            filter('together_reactions', 'binder_id'), filter('together_comments', 'binder_id'), // (M26)
            // Deletes can't be filtered by the server: hear them all and keep this binder's
            // (they only carry ids). A friend leaving; the owner stopping sharing.
            { event: 'DELETE', schema: 'public', table: 'together_members' },
            { event: 'DELETE', schema: 'public', table: 'together_binders' },
            // (M26: a friend took back a reaction or deleted a comment: only its id comes)
            { event: 'DELETE', schema: 'public', table: 'together_reactions' },
            { event: 'DELETE', schema: 'public', table: 'together_comments' },
          ],
          private: false,
        },
        access_token: token,
      }, joinRef);
      let waiting = false;
      timers.push(setInterval(() => {
        // No answer to the last heartbeat: the connection died quietly (e.g. the phone slept)
        if (waiting) {
          ws.close();
          return;
        }
        waiting = true;
        heartbeatRef = send('phoenix', 'heartbeat', {});
      }, HEARTBEAT_MS));
      answered = () => { waiting = false; };
      timers.push(setInterval(async () => {
        try { send(topic, 'access_token', { access_token: await api.accessToken() }); } catch { /* next time */ }
      }, TOKEN_MS));
    };
    ws.onmessage = (event) => {
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (msg.topic === 'phoenix' && msg.ref === heartbeatRef) answered();
      if (msg.topic !== topic) return;
      if (msg.event === 'phx_reply' && msg.ref === joinRef) {
        if (msg.payload?.status === 'ok') {
          joined = true;
          retries = 0;
          stopPolling();
          onState('live');
          onChange(); // (anything that changed while we weren't listening)
        } else {
          ws.close();
        }
      } else if (msg.event === 'postgres_changes') {
        const data = msg.payload?.data ?? {};
        if ((data.type ?? data.eventType) === 'DELETE') {
          const old = data.old_record ?? data.old ?? {};
          if (old.binder_id === sharedId || old.id === sharedId || owns(data.table, Number(old.id))) onChange();
          return;
        }
        const record = data.record ?? data.new ?? {};
        if (record.updated_by && record.updated_by === api.myId()) return; // your own change
        if (/^together_(reactions|comments)$/.test(data.table ?? '') && record.user_id === api.myId()) return; // (your own reaction or comment)
        onChange();
      } else if (msg.event === 'phx_error' || msg.event === 'phx_close' || (msg.event === 'system' && msg.payload?.status === 'error')) {
        ws.close();
      }
    };
    ws.onclose = () => {
      timers.forEach(clearInterval);
      timers = [];
      joined = false;
      if (closed) return;
      startPolling();
      retryLater();
    };
    ws.onerror = () => {}; // onclose follows
  }

  function retryLater() {
    clearTimeout(retryTimer);
    retryTimer = setTimeout(open, Math.min(60000, 2000 * 2 ** retries++));
  }

  open();
  return {
    get live() { return joined; },
    close() {
      closed = true;
      stopPolling();
      clearTimeout(retryTimer);
      timers.forEach(clearInterval);
      if (ws && ws.readyState <= 1) ws.close();
    },
  };
}
