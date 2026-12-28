# 🛠️ Build Workflow

How we build **Pocket Fandom** step by step. [README.md](README.md) says **what** we're building. This file says **how** we build it, one milestone at a time.

---

## 1. How each milestone works

Every milestone (M0, M1, M2, …) follows the same 7 steps:

```
 ① Pick     →  ② Branch   →  ③ Break down  →  ④ Build
                                                  ↓
 ⑦ Merge    ←  ⑥ Review   ←  ⑤ Check on screen & phone
```

| Step | What happens | Who |
|---|---|---|
| **① Pick** | Diana says which milestone is next, e.g. *"Let's do M2"* | Diana |
| **② Branch** | Make a new git branch, e.g. `m2-page-flip`, so `main` always works | Claude |
| **③ Break down** | Split the milestone into small tasks (each one ≤ ~1 hour) and show the list | Claude, Diana approves |
| **④ Build** | Write the code one task at a time, with a small commit after each task | Claude |
| **⑤ Check** | Run it in the browser, take screenshots, then Diana tries it on her **iPhone** | Claude + Diana |
| **⑥ Review** | Run `/code-review` on the changes. Fix what it finds, then Diana gives feedback ("faster flip", "more shine") | Claude + Diana |
| **⑦ Merge** | Open a pull request, merge it into `main`, tick the boxes in the README, and deploy the new version | Claude, Diana says OK |

**Rule:** one milestone per branch. Never start the next milestone until the current one is merged.

---

## 2. Definition of done (every milestone)

A milestone is finished only when **all** of these are true:

- [ ] It does what the README's *"Done when…"* column says.
- [ ] It works in **iPhone Safari** and **desktop Chrome/Safari**.
- [ ] Animations feel smooth, with no jitter (aim for 60 fps).
- [ ] It works with **Reduce Motion** turned on (simple fade instead of 3D).
- [ ] No errors in the browser console.
- [ ] No real people's photos or copyrighted images committed to the repo. Use only placeholder art.
- [ ] The README checklist is updated.

---

## 3. Git habits

| Thing | Convention | Example |
|---|---|---|
| Branch | `m<number>-<short-name>` for a milestone, `fix-<short-name>` for a fix to something already shipped | `m3-drag-to-flip`, `fix-shaker-motion` |
| Commit | Short message that starts with a verb | `Add snap-back easing to page flip` |
| Pull request | One per milestone, with screenshots or a GIF | *"M3: Drag to flip"* |
| `main` | Always working and deployable | — |

---

## 4. Milestone task breakdown

### M0: Setup
1. Create the app skeleton (`index.html`, `src/main.js`, `src/styles/base.css`). No build step.
2. Add `.gitignore` (`node_modules`, `dist`).
3. Set up the GitHub Pages deploy (GitHub Action on push to `main`).
4. ✅ **Check:** the public link opens on the phone.

### M1: Static binder
1. Binder layout: cover → open spread (left page + right page + spine).
2. Card pocket grid (2×2, then 3×3) at the **55:85** photocard ratio.
3. Placeholder cards (colored gradients with numbers, not real photos).
4. Responsive sizing: on phones, show one page at a time; on computers, show both pages side by side.
5. ✅ **Check:** screenshots on phone and computer sizes.

### M2: Page turn v1 (CSS 3D)
1. Page element with front and back faces (`backface-visibility: hidden`).
2. `PageFlip.js`: `flipTo(pageIndex)` animates `rotateY` from 0° to −180° around the spine.
3. Left and right arrow buttons + keyboard ← →.
4. Shadow on the page underneath and a moving highlight on the turning page.
5. Reduce Motion → fade instead of the flip.
6. ✅ **Check:** flip through 10 pages quickly with no flicker or jitter.

### M3: Drag to flip
1. Pointer Events: drag distance → `progress` (0 → 1) → rotation angle.
2. When you let go: if `progress > 0.5` **or** the swipe is fast, finish the flip; otherwise spring back.
3. Sideways drags turn pages; up/down scrolling and pinch-zoom still work (`touch-action: pan-y pinch-zoom`).
4. ✅ **Check:** on the iPhone, dragging feels like a real page.

