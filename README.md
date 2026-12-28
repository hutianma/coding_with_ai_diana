# 💖 Pocket Fandom

**A personal fan-merch workshop.**
Turn the photos on your phone into your own digital fan merch (photocards, badges, polaroids), keep them in a 3D binder, and make pages pretty enough to share.

> *Working title, so the name may change.*
> **Status:** Phase 1 (single-player workshop) done (M0–M12); Phase 2 (making things with and for friends) started: gifts (M13) and gift links (M14) done.
> The binder with 3D page turning is live: <https://hutianma.github.io/coding_with_ai_diana/>

---

## 1. Why this exists

Fans love making, collecting and showing off merch: photocard binders, ita bags, journals, decorated toploaders. Today that happens with real paper and plastic, or with photo-editing apps that weren't made for it.

Pocket Fandom is a **workshop for one person first**:

- **Make** merch from your own photos, with the details fans care about (card backs, rounded corners, holo foil, signatures).
- **Collect & organize** it in a binder that feels real, with 3D page turns and plastic sleeves.
- **Play** with it: tilt cards to make them shine, flip them over, seal them in an envelope and unbox them.
- **Share** it: export binder pages as images or short page-flip videos for Xiaohongshu, Weibo or Instagram.

### Why single-player first?
A social platform needs creators *and* fans before it's fun: the cold-start problem. A tool that's fun **on your own** doesn't need anyone else to work.
The "social" part happens on platforms fans already use: they post what they made, and their friends ask *"what app is this?"*.
If people like it, sharing features grow step by step (see [§8 Later](#8-later-from-workshop-to-community)).

---

## 2. Core loop (Phase 1)

```
 Pick photos → Make merch → Put it in the binder / ita bag / journal → Decorate → Share
      ↑                                                                        │
      └────────────────────────── "I want to make more" ───────────────────────┘
```

---

## 3. Features

### 🛠️ Merch Workshop
| Item | Details |
|---|---|
| **Photocard** | 55 × 85 mm ratio, front + back design, rounded corners, finish (matte / glossy / holo), handwritten signature or text |
| **Badge (吧唧)** | Round badge with a glossy dome and colored rim; optional **流麻 (shaker) fill**: glitter, snow, stars, hearts, sakura or fine gold dust floating in liquid. The pieces fall with real gravity (also upside down), flutter as they sink, and scatter like a snow globe when you shake the phone or drag the badge |
| **Polaroid (拍立得)** | Instant-film print with a colored frame and a handwritten caption; **合拍** layouts put two photos side by side or top & bottom |
| **Stickers** | Cut-out stickers to decorate pages and covers (later) |
| **Acrylic stand** | Cut-out figure on a clear base (later, optional) |

### 📒 Collect & organize
- **Binder** (already built): pockets, plastic sleeve shine, 3D page turning by dragging or tapping.
- **Ita bag (痛包)** display: arrange badges and cards behind a clear window.
- **Journal (手账) pages:** free layout with stickers, washi tape and text.
- **DIY binder cover:** color, material, stickers, a photo window.
- **DIY card backs:** upload your own image for the back, or decorate it with stickers and text.

### ✨ Play
- Tap a card to lift it out and **flip it over** to see the back.
- **Tilt + glare** and **holo foil** that move with the mouse or the phone's tilt.
- **Unboxing mini-game:** seal cards in an envelope or album, then peel, open and reveal them.

### 📤 Share
- Export a binder page, ita bag or journal page as an **image**.
- Export a short **page-flip video/GIF**.
- Exports never include anything you didn't choose to show.

---

## 4. Roadmap

Each milestone (M#) is one branch, built and reviewed as described in [WORKFLOW.md](WORKFLOW.md).

### Phase 1: Single-player workshop

| Milestone | Goal | Done when… | Status |
|---|---|---|---|
| **M0: Setup** | App skeleton, auto-deploy to GitHub Pages | The page is live at a public link | ✅ Done |
| **M1: Binder** | Cover, binder pages, 2×2 pockets, placeholder cards | Looks like a binder on phone and computer | ✅ Done |
| **M2: Page turn** | 3D page flip with arrows and keyboard | Pages flip smoothly at 60 fps | ✅ Done |
| **M3: Drag to flip** | The page follows your finger, snaps or springs back | Feels natural on iPhone | ✅ Done |
| **M4: Photocard Workshop** | Pick photos → crop to 55:85 → design the back → saved on the device → appears in the binder | Make 6 cards, reload, and they're still in the binder | ✅ Done |
| **M5: Card effects** | Tap to lift and flip a card, tilt + glare, holo foil | Cards feel like real objects | ✅ Done |
| **M6: More merch** | Badges with 流麻 fills, polaroids with 合拍 layouts, the My stuff shelf (+ a prettier holo foil) | Make one of each from your photos | ✅ Done |
| **M7: DIY binder cover** | Material, color, name and font, a card window, stickers (built-in or your own images) | Design a cover, reload, and edit it again | ✅ Done |
| **M8: Journal page** | A paper page in the binder to arrange cards, badges, polaroids, stickers, washi tape and text freely | A page you'd be proud to show | ✅ Done |
| **M9: Card sleeves** | Pretty sleeves to show off a favourite card (toploaders, bunny fabric, plush animals, puffy leather, charms) | A card looks special on its own | ✅ Done |
| **M10: Binder library** | Many binders (e.g. one per group or member) on a shelf you swipe through and pull a binder from | Switching binders feels fun | ✅ Done |
| **M11: Themes** | A Theme switch on the shelf. Christmas (always dark, drifting snow, crayon trees, an alphabet wall of lights that spells your message, crayon stickers); a soft Korean-style Daily look (pen-doodle stickers, an earphone cord, little silver stars, our own bunny) with your own shelf background (a color or your photo, and a pattern); more cover colors, cover patterns and 8 cover templates | Switching the theme changes the whole app's mood | ✅ Done |
| **M12: Ita bag** | Bags we draw (tote, backpack, crossbody, mini heart) in our colors; arrange badges, cards and polaroids behind the clear window on a fabric insert (neatly in rows, or freely); charms on the handle; kept in My stuff | A bag you'd carry to a concert | ✅ Done |
| **Later** | DIY card backs (own image, stickers) · share/export images and videos · unboxing mini-game · how to show all your things in the app (e.g. a "my room" home screen) | — | ⬜ |

### Phase 2: Together (with friends)
Making things *with* and *for* a friend: a shared journal for the two of you, or a finished binder as a birthday present.

| Milestone | Goal | Done when… | Status |
|---|---|---|---|
| **M13: Gift** | 🎁 Gift on the shelf wraps one binder as a gift file (its cards, journal pages and the merch on them, photos included): To, From, a short message, wrapping paper and ribbon. Tap Wrap gift, then Send gift to share it with the phone's share sheet (AirDrop, WeChat as a *file*, email…). Cards' bigger original photos stay at home, so gifts stay small (60 MB at most). Your friend opens it with ＋ New → Open a gift, unwraps it (the bow comes undone, the lid lifts, the binder rises out with your note) and keeps it on their shelf, theirs to edit ("🎁 From …"). No server: photos go only from your phone to theirs. Damaged or unsafe files are refused. | A friend unwraps a binder you made | ✅ Done |
| **M14: Gift links** | Send a gift as a link instead of a file: Wrap gift locks the gift on your phone (a new key for every gift) and uploads only the locked bytes; Send link / Copy link shares a link your friend just taps, even in WeChat, to unwrap the gift. The key is only in the link (after the "#", never sent to any server), so nobody else, us included, can see the photos. Links work for 30 days, then the gift is deleted. "Save as file instead" still works. | A friend taps a link in WeChat and unwraps the gift | ✅ Done |
| **M15: Together, part 1** | 🤝 Share on the shelf shares a binder with up to 5 friends: your name and color (no email or password: each phone signs in by itself), then Invite sends a link (works for 7 days) your friend taps to join. Everyone's changes (cards, journal pages, cover, stickers) reach the others when they open the binder, come back to the app or tap Sync now, and a moment after their own changes. If two people change the same thing, the last one to sync wins; pages are merged one by one. Photos are uploaded privately: only the binder's members can see them. Leave (a friend) or Stop sharing (the owner: the binder and its photos are deleted from the server); everyone keeps their own copy. | Two phones decorate one binder | ✅ Done |
| **M15: Together, part 2** | Changes appear by themselves: the binder you have open listens to the server (Supabase Realtime), and checks every 30 seconds where that doesn't work. What a friend added (cards, merch, journal pages) has a dot in their color, and picking it up says "Added by Mina". 🤝 → Who's in lists everyone with their color; change your name and color there. Under the toolbar: up to date, syncing, or offline (you can keep going offline: changes stay on the phone and go when you're back). | You see a friend's card appear | ✅ Done |
| **M16: Home Screen app** | Pocket Fandom as an app on the Home Screen (a PWA, nothing to pay): its own icon (a little card sleeve), name and colors (manifest), works offline (sw.js keeps a copy of every file; online, the newest files come first), a hint to add it (the steps in Safari, Install on Android, "open in Safari" in WeChat), and 📲 Get the app (Theme menu) with a QR code to share it with friends. | Friends add it from a link or QR code and it opens like an app | ✅ Done |
| **M17: Cover glow-up** | Scrapbook looks for covers, learned from journaling (다꾸, 手帐) and collect-book decorating: kraft paper and linen materials; grid, lined, checkerboard and plaid paper; borders (washi tape, stitched, lace, gold corners); 13 scrapbook stickers you can layer (ticket stub, receipt, stamp, postmark, kraft label, torn note, pressed flower, film strip, paper clip, 4 washi tapes, also on journal pages and sleeves); 8 new templates with one theme each (Concert Diary, Kraft Scrapbook, Clear Collect Book, Cloud Deco, Tape Collage, Pressed Flowers, Grid Notebook, Plaid School). All drawn for this app. | A cover that looks like a decorated journal | ✅ Done |
| **M18: Cardboard box** | ＋ New asks: a binder or a box. A box is corrugated kraft cardboard with packing tape, a tear line and a shipping label (name and how many things are inside). Pull the tab along the tape (or tap) to tear it open; the flaps swing out. Inside, cards, merch and stickers lie on crinkle paper wherever you put them (✎ Arrange), and letters (journal pages) lie folded on top: tap one to unfold it. Decorate the outside: cardboard color, tape (kraft, clear, Fragile, hearts, stripes) and stickers, with new Fragile, This side up and Air mail labels. Cards made in a box also get a pocket in your first binder. Also: Chinese titles now have matching fonts (free OFL fonts, cut into small pieces so a phone downloads only the characters it shows). | Toss your things in a box and tear it open | ✅ Done |
| **M19: Little warehouse** | The bookshelf becomes a little warehouse. The app opens behind a roller shutter: push it up (or tap it) and it rolls up into its drum. Inside, on a steel rack with plywood boards against a painted block wall (in your background color), your binders stand side by side like books, spine out (name and number of cards on the spine; more cards, a fatter spine), and your boxes sit on the boards facing you with a label on the shelf's edge. Tap a binder to pull it off the shelf: the binders next to the gap fall over against their neighbour. Tap again: it turns to show its cover and opens. Hold one for half a second to pick it up and drag it to another spot (the others move over), or use ‹ Move ›; the order is kept on this phone. Reduce Motion: no shutter. | Pull up the shutter and arrange your shelves | ✅ Done |
| **M20: Realistic look** | Everything looks more like the real thing, all drawn in code (no photos). The open box has sloping inner walls lit from above, a soft shadow, scuffed corners and the corrugated cut edge along each flap. Its top flap opens right back like a lid, with the letters clipped inside it by a paperclip; cards and merch lie on the bottom. ✎ Edit chooses what the bottom is lined with: crinkle paper, bubble wrap or nothing. Tape gets a streak of light and a few crinkles; stickers a stuck-down shadow (your own sticker images get a white die-cut edge too). Photocards are rounded like real ones, with a thin white edge, a shadow right under them and, lying loose, a faint gloss. Binders get a rounded spine in their own color, a hinge groove and lit edges; the PU leather became matte leather (no shine, a fine grain), linen uneven threads, kraft paper light fibers. Opening a binder or a box is measured to be just as light as before. | Looks like you could pick it up | ✅ Done |
| **M21: Gacha machine** | ＋ New → Gacha machine. A glass dome full of capsules (one for each card, piece of merch and letter in it) on a colored stand with a name plate, a knob, a coin slot and a chute; on the shelf it stands facing you, like a box. Turn the knob (drag it round, or tap it): the capsules jiggle and one rolls out of the chute. Tap it and it twists open: a card or merch pops out into the viewer; a letter is crumpled into a paper ball, tap it to smooth it out. Each capsule comes out once, in a random order; when they've all been opened, ↻ Refill puts them back. Which ones you've opened is kept on your phone (friends sharing a machine each play their own). All capsules shows everything (opened ones as what they were); ＋ Fill puts cards and merch in, ✉ Letter adds a letter. The capsules come in 8 colors, mixed: mint, baby blue, yellow, pink, white, black, acai and red. The paper ball and the smoothed-out letter are crumpled, drawn by code (dark gaps where it folds in; creases all over). ✎ Edit: the machine's color, the name plate and stickers. It can be sent as a gift and shared like a box. Reduce Motion: nothing shakes or rolls. Our own design, drawn in code. | Turn the knob for a surprise | ✅ Done |
| **M22: Cover makeover** | Covers are about the binder itself now, not ready-made designs: the templates and title styles are gone (the title is plain words in your font, or a magazine cover). A new Parts tab puts things on the binder, as many as you like, each in its own color: a leather strap with a button, metal corners (gold, silver, rose gold), shoelaces laced down the middle with a bow, wired earphones wound round it, a belt with a buckle, a zip-around zipper. Materials: pastel, matte leather, glitter, kraft paper (now with real-looking wood fibers, drawn by code), linen, and new clear plastic (a sheet slid in behind it shows through); furry, frosted and pearl are gone (covers that had them get the nearest one). A background under the pattern: your own photo (kept on your phone) or a scene (clouds, starry night, sunset, rainbow, newspaper, confetti). Gifts and shared binders carry it all. | A cover that's really yours | ✅ Done |
| **M23: CD player** | ＋ New → CD player. On the shelf it's the album: a clear CD case with the album art inside and the disc peeking out of the top. Open it and it's a CD player seen from above: the disc under a clear lid, a little screen and ⏮ ▶ ⏭ buttons. Every card and piece of merch in it is a track: ▶ spins the disc and goes through them, one every few seconds, each shown under the player (tap it to see it big); at the end of the album it stops. ☰ Tracks lists them (tap one to play it). (Sounds came in M24.) Its letters are the album's booklet, a little square book with the album art on the front; the pages turn over from the fold. ✎ Edit: the player's color (any color), the album art (a copy of one of your cards, or your own photo, kept on your phone), what's printed on the disc (the album art, silver, rainbow or pastel), the name and stickers. It can be sent as a gift and shared like a box. Reduce Motion: the disc doesn't spin, pages just change. Our own design, drawn in code. | Your cards, like an album | ✅ Done |
| **M24: CD sounds** | In ☰ Tracks, ♪ next to a track gives it a sound: an audio file from your phone (a song, a voice memo) or your voice, recorded in the app. You can listen to it, change it or take it off. A track with a sound plays it and goes on to the next when it ends; one without shows its picture for a few seconds, as before. Sounds stay on your phone and go along when you send the CD as a gift (each one is checked to really be audio when the gift is opened); they aren't shared with friends in Together. | Your own soundtrack | ✅ Done |
| **M25: Together notifications** | After you add something to a shared binder, a bar asks "📣 Tell Mina you added 2 cards?": write a message if you like (up to 100 characters) and Send, or Not now. Your friends see it in the app: the binder gets a red dot on the shelf, and opening it shows what each friend added ("✨ Mina added 2 cards and a journal page") and their messages. They can also get it on their lock screen, even with the app closed: 🤝 → 🔔 Notifications → Turn on (on iPhone only in the Home Screen app, iOS 16.4 or newer); untick "Notify me about" a binder to keep it quiet. Tapping a notification opens that binder. The app's icon shows a number for friends' news you haven't seen yet (on iPhone: in the Home Screen app, with notifications allowed); it goes down as you look. The server sends them through a small Edge Function of ours (`supabase/functions/together-push`), encrypted for each phone, with no libraries. | A friend's phone buzzes when you add a card | ✅ Done |
| **M26: Reactions and comments** | In a shared binder, pick up anything (a card, badge, polaroid, sleeve, ita bag) or unfold a letter: under it, six emojis to tap (❤️ 😍 😂 🥺 👏 🔥, tap again to take it back, with how many tapped each) and 💬 Comment, which opens the comments (up to 200 characters each; delete your own). A journal page has its own 💬 next to ✎. Things and pages with some show a little "💬2" (red while there's a comment you haven't read). Whoever added it hears about it: in their news bar ("💬 Mina: “so cute!”", "❤️ Mina reacted ❤️😂 to 2 things you added") and, for comments, on their lock screen; anyone who commented there before hears about answers too. | Comment on a friend's card and they answer | ✅ Done |
| **M27: CD songs** | A CD holds songs now (and its cover and booklet), not cards. ☰ Songs lists them: tap one to play it; ＋ Add song chooses a music file or records your voice (named after the file; up to 20 MB or 3 minutes); ✎ renames, ↑ ↓ move, ♪ changes its sound, 🗑 deletes. Under the player: the album art and the song playing. A CD made before this keeps its tracks that had a sound, as songs; the cards and merch without one leave the CD (they're still in your binders and My stuff), and it says how many. A box can hold a CD: in ✎ Arrange, "💿 A CD" puts in a copy of one from your shelf (its look and songs), drawn as its case; tap it in the open box to play it in a small player. Changing the CD on the shelf doesn't change the copy. Gifts carry the songs and sounds; friends in Together see the names, and a song whose sound is on a friend's phone says so. | Your own album | ✅ Done |
| **Next shapes** | A backpack with a zipper (letters clipped with a paperclip). | — | ⬜ |
| ~~Photos shortcut~~ | Dropped (December 2026): the Home Screen app is enough. | — | — |
| **Later** | Seeing each other's fingers move live · notes on a page · a WeChat mini program, if links aren't enough for friends in China | — | ⬜ |

### What form it takes
Decided with Diana in December 2026:
- **The home is the web app** (a PWA: open it in Safari and "Add to Home Screen"). The binders, ita bags and gifts live here. It works on iPhone, Android and computers, costs nothing, and updates the moment we merge.
- **No native iPhone app for now:** sharing one with friends or on the App Store costs $99 a year (and the China App Store needs a filing). Not a WeChat mini program either (it would mean rewriting the app).
- **Friends in mainland China and abroad:** the github.io link can be slow or blocked in mainland China. If that becomes a problem, we'll move to an address that works well there.
- **Gifts are links** (M14), so a friend just taps them in a chat; a gift file still works as a backup. (A WeChat mini program would mean rewriting the app and registering it in China, so not for now.)
- **Backend (from M14):** [Supabase](https://supabase.com) on its free tier (1 GB of storage): a store for locked gifts (`supabase/gift-links.sql`), and from M15 sign-ins, shared binders and their private photos (`supabase/together.sql`). From M25, friends' news and lock-screen notifications (`supabase/together-notify.sql` and the Edge Function `supabase/functions/together-push`); from M26, reactions and comments (`supabase/together-talk.sql`).

### How we'll know Phase 1 works
1. **Diana uses it herself for two weeks.** Does she keep coming back?
2. **Post exports on Xiaohongshu.** Do people react, and does anyone ask what app it is?
3. **3–5 friends try it** on their phones: what's fun, and what's confusing?

---

## 5. How it works (tech)

### Stack
| Part | Choice | Why |
|---|---|---|
| App | Plain HTML + CSS + JavaScript (ES modules), **no build step** | Simple, nothing to install |
| 3D effects | CSS 3D transforms | Smooth and light; Three.js only if we need paper curl later |
| Storage | **IndexedDB** on the device | Holds many images; photos never leave the phone |
| Cut-outs (stands, stickers) | On-device background removal (later milestone) | No uploads |
| Export | `<canvas>` for images; `MediaRecorder` for page-flip videos | Works in the browser |
| Hosting | GitHub Pages | Free; every merge to `main` goes live |
| Gift links | Supabase Storage + Web Crypto (AES-GCM) | Free tier; gifts are locked on the phone, the key stays in the link |
| Together | Supabase anonymous sign-in, Postgres with row level security, private Storage bucket, Realtime (a websocket) for live changes; plain `fetch` and `WebSocket`, no Supabase library | Only a binder's members can see it or hear about its changes; nothing to install or build |

### Page turning (built in M2–M3)
- The binder is a stack of **leaves** (sheets), each with a front and back face, rotating around the spine with CSS `rotateY` (`src/binder/PageFlip.js`).
- Dragging maps finger distance to turn progress. On release, the page finishes turning if it's past halfway or flicked; otherwise it springs back.
- Only pages near the current one are built, so big binders stay fast.
- **Reduce Motion** replaces the 3D turn with a short fade.

### Making cards look 3D
| Level | Effect | How | When |
|---|---|---|---|
| 1. Tilt + glare | The card leans and a shine slides across it | CSS `rotateX/Y` + moving gradient, from the mouse or gyroscope | M5 |
| 2. Holo foil | A rainbow shimmer that shifts with the angle | Rainbow gradient, `mix-blend-mode: color-dodge` | M5 |
| 3. Pop-out layers | The subject floats in front of the background | On-device background removal → layers at different depths | Later |
| 4. Depth map | The whole photo has real depth | AI depth map + WebGL shader | Later |

Only the card in focus is animated, and Reduce Motion shows a still image.

---

## 6. Data model (Phase 1)

```ts
Card {
  id: string
  front: Blob             // photo cropped to 55:85, about 600px tall
  back: CardBack          // { color, pattern, text?, photo? }
  finish: "matte" | "glossy" | "holo"
  signature?: Blob        // handwritten, drawn with a finger (transparent PNG over the front)
  pen?: string            // signature ink color, remembered for editing
  source: Blob            // a smaller copy of the original photo, for re-cropping
  crop: { zoom, x, y }    // how the photo was framed
  tags: string[]          // e.g. member, album, era
  createdAt: Date
}

Badge {                   // M6, stored in "merch"
  id: string
  kind: "badge"
  image: Blob             // the round photo, saved square (600 × 600)
  source: Blob            // smaller copy of the original, for re-cropping
  crop: { zoom, x, y }
  fill: "none" | "glitter" | "snow" | "stars" | "hearts" | "sakura" | "gold"   // 流麻
  rim: string             // rim color
  seed: number            // so the floating pieces settle the same way every time
}

Polaroid {                // M6, stored in "merch"
  id: string
  kind: "polaroid"
  layout: "single" | "side" | "stack"   // side / stack = 合拍 (two photos)
  frame: string           // frame color
  image: Blob             // the photo area with every photo in its place
  photos: { source: Blob, crop: { zoom, x, y } }[]
  caption?: Blob          // handwriting on the bottom strip (transparent PNG)
  pen?: string
}

Binder {
  id: string
  name: string
  shape?: "box"            // M18: no shape = a book; a box has no pockets. M21: a gacha machine is a box whose cover has kind: "gacha" (its things and letters are its capsules). M23: a CD player, kind: "cd"
  cover: CoverDesign       // M7 (a box: { color, tape, stickers, fill }; M20 fill: "crinkle" | "bubble" | "bare", what its bottom is lined with;
                           //  M21 a gacha machine: { kind: "gacha", color, stickers }; its capsules come in 8 fixed colors;
                           //  M23 a CD player: { kind: "cd", color, art: Blob | null, disc: "art" | "silver" | "rainbow" | "pastel", stickers }; its songs are on its bottom, its letters the booklet)
  layout: "2x2" | "3x3"
  pages: { id: string, slots: (CardId | null)[] }[]   // a journal page in a shared binder also has addedBy: userId
                           // M24: a sound is { audio: Blob (mp4/mpeg/aac/wav/ogg/flac/webm), name, recorded: boolean } (kept on this phone, in gifts; never shared in Together)
                           // M27: a CD's song is an item on its bottom: { id, kind: "song", name, sound?, addedBy? } (in order); a CD in a box is an item
                           //  { id, kind: "cd", x, y, scale, rotation, cd: { name, color, art, disc, songs: [{ id, name, sound? }] } } (a copy)
                           // M18: a box's pages[0] is its bottom (a journal page with box: true, paper "crinkle"); its other pages are letters
  gift?: { from: string, to: string, message: string, wrap: { color, pattern, ribbon }, receivedAt: Date }  // M13: a binder you were given
  shared?: {               // M15: shared with friends
    id: uuid               // the binder on the server (each phone's copy keeps its own local id)
    owner: boolean, ownerId: uuid, meId: uuid, members: { id, name, color }[]
    addedBy: { cardOrMerchId: userId }   // M15 part 2: whose color its dot has
    version: number        // the server's design version when we last matched
    base: { docKey, items: { id: hash } }   // what the server had then (to tell whose change is whose)
  }
}

GiftFile {                 // M13: one JSON file, the gift itself
  app: "pocket-fandom", type: "gift", version: 1
  note: { to, from, message }, wrap: { color, pattern, ribbon }
  binder: Binder, cards: Card[], merch: (Badge | Polaroid | Sleeve)[]   // pictures as { $image: n }
  images: string[]         // data URLs: PNG, JPEG, WebP or GIF only
}

GiftLink                   // M14: https://…/coding_with_ai_diana/#gift=<name>.<key>.<expires>
  name: 22 random letters  // the locked gift in Supabase Storage (bucket "gifts")
  key: AES-GCM key         // only in the link, never on the server
  expires: seconds, base 36 (30 days)

Shared binder on the server (M15, supabase/together.sql)
  together_binders: id, owner, data (name, cover, layout, pages), version
  together_members: binder_id, user_id, name, color          // at most 6
  together_items:   binder_id, id, kind ("card" | "merch"), data, hash
  together_invites: code (22 random letters), binder_id, expires (7 days)
  pictures:         { $photo: "<binder id>/<sha-256>" } in the private "together" bucket
  together_news:    id, binder_id, from_user, message (≤ 100), counts { cards, things, pages }, pushed_at   // M25, kept 30 days
  together_push:    endpoint, user_id, p256dh, auth           // M25: where a phone's notifications go (only that phone sees it)
  together_push_keys: the server's signing key (only the Edge Function reads it)
  together_members.muted                                       // M25: "don't notify me about this binder"
  on each phone, binder.shared: unseen { friend id: counts }, inbox [news], newsSeen, untold counts   // M25
  together_reactions: id, binder_id, target ("item:<id>" | "page:<id>"), user_id, emoji   // M26: one per person, thing and emoji
  together_comments:  id, binder_id, target, user_id, text (≤ 200), pushed_at              // M26
  on each phone, binder.shared: talk { reactions, comments }, talkSeen, talkBase, talkRead { target: last read }   // M26

CoverDesign {
  material: "pastel" | "pu" | "glitter" | "kraft" | "linen" | "clear"   // M22: furry → linen, frosted → clear, pearl → pastel
  color: string
  pattern: "plain" | "dots" | "gingham" | "stripes" | "hearts" | "stars" | "grid" | "lined" | "checker" | "plaid"
  border: "none" | "washi" | "stitch" | "lace"                 // M17 ("corners" became the corners part in M22)
  parts: { strap?, corners?, laces?, earphones?, belt?, zipper? }  // M22: each one's color ("#rrggbb", or "gold" | "silver" | "rose")
  background: { kind: "photo", image: Blob } | { kind: "scene", value: "clouds" | "stars" | "sunset" | "rainbow" | "newspaper" | "confetti" } | null  // M22
  titleStyle: "simple" | magazine style, font, title: { x, y, size }, issue, headline   // the title (or a magazine cover)
  window: { cardId, shape } | null
  stickers: { id, kind: "builtin" | "image", name | image, x, y, scale, rotation }[]
}
```

---

## 7. Project structure

```
coding_with_ai_diana/
├── README.md               # this plan
├── WORKFLOW.md             # how each milestone is built
├── CLAUDE.md               # rules for Claude Code
├── index.html
├── manifest.webmanifest    # the app's name, icon and colors on the Home Screen
├── sw.js                   # keeps a copy of every file, so the app opens offline
├── icons/                  # the app icon (a little card sleeve)
├── .github/workflows/
│   └── deploy.yml          # publishes main to GitHub Pages
├── tests/                  # automated browser tests (open in a browser)
└── src/
    ├── main.js             # app entry
    ├── binder/             # binder pages, page flip, pockets
    ├── cards/              # drawing cards
    ├── data/               # sample data (placeholder art only)
    └── styles/
```
Also: `src/workshop/` (making merch), `src/merch/` (badges, polaroids, sleeves, ita bags), `src/journal/`, `src/decor/` (stickers, themes), `src/storage/` (IndexedDB), `src/gift/` (gift files and unwrapping). Planned: `src/share/` (export).

---

## 8. Later: from workshop to community

Only if Phase 1 shows people want it, and one step at a time:

| Step | Idea |
|---|---|
| **Gift links** | Seal cards in an envelope and send a link; a friend unboxes it and keeps the cards. (Done for whole binders: M13 files, M14 links.) |
| **Small circles** | Shared binders or collections for a group of friends in the same fandom. (First for two friends: M15.) |
| **Online fan event** | Creators' booths with free limited items (无料): numbered copies ("No. 023 / 100"), creator notes, time-limited. |
| **Fan creations** | Fan artists turn their own artwork into collectible cards, with permissions they choose (collect, download, remix). |
| **Acrylic stands** | Cut the person out of a photo on the device and stand it on a clear acrylic base. |
| **Native iOS app** | Real haptics, a Photos share-sheet "Add to Pocket Fandom", depth data from Portrait photos. (Not now: it costs $99 a year to share; the Home Screen app (M16) and the free Shortcut (M17) come first.) |

These need accounts, a backend and content moderation, so they're deliberately out of Phase 1. Phase 2 starts with the private, friends-only part (M13–M15); anything public still waits.

---

## 9. Privacy & content rules

- **Your photos stay on your device.** Phase 1 has no accounts and no uploads.
- **Gift links (M14):** a gift is locked on your phone before it's uploaded, and the key is only in the link (after the "#", which browsers never send to a server). The server keeps only the locked bytes, can't list or show them to anyone, and deletes them after 30 days. Whoever has the link can open the gift, so send it only to your friend.
- **Together (M15):** photos are uploaded only when you share a binder with friends (the app asks first). They're private to that binder's members (never public or searchable). Photos nothing uses any more are deleted from the server within a day; when the owner stops sharing, the binder and all its photos are deleted straight away. Cards' bigger original photos are never uploaded. A gift file (M13) goes straight from your phone to your friend's, through no server of ours.
- **Notifications (M25):** only what you choose to send ("Diana added 2 cards" and your message) goes to the server, for the binder's members, and is deleted after 30 days. Lock-screen notifications are encrypted for each phone, so the push service in between (Apple's, Google's) can't read them. A phone's push address is visible only to that phone and our Edge Function.
- **Reactions and comments (M26):** they're kept on the server for the binder's members only (like the binder itself). Each person can take back their own reactions and delete their own comments; when a thing is taken out of the binder, its reactions and comments go too, and when the owner stops sharing, all of them do.
- The app is for **personal use**. When you share exports, respect photographers', artists' and agencies' rights, as fans already do when posting their collections.
- **The repo only contains placeholder art**: no real people's photos and no copyrighted images or music.
- Anything public in later phases will need upload rules, reporting and moderation first.

---

## 10. Getting started

No installs needed. Start a small local web server from the project folder:

```bash
python3 -m http.server 8000
```

- App: <http://localhost:8000> (add `?open` to skip the cover, or `?page=3` to open at page 3)
- Tests: open the files in `tests/` in the browser, e.g. <http://localhost:8000/tests/flip-test.html>. Every line should say PASS.

**Live version:** every merge into `main` is published automatically to GitHub Pages.

---

## Credits

Made by Diana with help from Claude Code.
