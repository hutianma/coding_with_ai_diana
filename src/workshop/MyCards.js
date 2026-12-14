// "My stuff": everything you've made — photocards, badges, polaroids, card sleeves and ita bags — on
// one shelf.
// Tap something to pick it up; Edit and Delete under each.
import { imageUrl } from '../cards/imageUrls.js';
import { cardName } from '../cards/Card.js';
import { openCardViewer } from '../cards/CardViewer.js';
import { createBadge, badgeName } from '../merch/Badge.js';
import { createPolaroid, polaroidName } from '../merch/Polaroid.js';
import { createCardSleeve, sleeveName } from '../merch/CardSleeve.js';
import { createItaBag, itaBagName } from '../merch/ItaBag.js';
import { openMerchViewer } from '../merch/viewMerch.js';

const TABS = [
  { value: 'cards', name: 'Photocards', empty: 'No photocards yet.' },
  { value: 'badges', name: 'Badges', empty: 'No badges yet.' },
  { value: 'polaroids', name: 'Polaroids', empty: 'No polaroids yet.' },
  { value: 'sleeves', name: 'Sleeves', empty: 'No card sleeves yet.' },
  { value: 'itabags', name: 'Ita bags', empty: 'No ita bags yet.' },
];
const TAB_KINDS = { badges: 'badge', polaroids: 'polaroid', sleeves: 'sleeve', itabags: 'itabag' };

let lastTab = 'cards';

// cards / merch: { id: item } (kept up to date by the caller).
// onEdit(kind, item), onDelete(kind, item): kind is 'card' or 'merch'.
// onMake(tab): make something new from an empty tab.
// deleteNote(kind, item): optional extra words for the "Delete?" question.
// binders / binderOf(card) / onMove(card, binder): with more than one binder, cards get a
// Move button to put them in another binder.
export function openMyCards({ cards, merch = {}, onEdit, onDelete, onMake, deleteNote = null, binders = [], binderOf = null, onMove = null, tab = lastTab }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'my-cards';
  dialog.setAttribute('aria-labelledby', 'my-cards-title');
  dialog.innerHTML = `
    <header class="my-cards__header">
      <h2 id="my-cards-title" class="my-cards__title">My stuff</h2>
      <button class="my-cards__close" type="button" aria-label="Close">✕</button>
    </header>
    <div class="my-cards__tabs" role="tablist">
      ${TABS.map((t) => `<button class="my-cards__tab" type="button" role="tab" data-tab="${t.value}">${t.name}</button>`).join('')}
    </div>
    <ul class="my-cards__list" role="tabpanel"></ul>
  `;
  const list = dialog.querySelector('.my-cards__list');
  let current = tab;

  function itemsFor(name) {
    const byDate = (a, b) => a.createdAt - b.createdAt;
    if (name === 'cards') return Object.values(cards).sort(byDate);
    return Object.values(merch).filter((m) => m.kind === TAB_KINDS[name]).sort(byDate);
  }

  function draw() {
    lastTab = current;
    dialog.querySelectorAll('.my-cards__tab').forEach((t) => {
      const selected = t.dataset.tab === current;
      t.setAttribute('aria-selected', String(selected));
      t.tabIndex = selected ? 0 : -1;
      const count = itemsFor(t.dataset.tab).length;
      t.textContent = `${TABS.find((x) => x.value === t.dataset.tab).name}${count ? ` (${count})` : ''}`;
    });
    list.dataset.tab = current;
    showChosenTab();
    const items = itemsFor(current);
    if (!items.length) {
      const info = TABS.find((t) => t.value === current);
      const li = document.createElement('li');
      li.className = 'my-cards__empty';
      li.innerHTML = '<p></p><button class="toolbar__action toolbar__action--primary" type="button">＋ Make one</button>';
      li.querySelector('p').textContent = info.empty;
      li.querySelector('button').addEventListener('click', () => {
        close();
        onMake?.(current);
      });
      list.replaceChildren(li);
      return;
    }
    list.replaceChildren(...items.map((item, i) => createItem(item, i)));
  }

  function createItem(item, i) {
    const isCard = current === 'cards';
    const name = isCard ? (item.back?.text || `Card ${i + 1}`)
      : item.kind === 'badge' ? `${badgeName(item)} ${i + 1}`
        : item.kind === 'sleeve' ? `${sleeveName(item)} ${i + 1}`
          : item.kind === 'itabag' ? itaBagName(item, `Ita bag ${i + 1}`) : `${polaroidName(item)} ${i + 1}`;
    const li = document.createElement('li');
    li.className = 'my-cards__item';
    li.innerHTML = `
      <button class="my-cards__thumb" type="button"></button>
      <div class="my-cards__buttons">
        <button type="button" data-action="edit">Edit</button>
        <button type="button" data-action="move" hidden>Move</button>
        <button type="button" data-action="delete">Delete</button>
      </div>
    `;
    const thumb = li.querySelector('.my-cards__thumb');
    thumb.setAttribute('aria-label', `Pick up ${isCard ? cardName(item) : name}`);
    if (isCard) {
      const img = document.createElement('img');
      img.src = imageUrl(item.front);
      img.alt = '';
      thumb.append(img);
    } else {
      thumb.classList.add(`my-cards__thumb--${item.kind}`);
      const art = item.kind === 'badge' ? createBadge(item)
        : item.kind === 'sleeve' ? createCardSleeve(item, cards[item.cardId])
          : item.kind === 'itabag' ? createItaBag(item, { cards, merch }) : createPolaroid(item);
      art.removeAttribute('role');
      art.removeAttribute('aria-label');
      thumb.append(art);
    }
    thumb.addEventListener('click', () => (isCard ? openCardViewer(item, thumb) : openMerchViewer(item, thumb, { cards, merch })));
    li.querySelector('[data-action="edit"]').setAttribute('aria-label', `Edit ${name}`);
    li.querySelector('[data-action="delete"]').setAttribute('aria-label', `Delete ${name}`);
    const move = li.querySelector('[data-action="move"]');
    if (isCard && onMove && binders.length > 1) {
      move.hidden = false;
      move.setAttribute('aria-label', `Move ${name} to another binder`);
      move.addEventListener('click', () => chooseBinder(item));
    }
    li.querySelector('[data-action="edit"]').addEventListener('click', () => {
      close();
      onEdit(isCard ? 'card' : 'merch', item);
    });
    li.querySelector('[data-action="delete"]').addEventListener('click', async () => {
      const note = deleteNote?.(isCard ? 'card' : 'merch', item);
      if (!confirm(`Delete "${name}"? ${note ? `${note} ` : ''}This can't be undone.`)) return;
      try {
        await onDelete(isCard ? 'card' : 'merch', item);
      } catch (err) {
        alert(`Couldn't delete this. ${err.message ?? ''}`.trim());
        return;
      }
      draw();
    });
    return li;
  }

  // Which binder should this card go in? (Its own binder is shown, but can't be chosen.)
  function chooseBinder(card) {
    const now = binderOf?.(card);
    openChoiceMenu({
      title: 'Move to which binder?',
      options: binders.map((b) => ({ value: b.id, label: b.name, note: b === now ? 'it\'s here now' : '', disabled: b === now })),
      onChoose: async (id) => {
        try {
          await onMove(card, binders.find((b) => b.id === id));
        } catch (err) {
          alert(`Couldn't move this card. ${err.message ?? ''}`.trim());
        }
      },
    });
  }

  dialog.querySelector('.my-cards__tabs').addEventListener('click', (event) => {
    const t = event.target.closest('[data-tab]');
    if (!t) return;
    current = t.dataset.tab;
    draw();
  });
  // ← → move between tabs, like a real tab list
  dialog.querySelector('.my-cards__tabs').addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const i = TABS.findIndex((t) => t.value === current);
    current = TABS[(i + (event.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length].value;
    draw();
    dialog.querySelector(`[data-tab="${current}"]`).focus();
  });

  function close() {
    dialog.close();
    dialog.remove();
  }

  dialog.querySelector('.my-cards__close').addEventListener('click', close);
  dialog.addEventListener('cancel', (event) => {
    if (event.target !== dialog) return; // Esc in a viewer on top closes only that
    event.preventDefault();
    close();
  });

  document.body.append(dialog);
  // On a phone not every tab fits in the row: scroll it so the chosen one shows
  function showChosenTab() {
    const row = dialog.querySelector('.my-cards__tabs');
    const tab = row.querySelector(`[data-tab="${current}"]`).getBoundingClientRect();
    const box = row.getBoundingClientRect();
    if (tab.left < box.left || tab.right > box.right) row.scrollLeft += tab.left - box.left - (box.width - tab.width) / 2;
  }

  draw();
  dialog.showModal();
  showChosenTab(); // (it can only be measured once it's open)
}

