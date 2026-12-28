// A CD's songs (M27). Each song is a name and a sound (cd/sound.js), kept in order on the CD's
// bottom (a journal page, see collection.js floorOf) as { id, kind: 'song', name, sound }.
// The bottom isn't drawn anywhere, so songs never show up as things on a page.
//
// Sounds stay on your phone and go along in gifts. Friends in Together get the names only
// (each phone keeps its own sounds, on the song with the same id).
//
// A CD can also be put in a box: a copy of it (its look and songs) as a thing on the box's
// bottom, { id, kind: 'cd', x, y, scale, rotation, cd: { name, color, art, disc, songs } },
// with songs [{ id, name, sound }]. Changing the CD on the shelf doesn't change the copy.
import { makeId } from '../storage/ids.js';
import { floorOf } from '../storage/collection.js';
import { soundOf } from './sound.js';
import { cdOf } from './CdDesign.js';

export const SONG_NAME_MAX = 60;

// A name as it's kept: no control characters, trimmed, not too long
export const cleanSongName = (name) => String(name ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, SONG_NAME_MAX); // eslint-disable-line no-control-regex

// The songs on a CD, in order
export const songsOf = (binder) => floorOf(binder).items.filter((item) => item.kind === 'song');

// A new song from a sound (its name: the sound's, e.g. the file's name, unless one is given)
export function newSong(sound, name = sound?.name) {
  const song = { id: makeId('song'), kind: 'song', name: cleanSongName(name) || 'Song' };
  if (sound) song.sound = sound;
  return song;
}

// A song as it's shown: { id, name, sound (or null: none on this phone) }
export function songView(song, i = 0) {
  return { id: song.id ?? `song:${i}`, name: cleanSongName(song.name) || `Song ${i + 1}`, sound: soundOf(song) };
}

// ---------- CDs made before songs ----------

// Before M27 a CD's tracks were cards and merch on its bottom (with a sound, or not).
// needsSongs: does this CD still have some?
const isOldTrack = (item) => item.kind === 'card' || item.kind === 'merch';
export const needsSongs = (binder) => floorOf(binder).items.some(isOldTrack);

// The CD's bottom with its old tracks turned into songs: one with a sound becomes a song
// (named after its sound); one without leaves the CD (the card itself stays in its binder, the
// merch in My stuff). In a shared CD every track becomes a song, as a friend's phone may have
// its sound. The song keeps the track's id, so its sound on each phone stays with it.
// nameOf(item): the name of a track's thing (for a shared track without a sound here).
// Returns { floor, moved: how many left the CD }.
export function songsFromTracks(binder, { shared = false, nameOf = () => '' } = {}) {
  const floor = floorOf(binder);
  let moved = 0;
  const items = floor.items.flatMap((item) => {
    if (!isOldTrack(item)) return [item];
    const sound = soundOf(item);
    if (!sound && !shared) {
      moved++;
      return [];
    }
    const song = { id: item.id ?? makeId('song'), kind: 'song', name: cleanSongName(sound?.name ?? nameOf(item)) || 'Song' };
    if (item.sound) song.sound = item.sound;
    if (item.addedBy) song.addedBy = item.addedBy;
    return [song];
  });
  return { floor: { ...floor, items }, moved };
}

// ---------- A CD in a box ----------

// A copy of a shelf CD, to put in a box (with new ids for its songs)
export function cdCopy(binder) {
  const look = cdOf(binder);
  return {
    name: binder.name,
    color: look.color,
    art: look.art,
    disc: look.disc,
    songs: songsOf(binder).map((song) => {
      const copy = { id: makeId('song'), name: cleanSongName(song.name) || 'Song' };
      if (song.sound) copy.sound = song.sound;
      return copy;
    }),
  };
}

// A CD in a box, filled in: { name, color, art, disc, stickers: [], songs: [{ id, name, sound }] }
export function boxCdOf(item) {
  const cd = item?.cd && typeof item.cd === 'object' ? item.cd : {};
  const look = cdOf({ cover: { color: cd.color, art: cd.art, disc: cd.disc } });
  return {
    ...look,
    stickers: [],
    name: cleanSongName(cd.name) || 'CD',
    songs: (Array.isArray(cd.songs) ? cd.songs : []).filter((s) => s && typeof s === 'object').map(songView),
  };
}

// ---------- Sounds that stay on this phone ----------

// Every sound on these pages, by the id of what it's on: { id → sound } (a song, an old track,
// or a song of a CD in a box)
export function soundsById(pages) {
  const sounds = new Map();
  for (const page of pages ?? []) {
    for (const item of page?.kind === 'journal' && Array.isArray(page.items) ? page.items : []) {
      if (item.id && item.sound) sounds.set(item.id, item.sound);
      if (item.kind === 'cd') for (const song of item.cd?.songs ?? []) if (song?.id && song.sound) sounds.set(song.id, song.sound);
    }
  }
  return sounds;
}

// The pages with those sounds put back where they were (on what has the same id)
export function withSounds(pages, sounds) {
  if (!sounds.size || !Array.isArray(pages)) return pages;
  const put = (thing) => (thing?.id && sounds.has(thing.id) ? { ...thing, sound: sounds.get(thing.id) } : thing);
  return pages.map((page) => (page?.kind === 'journal' && Array.isArray(page.items)
    ? {
      ...page,
      items: page.items.map((item) => {
        const done = put(item);
        return item.kind === 'cd' && Array.isArray(item.cd?.songs) ? { ...done, cd: { ...item.cd, songs: item.cd.songs.map(put) } } : done;
      }),
    }
    : page));
}
