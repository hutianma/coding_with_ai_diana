// App entry point: load your cards and show the binder you last looked at (or the bookshelf).
import { createSampleBinder } from './data/sampleBinder.js';
import { mountBinder } from './binder/Binder.js';
import { watchForUpdates } from './app/update.js';
import { mountShelf } from './binder/Warehouse.js';
import { reloadSounds, loadCollection, newBinder, newBox, newGacha, newCd, isBox, isGacha, isCd, isBook, floorOf, lettersOf, saveNewBinder, deleteBinder, findCard, moveCard, saveCard, deleteCard, loadMerch, saveMerch, deleteMerch, saveBinderDesign, saveJournalPage, deleteJournalPage, isJournal, journalUses, saveGift } from './storage/collection.js';
import { mountBox } from './box/Box.js';
import { mountGacha } from './gacha/Gacha.js';
import { mountCd } from './cd/CdPlayer.js';
import { songsOf, needsSongs, songsFromTracks } from './cd/songs.js';
import { openBoxEditor } from './box/BoxEditor.js';
import { countThings, floorToShow } from './box/BoxDesign.js';
import { openJournalEditor } from './journal/JournalEditor.js';
import { newJournalPage } from './journal/JournalPage.js';
import { openCoverEditor } from './binder/CoverEditor.js';
import { askToKeepData, savingIsAvailable, remember, recall, onWrite } from './storage/db.js';
import { releaseImage } from './cards/imageUrls.js';
import { stickerImages } from './decor/stickers.js';
import { pickPhotosForNewCards, editCard } from './workshop/Workshop.js';
import { openMyCards, openMakeMenu, openChoiceMenu } from './workshop/MyCards.js';
import { openBadgeWorkshop, openPolaroidWorkshop } from './merch/MerchWorkshop.js';
import { openSleeveWorkshop } from './merch/SleeveWorkshop.js';
import { openItaBagWorkshop } from './merch/ItaBagWorkshop.js';
import { openGiftWorkshop } from './gift/GiftWorkshop.js';
import { openGiftFromFile, openGiftFromLink, inWeChat } from './gift/Unboxing.js';
import { readGiftLink } from './gift/giftCloud.js';
import { cloudReady } from './cloud.js';
import { watchShared, markSeen, untold, clearUntold, addCounts } from './together/sync.js';
import { onTalk } from './together/talk.js';
import { createTalkBar, openTalkSheet, patchTalkChips } from './together/Reactions.js';
import { setTalkSlot } from './together/slot.js';
import { createNewsBar, newsLines, newsSentence } from './together/News.js';
import { refreshPush, showBadge } from './together/push.js';
import { openShareSheet, openInviteSheet, openJoinSheet, openMembersSheet, openPasteSheet, openNotifySheet, readJoinLink, leaveOrStop, showToast, MAX_PEOPLE } from './together/Together.js';
import { myId, tellFriends, pushNews } from './together/api.js';
import { countCards } from './binder/layout.js';
import { loadTheme, applyTheme, currentTheme, THEMES } from './decor/theme.js';
import { useNoiseBitmaps } from './decor/noiseBitmaps.js';
import { findLink, inHomeScreenApp } from './app/links.js';
import { lightsMessage, openLightsMessage } from './decor/christmas.js';
import { loadBackground, openBackgroundEditor, describeBackground } from './decor/background.js';
import { startOfflineHelper, showInstallHint, openAppSheet } from './app/install.js';

const app = document.getElementById('app');
loadTheme();
loadBackground();

// Link options (handy for testing):
//   ?open   opens at page 1        ?page=3  opens at page 3
//   ?demo   shows the sample binder with placeholder cards and never touches saved data
const params = new URLSearchParams(location.search);
let startPage = 0; // rounded and kept in range by mountBinder
if (params.has('page')) startPage = Number(params.get('page')) || 1;
else if (params.has('open')) startPage = 1;

if (params.has('demo')) {
  mountBinder(app, createSampleBinder(), { startPage });
} else {
  start();
}

// On the Home Screen like an app: works offline, and a hint to add it (not in tests)
startOfflineHelper();
watchForUpdates(); // (only when deployed)
useNoiseBitmaps().catch(() => {}); // (textures as plain pictures: smoother when things grow or shrink)
// (?fresh: just updated, see update.js. Not kept in the address.)
if (params.has('fresh')) {
  const clean = new URLSearchParams(location.search);
  clean.delete('fresh');
  history.replaceState(null, '', location.pathname + (clean.size ? `?${clean}` : '') + location.hash);
}
if (!params.has('memory') && !params.has('demo')) showInstallHint();

