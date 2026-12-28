// A letter folded up in a box (one of its journal pages): tap it and it unfolds, big.
// ✎ Edit opens it in the journal editor. With Reduce Motion, it just appears.
import { createJournalSurface } from '../journal/JournalPage.js';
import { crumpledPaper } from '../decor/crumple.js';
import { talkSlot } from '../together/slot.js';

// page: the letter (a journal page). index: which letter (0 = the first). things: { cards,
// merch }. from: the folded letter that was tapped (focus goes back there). onEdit(): change it.
// crumpled: it was scrunched up into a ball (a gacha machine's), so it's creased all over.
export function openLetter(page, index, things, from = null, { onEdit = null, crumpled = false } = {}) {
  const dialog = document.createElement('dialog');
  dialog.className = crumpled ? 'letter-view letter-view--crumpled' : 'letter-view';
  dialog.setAttribute('aria-label', `Letter ${index + 1}`);
  dialog.innerHTML = `
    <div class="letter-view__paper"></div>
    <div class="letter-view__buttons">
      ${onEdit ? '<button class="toolbar__action letter-view__edit" type="button">✎ Edit</button>' : ''}
      <button class="toolbar__action toolbar__action--primary letter-view__close" type="button">Fold it up</button>
    </div>
  `;
  const paper = dialog.querySelector('.letter-view__paper');
  paper.append(createJournalSurface(page, things));
  // Reactions and comments, in a shared binder (M26)
  const talkBar = page.id ? talkSlot(`page:${page.id}`) : null;
  if (talkBar) dialog.querySelector('.letter-view__buttons').before(talkBar);
  // (the same letter always has the same creases)
  if (crumpled) paper.style.setProperty('--crumple', `url(${crumpledPaper(560, 812, page.id ?? index).toDataURL()})`);
  const close = () => {
    dialog.close();
    dialog.remove();
    from?.focus?.();
  };
  dialog.querySelector('.letter-view__close').addEventListener('click', close);
  dialog.querySelector('.letter-view__edit')?.addEventListener('click', () => {
    close();
    onEdit();
  });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  // A tap outside the paper folds it up again
  dialog.addEventListener('click', (event) => { if (event.target === dialog) close(); });
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}
