// A CD track's sound: an audio file from your phone, or your voice recorded in the app.
// Saved on the track's thing on the CD's bottom: item.sound = { audio: Blob, name, recorded }.
// It stays on your phone (and goes along in a gift); it isn't shared with friends (Together).
//
// A sound can come from someone else (a gift), so it must really be audio: its first bytes
// are checked, and it's kept with the type those bytes say.

export const SOUND_MAX_BYTES = 20 * 1024 * 1024; // a long song is a few MB
export const RECORD_MAX_SECONDS = 180;
export const SOUND_NAME_MAX = 60;

// The kinds of audio we accept, told apart by their first bytes
const text = (bytes, at, word) => [...word].every((c, i) => bytes[at + i] === c.charCodeAt(0));
export function soundType(bytes) {
  if (!bytes || bytes.length < 12) return null;
  if (text(bytes, 4, 'ftyp')) return 'audio/mp4'; // m4a, voice memos, iPhone recordings
  if (text(bytes, 0, 'ID3')) return 'audio/mpeg'; // mp3 with tags
  if (bytes[0] === 0xff && (bytes[1] & 0xf6) === 0xf0) return 'audio/aac'; // aac (ADTS)
  if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return 'audio/mpeg'; // mp3
  if (text(bytes, 0, 'RIFF') && text(bytes, 8, 'WAVE')) return 'audio/wav';
  if (text(bytes, 0, 'OggS')) return 'audio/ogg';
  if (text(bytes, 0, 'fLaC')) return 'audio/flac';
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return 'audio/webm'; // Chrome/Android recordings
  return null;
}
export const SOUND_TYPES = ['audio/mp4', 'audio/mpeg', 'audio/aac', 'audio/wav', 'audio/ogg', 'audio/flac', 'audio/webm'];
export const isSoundBlob = (value) => value instanceof Blob && SOUND_TYPES.includes(value.type);

// A track's sound, if it has a real one
export function soundOf(item) {
  const sound = item?.sound;
  if (!sound || !isSoundBlob(sound.audio)) return null;
  return { audio: sound.audio, name: cleanName(sound.name) || 'Sound', recorded: sound.recorded === true };
}

const cleanName = (name) => String(name ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, SOUND_NAME_MAX); // eslint-disable-line no-control-regex

// Bytes → a sound Blob of the type they really are, or null
export function bytesToSound(bytes) {
  const type = soundType(bytes);
  return type ? new Blob([bytes], { type }) : null;
}

// An audio file you chose → { audio, name, recorded: false }, or throws Error(what's wrong)
export async function readSoundFile(file) {
  if (!file || !file.size) throw new Error('That file is empty.');
  if (file.size > SOUND_MAX_BYTES) throw new Error(`That file is too big (the most is ${SOUND_MAX_BYTES / 1024 / 1024} MB).`);
  const audio = bytesToSound(new Uint8Array(await file.arrayBuffer()));
  if (!audio) throw new Error('That isn\'t a kind of audio file this can play (try MP3, M4A, WAV or AAC).');
  return { audio, name: cleanName(file.name.replace(/\.[a-z0-9]{1,5}$/i, '')) || 'Sound', recorded: false };
}

// A data URL (in a gift) → a sound Blob, or null if it isn't really audio we accept
export function dataUrlToSound(url) {
  if (typeof url !== 'string') return null;
  const match = /^data:audio\/[a-z0-9.+-]+;base64,([A-Za-z0-9+/]*={0,2})$/.exec(url);
  if (!match) return null;
  try {
    const raw = atob(match[1]);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return bytesToSound(bytes);
  } catch {
    return null;
  }
}

// ---------- Recording ----------

export const canRecord = () => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

// Starts recording from the microphone (the phone asks first). Returns
// { stop() → Promise<{ audio, name, recorded: true }>, cancel(), seconds() }.
// onLimit() is called if it stops by itself (RECORD_MAX_SECONDS).
export async function startRecording({ onLimit = null } = {}) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported?.(t));
  const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks = [];
  recorder.addEventListener('dataavailable', (event) => { if (event.data.size) chunks.push(event.data); });
  const started = Date.now();
  const ended = new Promise((resolve) => recorder.addEventListener('stop', resolve, { once: true }));
  const release = () => stream.getTracks().forEach((t) => t.stop());
  recorder.start();
  const limit = setTimeout(() => { if (recorder.state === 'recording') { recorder.stop(); onLimit?.(); } }, RECORD_MAX_SECONDS * 1000);
  return {
    seconds: () => (Date.now() - started) / 1000,
    async stop() {
      clearTimeout(limit);
      if (recorder.state === 'recording') recorder.stop();
      await ended;
      release();
      const audio = bytesToSound(new Uint8Array(await new Blob(chunks).arrayBuffer()));
      if (!audio) throw new Error('The recording didn\'t work. Try again.');
      const when = new Date(started);
      return { audio, name: `Voice ${when.getHours()}:${String(when.getMinutes()).padStart(2, '0')}`, recorded: true };
    },
    cancel() {
      clearTimeout(limit);
      if (recorder.state === 'recording') recorder.stop();
      release();
    },
  };
}
