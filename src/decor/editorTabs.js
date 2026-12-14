// Tabs for an editor's settings on phones: the preview stays at the top, always in sight,
// and the groups of settings sit side by side under a row of tabs; you swipe between them
// (or tap a tab). On a bigger screen the tabs are hidden and the groups are one list.
//
// The editor's .cover-editor__controls holds the groups, each a
// <section class="cover-editor__panel" data-tab="Name">. label: what the tabs are (read
// out by screen readers). Returns { show(index), stop() }: show a group; stop() when the
// editor closes.
let made = 0;

export function addEditorTabs(dialog, { label = 'Settings' } = {}) {
  const controls = dialog.querySelector('.cover-editor__controls');
  const panels = [...controls.querySelectorAll(':scope > .cover-editor__panel')];
  const key = `editor-tabs-${++made}`;
  dialog.classList.add('cover-editor--tabs');

  const row = document.createElement('div');
  row.className = 'cover-editor__tabs';
  row.setAttribute('role', 'tablist');
  row.setAttribute('aria-label', label);
  const tabs = panels.map((panel, i) => {
    panel.id ||= `${key}-panel-${i}`;
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'cover-editor__tab';
    tab.id = `${key}-tab-${i}`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panel.id);
    tab.textContent = panel.dataset.tab;
    return tab;
  });
  row.append(...tabs);
  controls.before(row);

  const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function markTab(index) {
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
    });
    tabs[index].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
  markTab(0);

  // While a tapped tab's group slides in, the groups passed on the way aren't marked
  let goingTo = null;
  let goingTimer = 0;
  function show(index) {
    if (index === tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true')
      && Math.abs(panels[index].getBoundingClientRect().left - controls.getBoundingClientRect().left) < 2) return;
    markTab(index);
    goingTo = index;
    clearTimeout(goingTimer);
    goingTimer = setTimeout(settle, 1000); // (in case the scroll never ends)
    const left = panels[index].getBoundingClientRect().left - controls.getBoundingClientRect().left + controls.scrollLeft;
    controls.scrollTo({ left, behavior: reduceMotion() ? 'auto' : 'smooth' });
  }
  tabs.forEach((tab, i) => tab.addEventListener('click', () => show(i)));
  row.addEventListener('keydown', (event) => {
    const now = tabs.indexOf(document.activeElement);
    if (now < 0) return;
    const next = { ArrowLeft: now - 1, ArrowRight: now + 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const index = (next + tabs.length) % tabs.length;
    tabs[index].focus();
    show(index);
  });

  // Swiping: mark the group that's mostly in view (a finger on the groups takes over from a tapped tab)
  controls.addEventListener('pointerdown', () => { goingTo = null; });
  let scrollFrame = 0;
  const inView = () => Math.min(panels.length - 1, Math.max(0, Math.round(controls.scrollLeft / controls.clientWidth)));
  // The scrolling stopped: mark the group that's in view
  function settle() {
    goingTo = null;
    clearTimeout(goingTimer);
    if (controls.clientWidth && tabs[inView()].getAttribute('aria-selected') !== 'true') markTab(inView());
  }
  controls.addEventListener('scroll', () => {
    cancelAnimationFrame(scrollFrame);
    scrollFrame = requestAnimationFrame(() => {
      if (!controls.clientWidth) return;
      const index = inView();
      if (goingTo !== null) {
        if (index === goingTo) goingTo = null; // arrived
        return;
      }
      if (tabs[index].getAttribute('aria-selected') !== 'true') markTab(index);
    });
  }, { passive: true });
  controls.addEventListener('scrollend', settle);

  // Tabs only on phones: on a bigger screen the groups are plain sections in one list
  const phone = window.matchMedia('(max-width: 700px)');
  function useTabs() {
    panels.forEach((panel, i) => {
      if (phone.matches) {
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', tabs[i].id);
      } else {
        panel.removeAttribute('role');
        panel.removeAttribute('aria-labelledby');
      }
    });
  }
  useTabs();
  phone.addEventListener?.('change', useTabs);

  return {
    show,
    stop() {
      phone.removeEventListener?.('change', useTabs);
      clearTimeout(goingTimer);
      cancelAnimationFrame(scrollFrame);
    },
  };
}
