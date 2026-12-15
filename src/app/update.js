// "A new version is here": the app checks when it starts and when you come back to it
// (on iPhone the Home Screen app is only paused when you leave it, so it would keep showing
// the old version). The deployed version is in version.txt; this one in src/version.js.
import { VERSION } from '../version.js';

const CHECK_GAP = 60 * 1000; // (not more often than this)
const AGAIN_AFTER = 60 * 60 * 1000; // ✕ on the bar: say it again after an hour

// A different version is out (never when this one isn't deployed; a version is a commit id)
export const isNewer = (current, latest) => current !== 'dev' && /^[0-9a-f]{7,40}$/.test(latest ?? '') && latest !== current;

// (The offline helper leaves version.txt alone: it's always asked of the server.)
async function latestVersion() {
  const response = await fetch('version.txt', { cache: 'no-store' });
  if (!response.ok) throw new Error(`version.txt: ${response.status}`);
  return (await response.text()).trim();
}

export function watchForUpdates({ current = VERSION, fetchLatest = latestVersion, onNewer = showUpdateBar } = {}) {
  if (current === 'dev') return;
  let toldAt = -Infinity;
  let last = -Infinity;
  const check = async () => {
    if (document.hidden || Date.now() - last < CHECK_GAP || Date.now() - toldAt < AGAIN_AFTER) return;
    last = Date.now();
    try {
      if (isNewer(current, await fetchLatest())) {
        toldAt = Date.now();
        onNewer();
      }
    } catch { /* offline: try again later */ }
  };
  document.addEventListener('visibilitychange', check);
  check();
}

// A bar at the bottom: tap Update to load the new version. (?fresh: the offline helper waits
// for the new files, even on a slow network, instead of using the copy it kept.)
export function showUpdateBar() {
  if (document.querySelector('.update-bar')) return;
  const bar = document.createElement('div');
  bar.className = 'update-bar';
  bar.setAttribute('role', 'status');
  bar.innerHTML = '<span>A new version of Pocket Fandom is here.</span><button type="button" class="update-bar__go">Update</button><button type="button" class="update-bar__later" aria-label="Later">✕</button>';
  bar.querySelector('.update-bar__go').addEventListener('click', () => {
    const url = new URL(location.href);
    url.searchParams.set('fresh', '1');
    location.replace(url);
  });
  bar.querySelector('.update-bar__later').addEventListener('click', () => bar.remove());
  document.body.append(bar);
}
