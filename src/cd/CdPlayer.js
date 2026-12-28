// A CD player on the screen, seen from above: the disc under a clear lid, a little screen
// and the buttons. Its songs (cd/songs.js) play one after another: ▶ plays (the disc spins),
// ⏮ ⏭ go back and on. Under the player: the album art and the song playing. ☰ Songs lists
// them, to play one, add, rename, move or delete songs. Its letters are the album's booklet
// (booklet.js). With Reduce Motion the disc doesn't spin.
//
// A CD put in a box (a copy, cd/songs.js) plays in a small player of its own: openBoxCd.
import { cdOf, createDisc, createArt } from './CdDesign.js';
import { openBooklet } from './booklet.js';
import { lettersOf } from '../storage/collection.js';
import { plural } from '../binder/layout.js';
import { createSticker } from '../decor/stickers.js';
import { isLight } from '../decor/colorWheel.js';
import { openSoundEditor } from './SoundEditor.js';
import { songsOf, songView, newSong, cleanSongName, SONG_NAME_MAX, boxCdOf } from './songs.js';

export const TRACK_SECONDS = 6; // how long a song without a sound on this phone "plays"
const TICK_MS = 250;

// The song you were on in each player (so it's still there when the player is drawn again)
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
// The CD player on the screen now: { player (its id), engine, songs() } (the song list plays
// songs on it, and lists its songs: it's drawn again after each change)
let current = null;

const pad2 = (n) => String(n).padStart(2, '0');
const clock = (seconds) => `${Math.floor(seconds / 60)}:${pad2(Math.floor(seconds % 60))}`;

// ---------- Playing ----------

// Plays a list of songs ({ name, sound } each, see songView): one after another, to the end of
// the album. key: which player (where it was is remembered). onShow(): draw it again.
// reread(i): the song's sound again, after onReloadSounds() (Safari can lose a saved sound).
function createEngine({ key, songs, onShow, onReloadSounds = null, reread = null }) {
  let at = Math.min(lastTrack.get(key) ?? 0, Math.max(0, songs.length - 1));
  let playing = false;
  let timer = 0;
  let elapsed = 0; // seconds into this song
  const sounds = songs.map((s) => s.sound);
  const broken = new Set(); // songs whose sound this phone can't play
  const hasSound = (i) => !!sounds[i] && !broken.has(i);
  sharedAudio ??= Object.assign(new Audio(), { preload: 'auto' });
  const audio = sharedAudio;
  const listening = new AbortController(); // (its listeners go when this player goes)
  const on = (type, listener) => audio.addEventListener(type, listener, { signal: listening.signal });
  let unlocked = false;
  const urls = new Map(); // song → its sound's address (let go when the player goes)
  let loaded = -1; // the song whose sound is in the audio player
  const length = (i) => (hasSound(i) ? (loaded === i && Number.isFinite(audio.duration) ? audio.duration : 0) : TRACK_SECONDS);

  function go(index) {
    if (!songs.length) return;
    at = (index + songs.length) % songs.length;
    lastTrack.set(key, at);
    elapsed = 0;
    audio.pause();
    if (playing) startSound();
    onShow();
  }

  // The song's sound into the audio player (if it has one), from `elapsed`, playing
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
  // else the song goes by silently
  const retried = new Set();
  async function soundFailed(i) {
    const blob = sounds[i]?.audio;
    if (onReloadSounds && reread && blob && !retried.has(i) && !(await blob.slice(0, 1).arrayBuffer().then(() => true, () => false))) {
      retried.add(i);
      await onReloadSounds();
      sounds[i] = reread(i);
      URL.revokeObjectURL(urls.get(i));
      urls.delete(i);
      if (loaded === i) loaded = -1;
      if (i === at && playing) startSound();
      return;
    }
    broken.add(i);
    if (i === at) {
      elapsed = 0;
      onShow();
    }
  }
  on('loadedmetadata', () => {
    if (loaded === at && elapsed > 0.3) audio.currentTime = elapsed;
    onShow();
  });
  on('error', () => { if (loaded >= 0 && audio.getAttribute('src')) soundFailed(loaded); });
  on('ended', () => { if (playing && loaded === at) next(); });

  // On to the next song (the end of the album: stop, back at the start)
  function next() {
    if (at === songs.length - 1) {
      pause();
      go(0);
      return;
    }
    go(at + 1);
  }

  // A tick a few times a second while playing: the time goes on (a sound's: as it plays), and
  // a song without one goes on to the next when its few seconds are up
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
    onShow();
  }
  function play() {
    if (!songs.length || playing) return;
    playing = true;
    timer = setInterval(tick, TICK_MS);
    startSound();
    onShow();
  }
  function pause() {
    playing = false;
    clearInterval(timer);
    audio.pause();
    onShow();
  }

  return {
    get at() { return at; },
    get playing() { return playing; },
    get elapsed() { return elapsed; },
    audio,
    hasSound,
    length,
    go,
    play,
    pause,
    toggle() {
      if (playing) pause();
      else {
        unlock();
        play();
      }
    },
    back() { go(elapsed > 1.5 ? at : at - 1); }, // (like a real one: first back to the start)
    pick(i) {
      go(i);
      unlock();
      play();
    },
    // Drawn again straight after it was playing: play on
    playOn() {
      const before = wasPlaying.get(key);
      wasPlaying.delete(key);
      if (before && Date.now() - before.at < PLAY_ON_MS && songs.length) {
        elapsed = before.elapsed;
        play();
      }
    },
    destroy() {
      if (playing) wasPlaying.set(key, { elapsed, at: Date.now() });
      playing = false;
      clearInterval(timer);
      listening.abort();
      audio.pause();
      if (loaded >= 0) audio.removeAttribute('src');
      for (const url of urls.values()) URL.revokeObjectURL(url);
    },
  };
}

