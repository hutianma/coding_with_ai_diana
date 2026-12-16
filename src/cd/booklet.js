// The album's booklet: the letters in a CD player, folded into a little square book like the
// one in a CD case. Its front is the album art; each page after is a letter. ‹ › (or a swipe)
// turn the pages; the page turns over from the fold. With Reduce Motion it just changes.
import { createArt } from './CdDesign.js';
import { createJournalSurface } from '../journal/JournalPage.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// cd: the player's look (cdOf). name: the album's name. letters: its letters (journal pages).
// things: { cards, merch }. from: where focus goes back. onNewLetter(): write one.
// onEditLetter(index): change letter number index.
export function openBooklet({ cd, name, letters, things, from = null, onNewLetter = null, onEditLetter = null, start = 0 }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'cd-booklet';
  dialog.setAttribute('aria-label', `${name}: booklet`);
  dialog.innerHTML = `
    <div class="cd-booklet__book">
      <div class="cd-booklet__page"></div>
    </div>
    <p class="cd-booklet__where" aria-live="polite"></p>
    <div class="cd-booklet__buttons">
      <button class="toolbar__action cd-booklet__prev" type="button" aria-label="Previous page">‹</button>
      <button class="toolbar__action cd-booklet__edit" type="button">✎ Edit</button>
      <button class="toolbar__action cd-booklet__write" type="button">✉ Letter</button>
      <button class="toolbar__action toolbar__action--primary cd-booklet__close" type="button">Close</button>
      <button class="toolbar__action cd-booklet__next" type="button" aria-label="Next page">›</button>
    </div>
  `;
  const $ = (sel) => dialog.querySelector(sel);
  const book = $('.cd-booklet__book');
  let page = Math.max(0, Math.min(start, letters.length)); // 0: the front, then the letters

  // A page of the booklet: the front (the album art and name), or a letter on its paper
  function drawPage(index) {
    const el = document.createElement('div');
    el.className = 'cd-booklet__page';
    if (index === 0) {
      el.classList.add('cd-booklet__page--front');
      el.append(createArt(cd, name));
      const title = document.createElement('span');
      title.className = 'cd-booklet__title';
      title.textContent = name; // plain text, never HTML
      el.append(title);
      if (!letters.length) {
        const empty = document.createElement('span');
        empty.className = 'cd-booklet__empty';
        empty.textContent = 'No letters in it yet';
        el.append(empty);
      }
    } else {
      el.classList.add('cd-booklet__page--letter');
      const letter = document.createElement('div');
      letter.className = 'cd-booklet__letter';
      letter.append(createJournalSurface(letters[index - 1], things));
      el.append(letter);
      const number = document.createElement('span');
      number.className = 'cd-booklet__number';
      number.textContent = index;
      number.setAttribute('aria-hidden', 'true');
      el.append(number);
    }
    return el;
  }

  function show() {
    $('.cd-booklet__where').textContent = page === 0 ? (letters.length ? `Front · ${letters.length} letter${letters.length > 1 ? 's' : ''} inside` : 'Front') : `Letter ${page} of ${letters.length}`;
    $('.cd-booklet__prev').disabled = page === 0;
    $('.cd-booklet__next').disabled = page >= letters.length;
    $('.cd-booklet__edit').hidden = page === 0 || !onEditLetter;
    $('.cd-booklet__write').hidden = page !== 0 || !onNewLetter;
  }

  // Turn to another page: the one you were on turns over from the fold (on the left)
  function turn(to) {
    if (to < 0 || to > letters.length || to === page) return;
    const forward = to > page;
    const old = current;
    const next = drawPage(to);
    current = next;
    // (a page still turning from before is done: only the one you're on stays)
    book.replaceChildren(old);
    old.classList.remove('is-leaving', 'is-coming');
    if (reducedMotion.matches) {
      book.replaceChildren(next);
    } else {
      // Forward: the old page turns away on top of the new one. Back: the new one turns in.
      if (forward) {
        book.prepend(next);
        old.classList.add('is-leaving');
        old.addEventListener('animationend', () => old.remove(), { once: true });
      } else {
        next.classList.add('is-coming');
        book.append(next);
        next.addEventListener('animationend', () => { next.classList.remove('is-coming'); old.remove(); }, { once: true });
      }
    }
    page = to;
    show();
  }

  const close = () => {
    dialog.close();
    dialog.remove();
    from?.focus?.();
  };
  $('.cd-booklet__prev').addEventListener('click', () => turn(page - 1));
  $('.cd-booklet__next').addEventListener('click', () => turn(page + 1));
  $('.cd-booklet__close').addEventListener('click', close);
  $('.cd-booklet__edit').addEventListener('click', () => {
    const index = page - 1;
    close();
    onEditLetter(index);
  });
  $('.cd-booklet__write').addEventListener('click', () => {
    close();
    onNewLetter();
  });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight') turn(page + 1);
    if (event.key === 'ArrowLeft') turn(page - 1);
  });
  // A swipe on the book turns the page
  let swipe = null;
  book.addEventListener('pointerdown', (event) => { swipe = { x: event.clientX, y: event.clientY }; });
  book.addEventListener('pointerup', (event) => {
    if (!swipe) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) turn(page + (dx < 0 ? 1 : -1));
  });
  dialog.addEventListener('click', (event) => { if (event.target === dialog) close(); });

  let current = drawPage(page); // the page showing (another may still be turning away)
  book.replaceChildren(current);
  document.body.append(dialog);
  dialog.showModal();
  show();
  return dialog;
}
