// What's new in a shared binder (M25), in a bar under the toolbar:
//   • from friends: "✨ Mina added 2 cards", "📣 Mina: look at our new card!" (each in their color),
//     and (M26) "💬 Mina: “so cute!”", "❤️ Mina reacted ❤️😂 to 2 things you added"
//   • for you, after you added something: "📣 Tell Mina and Jun you added 2 cards?", with an
//     optional message (it becomes their notification), Send or Not now.
import * as api from './api.js';

const KINDS = [['cards', 'card', 'cards'], ['things', 'thing', 'things'], ['pages', 'journal page', 'journal pages']];

// "2 cards and a journal page" (counts: { cards, things, pages }), or '' for nothing
export function describeCounts(counts = {}) {
  const parts = KINDS.map(([key, one, many]) => {
    const n = Math.max(0, Math.floor(Number(counts?.[key]) || 0));
    return n ? (n === 1 ? `a ${one}` : `${n} ${many}`) : null;
  }).filter(Boolean);
  if (parts.length < 2) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

const people = (shared) => new Map((shared.members ?? []).map((m) => [m.id, m]));

// The lines for what friends did: [{ icon, name, color, text }]. news: { found, inbox } (as
// a sync gives it, or the binder's own unseen/inbox)
export function newsLines(shared, { found = {}, inbox = [] } = {}) {
  const who = people(shared);
  const person = (id) => who.get(id) ?? { name: 'A friend', color: '#8a8f99' };
  const lines = [];
  for (const [id, counts] of Object.entries(found ?? {})) {
    const said = describeCounts(counts);
    if (said) lines.push({ icon: '✨', ...pick(person(id)), text: `added ${said}` });
  }
  const reacted = new Map(); // friend → { emojis, targets } (M26: one line each)
  for (const news of inbox ?? []) {
    if (news.kind === 'comment') lines.push({ icon: '💬', ...pick(person(news.from)), text: `“${news.text}”` });
    else if (news.kind === 'reaction') {
      const r = reacted.get(news.from) ?? { emojis: new Set(), targets: new Set() };
      r.emojis.add(news.emoji);
      r.targets.add(news.target);
      reacted.set(news.from, r);
    } else if (news.message) lines.push({ icon: '📣', ...pick(person(news.from)), text: news.message });
  }
  for (const [id, { emojis, targets }] of reacted) {
    const what = targets.size === 1 ? 'something you added' : `${targets.size} things you added`;
    lines.push({ icon: [...emojis][0], ...pick(person(id)), text: `reacted ${[...emojis].join('')} to ${what}` });
  }
  return lines;
}
const pick = ({ name, color }) => ({ name, color });
const SAYS = ['📣', '💬']; // (lines that are someone's own words: "Mina: …")

// One short sentence for a toast: "Mina added 2 cards" / "Mina: hi!" (+ "and more")
export function newsSentence(lines) {
  if (!lines.length) return '';
  const [first] = lines;
  const text = SAYS.includes(first.icon) ? `${first.name}: ${first.text}` : `${first.name} ${first.text}`;
  return lines.length > 1 ? `${text} (and more)` : text;
}

// The bar. Fill it with render(); returns { el, render }.
//   lines: friends' news to show; untold: what you added ({ cards, things, pages } or null);
//   friends: their names; onSend(message) → Promise; onSkip(); onDismiss()
export function createNewsBar() {
  const el = document.createElement('div');
  el.className = 'news-bar';
  el.hidden = true;
  let draft = '';

  let tell = null; // the "Tell your friends" form, while it's shown
  // (the bar is kept while its binder is open, and moved into each redraw: see main.js)
  let handlers = {};

  // keep: keep the form even though its box isn't focused right now (it's being moved into
  // a redraw while you type)
  function render({ lines = [], untold = null, friends = [], onSend, onSkip, onDismiss, keep = false }) {
    handlers = { onSend, onSkip };
    // (typing a message: keep the form as it is, so the keyboard stays)
    const typing = Boolean(tell && describeCounts(untold ?? {}) && friends.length && (keep || tell.querySelector('input') === document.activeElement));
    el.querySelector('.news-bar__news')?.remove();
    if (!typing) {
      tell?.remove();
      tell = null;
    }
    if (lines.length) {
      const box = document.createElement('div');
      box.className = 'news-bar__news';
      box.setAttribute('role', 'status');
      const list = document.createElement('ul');
      for (const line of lines.slice(-4)) {
        const li = document.createElement('li');
        li.style.setProperty('--who', line.color);
        const name = document.createElement('b');
        name.textContent = line.name;
        li.append(`${line.icon} `, name, SAYS.includes(line.icon) ? `: ${line.text}` : ` ${line.text}`); // plain text
        list.append(li);
      }
      const ok = document.createElement('button');
      ok.type = 'button';
      ok.className = 'news-bar__ok';
      ok.textContent = 'OK';
      ok.addEventListener('click', () => onDismiss?.());
      box.append(list, ok);
      el.prepend(box);
    }
    const said = describeCounts(untold ?? {});
    const names = friends.length > 2 ? `${friends.slice(0, -1).join(', ')} and ${friends[friends.length - 1]}` : friends.join(' and ');
    const question = `📣 Tell ${names} you added ${said}?`;
    if (typing) {
      if (said) tell.querySelector('.news-bar__question').textContent = question;
    } else if (said && friends.length) {
      const form = document.createElement('form');
      tell = form;
      form.className = 'news-bar__tell';
      form.innerHTML = `
        <p class="news-bar__question"></p>
        <input type="text" name="message" maxlength="${api.MESSAGE_MAX}" enterkeyhint="send" autocomplete="off" placeholder="Add a message (optional)" aria-label="Message for your friends">
        <div class="news-bar__buttons">
          <button type="button" class="news-bar__skip">Not now</button>
          <button type="submit" class="news-bar__send">Send</button>
        </div>
        <p class="news-bar__error" role="alert" hidden></p>`;
      form.querySelector('.news-bar__question').textContent = question;
      const input = form.querySelector('input');
      input.value = draft;
      input.addEventListener('input', () => { draft = input.value; });
      const error = form.querySelector('.news-bar__error');
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (form.classList.contains('is-busy')) return;
        form.classList.add('is-busy');
        form.querySelectorAll('button, input').forEach((b) => { b.disabled = true; });
        error.hidden = true;
        try {
          await handlers.onSend?.(input.value);
          draft = '';
        } catch (err) {
          form.classList.remove('is-busy');
          form.querySelectorAll('button, input').forEach((b) => { b.disabled = false; });
          error.textContent = `Couldn't send it. ${err.message ?? ''}`.trim();
          error.hidden = false;
        }
      });
      form.querySelector('.news-bar__skip').addEventListener('click', () => {
        draft = '';
        handlers.onSkip?.();
      });
      el.append(form);
    }
    el.hidden = !el.childElementCount;
  }

  return { el, render };
}
