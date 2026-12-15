// "A new version is here": the app checks when it starts and when you come back to it
// (on iPhone the Home Screen app is only paused when you leave it, so it would keep showing
// the old version). The deployed version is in version.txt; this one in src/version.js.
import { VERSION } from '../version.js';

const CHECK_GAP = 60 * 1000; // (not more often than this)

// A different version is out (never when this one isn't deployed)
export const isNewer = (current, latest) => current !== 'dev' && !!latest && latest !== current;

const latestVersion = async () => (await (await fetch('version.txt', { cache: 'no-store' })).text()).trim();

export function watchForUpdates({ current = VERSION, fetchLatest = latestVersion, onNewer = showUpdateBar } = {}) {
  if (current === 'dev') return;
  let told = false;
  let last = 0;
  const check = async () => {
    if (told || document.hidden || Date.now() - last < CHECK_GAP) return;
    last = Date.now();
    try {
      if (isNewer(current, await fetchLatest())) {
        told = true;
        onNewer();
      }
    } catch { /* offline: try again later */ }
  };
  document.addEventListener('visibilitychange', check);
  check();
}

// A bar at the bottom: tap Update to load the new version
export function showUpdateBar() {
  if (document.querySelector('.update-bar')) return;
  const bar = document.createElement('div');
  bar.className = 'update-bar';
  bar.setAttribute('role', 'status');
  bar.innerHTML = '<span>A new version of Pocket Fandom is here.</span><button type="button" class="update-bar__go">Update</button><button type="button" class="update-bar__later" aria-label="Later">✕</button>';
  bar.querySelector('.update-bar__go').addEventListener('click', () => location.reload());
  bar.querySelector('.update-bar__later').addEventListener('click', () => bar.remove());
  document.body.append(bar);
}