### M4: Photocard Workshop
1. "New card" button → photo picker (`<input type="file" accept="image/*" multiple>`).
2. Crop screen locked to the 55:85 ratio (drag and pinch to frame the photo).
3. Card back designer: color, pattern, short text (or a second photo).
4. Make smaller copies (about 600 px tall) and save cards to **IndexedDB** (`src/storage/db.js`).
5. New cards go into the binder's next empty pockets; the placeholder cards go away once you have your own.
6. A "My cards" list to edit and delete cards.
7. ✅ **Check:** make 6 cards, reload the page, and they're still in the binder.

### M5: Card effects
1. Tap a card → it lifts out of the pocket → flip it to see the back.
2. **Tilt + glare:** mouse on computers, gyroscope on phones (with an "Enable motion" button for iOS).
3. **Holo foil** for cards whose finish is `"holo"`.
4. Handwritten **signature** drawn with a finger, shown on the card.
5. Only the card in focus is animated; Reduce Motion shows a still image.
6. ✅ **Check:** tilting the phone clearly changes the card, and the app stays smooth.

### M6: More merch
1. **Holo foil redesign:** keep the photo's colors; sparkles + a thin sheen instead of a rainbow wash.
2. **Badge (吧唧):** round crop, glossy dome, rim color, optional **流麻** fill (glitter, snow, stars, hearts, sakura) that drifts with the phone's tilt and can be shaken.
3. **Polaroid (拍立得):** single or **合拍** (two photos side by side / top & bottom), frame color, handwritten caption.
4. **＋ New** menu and the **My stuff** shelf (tabs for photocards, badges, polaroids); tap anything to pick it up.
5. ✅ **Check:** make one of each from your own photos.
6. Acrylic stands moved to "Later" (Diana: optional).

### M7: DIY binder cover
1. Sticker system: built-in stickers drawn for the app + your own images; drag, pinch / buttons to resize and turn, ✕ to remove.
2. Cover designs: pastel, leather, glitter or clear material; any color; five fonts already on phones; a window showing one of your cards (rounded, heart, circle, arch).
3. Cover editor with a live preview, opened by ✎ Edit while the binder is closed. Saved as settings, editable again.
4. ✅ **Check:** design a cover, reload, and edit it again.

### M8: Journal page
1. A paper page (a few paper styles) you can add cards, badges, polaroids, stickers and text to.
2. Move, resize and turn everything (reusing the sticker layer).
3. Saved as settings, editable again.
4. ✅ **Check:** make a page you'd be proud to show.

### M9: Card sleeves
1. Sleeve styles: toploader, bunny-ear fabric, plush animals (bear, fox, puppy, snowman), puffy leather (dots, cakes, hearts); any color; charms and stickers. (Diana: no holo sleeves.)
2. Show one favourite card in its sleeve: on the shelf, on journal pages, and picked up in the viewer (the charm swings with the tilt).
3. ✅ **Check:** a card looks special on its own.

### M10: Binder library
1. More than one binder (create with 2×2 or 3×3 pockets, rename, delete; cards belong to a binder and can be moved to another). Deleting a binder keeps its cards (Diana).
2. A shelf of binders you swipe through, then pull one out to open it. The app opens the binder you last looked at (Diana); ‹ Shelf goes back.
3. ✅ **Check:** switching binders feels fun.

### M11: Ita bag
1. A bag with a clear window; arrange badges and cards inside.
2. ✅ **Check:** a bag you'd carry to a concert.

