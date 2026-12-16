// A CD player on the screen, seen from above: the disc under a clear lid, a little screen
// and the buttons. Each card and piece of merch in it is a track. ▶ plays: the disc spins and
// the tracks go by, one every few seconds, each shown under the player (tap it to look at it
// big). ⏮ ⏭ go back and on. There's no sound (only pictures). Its letters are the album's
// booklet (booklet.js). With Reduce Motion the disc doesn't spin.
import { cdOf, createDisc, tracksOf } from './CdDesign.js';
import { openBooklet } from './booklet.js';
import { openCardViewer } from '../cards/CardViewer.js';
import { openMerchViewer } from '../merch/viewMerch.js';
import { createCard, cardName } from '../cards/Card.js';
import { createPiece } from '../journal/JournalPage.js';
import { lettersOf } from '../storage/collection.js';
import { plural } from '../binder/layout.js';
import { createSticker } from '../decor/stickers.js';
import { isLight } from '../decor/colorWheel.js';

export const TRACK_SECONDS = 6; // how long each track "plays"

// The track you were on in each player (so it's still there when the player is drawn again)
const lastTrack = new Map();
// A player that was playing when it was taken off the screen: { elapsed, at (when) }. Drawn
// again straight away (e.g. a friend's change came in), it plays on; later, it doesn't.
const wasPlaying = new Map();
const PLAY_ON_MS = 2000;

const pad2 = (n) => String(n).padStart(2, '0');

// The name of a track's thing (a card's, a badge's…)
export function trackName(track, things) {
  if (track.item.kind === 'card') {
    const card = things.cards[track.item.cardId];
    return card ? cardName(card) : 'Photocard';
  }
  const piece = createPiece({ ...track.item, x: 0.5, y: 0.5, scale: 1, rotation: 0 }, things);
  return piece?.dataset.name ?? 'Merch';
}

// A small picture of a track's thing
export function trackPicture(track, things) {
  if (track.item.kind === 'card') {
    const card = things.cards[track.item.cardId];
    return card ? createCard(card) : null;
  }
  return createPiece({ ...track.item, x: 0.5, y: 0.5, scale: 1, rotation: 0 }, things);
}

