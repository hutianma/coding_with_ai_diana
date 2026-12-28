// Where reactions and comments (M26) go when you pick up a thing or unfold a letter. The
// viewers ask for them here, so they don't need to know about shared binders: main.js says
// what to show (a bar for the open shared binder, or nothing).
let provider = null;

// fn(target) → an element to show, or null. target: 'item:<id>' or 'page:<id>'.
export function setTalkSlot(fn) {
  provider = fn;
}

export function talkSlot(target) {
  if (!target || !provider) return null;
  try {
    return provider(target) ?? null;
  } catch {
    return null;
  }
}
