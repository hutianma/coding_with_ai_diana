// A CD player on the screen, seen from above: the disc under a clear lid, a little screen
// and the buttons. Each card and piece of merch in it is a track. ▶ plays: the disc spins and
// the tracks go by, each shown under the player (tap it to look at it big). A track with a
// sound (an audio file or your voice, cd/sound.js) plays it, then goes on; one without shows
// its picture for a few seconds. ⏮ ⏭ go back and on. Its letters are the album's booklet
// (booklet.js). With Reduce Motion the disc doesn't spin.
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
import { soundOf } from './sound.js';
import { openSoundEditor } from './SoundEditor.js';

export const TRACK_SECONDS = 6; // how long a track without a sound "plays"
const TICK_MS = 250;

// The track you were on in each player (so it's still there when the player is drawn again)
const lastTrack = new Map();
// A player that was playing when it was taken off the screen: { elapsed, at (when) }. Drawn
// again straight away (e.g. a friend's change came in), it plays on; later, it doesn't.
const wasPlaying = new Map();
const PLAY_ON_MS = 2000;
// One audio player for every CD player drawn: an iPhone only lets a page play sound from one
// that a tap has started once, and this one stays started when the player is drawn again
let sharedAudio = null;
// A tiny silent sound, played (muted) on a tap so the audio player is started
const SILENCE = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==';

const pad2 = (n) => String(n).padStart(2, '0');
const clock = (seconds) => `${Math.floor(seconds / 60)}:${pad2(Math.floor(seconds % 60))}`;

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