// player.cards / player.merch: { id: thing }, for what's inside. The rest as in mountGacha.
export function mountCd(root, player, { toolbarEnd = null, notice = null, fadeIn = true, onShelf = null, onEditBox = null, onArrange = null, onNewLetter = null, onEditLetter = null, marks = null } = {}) {
  const things = { cards: player.cards ?? {}, merch: player.merch ?? {} };
  const cd = cdOf(player);
  // (a thing that can't be found, e.g. it didn't load this time, isn't a track for now)
  const tracks = tracksOf(player).filter((t) => (t.item.kind === 'card' ? things.cards[t.item.cardId] : things.merch[t.item.merchId]));
  const letters = lettersOf(player);
  let at = Math.min(lastTrack.get(player.id) ?? 0, Math.max(0, tracks.length - 1));
  let playing = false;
  let timer = 0;
  let elapsed = 0; // seconds into this track
  const names = tracks.map((t) => trackName(t, things)); // (worked out once)
  let drawnTrack = -1; // the track whose picture is shown under the player

  const view = document.createElement('div');
  view.className = fadeIn ? 'cd-view' : 'cd-view cd-view--still';
  view.innerHTML = `
    <header class="toolbar">
      <span class="toolbar__start">
        <button class="toolbar__shelf" type="button">‹ Shelf</button>
        <button class="toolbar__action toolbar__edit" type="button" aria-label="Decorate the CD player">✎ Edit</button>
      </span>
      <span class="toolbar__title"></span>
      <span></span>
    </header>
    <div class="cd-stage">
      <div class="cd-player">
        <span class="cd-player__hinge" aria-hidden="true"></span>
        <span class="cd-player__well" aria-hidden="true"></span>
        <span class="cd-player__lid" aria-hidden="true"></span>
        <div class="cd-player__screen" aria-hidden="true">
          <span class="cd-player__number"></span>
          <span class="cd-player__name"></span>
          <span class="cd-player__time"></span>
          <span class="cd-player__bar"><span></span></span>
        </div>
        <div class="cd-player__buttons">
          <button class="cd-player__button cd-player__prev" type="button" aria-label="Previous track">⏮</button>
          <button class="cd-player__button cd-player__play" type="button" aria-label="Play">▶</button>
          <button class="cd-player__button cd-player__next" type="button" aria-label="Next track">⏭</button>
        </div>
        <span class="cd-player__stickers"></span>
      </div>
    </div>
    <button class="cd-now" type="button">
      <span class="cd-now__picture"></span>
      <span class="cd-now__words"><span class="cd-now__number"></span><span class="cd-now__name"></span></span>
      <span class="cd-now__look" aria-hidden="true">Look ›</span>
    </button>
    <div class="cd-actions">
      <p class="cd-actions__hint" aria-live="polite"></p>
      <div class="cd-actions__buttons">
        <button class="toolbar__action cd-actions__booklet" type="button"></button>
        <button class="toolbar__action cd-actions__tracks" type="button">☰ Tracks</button>
        <button class="toolbar__action cd-actions__fill" type="button">＋ Fill</button>
        <button class="toolbar__action cd-actions__letter" type="button">✉ Letter</button>
      </div>
    </div>
  `;
  const $ = (sel) => view.querySelector(sel);
  $('.toolbar__title').textContent = player.name; // plain text, never HTML
  if (toolbarEnd) $('.toolbar').lastElementChild.replaceWith(toolbarEnd);
  if (notice) $('.toolbar').after(notice);

  const body = $('.cd-player');
  body.style.setProperty('--cd-color', cd.color);
  body.classList.toggle('cd-player--light', isLight(cd.color, 150));
  const disc = createDisc(cd);
  disc.classList.add('cd-player__disc');
  $('.cd-player__well').append(disc);
  $('.cd-player__stickers').append(...cd.stickers.map(createSticker));

  const playBtn = $('.cd-player__play');
  const nowBtn = $('.cd-now');
  const hint = $('.cd-actions__hint');

  function show() {
    const track = tracks[at];
    const total = tracks.length;
    $('.cd-player__number').textContent = total ? `${pad2(at + 1)}/${pad2(total)}` : '--/--';
    $('.cd-player__name').textContent = track ? names[at] : 'No tracks';
    $('.cd-player__time').textContent = `${playing ? '▶' : '❚❚'} 0:${pad2(Math.floor(elapsed))}`;
    $('.cd-player__bar span').style.width = `${(elapsed / TRACK_SECONDS) * 100}%`;
    body.classList.toggle('is-playing', playing);
    playBtn.textContent = playing ? '❚❚' : '▶';
    playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    for (const b of [playBtn, $('.cd-player__prev'), $('.cd-player__next')]) b.disabled = !total;
    nowBtn.hidden = !track;
    if (track && drawnTrack !== at) { // (only when the track changes, not every tick)
      drawnTrack = at;
      $('.cd-now__number').textContent = `Track ${at + 1}`;
      $('.cd-now__name').textContent = names[at];
      $('.cd-now__picture').replaceChildren(trackPicture(track, things) ?? '');
      nowBtn.setAttribute('aria-label', `Track ${at + 1}: ${names[at]}. Look at it`);
    }
    if (!total) hint.textContent = 'No tracks yet! Tap ＋ Fill to put cards and merch in.';
    else hint.textContent = playing ? `Playing · ${plural(total, 'track')}` : `Press ▶ to play · ${plural(total, 'track')}`;
    $('.cd-actions__booklet').textContent = `📖 Booklet (${letters.length})`;
  }

  function go(index) {
    if (!tracks.length) return;
    at = (index + tracks.length) % tracks.length;
    lastTrack.set(player.id, at);
    elapsed = 0;
    show();
  }

  // A tick every half second while playing: on to the next track when this one's done
  function tick() {
    elapsed += 0.5;
    if (elapsed >= TRACK_SECONDS) {
      if (at === tracks.length - 1) { // the end of the album: stop, back at the start
        pause();
        go(0);
        return;
      }
      go(at + 1);
      return;
    }
    show();
  }
  function play() {
    if (!tracks.length || playing) return;
    playing = true;
    timer = setInterval(tick, 500);
    show();
  }
  function pause() {
    playing = false;
    clearInterval(timer);
    show();
  }

  playBtn.addEventListener('click', () => (playing ? pause() : play()));
  $('.cd-player__prev').addEventListener('click', () => go(elapsed > 1.5 ? at : at - 1)); // (like a real one: first back to the start)
  $('.cd-player__next').addEventListener('click', () => go(at + 1));

  function look(track, from) {
    const who = marks?.things?.[track.item.cardId ?? track.item.merchId] ?? null;
    const note = who ? `Added by ${who.name}` : '';
    if (track.item.kind === 'card') openCardViewer(things.cards[track.item.cardId], from, { note });
    else openMerchViewer(things.merch[track.item.merchId], from, { cards: things.cards, note });
  }
  nowBtn.addEventListener('click', () => { if (tracks[at]) look(tracks[at], nowBtn); });

  const bookletBtn = $('.cd-actions__booklet');
  bookletBtn.addEventListener('click', () => openBooklet({
    cd, name: player.name, letters, things, from: bookletBtn, onNewLetter, onEditLetter,
  }));
  $('.cd-actions__tracks').addEventListener('click', () => openTrackList({
    tracks, names, things, at, onPick: (i) => { go(i); play(); }, onArrange,
  }));
  const fillBtn = $('.cd-actions__fill');
  fillBtn.hidden = !onArrange;
  fillBtn.addEventListener('click', () => onArrange?.());
  const letterBtn = $('.cd-actions__letter');
  letterBtn.hidden = !onNewLetter;
  letterBtn.addEventListener('click', () => onNewLetter?.());
  $('.toolbar__shelf').hidden = !onShelf;
  $('.toolbar__shelf').addEventListener('click', () => onShelf?.());
  $('.toolbar__edit').hidden = !onEditBox;
  $('.toolbar__edit').addEventListener('click', () => onEditBox?.());

  root.replaceChildren(view);
  show();
  const before = wasPlaying.get(player.id);
  wasPlaying.delete(player.id);
  if (before && Date.now() - before.at < PLAY_ON_MS && tracks.length) {
    elapsed = before.elapsed;
    play();
  }

  return {
    get page() { return 0; },
    get lastPage() { return 0; },
    play,
    pause,
    get track() { return at; },
    get playing() { return playing; },
    destroy() {
      if (playing) wasPlaying.set(player.id, { elapsed, at: Date.now() });
      clearInterval(timer);
      view.remove();
    },
  };
}