// "＋ New": choose what to make
export function openMakeMenu(onChoose) {
  const icon = (kind) => `<span class="make-menu__icon make-menu__icon--${kind}"></span>`;
  openChoiceMenu({
    title: 'Make something new',
    options: [
      { value: 'card', html: `${icon('card')}Photocard` },
      { value: 'badge', html: `${icon('badge')}Badge` },
      { value: 'polaroid', html: `${icon('polaroid')}Polaroid` },
      { value: 'sleeve', html: `${icon('sleeve')}Card sleeve` },
      { value: 'itabag', html: `${icon('itabag')}Ita bag` },
      { value: 'journal', html: `${icon('journal')}Journal page` },
      { value: 'gift', html: `${icon('gift')}Open a gift` },
    ],
    onChoose,
  });
}

// A small menu of choices. options: [{ value, html } or { value, label, note?, disabled? }]
// (html is trusted markup; label and note are shown as plain text).
export function openChoiceMenu({ title, options, onChoose }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'make-menu';
  dialog.setAttribute('aria-label', title);
  dialog.innerHTML = '<p class="make-menu__title"></p>';
  dialog.querySelector('.make-menu__title').textContent = title;
  for (const option of options) {
    const btn = document.createElement('button');
    btn.className = 'make-menu__option';
    btn.type = 'button';
    btn.dataset.make = option.value;
    btn.disabled = Boolean(option.disabled);
    if (option.html) {
      btn.innerHTML = option.html;
    } else {
      btn.textContent = option.label;
      if (option.note) {
        const small = document.createElement('small');
        small.textContent = option.note;
        btn.append(' ', small);
      }
    }
    dialog.append(btn);
  }
  dialog.insertAdjacentHTML('beforeend', '<button class="make-menu__cancel" type="button">Cancel</button>');
  const close = () => { dialog.close(); dialog.remove(); };
  dialog.addEventListener('click', (event) => {
    const option = event.target.closest('[data-make]');
    if (option) {
      close();
      onChoose(option.dataset.make);
    } else if (event.target === dialog || event.target.closest('.make-menu__cancel')) {
      close();
    }
  });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  document.body.append(dialog);
  dialog.showModal();
}
