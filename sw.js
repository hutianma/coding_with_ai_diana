// Lets Pocket Fandom open without the internet, like an app on the Home Screen.
//
// Online, the newest files always come first (so an update shows as soon as it's out); a
// copy of each is kept on the phone. Offline, or when the network takes too long (over 4
// seconds), the copy is used. Every file the app uses is saved when it's first opened, so
// parts you haven't opened yet work offline too.
//
// FILES must list every file of the app (tests/app-test.html checks it), except the
// Chinese font pieces in src/fonts: there are too many to download up front, so each is
// saved the first time a title needs it. Changing this file
// is what makes phones fetch the list again.
const CACHE = 'pocket-fandom-v1';
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'src/app/install.js',
  'src/app/links.js',
  'src/app/qr.js',
  'src/app/update.js',
  'src/binder/Binder.js',
  'src/binder/CoverDesign.js',
  'src/binder/CoverEditor.js',
  'src/binder/PageFlip.js',
  'src/binder/Sleeve.js',
  'src/binder/Warehouse.js',
  'src/binder/furTexture.js',
  'src/binder/layout.js',
  'src/binder/paging.js',
  'src/box/Box.js',
  'src/box/BoxDesign.js',
  'src/box/BoxEditor.js',
  'src/box/letter.js',
  'src/cards/Card.js',
  'src/cards/CardBack.js',
  'src/cards/CardViewer.js',
  'src/cards/imageUrls.js',
  'src/cd/CdDesign.js',
  'src/cd/CdPlayer.js',
  'src/cd/SoundEditor.js',
  'src/cd/booklet.js',
  'src/cd/songs.js',
  'src/cd/sound.js',
  'src/cloud.js',
  'src/config.js',
  'src/data/sampleBinder.js',
  'src/decor/StickerLayer.js',
  'src/decor/background.js',
  'src/decor/christmas.js',
  'src/decor/colorWheel.js',
  'src/decor/crayon.js',
  'src/decor/crumple.js',
  'src/decor/daily.js',
  'src/decor/editorTabs.js',
  'src/decor/ephemera.js',
  'src/decor/noiseBitmaps.js',
  'src/decor/paperTextures.js',
  'src/decor/patterns.js',
  'src/decor/pens.js',
  'src/decor/stickerPalette.js',
  'src/decor/stickers.js',
  'src/decor/theme.js',
  'src/gacha/Gacha.js',
  'src/gacha/GachaDesign.js',
  'src/gacha/capsule.js',
  'src/gift/GiftWorkshop.js',
  'src/gift/Unboxing.js',
  'src/gift/giftBox.js',
  'src/gift/giftCloud.js',
  'src/gift/giftCrypto.js',
  'src/gift/giftFile.js',
  'src/journal/JournalEditor.js',
  'src/journal/JournalPage.js',
  'src/main.js',
  'src/merch/Badge.js',
  'src/merch/CardSleeve.js',
  'src/merch/ItaBag.js',
  'src/merch/ItaBagWorkshop.js',
  'src/merch/MerchWorkshop.js',
  'src/merch/Polaroid.js',
  'src/merch/SleeveWorkshop.js',
  'src/merch/charmSwing.js',
  'src/merch/motion.js',
  'src/merch/shaker.js',
  'src/merch/viewMerch.js',
  'src/storage/collection.js',
  'src/storage/db.js',
  'src/storage/ids.js',
  'src/styles/app.css',
  'src/styles/base.css',
  'src/styles/binder.css',
  'src/styles/box.css',
  'src/styles/cardsleeve.css',
  'src/styles/cd.css',
  'src/styles/coverparts.css',
  'src/styles/decor.css',
  'src/styles/fonts.css',
  'src/styles/gacha.css',
  'src/styles/gift.css',
  'src/styles/itabag.css',
  'src/styles/journal.css',
  'src/styles/merch.css',
  'src/styles/shelf.css',
  'src/styles/sleeve.css',
  'src/styles/themes.css',
  'src/styles/titles.css',
  'src/styles/together.css',
  'src/styles/viewer.css',
  'src/styles/workshop.css',
  'src/together/News.js',
  'src/together/Reactions.js',
  'src/together/Together.js',
  'src/together/api.js',
  'src/together/live.js',
  'src/together/push.js',
  'src/together/slot.js',
  'src/together/sync.js',
  'src/together/talk.js',
  'src/version.js',
  'src/workshop/Cropper.js',
  'src/workshop/MyCards.js',
  'src/workshop/SignaturePad.js',
  'src/workshop/Workshop.js',
  'src/workshop/crop.js',
  'src/workshop/imageTools.js',
  'src/workshop/pickPhotos.js',
];
const SLOW_MS = 4000;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // (fresh copies, not ones the browser kept)
    await cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // (old copies of the app go; the number on the app's icon stays: 'pf-badge', see oneMore)
    for (const name of await caches.keys()) if (name !== CACHE && name !== 'pf-badge') await caches.delete(name);
    await self.clients.claim();
  })());
});