// ☰ Tracks: the track list. Tap one to play it.
function openTrackList({ tracks, names, things, at, onPick, onArrange = null }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'workshop cd-tracks';
  dialog.setAttribute('aria-labelledby', 'cd-tracks-title');
  dialog.innerHTML = `
    <header class="workshop__header">
      <h2 id="cd-tracks-title" class="workshop__title">Tracks</h2>
      <button class="workshop__close" type="button" aria-label="Close">✕</button>
    </header>
    <ol class="cd-tracks__list"></ol>
    <footer class="workshop__footer">
      <button class="workshop__primary cd-tracks__fill" type="button" aria-label="Fill: put things in or take them out">＋ Fill</button>
    </footer>
  `;
  const $ = (sel) => dialog.querySelector(sel);
  const close = () => {
    dialog.close();
    dialog.remove();
  };
  const list = $('.cd-tracks__list');
  if (!tracks.length) list.innerHTML = '<li class="cd-tracks__empty">No tracks yet. Tap ＋ Fill to put cards and merch in.</li>';
  list.append(...tracks.map((track, i) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = i === at ? 'cd-track is-current' : 'cd-track';
    const number = document.createElement('span');
    number.className = 'cd-track__number';
    number.textContent = pad2(i + 1);
    const picture = document.createElement('span');
    picture.className = 'cd-track__picture';
    picture.append(trackPicture(track, things) ?? '');
    const name = document.createElement('span');
    name.className = 'cd-track__name';
    name.textContent = names[i];
    btn.append(number, picture, name);
    if (i === at) btn.setAttribute('aria-current', 'true');
    btn.addEventListener('click', () => { close(); onPick(i); });
    li.append(btn);
    return li;
  }));
  const fillBtn = $('.cd-tracks__fill');
  fillBtn.hidden = !onArrange;
  fillBtn.addEventListener('click', () => { close(); onArrange(); });
  $('.workshop__close').addEventListener('click', close);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener('click', (event) => { if (event.target === dialog) close(); });
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}