// player.cards / player.merch: { id: thing }, for what's inside. onSetSound(item, sound or
// null) saves a track's sound (none: sounds can't be changed here); onReloadSounds() reads
// sounds that can't be read any more again from storage. The rest as in mountGacha.
export function mountCd(root, player, { toolbarEnd = null, notice = null, fadeIn = true, onShelf = null, onEditBox = null, onArrange = null, onNewLetter = null, onEditLetter = null, onSetSound = null, onReloadSounds = null, marks = null } = {}) {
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
  const sounds = tracks.map((t) => soundOf(t.item));
  const broken = new Set(); // tracks whose sound this phone can't play (shown as pictures)
  const hasSound = (i) => !!sounds[i] && !broken.has(i);
  sharedAudio ??= Object.assign(new Audio(), { preload: 'auto' });
  const audio = sharedAudio;
  const listening = new AbortController(); // (its listeners go when this player goes)
  const on = (type, listener) => audio.addEventListener(type, listener, { signal: listening.signal });
  let unlocked = false;
  const urls = new Map(); // track → its sound's address (let go when the player goes)
  let loaded = -1; // the track whose sound is in the audio player
  const length = (i) => (hasSound(i) ? (loaded === i && Number.isFinite(audio.duration) ? audio.duration : 0) : TRACK_SECONDS);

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
    const count = tracks.length;
    $('.cd-player__number').textContent = count ? `${pad2(at + 1)}/${pad2(count)}` : '--/--';
    $('.cd-player__name').textContent = track ? `${hasSound(at) ? '♪ ' : ''}${names[at]}` : 'No tracks';
    $('.cd-player__time').textContent = `${playing ? '▶' : '❚❚'} ${clock(elapsed)}`;
    const total = length(at);
    $('.cd-player__bar span').style.width = `${total ? Math.min(100, (elapsed / total) * 100) : 0}%`;
    body.classList.toggle('is-playing', playing);
    playBtn.textContent = playing ? '❚❚' : '▶';
    playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    for (const b of [playBtn, $('.cd-player__prev'), $('.cd-player__next')]) b.disabled = !count;
    nowBtn.hidden = !track;
    if (track && drawnTrack !== at) { // (only when the track changes, not every tick)
      drawnTrack = at;
      $('.cd-now__number').textContent = `Track ${at + 1}`;
      $('.cd-now__name').textContent = names[at];
      $('.cd-now__picture').replaceChildren(trackPicture(track, things) ?? '');
      nowBtn.setAttribute('aria-label', `Track ${at + 1}: ${names[at]}. Look at it`);
    }
    if (!count) hint.textContent = 'No tracks yet! Tap ＋ Fill to put cards and merch in.';
    else hint.textContent = playing ? `Playing · ${plural(count, 'track')}` : `Press ▶ to play · ${plural(count, 'track')}`;
    $('.cd-actions__booklet').textContent = `📖 Booklet (${letters.length})`;
  }

  function go(index) {
    if (!tracks.length) return;
    at = (index + tracks.length) % tracks.length;
    lastTrack.set(player.id, at);
    elapsed = 0;
    audio.pause();
    if (playing) startSound();
    show();
  }

  // The track's sound into the audio player (if it has one), from `elapsed`, playing
  function startSound() {
    if (!hasSound(at)) return;
    const i = at;
    if (loaded !== i) {
      if (!urls.has(i)) urls.set(i, URL.createObjectURL(sounds[i].audio));
      audio.src = urls.get(i);
      loaded = i;
    }
    if (Math.abs(audio.currentTime - elapsed) > 0.3) {
      try { audio.currentTime = elapsed; } catch { /* (not loaded yet: set when it is) */ }
    }
    audio.muted = false;
    audio.play().catch((err) => {
      if (i !== at || !playing || err?.name === 'AbortError') return; // (stopped on purpose meanwhile)
      if (err?.name === 'NotAllowedError') pause(); // (the phone wants a tap first)
      else soundFailed(i);
    });
  }
  // On a tap on ▶: start the audio player (silently), so a sound later on can play by itself
  function unlock() {
    if (unlocked || hasSound(at) || !sounds.some(Boolean)) return;
    unlocked = true;
    loaded = -1;
    audio.src = SILENCE;
    audio.muted = true;
    audio.play().then(() => { if (loaded === -1) audio.pause(); }, () => {});
  }
  // This phone can't play that sound: read it again if it was lost (Safari, after saving),
  // else the track shows its picture instead
  const retried = new Set();
  async function soundFailed(i) {
    const blob = sounds[i]?.audio;
    if (onReloadSounds && blob && !retried.has(i) && !(await blob.slice(0, 1).arrayBuffer().then(() => true, () => false))) {
      retried.add(i);
      await onReloadSounds();
      sounds[i] = soundOf(tracks[i].item);
      URL.revokeObjectURL(urls.get(i));
      urls.delete(i);
      if (loaded === i) loaded = -1;
      if (i === at && playing) startSound();
      return;
    }
    broken.add(i);
    if (i === at) {
      elapsed = 0;
      show();
    }
  }
  on('loadedmetadata', () => {
    if (loaded === at && elapsed > 0.3) audio.currentTime = elapsed;
    show();
  });
  on('error', () => { if (loaded >= 0 && audio.getAttribute('src')) soundFailed(loaded); });
  on('ended', () => { if (playing && loaded === at) next(); });

  // On to the next track (the end of the album: stop, back at the start)
  function next() {
    if (at === tracks.length - 1) {
      pause();
      go(0);
      return;
    }
    go(at + 1);
  }

  // A tick a few times a second while playing: the time goes on (a sound's: as it plays), and
  // a track without one goes on to the next when its few seconds are up
  function tick() {
    if (hasSound(at)) {
      if (loaded === at) elapsed = audio.currentTime;
    } else {
      elapsed += TICK_MS / 1000;
      if (elapsed >= TRACK_SECONDS) {
        next();
        return;
      }
    }
    show();
  }
  function play() {
    if (!tracks.length || playing) return;
    playing = true;
    timer = setInterval(tick, TICK_MS);
    startSound();
    show();
  }
  function pause() {
    playing = false;
    clearInterval(timer);
    audio.pause();
    show();
  }

  playBtn.addEventListener('click', () => {
    if (playing) pause();
    else {
      unlock();
      play();
    }
  });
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
    tracks, names, sounds, things, at, onPick: (i) => { go(i); unlock(); play(); }, onArrange,
    onSound: onSetSound && ((i) => {
      pause();
      openSoundEditor({ trackName: names[i], sound: sounds[i], onSave: (sound) => onSetSound(tracks[i].item, sound) });
    }),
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
    get audio() { return audio; },
    destroy() {
      if (playing) wasPlaying.set(player.id, { elapsed, at: Date.now() });
      clearInterval(timer);
      listening.abort();
      audio.pause();
      if (loaded >= 0) audio.removeAttribute('src');
      for (const url of urls.values()) URL.revokeObjectURL(url);
      view.remove();
    },
  };
}

// ☰ Tracks: the track list. Tap one to play it; ♪ gives it a sound (onSound(i), if it can).
function openTrackList({ tracks, names, sounds, things, at, onPick, onArrange = null, onSound = null }) {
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
    if (onSound) {
      const soundBtn = document.createElement('button');
      soundBtn.type = 'button';
      soundBtn.className = sounds[i] ? 'cd-track__sound has-sound' : 'cd-track__sound';
      soundBtn.textContent = sounds[i] ? (sounds[i].recorded ? '🎙' : '♪') : '＋♪';
      soundBtn.setAttribute('aria-label', sounds[i] ? `Change the sound of ${names[i]} (${sounds[i].name})` : `Add a sound to ${names[i]}`);
      soundBtn.addEventListener('click', () => { close(); onSound(i); });
      li.append(soundBtn);
    } else if (sounds[i]) {
      name.textContent = `♪ ${names[i]}`;
    }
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