// Each page uses one version of the app: if the page itself came from the copy (slow or no
// network), its files come from the copy too, so new and old files are never mixed
const fromCopy = new Set(); // pages (client ids) that came from the copy
const freshClients = new Set(); // pages (client ids) opened right after an update (?fresh)

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  // Only the app's own files (not the server for gifts and Together, not other sites here)
  const scope = new URL(self.registration.scope);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  // Which version is out (update.js): always the server's answer, never a copy
  if (url.pathname === `${scope.pathname}version.txt`) return;
  event.respondWith(request.mode === 'navigate' ? openPage(event, url, scope) : getFile(event));
});

// The app's page is kept as index.html (whatever is after ? or #)
const isAppPage = (url, scope) => url.pathname === scope.pathname || url.pathname === `${scope.pathname}index.html`;

async function openPage(event, url, scope) {
  const key = isAppPage(url, scope) ? 'index.html' : event.request;
  // Just updated (?fresh): wait for the new files, however slow the network (the copy only
  // if there's no network at all)
  const fresh = url.searchParams.has('fresh');
  if (fresh && event.resultingClientId) freshClients.add(event.resultingClientId);
  const response = await networkFirst(event, key, { ignoreSearch: true, wait: fresh });
  if (response.fromCopy && event.resultingClientId) fromCopy.add(event.resultingClientId);
  return response.response;
}

async function getFile(event) {
  if (freshClients.has(event.clientId)) return (await networkFirst(event, event.request, { wait: true })).response;
  if (fromCopy.has(event.clientId)) {
    const copy = await (await caches.open(CACHE)).match(event.request);
    if (copy) return copy;
  }
  return (await networkFirst(event, event.request)).response;
}

// Online: the newest file (and keep a copy). Offline or slow: the copy.
async function networkFirst(event, key, { ignoreSearch = false, wait = false } = {}) {
  const cache = await caches.open(CACHE);
  // Ask the server every time whether a file changed (not the browser's own copy, which
  // GitHub lets it keep for 10 minutes): an update shows as soon as it's out. (A file that
  // didn't change comes back as a tiny "not modified".)
  const fresh = event.request.mode === 'navigate'
    ? new Request(event.request.url, { cache: 'no-cache', credentials: 'same-origin' })
    : new Request(event.request, { cache: 'no-cache' });
  const fromNetwork = fetch(fresh).then((response) => {
    if (response.ok && response.type === 'basic') {
      const copy = response.clone();
      event.waitUntil(cache.put(key, copy).catch(() => {}));
    }
    return response;
  });
  fromNetwork.catch(() => {}); // (when the copy was used, a network failure afterwards is fine)
  const saved = () => cache.match(key, { ignoreSearch });
  const slow = wait ? new Promise(() => {}) : new Promise((resolve) => setTimeout(resolve, SLOW_MS, 'slow'));
  try {
    const first = await Promise.race([fromNetwork, slow]);
    if (first !== 'slow') return { response: first, fromCopy: false };
    const copy = await saved(); // slow network: the copy if there is one, else keep waiting
    return copy ? { response: copy, fromCopy: true } : { response: await fromNetwork, fromCopy: false };
  } catch {
    const copy = await saved();
    if (copy) return { response: copy, fromCopy: true };
    throw new Error('offline');
  }
}

// ---------- Notifications from friends (M25, supabase/functions/together-push) ----------

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data?.json() ?? {}; } catch { /* plain text: the default words below */ }
  const title = String(data.title || 'Pocket Fandom').slice(0, 60);
  const body = String(data.body || 'Your friends added something.').slice(0, 200);
  const binder = /^[0-9a-f-]{36}$/.test(data.binder ?? '') ? data.binder : null;
  event.waitUntil(Promise.all([
    self.registration.showNotification(title, { body, icon: 'icons/icon-192.png', tag: binder ?? 'together', renotify: true, data: { binder } }), // (a newer one replaces it, and still alerts)
    oneMore(), // (the number on the app's icon, where phones show one)
  ]));
});

// One more on the app's icon. The app sets it to what you haven't seen yet when it opens
// (src/together/push.js, same place), so this goes on from there.
async function oneMore() {
  let n = 0;
  try {
    const cache = await caches.open('pf-badge');
    n = Math.min(999, (Number(await (await cache.match('badge-count'))?.text()) || 0) + 1);
    await cache.put('badge-count', new Response(String(n)));
  } catch { /* (no storage: at least a dot) */ }
  try {
    await (n ? self.navigator.setAppBadge?.(n) : self.navigator.setAppBadge?.());
  } catch { /* (this phone shows no number) */ }
}

// Tapping it opens the app in that binder (or brings the open app forward and tells it)
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const binder = event.notification.data?.binder ?? null;
  const scope = self.registration.scope;
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const app = open.find((client) => client.url.startsWith(scope));
    if (app) {
      await app.focus().catch(() => {});
      app.postMessage({ together: binder });
      return;
    }
    await self.clients.openWindow(binder ? `${scope}?together=${binder}` : scope);
  })());
});
