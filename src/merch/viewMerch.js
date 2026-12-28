// Pick up a badge, polaroid, card sleeve or ita bag and look at it closely
import { openViewer } from '../cards/CardViewer.js';
import { createCardSleeve, sleeveName, sleeveRatio } from './CardSleeve.js';
import { createCharmSwing } from './charmSwing.js';
import { createBadge, createBadgeBack, badgeName } from './Badge.js';
import { createPolaroid, createPolaroidBack, polaroidName, polaroidRatio } from './Polaroid.js';
import { createItaBag, itaBagName, itaBagRatio } from './ItaBag.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// cards / merch: { id: thing } (a sleeve shows the card inside it; a bag, its things)
// note: a line under it (e.g. "Added by Mina").
export function openMerchViewer(item, from, { cards = {}, merch = {}, note = '' } = {}) {
  if (item.kind === 'sleeve') return openSleeveViewer(item, from, cards[item.cardId], note);
  if (item.kind === 'itabag') return openItaBagViewer(item, from, { cards, merch }, note);
  if (item.kind === 'badge') {
    const front = createBadge(item, { live: !reducedMotion.matches });
    const shaker = front.shaker; // only badges with a 流麻 fill
    shaker?.start(); // the pieces keep sinking after you pick it up
    // Screen px → the fill's canvas px (the canvas is bigger than the badge on screen).
    // Measured once (not on every move, which would force extra layout work).
    let scale = 0;
    const toCanvas = () => (scale ||= front.querySelector('.badge__fill').width / front.getBoundingClientRect().width);
    return openViewer({
      note,
      talk: `item:${item.id}`,
      name: badgeName(item),
      shape: 'badge',
      front,
      back: createBadgeBack(item),
      from,
      onGravity: shaker ? (x, y) => shaker.setGravity(x, y) : null,
      onShake: shaker ? (dx, dy) => { const s = toCanvas(); shaker.push(dx * s, dy * s); } : null,
      dragShakes: Boolean(shaker), // drag the badge around to slosh the pieces (tap or Flip turns it over)
      buttons: shaker ? [{ label: 'Shake ✨', onClick: () => shaker.shake() }] : [],
      onClose: () => shaker?.stop(),
    });
  }

  return openViewer({
    note,
    talk: `item:${item.id}`,
    name: polaroidName(item),
    shape: 'polaroid',
    ratio: polaroidRatio(item),
    front: createPolaroid(item),
    back: createPolaroidBack(item),
    from,
  });
}

// A sleeve: tilt to make it shine and its charm swing; flip it to see the back
function openSleeveViewer(item, from, card, note = '') {
  const front = createCardSleeve(item, card);
  const back = createCardSleeve(item, card, { side: 'back' });
  front.removeAttribute('role');
  back.removeAttribute('role');
  const charms = [front, back].map((el) => el.querySelector('.card-sleeve__charm')).filter(Boolean);
  const swing = charms.length && !reducedMotion.matches ? createCharmSwing(charms) : null;
  return openViewer({
    note,
    talk: `item:${item.id}`,
    name: sleeveName(item),
    shape: 'sleeve',
    ratio: sleeveRatio(item),
    front,
    back,
    from,
    onGravity: swing ? (x, y) => swing.setGravity(x, y) : null,
    onShake: swing ? (dx) => swing.push(dx) : null,
    onClose: () => { if (swing) swing.stop(); },
  });
}

// An ita bag: it hangs and sways a little (not with Reduce Motion: see itabag.css), its charms
// swing when you tilt or shake it, and Flip shows the back
function openItaBagViewer(item, from, things, note = '') {
  const front = createItaBag(item, things);
  const back = createItaBag(item, things, { side: 'back' });
  front.removeAttribute('role');
  back.removeAttribute('role');
  const charms = [front, back].flatMap((el) => [...el.querySelectorAll('.ita-bag__charm')]);
  const swing = charms.length && !reducedMotion.matches ? createCharmSwing(charms) : null;
  const dialog = openViewer({
    note,
    talk: `item:${item.id}`,
    name: front.getAttribute('aria-label') ?? itaBagName(item),
    shape: 'itabag',
    ratio: itaBagRatio(item),
    front,
    back,
    from,
    onGravity: swing ? (x, y) => swing.setGravity(x, y) : null,
    onShake: swing ? (dx) => swing.push(dx) : null,
    onClose: () => { if (swing) swing.stop(); },
  });
  swing?.push(8); // lifted up: the charms swing a little
  return dialog;
}
