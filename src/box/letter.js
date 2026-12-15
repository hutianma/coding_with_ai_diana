// A letter folded up in a box (one of its journal pages): tap it and it unfolds, big.
// ✎ Edit opens it in the journal editor. With Reduce Motion, it just appears.
import { createJournalSurface } from '../journal/JournalPage.js';

// page: the letter (a journal page). index: which letter (0 = the first). things: { cards,
// merch }. from: the folded letter that was tapped (focus goes back there). onEdit(): change it.
export function openLetter(page, index, things, from = null, { onEdit = null } = {}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'letter-view';
  dialog.setAttribute('aria-label', `Letter ${index + 1}`);
  dialog.innerHTML = `
    <div class="letter-view__paper"></div>
    <div class="letter-view__buttons">
      ${onEdit ? '<button class="toolbar__action letter-view__edit" type="button">✎ Edit</button>' : ''}
      <button class="toolbar__action toolbar__action--primary letter-view__close" type="button">Fold it up</button>
    </div>
  `;
  dialog.querySelector('.letter-view__paper').append(createJournalSurface(page, things));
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