### M20: Realistic look
1. The open box: cardboard thickness (the corrugated cut edge on each flap), sloping inner walls each lit differently, scuffed corners, a softer shadow.
2. The top flap opens flat like a lid, with the letters clipped inside it by a paperclip (Diana's reference: an open mailer box).
3. A choice in the box's ✎ Edit for what the bottom is lined with: crinkle paper, bubble wrap or nothing.
4. Tape with a streak of light and crinkles; stickers with a white die-cut edge and a stuck-down shadow; a shiny metal paperclip.
5. Photocards: rounded corners, a little thickness, a faint gloss, a contact shadow.
6. Binders: spine depth, lit edges, finer materials (leather grain, linen threads, paper fibers), as plain pictures so a phone doesn't work them out again every frame.
7. Not slower: count repaints and raster time when opening a binder or a box, before and after.
8. ✅ **Check:** phone and computer, light and dark, Reduce Motion; all tests pass.

### M21: Gacha machine
1. ＋ New → Gacha machine: a third kind of thing on the shelf, kept like a box (no pockets), standing on the rack facing you with its label on the shelf's edge.
2. Its look, drawn in CSS: a glass dome with a capsule for each card, piece of merch and letter in it, on a colored stand with a name plate, a knob, a coin slot and a chute.
3. Turn the knob (drag it round or tap it): the capsules jiggle and one rolls out. Each comes out once, in a random order; when all are opened, ↻ Refill.
4. Tap the capsule: it twists open. A card or merch pops out into the viewer; a letter is a crumpled paper ball you tap to smooth out.
5. All capsules: everything in the machine (opened ones as what they were); ＋ Fill and ✉ Letter put things in.
6. ✎ Edit: the machine's color, the name plate, stickers. (The capsules come in 8 fixed colors, mixed.)
7. Works with gifts and sharing (each person's opened capsules stay on their own phone), new cards made in it get a pocket in your first binder, Reduce Motion, iPhone Safari.
8. ✅ **Check:** tests, screenshots on phone and computer, code review, docs.

### M22: Cover makeover
1. Take away the templates and the title styles (the title: plain words in your font, or a magazine cover). Covers made with them keep working (their title shows plain).
2. A Parts tab: a leather strap with a button, metal corners, shoelaces, earphones, a belt, a zipper; any of them, each in its own color, shown as little covers in rows.
3. Materials: take away furry, frosted and pearl (old covers get the nearest one), redo kraft paper so it looks real, add clear plastic.
4. A background: your own photo (kept on the phone) or a simple scene; on clear plastic it's the sheet inside.
5. Works with gifts and sharing (an older app just shows the plain cover).
6. ✅ **Check:** tests, screenshots on phone and computer, code review, docs.

### M23: CD player
1. A CD player is a box whose cover says kind: "cd" (an older app just sees a box). ＋ New → CD player.
2. On the shelf: the album, a clear CD case with the art inside and the disc peeking out of the top.
3. The player, seen from above: the disc under a clear lid, a little screen, ⏮ ▶ ⏭. Each card and piece of merch is a track; ▶ spins the disc and goes through them (pictures only, no sound); what's playing is shown under the player (tap to see it big). ☰ Tracks lists them.
4. Letters are the booklet: a little square book, the album art on the front, pages that turn over from the fold. ＋ Fill and ✉ Letter put things in.
5. ✎ Edit: the player's color (with the color wheel), the album art (a copy of a card, or your photo), the disc (album art, silver, rainbow, pastel), the name, stickers.
6. Works with gifts and sharing, Reduce Motion (the disc doesn't spin), iPhone Safari.
7. ✅ **Check:** tests, screenshots on phone and computer, code review, docs.

### M24: CD sounds
1. A track's sound: { audio, name, recorded } on its thing on the CD's bottom; only real audio is kept (checked by its first bytes).
2. ☰ Tracks → ♪: a sound window. 🎵 Choose file (an audio file from the phone) or 🎙 Record (the phone asks for the microphone once; up to 3 minutes); listen, remove, save.
3. Playing: a track with a sound plays it, then goes on to the next; ⏮ ▶ ⏭ and the time follow the sound; others show their picture for a few seconds. A sound this phone can't play: its picture instead.
4. Gifts carry the sounds (file and link), checked again when opened. Together doesn't share them (they stay on each phone; no ♪ in a shared CD).
5. ✅ **Check:** tests with a made-up beep (no real music), screenshots, code review, docs.

### M25: Together notifications
1. Server: `supabase/together-notify.sql` (news, push addresses, the signing key, muted) and the Edge Function `supabase/functions/together-push` (encrypts and signs notifications, RFC 8291 / 8292, no libraries).
2. A sync notes what friends added (by who) and their news; what you added that you haven't told them about yet.
3. On screen: the shelf's red dot; in the binder, friends' news (one line each, their color) and "Tell your friends?" with an optional message (Send / Not now).
4. 🤝 → 🔔 Notifications: Turn on for this phone (iPhone: Home Screen app only), "Notify me about" this binder, Turn off. sw.js shows a notification and opens that binder when it's tapped.
5. ✅ **Check:** `node tests/push-test.mjs` (the standard's own example, a pretend database and push services), tests/together-test.html (a pretend push service), screenshots, code review, docs.
6. **Setting it up (Diana, once, before it goes live):** run `supabase/together-notify.sql` in the SQL Editor; deploy the Edge Function `together-push` (Edge Functions → Deploy a new function → Via Editor → paste `index.ts`) and turn off "Verify JWT with legacy secret" for it. Run the SQL before merging: until then there's no news, and live changes fall back to checking every 30 seconds (the live connection asks for news too).

### M26: Reactions and comments
1. Server: `supabase/together-talk.sql` (reactions and comments, members only, your own to take back or delete, limits, tidied when a thing is taken out, live; grants for the Edge Function).
2. On the phone (`src/together/talk.js`): fetched with every sync and after you change something; shown at once when you react or comment; friends' new ones for you (on your things, or where you commented) become news.
3. On screen (`src/together/Reactions.js`): the emojis and 💬 under a thing you pick up or a letter you unfold (every viewer asks `src/together/slot.js`), the comments sheet, a journal page's 💬, the little counts, news lines.
4. `together-push` also notifies about a new comment: whoever added the thing (or page) and earlier commenters there.
5. ✅ **Check:** tests/together-test.html (two pretend phones react, comment, answer, delete), `node tests/push-test.mjs`, screenshots (dark theme too), code review, docs.
6. **Setting it up (Diana, once, before it goes live):** run `supabase/together-talk.sql` in the SQL Editor, and deploy `together-push` again with the new `index.ts` (Edge Functions → together-push → Code → paste → Deploy). Until the SQL is run, the emojis say reactions aren't switched on yet.

### M27: CD songs
1. Song data (`src/cd/songs.js`): a song is a name and a sound on the CD's bottom; gifts carry songs (names cleaned); Together shares the names only, each phone keeps its own sounds (also for a CD in a box).
2. ☰ Songs (`src/cd/CdPlayer.js`): play one, ＋ Add song (a file or your voice), ✎ rename, ↑ ↓ move, ♪ change its sound, 🗑 delete. Replaces ☰ Tracks and ＋ Fill.
3. The player shows the album art and the song's name; a song without a sound on this phone says whose phone it's on.
4. Old CDs: tracks with a sound become songs, the rest leave the CD, with a notice. In a shared CD nothing is taken out (that would take a friend's things off their phone): only tracks with a sound here become songs.
5. A CD in a box: "💿 A CD" in Fill the box puts in a copy (look and songs), drawn as its case; tapping it opens a small player.
6. ✅ **Check:** tests/cd-test.html, tests/cdbox-test.html (and the box, gift, journal, Together tests), screenshots, code review, docs. No Supabase setup needed.

### Later
DIY card backs · share / export · unboxing mini-game · how all your things are shown in the app (e.g. a "my room" home screen) — to be designed with Diana.

### After Phase 1
Check the signals in the README ("How we'll know Phase 1 works"). Then pick the next steps from the README's "Later" table and split them into milestones (M10, M11, …). **Each one is its own branch.**

---

## 5. How to start a session with Claude

Just say one of these:

| You say | Claude does |
|---|---|
| *"Let's do M2"* | Steps ② → ③: makes the branch and shows the task list for you to approve |
| *"Continue"* | Picks up the next unfinished task on the current branch |
| *"Show me"* | Runs the app and takes screenshots |
| *"Review it"* | Runs `/code-review` and fixes what it finds |
| *"Ship it"* | Step ⑦: pull request, merge, deploy, update the README |
| *"Change X"* | Adjusts the design or behavior, e.g. "make the flip slower" |

---

## 6. Rules for Claude

- Follow [README.md](README.md) for **what** to build and this file for **how**.
- Keep `main` working. Do all work on a milestone branch.
- Small commits, one task each. Never push or merge without Diana's OK.
- Never add real people's photos, copyrighted images or copyrighted music to the repo.
- Plain JavaScript first, and no new libraries unless the README lists them or Diana agrees.
- After each task, explain briefly what changed and how to see it.
- Everything that goes to GitHub (code, comments, commits, docs) is written in **English**.