// The little screen and buttons, drawn for where the engine is
function drawScreen(view, engine, songs, missing) {
  const $ = (sel) => view.querySelector(sel);
  const at = engine.at;
  const song = songs[at];
  const count = songs.length;
  $('.cd-player__number').textContent = count ? `${pad2(at + 1)}/${pad2(count)}` : '--/--';
  $('.cd-player__name').textContent = song ? `${engine.hasSound(at) ? '♪ ' : ''}${song.name}` : 'No songs';
  $('.cd-player__time').textContent = `${engine.playing ? '▶' : '❚❚'} ${clock(engine.elapsed)}`;
  const total = engine.length(at);
  $('.cd-player__bar span').style.width = `${total ? Math.min(100, (engine.elapsed / total) * 100) : 0}%`;
  $('.cd-player').classList.toggle('is-playing', engine.playing);
  const playBtn = $('.cd-player__play');
  playBtn.textContent = engine.playing ? '❚❚' : '▶';
  playBtn.setAttribute('aria-label', engine.playing ? 'Pause' : 'Play');
  for (const b of [playBtn, $('.cd-player__prev'), $('.cd-player__next')]) b.disabled = !count;
  const now = $('.cd-now');
  now.hidden = !song;
  if (song) {
    $('.cd-now__number').textContent = `Song ${at + 1} of ${count}`;
    $('.cd-now__name').textContent = song.name;
    const away = engine.hasSound(at) ? '' : missing(at);
    $('.cd-now__away').textContent = away;
    $('.cd-now__away').hidden = !away;
  }
}

const PLAYER_HTML = `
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
      <button class="cd-player__button cd-player__prev" type="button" aria-label="Previous song">⏮</button>
      <button class="cd-player__button cd-player__play" type="button" aria-label="Play">▶</button>
      <button class="cd-player__button cd-player__next" type="button" aria-label="Next song">⏭</button>
    </div>
    <span class="cd-player__stickers"></span>
  </div>`;

const NOW_HTML = `
  <div class="cd-now" aria-live="polite">
    <span class="cd-now__art"></span>
    <span class="cd-now__words">
      <span class="cd-now__number"></span>
      <span class="cd-now__name"></span>
      <span class="cd-now__away"></span>
    </span>
  </div>`;

