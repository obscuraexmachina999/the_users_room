/* The Radio Room: behind Door 3 in the hallway (#radio-room). The House's underground music discovery and archive.
 *
 * It has no data of its own: it shows the published music entries of the journal (data/journal.json, type "music").
 * Private entries and drafts in this browser are never read here. Links open the music's own site; nothing is embedded.
 *  - Shortwave radio: one entry at a time, newest first. - Frequency dial: which genre the radio receives.
 *  - Reel-to-reel recorder: every entry. - Tape collection: entries by artist and by genre.
 *  - Microphone: interviews and commentary. There is nowhere to keep them yet, so it says none are recorded. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const page = $('#radioRoom'), scene = $('#radioScene'), card = $('#radioCard'), box = $('#radioContent'), title = $('#radioCardTitle'), say = $('#radioSay');
  if (!page || !scene || !card || !window.House) return;
  const TITLES = { radio: 'Shortwave radio', dial: 'Frequency dial', reel: 'Tape archive', tapes: 'Tape collection', mic: 'Microphone' };
  let entries = null, failed = false, opener = null;
  let view = '', station = 0, genre = '';     // genre: what the dial is set to, '' = every genre
  let trail = [];                             // the lists and entries opened on the way, so "Back" retraces them

  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
  const button = (text, onClick, cls = 'btn small') => { const b = el('button', text, cls); b.type = 'button'; b.addEventListener('click', onClick); return b; };
  const genreOf = e => window.MusicGenres.id(e.category || e.genre);
  const genreName = id => id ? window.MusicGenres.name(id) : 'No genre';
  const squash = s => String(s || '').trim().toLowerCase();
  const artistOf = e => String(e.model || '').trim() || 'Unknown artist';
  const plural = n => n === 1 ? '1 entry' : `${n} entries`;
  const httpUrl = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } };
  const received = () => entries.filter(e => !genre || genreOf(e) === genre);

  async function load() {
    try {
      const d = await window.SiteData.fetchJson('data/journal.json');
      entries = (Array.isArray(d.entries) ? d.entries : [])
        .filter(e => e && e.type === 'music' && e.title && (!e.visibility || e.visibility === 'public'))
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      failed = false;
    } catch (e) { failed = !entries; }
    if (!card.hidden) render();
  }

  /** Groups entries by a key, keeping the newest entry's spelling of the name: [{ key, name, list }], A to Z. */
  function groups(key, name) {
    const m = new Map();
    for (const e of entries) { const k = key(e); if (!m.has(k)) m.set(k, { key: k, name: name(e), list: [] }); m.get(k).list.push(e); }
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
  }
  function meta(e) {
    const p = el('p', null, 'muted radio-meta');
    p.append([artistOf(e), genreName(genreOf(e)), e.date].filter(Boolean).join(' · '));
    const n = Math.max(0, Math.min(5, parseInt(e.rating, 10) || 0));
    if (n) { const s = el('span', '★'.repeat(n) + '☆'.repeat(5 - n), 'stars'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', `${n} out of 5 stars`); p.append(' ', s); }
    return p;
  }
  function listen(e) {
    const href = httpUrl(e.url);
    if (!href) return null;
    const a = el('a', 'Listen ↗', 'btn small primary');
    a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.setAttribute('aria-label', `Listen to ${e.title} (opens in a new tab)`);
    return a;
  }
  function list(items) {
    const ul = el('ul', null, 'radio-list');
    for (const e of items) {
      const b = button('', () => go({ entry: e }), 'radio-tape'); b.dataset.entry = e.id;
      b.append(el('strong', e.title), el('span', [artistOf(e), genreName(genreOf(e)), e.date].filter(Boolean).join(' · '), 'muted'));
      const li = el('li'); li.append(b); ul.append(li);
    }
    return ul;
  }

  /* ---------- one screen per object ---------- */
  function renderRadio() {
    const on = received();
    station = on.length ? ((station % on.length) + on.length) % on.length : 0;
    const e = on[station], row = el('div', null, 'row radio-controls');
    const tune = by => button(by < 0 ? '◄ Previous' : 'Next ►', () => {
      station += by; render();
      const b = box.querySelector(`[data-tune="${by}"]`); if (b) b.focus({ preventScroll: true });
      say.textContent = `Station ${station + 1} of ${on.length}: ${on[station].title}, ${artistOf(on[station])}`;
    });
    box.append(el('p', `Station ${station + 1} of ${on.length} · ${genre ? genreName(genre) : 'every genre'}`, 'radio-station'), el('h3', e.title), meta(e));
    const text = String(e.body || '').replace(/[#*`>_]/g, '').replace(/\s+/g, ' ').trim();
    if (text) box.append(el('p', text.length > 280 ? text.slice(0, 280).replace(/\s\S*$/, '') + '…' : text));
    if (on.length > 1) for (const by of [-1, 1]) { const b = tune(by); b.dataset.tune = by; row.append(b); }
    const l = listen(e); if (l) row.append(l);
    row.append(button('Read the entry', () => go({ entry: e })), button('Change frequency', () => go({ view: 'dial' })));
    box.append(row);
  }
  function renderDial() {
    const bar = el('div', null, 'row radio-controls'); bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Genres');
    const add = (id, name, n) => {
      const b = button(`${name} (${n})`, () => {
        genre = id; station = 0; render();
        const again = [...box.querySelectorAll('[data-genre]')].find(x => x.dataset.genre === id); if (again) again.focus({ preventScroll: true });
        say.textContent = `Tuned to ${id ? name : 'every genre'}: ${plural(n)}`;
      }, 'genre-tab' + (genre === id ? ' active' : ''));
      b.dataset.genre = id; b.setAttribute('aria-pressed', String(genre === id)); bar.append(b);
    };
    add('', 'All', entries.length);
    groups(genreOf, e => genreName(genreOf(e))).filter(g => g.key).forEach(g => add(g.key, g.name, g.list.length));
    box.append(el('p', 'Turn the dial to a genre. The shortwave radio stays on it.'), bar, list(received()), button('Listen on the shortwave radio', () => go({ view: 'radio' })));
  }
  function renderTapes() {
    const shelf = (name, gs, kind) => {
      const ul = el('ul', null, 'radio-directory');
      gs.forEach(g => { const b = button(`${g.name} (${g.list.length})`, () => go({ shelf: g.name, list: g.list })); b.dataset[kind] = g.key; const li = el('li'); li.append(b); ul.append(li); });
      box.append(el('h3', name), ul);
    };
    shelf('Artists', groups(e => squash(artistOf(e)), artistOf), 'artist');
    shelf('Genres', groups(genreOf, e => genreName(genreOf(e))), 'shelfGenre');
  }
  function renderEntry(e) {
    box.append(meta(e));
    const l = listen(e); if (l) { const p = el('p'); p.append(l); box.append(p); }
    const body = el('div', null, 'md radio-body');
    body.innerHTML = window.RoomMarkdown(e.body || '');   // the site's own renderer: it escapes everything it is given
    box.append(body);
    if (Array.isArray(e.tags) && e.tags.length) box.append(el('p', e.tags.map(t => '#' + t).join('  '), 'muted'));
  }
  function render() {
    box.replaceChildren(); say.textContent = '';
    const at = trail[trail.length - 1];
    title.textContent = at.entry ? at.entry.title : at.shelf || TITLES[at.view];
    view = at.view || '';
    if (trail.length > 1) box.append(button('◄ Back', stepBack));
    if (view === 'mic') { box.append(el('p', 'No interviews or commentary recorded yet.')); return; }
    if (failed) { box.append(el('p', 'Only static. The music could not be loaded.'), button('Try again', () => { failed = false; render(); load(); title.focus(); })); return; }
    if (!entries) { box.append(el('p', 'Tuning in…')); return; }
    if (at.entry) { renderEntry(at.entry); return; }
    if (!entries.length) { box.append(el('p', 'Nothing but static. No music has been published yet.')); return; }
    if (at.list) box.append(list(at.list));
    else if (view === 'radio') renderRadio();
    else if (view === 'dial') renderDial();
    else if (view === 'tapes') renderTapes();
    else box.append(el('p', `${plural(entries.length)}, newest first.`), list(entries));
  }
  const focusTitle = () => { card.scrollTop = 0; title.focus({ preventScroll: true }); };
  function go(where) {
    // The radio and the dial point at each other: going to the one just left is going back to it.
    const before = trail[trail.length - 2];
    if (where.view && before && before.view === where.view) trail.pop(); else trail.push(where);
    render(); focusTitle();
  }
  function stepBack() {
    const left = trail.pop(); render();
    const b = left.entry && [...box.querySelectorAll('[data-entry]')].find(x => x.dataset.entry === left.entry.id);
    if (b) b.focus(); else focusTitle();
  }

  /* ---------- the card, the door, the house ---------- */
  function open(btn) {
    opener = btn; trail = [{ view: btn.dataset.radio }];
    card.hidden = false; scene.inert = true;
    render(); focusTitle();
    if (failed) { failed = false; render(); load(); }
  }
  function close(quiet) {
    if (card.hidden) return false;
    card.hidden = true; scene.inert = false; trail = []; box.replaceChildren(); say.textContent = '';
    if (!quiet && opener) opener.focus({ preventScroll: true });
    opener = null;
    return true;
  }
  function enter() {
    const img = scene.querySelector('img[data-src]');
    if (img) { img.src = img.dataset.src; img.removeAttribute('data-src'); }
    // On narrow screens the room pans: start at the shortwave radio.
    requestAnimationFrame(() => { scene.scrollLeft = scene.scrollWidth * .42 - scene.clientWidth / 2; });
    if (!entries) load();
  }
  scene.querySelectorAll('[data-radio]').forEach(b => b.addEventListener('click', () => open(b)));
  $('#radioClose').addEventListener('click', () => close());
  // The door always leads to the hallway, also when the room was opened by its address (as the Stairwell does).
  $('#radioDoor').addEventListener('click', () => {
    if (history.state && history.state.fitmHouse === 'radio-room') { window.House.back(); return; }
    history.replaceState(null, '', '#hallway');
    window.House.go('hallway');
  });
  window.House.register({ id: 'radio-room', hash: 'radio-room', el: page, enter, leave: () => close(true),
    escape: () => { if (!card.hidden && trail.length > 1) { stepBack(); return true; } return close(); } });
})();
