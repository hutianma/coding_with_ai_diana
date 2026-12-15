// Lets Pocket Fandom open without the internet, like an app on the Home Screen.
//
// Online, the newest files always come first (so an update shows as soon as it's out); a
// copy of each is kept on the phone. Offline, or when the network takes too long (over 4
// seconds), the copy is used. Every file the app uses is saved when it's first opened, so
// parts you haven't opened yet work offline too.
//
// FILES must list every file of the app (tests/app-test.html checks it). Changing this file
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
  'src/app/qr.js',
  'src/binder/Binder.js',
  'src/binder/CoverDesign.js',
  'src/binder/CoverEditor.js',
  'src/binder/PageFlip.js',
  'src/binder/Shelf.js',
  'src/binder/Sleeve.js',
  'src/binder/coverTemplates.js',
  'src/binder/furTexture.js',
  'src/binder/layout.js',
  'src/binder/paging.js',
  'src/cards/Card.js',
  'src/cards/CardBack.js',
  'src/cards/CardViewer.js',
  'src/cards/imageUrls.js',
  'src/cloud.js',
  'src/config.js',
  'src/data/sampleBinder.js',
  'src/decor/StickerLayer.js',
  'src/decor/background.js',
  'src/decor/christmas.js',
  'src/decor/crayon.js',
  'src/decor/daily.js',
  'src/decor/editorTabs.js',
  'src/decor/patterns.js',
  'src/decor/stickerPalette.js',
  'src/decor/stickers.js',
  'src/decor/theme.js',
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
  'src/styles/cardsleeve.css',
  'src/styles/decor.css',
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
  'src/together/Together.js',
  'src/together/api.js',
  'src/together/live.js',
  'src/together/sync.js',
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
    for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  // Only the app's own files (not the server for gifts and Together, not uploads)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(networkFirst(request, event));
});

async function networkFirst(request, event) {
  const cache = await caches.open(CACHE);
  const fromNetwork = fetch(request).then((response) => {
    if (response.ok && response.type === 'basic') {
      const copy = response.clone();
      event.waitUntil(cache.put(request.mode === 'navigate' ? 'index.html' : request, copy).catch(() => {}));
    }
    return response;
  });
  fromNetwork.catch(() => {}); // (when the copy was used, a network failure afterwards is fine)
  const saved = () => cache.match(request.mode === 'navigate' ? 'index.html' : request, { ignoreSearch: request.mode === 'navigate' });
  const slow = new Promise((resolve) => setTimeout(resolve, SLOW_MS, 'slow'));
  try {
    const first = await Promise.race([fromNetwork, slow]);
    if (first !== 'slow') return first;
    // Slow network: the copy if there is one, else keep waiting
    return (await saved()) ?? (await fromNetwork);
  } catch {
    const copy = await saved();
    if (copy) return copy;
    throw new Error('offline');
  }
}