// The player's body: its color, the disc, the stickers; the buttons play the engine
function setUpPlayer(view, cd, engine) {
  const body = view.querySelector('.cd-player');
  body.style.setProperty('--cd-color', cd.color);
  body.classList.toggle('cd-player--light', isLight(cd.color, 150));
  const disc = createDisc(cd);
  disc.classList.add('cd-player__disc');
  view.querySelector('.cd-player__well').append(disc);
  view.querySelector('.cd-player__stickers').append(...cd.stickers.map(createSticker));
  view.querySelector('.cd-player__play').addEventListener('click', () => engine.toggle());
  view.querySelector('.cd-player__prev').addEventListener('click', () => engine.back());
  view.querySelector('.cd-player__next').addEventListener('click', () => engine.go(engine.at + 1));
}

// ---------- The CD player on the screen ----------

// onSongs(change): changes the CD's songs (change(list of song items) → the new list) and saves
// them; null: they can't be changed here. onReloadSounds() reads sounds that can't be read any
// more again from storage. marks.who(userId): a friend's { name } (a shared CD). The rest as in
// mountGacha.
export function mountCd(root, player, { toolbarEnd = null, notice = null, fadeIn = true, onShelf = null, onEditBox = null, onNewLetter = null, onEditLetter = null, onSongs = null, onReloadSounds = null, marks = null } = {}) {
  const cd = cdOf(player);
  const items = songsOf(player);
  const songs = items.map(songView);
  const letters = lettersOf(player);
  const missing = (i) => missingText(items[i], player, marks);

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
    <div class="cd-stage">${PLAYER_HTML}</div>
    ${NOW_HTML}
    <div class="cd-actions">
      <p class="cd-actions__hint" aria-live="polite"></p>
      <div class="cd-actions__buttons">
        <button class="toolbar__action cd-actions__booklet" type="button"></button>
        <button class="toolbar__action cd-actions__songs" type="button">☰ Songs</button>
        <button class="toolbar__action cd-actions__letter" type="button">✉ Letter</button>
      </div>
    </div>
  `;
  const $ = (sel) => view.querySelector(sel);
  $('.toolbar__title').textContent = player.name; // plain text, never HTML
  if (toolbarEnd) $('.toolbar').lastElementChild.replaceWith(toolbarEnd);
  if (notice) $('.toolbar').after(notice);
  $('.cd-now__art').append(createArt(cd, player.name));

  const hint = $('.cd-actions__hint');
  function show() {
    drawScreen(view, engine, songs, missing);
    const count = songs.length;
    if (!count) hint.textContent = onSongs ? 'No songs yet! Tap ☰ Songs to add one.' : 'No songs yet.';
    else hint.textContent = engine.playing ? `Playing · ${plural(count, 'song')}` : `Press ▶ to play · ${plural(count, 'song')}`;
    $('.cd-actions__booklet').textContent = `📖 Booklet (${letters.length})`;
  }
  const engine = createEngine({
    key: player.id,
    songs,
    onShow: () => show(),
    onReloadSounds,
    reread: (i) => songView(songsOf(player)[i] ?? {}, i).sound,
  });
  setUpPlayer(view, cd, engine);

  const bookletBtn = $('.cd-actions__booklet');
  bookletBtn.addEventListener('click', () => openBooklet({
    cd, name: player.name, letters, things: { cards: player.cards ?? {}, merch: player.merch ?? {} }, from: bookletBtn, onNewLetter, onEditLetter,
  }));
  const songsBtn = $('.cd-actions__songs');
  songsBtn.addEventListener('click', () => openSongList({
    title: `Songs on “${player.name}”`,
    getSongs: () => (current?.player === player.id ? current.songs() : items), // (drawn again after a change: the new ones)
    playing: () => (current?.player === player.id ? current.engine.at : -1),
    onPick: (i) => { if (current?.player === player.id) current.engine.pick(i); },
    onChange: onSongs && (async (change) => {
      if (current?.player === player.id) current.engine.pause();
      await onSongs(change);
    }),
    missing: (song) => missingText(song, player, marks),
    returnFocus: songsBtn,
  }));
  const letterBtn = $('.cd-actions__letter');
  letterBtn.hidden = !onNewLetter;
  letterBtn.addEventListener('click', () => onNewLetter?.());
  $('.toolbar__shelf').hidden = !onShelf;
  $('.toolbar__shelf').addEventListener('click', () => onShelf?.());
  $('.toolbar__edit').hidden = !onEditBox;
  $('.toolbar__edit').addEventListener('click', () => onEditBox?.());

  root.replaceChildren(view);
  const me = { player: player.id, engine, songs: () => songsOf(player) };
  current = me;
  show();
  engine.playOn();

  return {
    get page() { return 0; },
    get lastPage() { return 0; },
    play: engine.play,
    pause: engine.pause,
    get track() { return engine.at; },
    get playing() { return engine.playing; },
    get audio() { return engine.audio; },
    destroy() {
      engine.destroy();
      if (current === me) current = null;
      view.remove();
    },
  };
}

// What's said for a song without a sound on this phone (a friend added it: it's on theirs)
function missingText(song, player, marks) {
  const who = song?.addedBy && song.addedBy !== player.shared?.meId ? marks?.who?.(song.addedBy) : null;
  return who ? `🎵 This song is on ${who.name}'s phone` : '🎵 No sound for this song on this phone';
}

