// A CD song's sound: choose an audio file from your phone, or record your voice; listen to
// it, or (canRemove) take it off. onSave(sound or null) must save it (cd/sound.js says what a
// sound is). title: the dialog's title (else "Sound for “trackName”").
import { readSoundFile, canRecord, startRecording, RECORD_MAX_SECONDS } from './sound.js';

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export function openSoundEditor({ trackName, title = null, sound = null, canRemove = true, onSave }) {
  let draft = sound;
  let recording = null; // while recording: startRecording()'s answer
  let timer = 0;
  let url = '';
  let busy = false;
  let closed = false;
  let starting = false; // (asking for the microphone)

  const dialog = document.createElement('dialog');
  dialog.className = 'workshop sound-editor';
  dialog.setAttribute('aria-labelledby', 'sound-editor-title');
  dialog.innerHTML = `
    <header class="workshop__header">
      <h2 id="sound-editor-title" class="workshop__title"></h2>
      <button class="workshop__close" type="button" aria-label="Close">✕</button>
    </header>
    <div class="sound-editor__body">
      <p class="sound-editor__now"></p>
      <audio class="sound-editor__audio" controls preload="metadata"></audio>
      <div class="sound-editor__buttons">
        <label class="toolbar__action sound-editor__choose">🎵 Choose file<input type="file" accept="audio/*,.mp3,.m4a,.wav,.aac" hidden></label>
        <button class="toolbar__action sound-editor__record" type="button">🎙 Record</button>
        <button class="toolbar__action sound-editor__remove" type="button">🗑 Remove</button>
      </div>
      <p class="sound-editor__error" role="alert"></p>
      <p class="sound-editor__note">Sounds stay on your phone and go along when you send this CD as a gift. They aren't shared with friends in Together.</p>
    </div>
    <footer class="workshop__footer">
      <button class="workshop__secondary sound-editor__cancel" type="button">Cancel</button>
      <button class="workshop__primary sound-editor__save" type="button">Save</button>
    </footer>
  `;
  const $ = (sel) => dialog.querySelector(sel);
  $('.workshop__title').textContent = title ?? `Sound for “${trackName}”`; // plain text, never HTML
  const player = $('.sound-editor__audio');
  const recordBtn = $('.sound-editor__record');
  const fileInput = $('.sound-editor__choose input');
  const showError = (message) => { $('.sound-editor__error').textContent = message; };

  function show() {
    if (url) URL.revokeObjectURL(url);
    url = draft ? URL.createObjectURL(draft.audio) : '';
    if (url) player.src = url;
    else player.removeAttribute('src');
    player.hidden = !draft;
    $('.sound-editor__now').textContent = draft
      ? `${draft.recorded ? '🎙' : '♪'} ${draft.name}`
      : 'No sound yet: choose a music file or record your voice.';
    $('.sound-editor__remove').hidden = !draft || !canRemove;
    $('.sound-editor__save').disabled = !draft && !canRemove; // (a song needs a sound)
    recordBtn.hidden = !canRecord();
  }

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    showError('');
    try {
      draft = await readSoundFile(file);
      show();
    } catch (err) {
      showError(err.message);
    }
  });

  function showRecording() {
    recordBtn.textContent = recording ? `■ Stop (${clock(recording.seconds())} / ${clock(RECORD_MAX_SECONDS)})` : '🎙 Record';
    recordBtn.classList.toggle('is-recording', !!recording);
    recordBtn.setAttribute('aria-pressed', String(!!recording));
  }
  // Stops recording and keeps what was recorded (false: it didn't work, and it says so)
  async function stopRecording() {
    clearInterval(timer);
    const was = recording;
    recording = null;
    showRecording();
    try {
      draft = await was.stop();
      show();
      return true;
    } catch (err) {
      showError(err.message);
      return false;
    }
  }
  recordBtn.addEventListener('click', async () => {
    showError('');
    if (recording) {
      await stopRecording();
      return;
    }
    if (starting) return; // (already asking for the microphone)
    starting = true;
    player.pause();
    let started;
    try {
      started = await startRecording({ onLimit: () => { if (recording) stopRecording(); } });
    } catch {
      starting = false;
      if (closed) return;
      showError('The microphone isn\'t allowed. You can allow it in your phone\'s settings for this site, or choose a file instead.');
      return;
    }
    starting = false;
    if (closed) { // (closed while the phone was asking about the microphone)
      started.cancel();
      return;
    }
    recording = started;
    timer = setInterval(showRecording, 250);
    showRecording();
  });

  $('.sound-editor__remove').addEventListener('click', () => {
    draft = null;
    showError('');
    show();
  });

  function close() {
    closed = true;
    clearInterval(timer);
    recording?.cancel();
    recording = null;
    player.pause();
    if (url) URL.revokeObjectURL(url);
    dialog.close();
    dialog.remove();
  }
  $('.sound-editor__save').addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    if (recording && !(await stopRecording())) {
      busy = false;
      return;
    }
    try {
      await onSave(draft);
      close();
    } catch {
      showError('That couldn\'t be saved. Try again.');
    } finally {
      busy = false;
    }
  });
  $('.workshop__close').addEventListener('click', close);
  $('.sound-editor__cancel').addEventListener('click', close);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });

  show();
  showRecording();
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}