async function start() {
  let collection;
  let merch = {};
  let merchProblem = false;
  try {
    [collection, merch] = await Promise.all([
      loadCollection(),
      // Badges, polaroids and sleeves failing to load shouldn't hide your cards
      loadMerch().catch(() => { merchProblem = true; return {}; }),
    ]);
  } catch (err) {
    showProblem(`Your saved cards couldn't be loaded. ${err.message ?? ''}`);
    return;
  }
  if (savingIsAvailable()) askToKeepData();
  const { binders, cards } = collection;
  let binder = binders.find((b) => b.id === recall('binder')) ?? binders[0]; // the open binder
  // A sleeve whose card was deleted while the sleeves couldn't be loaded: it'd be empty,
  // so it goes too (as it would have then)
  for (const sleeve of Object.values(merch)) {
    if (sleeve.kind !== 'sleeve' || cards[sleeve.cardId]) continue;
    try {
      await deleteMerch(binders, sleeve.id, merch);
      delete merch[sleeve.id];
    } catch { /* try again next time */ }
  }
  let view = null; // the open binder, or the bookshelf
  let onShelf = false;
  let showingSamples = false; // the sample binder is shown (you haven't made anything yet)

  // Open a binder (and remember it, to open it next time)
  function openBinder(chosen, page = 0, fadeIn = true) {
    if (chosen !== binder) newsShown = noNews();
    binder = chosen;
    remember('binder', binder.id);
    show(page, fadeIn);
    if (binder.shared) together.syncNow(binder); // see what friends added
  }

  // Draw the open binder. Until you've made something (a card, a journal page or a second
  // binder), show the sample cards with a hint.
  function show(page, fadeIn = false) {
    // (typing a message to friends: the keyboard comes back after the redraw)
    const typing = newsBar?.el.contains(document.activeElement) ? document.activeElement : null;
    view?.destroy();
    onShelf = false;
    const hasCards = Object.keys(cards).length > 0 || binders.length > 1 || binders.some((b) => b.pages.some(isJournal));
    showingSamples = !hasCards;
    let notice = null;
    if (!savingIsAvailable()) {
      notice = createNotice("Saving isn't working in this browser right now (private browsing?). Cards you make won't be kept. Try reloading the page.");
      notice.classList.add('notice--warning');
    } else if (merchProblem) {
      notice = createNotice("Your badges, polaroids and card sleeves couldn't be loaded. Try reloading the page.");
      notice.classList.add('notice--warning');
    } else if (!hasCards) {
      notice = createNotice('These are sample cards. Tap “＋ New” to make your own from your photos.');
    }
    // A binder shared with friends: how syncing is going, under the toolbar
    statusEl = null;
    if (newsBarFor !== binder) {
      newsBar = null;
      newsBarFor = null;
    }
    if (binder.shared && hasCards) {
      statusEl = createNotice('');
      statusEl.classList.add('notice--together');
      statusEl.setAttribute('role', 'status');
      showStatus();
      // What's new from friends (seen now), and "Tell your friends" for what you added (M25)
      if (!newsBar) {
        newsBar = createNewsBar(); // (one for as long as this binder is open: your message stays)
        newsBarFor = binder;
      }
      takeNews(binder, { found: binder.shared.unseen, inbox: binder.shared.inbox });
      renderNews({ keep: Boolean(typing) });
      const stack = document.createElement('div');
      stack.className = 'notice-stack';
      stack.append(...(notice ? [notice] : []), statusEl, newsBar.el);
      notice = stack;
    }
    // Until you've made a card, the sample cards are shown in your binder's own cover
    const shown = hasCards
      ? { ...binder, cards, merch }
      : { ...createSampleBinder(), name: binder.name, cover: binder.cover, coverColor: binder.coverColor };
    if (hasCards && (isGacha(binder) || isCd(binder))) {
      const cd = isCd(binder) ? binder : null;
      if (cd && needsSongs(cd)) upgradeCd(cd); // (made before songs: its tracks become songs)
      view = (cd ? mountCd : mountGacha)(app, shown, {
        fadeIn,
        toolbarEnd: createActions(),
        notice,
        onShelf: showBookshelf,
        onEditBox: editBox,
        onArrange: cd ? null : arrangeBox,
        onNewLetter: newLetter,
        onEditLetter: editLetter,
        onSongs: cd && ((change) => setSongs(cd, change)),
        onReloadSounds: () => reloadSounds(binder),
        marks: marksFor(binder),
      });
      together.follow(binder.shared ? binder : null);
      if (typing?.isConnected) typing.focus({ preventScroll: true });
      return;
    }
    if (hasCards && isBox(binder)) {
      view = mountBox(app, shown, {
        startOpen: page > 0,
        fadeIn,
        toolbarEnd: createActions(),
        notice,
        onShelf: showBookshelf,
        onEditBox: editBox,
        onArrange: arrangeBox,
        onNewLetter: newLetter,
        onEditLetter: editLetter,
        onReloadSounds: () => reloadSounds(binder),
        marks: marksFor(binder),
      });
      together.follow(binder.shared ? binder : null);
      if (typing?.isConnected) typing.focus({ preventScroll: true });
      return;
    }
    view = mountBinder(app, shown, {
      startPage: page,
      fadeIn,
      toolbarEnd: createActions(),
      notice,
      onEditCover: () => openCoverEditor({
        binder,
        cards,
        onSave: async (design) => {
          await saveBinderDesign(binder, design);
          show(0);
        },
      }),
      onEditJournal: hasCards ? editJournal : null,
      onShelf: showBookshelf,
      marks: hasCards ? marksFor(binder) : null,
    });
    together.follow(binder.shared ? binder : null); // friends' changes appear as they happen
    if (typing?.isConnected) typing.focus({ preventScroll: true });
  }

  // ---------- The bookshelf ----------

  // Draw the warehouse again (e.g. a friend's changes came in), but not in the middle of
  // dragging something or before the shutter is up: then once that's done
  let shelfLater = false;
  function refreshShelf() {
    if (view?.isBusy?.()) shelfLater = true;
    else showBookshelf();
  }

  // door: behind the roller shutter (when the app opens)
  function showBookshelf(door = false) {
    view?.destroy();
    together.follow(null);
    shelfLater = false;
    view = mountShelf(app, { binders, cards, current: binder, door: door === true, onIdle: () => { if (shelfLater && onShelf) showBookshelf(); }, onOpen: (chosen) => openBinder(chosen), onNew: makeBinder, onTheme: chooseTheme, onGift: chooseGift, onTogether: cloudReady() ? chooseTogether : null, onPaste: inHomeScreenApp() ? pasteFromClipboard : null, onDelete: deleteFromShelf });
    onShelf = true;
  }

  // ---------- Together (binders shared with friends) ----------

  const ctx = { binders, cards, merch };
  let statusEl = null; // the open shared binder's sync status
  const statuses = new Map(); // binder id → { state, err }

  function showStatus() {
    if (!statusEl || !binder.shared) return;
    const { state, err } = statuses.get(binder.id) ?? { state: 'synced' };
    const friends = (binder.shared.members ?? []).filter((m) => m.id !== binder.shared.meId).map((m) => m.name);
    const text = {
      syncing: '🤝 Syncing…',
      synced: friends.length ? `🤝 Up to date with ${friends.join(', ')}` : '🤝 Shared: invite friends with 🤝 on the shelf',
      offline: '🤝 Offline: your changes stay on this phone and go when you\'re back online.',
      error: `🤝 Couldn't sync just now. ${err?.message ?? ''} It tries again soon.`,
    }[state];
    if (!text) return;
    if (statusEl.textContent !== text) statusEl.textContent = text; // (screen readers hear changes only)
    statusEl.classList.toggle('notice--warning', state === 'offline' || state === 'error');
  }

  // ---------- What's new (M25) ----------

  let newsBar = null; // the open shared binder's news bar
  let newsBarFor = null; // (its binder)
  // Friends' news shown in it (until OK, or another binder is opened): { found, inbox }
  const noNews = () => ({ found: {}, inbox: [] });
  let newsShown = noNews();

  // Friends' news for the open binder: shown in its bar (one line per friend for what they
  // added), and seen (so the shelf's dot goes)
  function takeNews(which, { found = {}, inbox = [] } = {}) {
    if (!which.shared) return;
    for (const [who, counts] of Object.entries(found ?? {})) {
      const sum = addCounts(newsShown.found[who], counts);
      if (sum) newsShown.found[who] = sum;
    }
    newsShown.inbox = [...newsShown.inbox, ...(inbox ?? [])].slice(-6);
    markSeen(which).catch(() => {});
  }

  function renderNews({ keep = false } = {}) {
    if (!newsBar || !binder.shared) return;
    const which = binder;
    const friends = (which.shared.members ?? []).filter((m) => m.id !== which.shared.meId).map((m) => m.name);
    newsBar.render({
      lines: newsLines(which.shared, newsShown),
      untold: untold(which),
      friends,
      keep,
      onDismiss: () => {
        newsShown = noNews();
        renderNews();
      },
      onSkip: async () => {
        await clearUntold(which, untold(which));
        renderNews();
      },
      onSend: async (message) => {
        const counts = untold(which);
        if (!counts || !which.shared) return;
        const id = await tellFriends(which.shared.id, { counts, message });
        await clearUntold(which, counts); // (what you added meanwhile is still to tell)
        renderNews();
        showToast(`📣 Sent to ${friends.join(', ')}.`);
        if (id != null) pushNews(id); // (their lock screens, where they turned it on)
      },
    });
  }

  // Who added what in a shared binder (friends only: your own things have no dot)
  function marksFor(shown) {
    const shared = shown.shared;
    if (!shared) return null;
    const people = new Map((shared.members ?? []).filter((m) => m.id !== shared.meId).map((m) => [m.id, { name: m.name, color: m.color }]));
    const things = {};
    for (const [id, who] of Object.entries(shared.addedBy ?? {})) if (people.has(who)) things[id] = people.get(who);
    const pages = {};
    for (const page of shown.pages) if (people.has(page.addedBy)) pages[page.id] = people.get(page.addedBy);
    return {
      things,
      pages,
      who: (id) => people.get(id) ?? null, // (a friend, by id)
      // Reactions and comments (M26): a journal page's 💬, and the little counts
      onTalk: (target, button) => openTalkSheet(shown, target, { title: 'Comments on this page', returnFocus: button }),
      chips: (el) => patchTalkChips(el, shown),
    };
  }

  // Picking up a thing (or unfolding a letter) in the open shared binder: its emojis and
  // comments under it
  setTalkSlot((target) => {
    if (onShelf || !binder?.shared) return null;
    const [kind, id] = [target.slice(0, 4), target.slice(5)];
    const there = kind === 'item' ? Boolean(binder.shared.addedBy?.[id]) : binder.pages.some((page) => page.id === id);
    if (!there) return null; // (not in this binder on the server yet: nothing to react to)
    return createTalkBar(binder, target, { title: kind === 'item' ? 'Comments' : 'Comments on this letter' });
  });
  // Someone reacted or commented: the counts on what's shown
  onTalk((which) => {
    if (which === binder && !onShelf) patchTalkChips(app, which);
  });

  const together = watchShared({
    ctx,
    current: () => (onShelf ? null : binder),
    onStatus: (which, state, err) => {
      statuses.set(which.id, { state, err });
      if (which === binder && !onShelf) {
        showStatus();
        if (state === 'synced') renderNews(); // (you may have added something to tell about)
      }
      else if (state === 'error') showToast(`Couldn't sync “${which.name}”. ${err?.message ?? ''} It tries again later.`.trim());
    },
    onNews: (which, news) => {
      if (which === binder && !onShelf && newsBar) {
        // (from the binder itself: a redraw for the same sync may have shown them already)
        takeNews(which, { found: which.shared?.unseen, inbox: which.shared?.inbox });
        renderNews();
        return;
      }
      const sentence = newsSentence(newsLines(which.shared, news));
      if (sentence) showToast(`New in “${which.name}”: ${sentence}`);
      if (onShelf) refreshShelf(); // (its red dot)
    },
    onChanged: (changed) => {
      if (onShelf) refreshShelf();
      else if (changed === binder) show(view?.page ?? 0);
    },
    onEnded: (ended, why) => {
      showToast(why === 'signed-out'
        ? `This phone had to sign in again, so “${ended.name}” isn't shared with you here any more. Your copy stays; ask your friend for a new invite.`
        : `“${ended.name}” isn't shared any more. Your copy stays here.`);
      if (onShelf) refreshShelf();
      else if (ended === binder) show(view?.page ?? 0); // (no status line or dots any more)
    },
  });

  // 🤝 Share on the shelf: share the binder in the middle, or invite, sync, leave
  function chooseTogether(middle) {
    const paste = { value: 'paste', label: '🔗 Paste a link', note: 'an invite a friend sent you' };
    if (!middle) {
      openChoiceMenu({
        title: 'Together',
        options: [{ value: 'share', label: 'Share a binder with friends', note: 'choose a binder first', disabled: true }, paste],
        onChoose: () => pasteLink(),
      });
      return;
    }
    const shared = middle.shared;
    if (!shared) {
      openChoiceMenu({
        title: 'Together',
        options: [{ value: 'share', label: `Share “${middle.name}” with friends`, note: `fill it together, up to ${MAX_PEOPLE} people` }, paste],
        onChoose: (choice) => (choice === 'paste' ? pasteLink() : openShareSheet({ binder: middle, ctx, onShared: () => showBookshelf() })),
      });
      return;
    }
    const people = shared.members?.length || 1;
    const others = (shared.members ?? []).filter((m) => m.id !== shared.meId).map((m) => m.name);
    openChoiceMenu({
      title: `Together: “${middle.name}”`,
      options: [
        { value: 'invite', label: 'Invite a friend', note: `${people} of ${MAX_PEOPLE} people`, disabled: people >= MAX_PEOPLE },
        { value: 'who', label: 'Who\'s in', note: others.length ? `you and ${others.join(', ')}` : 'only you so far' },
        { value: 'sync', label: 'Sync now', note: 'changes also arrive by themselves' },
        { value: 'notify', label: '🔔 Notifications', note: 'when friends tell you what they added' },
        shared.owner
          ? { value: 'leave', label: 'Stop sharing', note: 'everyone keeps their own copy' }
          : { value: 'leave', label: 'Leave', note: 'you keep your own copy' },
        paste,
      ],
      onChoose: async (choice) => {
        if (choice === 'paste') pasteLink();
        else if (choice === 'invite') openInviteSheet({ binder: middle });
        else if (choice === 'notify') openNotifySheet({ binder: middle });
        else if (choice === 'who') openMembersSheet({ binder: middle, onSaved: () => { showToast('Saved: your friends will see it.'); if (onShelf) showBookshelf(); } });
        else if (choice === 'sync') {
          showToast('Syncing…');
          const result = await together.syncNow(middle);
          if (result && !result.ended) showToast(result.changed ? 'Synced: your friends\' changes are here.' : 'Synced: everything is up to date.');
          if (onShelf) showBookshelf();
        } else if (await leaveOrStop(middle)) {
          showToast(shared.owner ? `“${middle.name}” isn't shared any more.` : `You left “${middle.name}”. Your copy stays here.`);
          if (onShelf) showBookshelf();
        }
      },
    });
  }

  // An invite link (…#join=…): join the binder, then open it
  function joinFromLink(code, href = null) {
    openJoinSheet(code, {
      ctx,
      href,
      onJoined: (joined) => {
        openBinder(joined);
        showToast(`You joined “${joined.name}”!`);
      },
    });
  }

  // Choose the look of the app (Daily, Christmas…). In Daily, also your own background; at
  // Christmas, what the lights spell.
  function chooseTheme() {
    const now = currentTheme();
    const options = THEMES.map((t) => ({ value: t.value, label: t.label, note: t.value === now ? 'on now' : t.note }));
    if (now === 'daily') options.push({ value: 'background', label: '✎ Background', note: describeBackground() });
    if (now === 'christmas') options.push({ value: 'message', label: '✎ Lights message', note: lightsMessage() });
    options.push({ value: 'app', label: '📲 Get the app', note: 'on your Home Screen, and for friends' });
    openChoiceMenu({
      title: 'Theme',
      options,
      onChoose: (choice) => {
        if (choice === 'app') openAppSheet();
        else if (choice === 'background') openBackgroundEditor();
        else if (choice !== 'message') applyTheme(choice);
        // Saved: the decorations start again, spelling the new message
        // (keep: false — a theme you're only trying out stays a try)
        else openLightsMessage({ onSave: () => applyTheme('christmas', { keep: false }) });
      },
    });
  }

  // ---------- Gifts ----------

  // 🎁 Gift on the shelf: send the binder in the middle, or open a gift you got
  function chooseGift(middle) {
    const empty = !middle || (isBox(middle) ? countThings(middle) === 0 : countCards(middle) === 0 && !middle.pages.some(isJournal));
    openChoiceMenu({
      title: 'Gifts',
      options: [
        middle
          ? { value: 'send', label: `Send “${middle.name}” as a gift`, note: empty ? 'it\'s empty: add some cards first' : 'to a friend', disabled: empty }
          : { value: 'send', label: 'Send a binder as a gift', note: 'choose a binder first', disabled: true },
        { value: 'open', label: 'Open a gift', note: 'a gift file a friend sent you' },
        { value: 'paste', label: '🔗 Paste a link', note: 'a gift link a friend sent you' },
      ],
      onChoose: (choice) => {
        if (choice === 'send') openGiftWorkshop({ binder: middle, cards, merch });
        else if (choice === 'paste') pasteLink();
        else openGift();
      },
    });
  }

  // A gift you keep goes on the shelf and opens
  async function keepGift(gift) {
    const made = await saveGift(binders, gift, cards, merch);
    openBinder(made);
  }

  // Open a gift file
  function openGift() {
    openGiftFromFile({ onKeep: keepGift });
  }

  // A gift link (…#gift=…) opens the gift. The "#…" is taken out of the address first, so
  // reloading doesn't open it again (tapping the link does). Not in WeChat: there, "Open in
  // Safari" takes the address as it is, and must still carry the gift.
  // An invite link (#join=…) works the same way.
  function openGiftInLink() {
    const { hash, href } = location;
    if (!readGiftLink(hash) && readJoinLink(hash) === null) return;
    if (!inWeChat()) history.replaceState(null, '', location.pathname + location.search);
    openLink(hash, href);
  }

  // Open a gift (#gift=…) or an invite (#join=…). href: the whole link, if it was tapped.
  // False: it's neither.
  function openLink(hash, href = null) {
    const link = readGiftLink(hash);
    const code = link ? null : readJoinLink(hash);
    if (link) openGiftFromLink(link, { onKeep: keepGift, href });
    else if (code !== null) joinFromLink(code, href);
    else return false;
    return true;
  }

  // Paste a link a friend sent (how links get into the Home Screen app on iPhone)
  function pasteLink() {
    openPasteSheet({ onLink: (hash) => openLink(hash) });
  }
  // 🔗 Paste link at the top of the warehouse: straight from what you copied (iPhone asks
  // "Paste?" first), or else the sheet to paste it in
  async function pasteFromClipboard() {
    let copied = '';
    try {
      copied = await navigator.clipboard.readText();
    } catch { /* (not allowed, or nothing there) */ }
    const link = findLink(copied);
    if (!link || !openLink(link)) pasteLink();
  }
  addEventListener('hashchange', openGiftInLink); // a link tapped while the app is open

  // Something new on the shelf: a binder (pockets for photocards), a box (anything goes in),
  // a gacha machine (everything in it is a capsule) or a CD player (everything is a track)
  function makeBinder() {
    openChoiceMenu({
      title: 'New',
      options: [
        { value: 'binder', label: '📖 Binder', note: 'pockets for your photocards' },
        { value: 'box', label: '📦 Box', note: 'toss anything in: cards, merch, letters' },
        { value: 'gacha', label: '🥚 Gacha machine', note: 'turn the knob for a surprise capsule' },
        { value: 'cd', label: '💿 CD player', note: 'your cards are the tracks, letters the booklet' },
      ],
      onChoose: (choice) => (choice === 'binder' ? makeBook() : makeBox(choice)),
    });
  }

  // A new binder: design its cover (and choose its pockets), then open it
  function makeBook() {
    openCoverEditor({
      binder: newBinder({ name: 'New binder' }),
      cards,
      isNew: true,
      onSave: async ({ name, cover, layout }) => {
        const made = newBinder({ name, cover, layout });
        await saveNewBinder(binders, made);
        openBinder(made);
      },
    });
  }

  // ---------- Boxes ----------

  // A new box (or gacha machine, or CD player): decorate it, then open it
  function makeBox(kind = 'box') {
    const make = { gacha: newGacha, cd: newCd }[kind] ?? newBox;
    openBoxEditor({
      box: make({ name: { gacha: 'My gacha', cd: 'My CD' }[kind] ?? 'My box' }),
      cards,
      isNew: true,
      onSave: async ({ name, cover }) => {
        const made = make({ name, cover });
        await saveNewBinder(binders, made);
        openBinder(made);
      },
    });
  }

  function editBox() {
    openBoxEditor({
      box: binder,
      cards,
      onSave: async (design) => {
        await saveBinderDesign(binder, design);
        show(0);
      },
    });
  }

  // Put things in the box and move them around (the bottom of the box is a journal page;
  // in a gacha machine, each thing on it is a capsule)
  function arrangeBox() {
    openJournalEditor({
      page: floorToShow(binder),
      box: isGacha(binder) ? 'machine' : 'bottom',
      cards,
      merch,
      cds: binders.filter(isCd), // (a copy of one can go in a box)
      onSave: async (page) => {
        // (shown on the box's lining, but the bottom itself keeps its own paper)
        await saveJournalPage(binder, { ...page, paper: floorOf(binder).paper });
        show(1);
      },
    });
  }

  // A CD's songs (cd/songs.js), changed: change(songs) → the new list. In a shared CD, a new
  // song is marked as yours (so friends see whose phone its sound is on).
  async function setSongs(cd, change) {
    const floor = floorOf(cd);
    const before = songsOf(cd);
    const had = new Set(before.map((song) => song.id));
    let songs = change(before);
    if (cd.shared) songs = songs.map((song) => (had.has(song.id) || song.addedBy ? song : { ...song, addedBy: cd.shared.meId ?? myId() }));
    await saveJournalPage(cd, { ...floor, items: [...floor.items.filter((item) => item.kind !== 'song'), ...songs] });
    if (cd === binder && !onShelf) show(1);
  }

  // A CD made before songs (M27): tracks with a sound become songs, the rest leave the CD
  // (a card stays in its binder, merch in My stuff; see songsFromTracks for a shared CD)
  const upgrading = new Set();
  const movedNote = (moved, where) => `💿 CDs hold songs now: ${moved === 1 ? '1 card or piece of merch' : `${moved} cards and merch`} without a sound left ${where} (still in your binders and My stuff).`;
  // quiet: no notice and no redraw (when many are done at once). Returns how many left it.
  async function upgradeCd(cd, { quiet = false } = {}) {
    if (upgrading.has(cd.id)) return 0;
    upgrading.add(cd.id);
    const { floor, moved } = songsFromTracks(cd, { meId: cd.shared ? cd.shared.meId ?? myId() : null });
    try {
      await saveJournalPage(cd, floor);
    } catch {
      return 0;
    } finally {
      upgrading.delete(cd.id);
    }
    if (quiet) return moved;
    if (moved) showToast(movedNote(moved, `“${cd.name}”`));
    if (cd === binder && !onShelf) show(1);
    return moved;
  }

  // A letter folded up in the box (a journal page after the bottom)
  function newLetter() {
    openJournalEditor({
      page: newJournalPage(),
      box: 'letter',
      isNew: true,
      cards,
      merch,
      onSave: async (page) => {
        if (binder.shared) page.addedBy = binder.shared.meId ?? myId(); // (its dot for friends)
        await saveJournalPage(binder, page);
        show(1);
      },
    });
  }

  function editLetter(index) {
    const page = lettersOf(binder)[index];
    if (!page) return;
    openJournalEditor({
      page,
      box: 'letter',
      cards,
      merch,
      onSave: async (edited) => {
        await saveJournalPage(binder, edited);
        show(1);
      },
      onDelete: async () => {
        await deleteJournalPage(binder, page.id);
        show(1);
      },
    });
  }

  // 🗑 Delete under a binder or box on the shelf: ask first (one shared with friends: leave it,
  // or stop sharing it, as well), then delete it and draw the warehouse again
  let deleting = false; // (one at a time: tapping 🗑 again meanwhile does nothing)
  async function deleteFromShelf(chosen) {
    if (deleting) return;
    const box = isBox(chosen);
    const kind = isGacha(chosen) ? 'gacha machine' : isCd(chosen) ? 'CD player' : box ? 'box' : 'binder';
    // (its cards go into another binder: there has to be one)
    if (!binders.some((b) => b !== chosen && isBook(b))) {
      showToast(box ? `Make a binder first: the cards in this ${kind} need a binder to go to.` : 'It\'s your only binder, and your cards live in binders: make another binder first.');
      return;
    }
    const what = box
      ? 'The cards and things in it aren\'t deleted: they stay in your binders and My stuff. Its letters are deleted.'
      : 'Its photocards aren\'t deleted: they move to another binder. Its journal pages are deleted.';
    deleting = true;
    const wasShared = !!chosen.shared;
    const before = binder;
    try {
      /* eslint-disable no-alert */
      if (chosen.shared) {
        const how = chosen.shared.owner ? 'Stop sharing it with your friends (they keep their own copy)' : 'Leave it (your friends keep it)';
        if (!(await leaveOrStop(chosen, `Delete “${chosen.name}” from this phone? ${how}. ${what}`))) return;
      } else if (!confirm(`Delete the ${kind} “${chosen.name}”? ${what}`)) return;
      /* eslint-enable no-alert */
      binder = chosen;
      await removeBinder();
      showToast(`Deleted “${chosen.name}”.`);
    } catch (err) {
      binder = before;
      showToast(`${wasShared ? 'It isn\'t shared any more, but it couldn\'t be deleted' : 'Couldn\'t delete it'}. ${err.message ?? ''}`.trim());
      if (onShelf) showBookshelf();
    } finally {
      deleting = false;
    }
  }

  // Delete the open binder or box: its cards move to another binder (the first one left)
  async function removeBinder() {
    if (binder.shared) throw new Error('It\'s shared with friends: leave it or stop sharing first (🤝 Share on the shelf).');
    // (into a binder, not a box; not one shared with friends, if there's another)
    const books = binders.filter((b) => b !== binder && isBook(b));
    const keepIn = books.find((b) => !b.shared) ?? books[0];
    if (!keepIn) throw new Error('It\'s your only binder, and your cards live in binders. Make another binder first.');
    await deleteBinder(binder, keepIn);
    // Let go of the images on its cover and journal pages (they went with it)
    const journalItems = binder.pages.filter(isJournal).flatMap((page) => page.items);
    stickerImages([...(binder.cover?.stickers ?? []), ...journalItems]).forEach(releaseImage);
    if (binder.cover?.background?.image instanceof Blob) releaseImage(binder.cover.background.image);
    if (binder.cover?.art instanceof Blob) releaseImage(binder.cover.art); // (a CD's album art)
    const at = binders.indexOf(binder);
    if (at !== -1) binders.splice(at, 1); // (-1 would take the last one off instead)
    binder = keepIn;
    remember('binder', binder.id);
    showBookshelf();
  }

  // ---------- Journal pages ----------

  // A new journal page goes right after the page you're looking at (at the end while
  // the sample cards are shown: those pages aren't in your binder)
  function newJournal() {
    if (isBox(binder) && !showingSamples) {
      newLetter(); // in a box, a journal page is a letter
      return;
    }
    const insertAt = showingSamples ? binder.pages.length : view?.lastPage ?? 0;
    openJournalEditor({
      page: newJournalPage(),
      isNew: true,
      cards,
      merch,
      onSave: async (page) => {
        if (binder.shared) page.addedBy = binder.shared.meId ?? myId(); // (its dot for friends)
        show(await saveJournalPage(binder, page, insertAt));
      },
    });
  }

  function editJournal(index) {
    const page = binder.pages[index];
    if (!isJournal(page)) return;
    openJournalEditor({
      page,
      cards,
      merch,
      onSave: async (edited) => show(await saveJournalPage(binder, edited)),
      onDelete: async () => {
        await deleteJournalPage(binder, page.id);
        show(Math.min(index + 1, binder.pages.length));
      },
    });
  }

  function createActions() {
    const box = document.createElement('div');
    box.className = 'toolbar__actions';
    box.innerHTML = `
      <button class="toolbar__action" type="button" data-action="list">My stuff</button>
      <button class="toolbar__action toolbar__action--primary" type="button" data-action="new">＋ New</button>
    `;
    box.querySelector('[data-action="new"]').addEventListener('click', () => openMakeMenu(make));
    box.querySelector('[data-action="list"]').addEventListener('click', () => openMyStuff());
    return box;
  }

  function openMyStuff(tab) {
    openMyCards({
      cards,
      merch,
      tab,
      binders: binders.filter(isBook), // (cards can be moved between binders, not into a box)
      binderOf: (card) => findCard(binders, card.id)?.binder ?? null,
      onMove: moveToBinder,
      onEdit: (kind, item) => {
        if (kind === 'card') editCard(item, onSave);
        else if (item.kind === 'badge') openBadgeWorkshop({ existing: item, onSave: onSaveMerch });
        else if (item.kind === 'sleeve') openSleeveWorkshop({ existing: item, cards, onSave: onSaveMerch });
        else if (item.kind === 'itabag') openItaBagWorkshop({ existing: item, cards, merch, onSave: onSaveMerch });
        else openPolaroidWorkshop({ existing: item, onSave: onSaveMerch });
      },
      onDelete: (kind, item) => (kind === 'card' ? onDelete(item) : onDeleteMerch(item)),
      deleteNote: (kind, item) => {
        if (item.kind === 'itabag') return 'The things in it stay in your collection.';
        const count = kind === 'card' ? sleevesWith(item.id).length : 0;
        if (!count) return '';
        return count === 1 ? 'It\'s in a card sleeve, which will be deleted too.' : `It's in ${count} card sleeves, which will be deleted too.`;
      },
      onMake: (shelfTab) => make({ cards: 'card', badges: 'badge', polaroids: 'polaroid', sleeves: 'sleeve', itabags: 'itabag' }[shelfTab]),
    });
  }

  // Make something new: a photocard, badge, polaroid, card sleeve, ita bag or journal page
  // (or open a gift)
  function make(kind) {
    if (kind === 'journal') newJournal();
    else if (kind === 'gift') openGift();
    else if (kind === 'card') pickPhotosForNewCards(onSave);
    else if (kind === 'badge') openBadgeWorkshop({ onSave: onSaveMerch });
    else if (kind === 'sleeve') openSleeveWorkshop({ cards, onSave: onSaveMerch });
    else if (kind === 'itabag') openItaBagWorkshop({ cards, merch, onSave: onSaveMerch });
    else openPolaroidWorkshop({ onSave: onSaveMerch });
  }

  const SHELF_TABS = { badge: 'badges', polaroid: 'polaroids', sleeve: 'sleeves', itabag: 'itabags' };
  const sleevesWith = (cardId) => Object.values(merch).filter((m) => m.kind === 'sleeve' && m.cardId === cardId);

  // Badges, polaroids, sleeves and ita bags live in My stuff; after saving, show them there
  async function onSaveMerch(item, previous) {
    await saveMerch(item);
    if (previous) {
      if (previous.image !== item.image) releaseImage(previous.image);
      if (previous.caption !== item.caption) releaseImage(previous.caption);
    }
    merch[item.id] = item;
    redrawIfOnAPage(item.id);
    openMyStuff(SHELF_TABS[item.kind]);
  }

  async function onDeleteMerch(item) {
    const wasOnAPage = isOnAPage(item.id);
    await deleteMerch(binders, item.id, merch);
    releaseImage(item.image);
    releaseImage(item.caption);
    stickerImages(item.stickers ?? []).forEach(releaseImage);
    delete merch[item.id];
    if (wasOnAPage) show(view?.page ?? 0);
  }

  // Is it on a journal page of the open binder (so the binder needs drawing again)?
  const isOnAPage = (merchId) => journalUses([binder], (item) => item.merchId === merchId);

  // A journal page shows this badge / polaroid: draw the binder again so it's up to date
  function redrawIfOnAPage(merchId) {
    if (isOnAPage(merchId)) show(view?.page ?? 0);
  }

  // Save a new or edited card (a new one goes in the open binder). Then show the page it's
  // on, if it's in the open binder (an edited card may be in another one: stay here).
  async function onSave(card, previous) {
    const { binder: where, page } = await saveCard(binders, binder, card);
    if (previous) {
      releaseImage(previous.front); // the edited card has a new front image
      if (previous.signature !== card.signature) releaseImage(previous.signature);
    }
    cards[card.id] = card;
    show(where === binder ? page : view?.page ?? 0);
  }

  // Move a card into the next empty pocket of another binder
  async function moveToBinder(card, to) {
    const from = findCard(binders, card.id)?.binder;
    if (!from) throw new Error('This card isn\'t in a binder. Try reloading the page.');
    if (from === to) return;
    await moveCard(from, to, card.id);
    if (from === binder || to === binder) show(view?.page ?? 0);
  }

  // Deleting a card also deletes the sleeves it's in (My stuff says so first)
  async function onDelete(card) {
    const sleeves = sleevesWith(card.id);
    await deleteCard(binders, card.id, sleeves.map((m) => m.id), merch);
    for (const sleeve of sleeves) {
      stickerImages(sleeve.stickers).forEach(releaseImage);
      delete merch[sleeve.id];
    }
    releaseImage(card.front);
    releaseImage(card.signature);
    delete cards[card.id];
    show(view?.page ?? 0);
  }

  // The app opens in the warehouse, behind its roller shutter (?page, ?open or ?binder: in
  // the binder you had open)
  // A notification tapped (?together=<shared binder's id>, or a message from sw.js when the
  // app was open already): open that binder
  const sharedNamed = (id) => binders.find((b) => b.shared?.id === id) ?? null;
  const tapped = sharedNamed(params.get('together'));
  if (params.has('together')) {
    const url = new URL(location.href);
    url.searchParams.delete('together');
    history.replaceState(history.state, '', url.href); // (not again on reload)
  }
  navigator.serviceWorker?.addEventListener('message', (event) => {
    const which = typeof event.data?.together === 'string' ? sharedNamed(event.data.together) : null;
    if (!which) return;
    // (in the middle of something — a workshop, an editor, a sheet: it isn't interrupted)
    if (view?.isBusy?.() || document.querySelector('dialog[open]')) showToast(`New in “${which.name}”: open it to see.`);
    else if (onShelf || which !== binder) openBinder(which, 0);
  });
  // CDs made before songs (M27): their tracks become songs now (so the shelf counts them,
  // and a copy put in a box has them)
  const oldCds = binders.filter((b) => isCd(b) && needsSongs(b));
  if (oldCds.length) {
    Promise.all(oldCds.map((cd) => upgradeCd(cd, { quiet: true }))).then((counts) => {
      const moved = counts.reduce((sum, n) => sum + n, 0);
      if (moved) showToast(movedNote(moved, oldCds.length === 1 ? `“${oldCds[0].name}”` : 'your CDs'));
      if (onShelf) refreshShelf(); // (not while the shutter's going up)
      else if (oldCds.includes(binder)) show(1);
    });
  }
  let opened = null; // (syncs by itself as it opens)
  if (tapped) openBinder(opened = tapped, 0);
  else if (params.has('page') || params.has('open') || params.has('binder')) openBinder(opened = binder, startPage);
  else showBookshelf(true);
  // The number on the app's icon: what you haven't seen yet from friends (one for each line
  // their news bar would show), kept up to date as syncs bring news and you look at it. While
  // the app was closed (or away), notifications added to it: it's only set again once every
  // shared binder has synced, so news that hasn't arrived here yet isn't taken off.
  let badgeReady = false;
  const updateBadge = () => {
    if (badgeReady) showBadge(binders.reduce((n, b) => n + (b.shared ? newsLines(b.shared, { found: b.shared.unseen, inbox: b.shared.inbox }).length : 0), 0));
  };
  const catchUp = async (skip) => {
    badgeReady = false;
    const results = await Promise.all(binders.filter((b) => b.shared && b !== skip).map((b) => together.syncNow(b))); // see what friends added
    if (results.every(Boolean)) {
      badgeReady = true;
      updateBadge();
    }
  };
  let badgeTimer = null;
  onWrite((changes) => {
    if (!changes.some((change) => change.store === 'binders')) return;
    clearTimeout(badgeTimer);
    badgeTimer = setTimeout(updateBadge, 300);
  });
  catchUp(opened); // (the open binder syncs by itself, and what's new in it is seen)
  if (binders.some((b) => b.shared)) refreshPush();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) catchUp(onShelf ? null : binder); });
  addEventListener('online', () => { if (!badgeReady) catchUp(onShelf ? null : binder); });
  openGiftInLink();
}

function createNotice(text) {
  const p = document.createElement('p');
  p.className = 'notice';
  p.textContent = text;
  return p;
}

function showProblem(text) {
  const p = createNotice(text);
  p.setAttribute('role', 'alert');
  app.replaceChildren(p);
}