// ---------- ☰ Songs ----------

// The song list. Tap one to play it (onPick(i)). With onChange(change) (see mountCd's onSongs),
// songs can be added (＋ Add song: a file or your voice), renamed (✎), moved (↑ ↓), given
// another sound (♪) and deleted (🗑). getSongs(): the songs now (drawn again after each change).
export function openSongList({ title = 'Songs', getSongs, playing = () => -1, onPick, onChange = null, missing = () => '', returnFocus = null }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'workshop cd-tracks';
  dialog.setAttribute('aria-labelledby', 'cd-tracks-title');
  dialog.innerHTML = `
    <header class="workshop__header">
      <h2 id="cd-tracks-title" class="workshop__title"></h2>
      <button class="workshop__close" type="button" aria-label="Close">✕</button>
    </header>
    <ol class="cd-tracks__list"></ol>
    <p class="workshop__error" role="alert" hidden></p>
    <footer class="workshop__footer">
      <button class="workshop__primary cd-tracks__add" type="button">＋ Add song</button>
    </footer>
  `;
  const $ = (sel) => dialog.querySelector(sel);
  $('.workshop__title').textContent = title; // plain text, never HTML
  const list = $('.cd-tracks__list');
  const errorEl = $('.workshop__error');
  let renaming = null; // the id of the song being renamed
  let renameText = null; // (what's typed, kept if the list is drawn again)

  const close = () => {
    dialog.close();
    dialog.remove();
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
  };
  // Make a change and save it, then draw the list again. Changes wait their turn (a quick
  // second tap isn't lost). Rejects if it couldn't be saved (after saying so), so a sound
  // window can stay open. afterSave(): just before drawing again, when it worked.
  let queue = Promise.resolve();
  function change(fn, focusAfter = null, afterSave = null) {
    if (!onChange) return Promise.resolve();
    const run = queue.then(async () => {
      errorEl.hidden = true;
      try {
        await onChange(fn);
      } catch (err) {
        errorEl.textContent = 'That couldn\'t be saved. Try again.';
        errorEl.hidden = false;
        draw();
        throw err;
      }
      afterSave?.();
      if (dialog.isConnected) draw(focusAfter);
    });
    queue = run.catch(() => {});
    return run;
  }
  const quietly = (promise) => promise.catch(() => {}); // (a button: the list says what went wrong)
  const byId = (id, fn) => (songs) => songs.map((s) => (s.id === id ? fn(s) : s));

  function draw(focusAfter = null) {
    const songs = getSongs();
    const at = playing();
    list.replaceChildren();
    if (!songs.length) {
      const li = document.createElement('li');
      li.className = 'cd-tracks__empty';
      li.textContent = onChange ? 'No songs yet. Tap ＋ Add song to choose a music file or record your voice.' : 'No songs yet.';
      list.append(li);
    }
    songs.forEach((song, i) => {
      const view = songView(song, i);
      const li = document.createElement('li');
      li.className = 'cd-song';
      li.dataset.song = view.id;
      if (renaming === view.id) {
        li.append(renameForm(view));
        list.append(li);
        return;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = i === at ? 'cd-track is-current' : 'cd-track';
      const number = document.createElement('span');
      number.className = 'cd-track__number';
      number.textContent = pad2(i + 1);
      const words = document.createElement('span');
      words.className = 'cd-track__words';
      const name = document.createElement('span');
      name.className = 'cd-track__name';
      name.textContent = `${view.sound ? (view.sound.recorded ? '🎙 ' : '♪ ') : ''}${view.name}`;
      words.append(name);
      if (!view.sound) {
        const away = document.createElement('span');
        away.className = 'cd-track__away';
        away.textContent = missing(song);
        words.append(away);
      }
      btn.append(number, words);
      btn.setAttribute('aria-label', `Play ${view.name}`);
      if (i === at) btn.setAttribute('aria-current', 'true');
      btn.addEventListener('click', () => { close(); onPick(i); });
      li.append(btn);
      if (onChange) {
        const tools = document.createElement('span');
        tools.className = 'cd-song__tools';
        const tool = (label, text, cls, onClick, disabled = false) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `cd-song__tool ${cls}`;
          b.textContent = text;
          b.setAttribute('aria-label', label);
          b.disabled = disabled;
          b.addEventListener('click', onClick);
          tools.append(b);
        };
        tool(`Rename ${view.name}`, '✎', 'cd-song__rename', () => { renaming = view.id; renameText = null; draw(); });
        tool(`Move ${view.name} up`, '↑', 'cd-song__up', () => quietly(change((list) => move(list, view.id, -1), `[data-song="${view.id}"] .cd-song__up`)), i === 0);
        tool(`Move ${view.name} down`, '↓', 'cd-song__down', () => quietly(change((list) => move(list, view.id, 1), `[data-song="${view.id}"] .cd-song__down`)), i === songs.length - 1);
        tool(view.sound ? `Change the sound of ${view.name} (${view.sound.name})` : `Give ${view.name} a sound`, view.sound ? '♪' : '＋♪', view.sound ? 'cd-song__sound has-sound' : 'cd-song__sound', () => {
          openSoundEditor({
            trackName: view.name,
            sound: view.sound,
            canRemove: false,
            onSave: async (sound) => {
              if (sound) await change(byId(view.id, (s) => ({ ...s, sound })));
            },
          });
        });
        tool(`Delete ${view.name}`, '🗑', 'cd-song__delete', () => {
          if (!confirm(`Delete the song “${view.name}”?`)) return;
          quietly(change((list) => list.filter((s) => s.id !== view.id)));
        });
        li.append(tools);
      }
      list.append(li);
    });
    if (focusAfter) {
      const el = list.querySelector(focusAfter);
      (el && !el.disabled ? el : list.querySelector(focusAfter.replace(/ \.cd-song__\w+$/, ' .cd-track')))?.focus({ preventScroll: true });
    }
  }

  function renameForm(view) {
    const form = document.createElement('form');
    form.className = 'cd-song__name-form';
    const input = document.createElement('input');
    input.type = 'text';
    input.name = 'song-name';
    input.maxLength = SONG_NAME_MAX;
    input.value = renameText ?? view.name;
    input.addEventListener('input', () => { renameText = input.value; });
    input.setAttribute('aria-label', 'Song name');
    const ok = document.createElement('button');
    ok.type = 'submit';
    ok.className = 'toolbar__action';
    ok.textContent = 'Save';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'workshop__secondary';
    cancel.textContent = 'Cancel';
    form.append(input, ok, cancel);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const name = cleanSongName(input.value);
      if (!name || name === view.name) {
        renaming = null;
        renameText = null;
        draw(`[data-song="${view.id}"] .cd-song__rename`);
        return;
      }
      ok.disabled = true;
      // (the box stays open if it couldn't be saved)
      quietly(change(byId(view.id, (s) => ({ ...s, name })), `[data-song="${view.id}"] .cd-song__rename`, () => { renaming = null; renameText = null; }))
        .then(() => { ok.disabled = false; });
    });
    cancel.addEventListener('click', () => {
      renaming = null;
      renameText = null;
      draw(`[data-song="${view.id}"] .cd-song__rename`);
    });
    queueMicrotask(() => {
      input.focus();
      input.select();
    });
    return form;
  }

  const addBtn = $('.cd-tracks__add');
  addBtn.hidden = !onChange;
  addBtn.addEventListener('click', () => openSoundEditor({
    trackName: 'a new song',
    title: 'Add a song',
    canRemove: false,
    onSave: async (sound) => {
      if (!sound) return;
      await change((list) => [...list, newSong(sound)], '.cd-song:last-child .cd-track');
    },
  }));
  $('.workshop__close').addEventListener('click', close);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    if (renaming) {
      renaming = null;
      draw();
      return;
    }
    close();
  });
  dialog.addEventListener('click', (event) => { if (event.target === dialog) close(); });
  draw();
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

// The songs with one moved up (by -1) or down (by 1)
function move(list, id, by) {
  const from = list.findIndex((s) => s.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= list.length) return list;
  const out = [...list];
  [out[from], out[to]] = [out[to], out[from]];
  return out;
}

// ---------- A CD in a box ----------

// A small player for a CD in a box (item: the thing on the box's bottom, cd/songs.js). Its
// songs can be played, not changed (it's a copy of a CD on your shelf, or a friend's gift).
// onReloadSounds() as in mountCd (the box's sounds); item's songs get their sounds back then.
export function openBoxCd(item, from = null, { onReloadSounds = null } = {}) {
  const cd = boxCdOf(item);
  const songs = cd.songs;
  const dialog = document.createElement('dialog');
  dialog.className = 'workshop cd-mini';
  dialog.setAttribute('aria-labelledby', 'cd-mini-title');
  dialog.innerHTML = `
    <header class="workshop__header">
      <h2 id="cd-mini-title" class="workshop__title"></h2>
      <button class="workshop__close" type="button" aria-label="Close">✕</button>
    </header>
    <div class="cd-mini__body">
      ${PLAYER_HTML}
      ${NOW_HTML}
      <button class="toolbar__action cd-mini__songs" type="button">☰ Songs</button>
    </div>
  `;
  const $ = (sel) => dialog.querySelector(sel);
  $('.workshop__title').textContent = `💿 ${cd.name}`; // plain text, never HTML
  $('.cd-now__art').append(createArt(cd, cd.name));
  const engine = createEngine({
    key: `box-cd:${item.id}`,
    songs,
    onShow: () => drawScreen(dialog, engine, songs, () => '🎵 No sound for this song on this phone'),
    onReloadSounds,
    reread: (i) => boxCdOf(item).songs[i]?.sound ?? null,
  });
  setUpPlayer(dialog, cd, engine);
  const songsBtn = $('.cd-mini__songs');
  songsBtn.hidden = !songs.length;
  songsBtn.addEventListener('click', () => openSongList({
    title: `Songs on “${cd.name}”`,
    getSongs: () => songs.map((s) => ({ ...s, kind: 'song' })),
    playing: () => engine.at,
    onPick: (i) => engine.pick(i),
    missing: () => '🎵 No sound for this song on this phone',
    returnFocus: songsBtn,
  }));

  const close = () => {
    engine.destroy();
    dialog.close();
    dialog.remove();
    if (from?.isConnected) from.focus({ preventScroll: true });
  };
  $('.workshop__close').addEventListener('click', close);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener('click', (event) => { if (event.target === dialog) close(); });
  drawScreen(dialog, engine, songs, () => '');
  document.body.append(dialog);
  dialog.showModal();
  return { dialog, engine, close };
}
