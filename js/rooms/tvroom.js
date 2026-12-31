/* The TV Room: behind Door 4 in the hallway (#tvroom). Two things live here:
 *  - the broadcast: the same channels as On Air in The User's Room (data/tv.json, read through window.Tube), on the
 *    old set by the window. Visitors change channels and play what is on; nothing they do changes the programming,
 *    which the owner edits on On Air and publishes through the review as before.
 *  - the Library: the fictional works on the shelves (data/library.json), each with its chapters and updates in reading
 *    order, writing in Markdown and an optional image from assets/library/. The owner edits it with the Library editor
 *    (js/pageedit.js) in the same card: edits are a draft in this browser, shown here as a preview, and published
 *    through the existing review.
 * A closet door leads straight back to The User's Room (data-house-home).
 * Everything shown is escaped or set as text; Markdown goes through the site's safe renderer (RoomMarkdown). Videos
 * load only when pressed, from youtube-nocookie.com, built from a checked video id. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const page = $('#tvRoom'), room = $('#tvRoomScene'), card = $('#tvRoomCard');
  if (!page || !room || !card || !window.House) return;
  const PATH = 'data/library.json';
  const IMAGE = /^assets\/library\/[a-z0-9-]{1,80}\.(jpg|jpeg|png|webp)$/;
  const KINDS = { novel: 'Novel', series: 'Series', serial: 'Serial', 'short-story': 'Short story', poetry: 'Poetry', world: 'World or setting', zine: 'Zine', blog: 'Blog', newsletter: 'Newsletter', other: 'Other' };
  const HTTPS = /^https:\/\/[^\s"'<>]+$/;
  const site = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
  const STATUS = { 'in-progress': 'In progress', complete: 'Complete', 'on-hiatus': 'On hiatus' };
  const owner = () => !!(window.Owner && window.Owner.isOn());
  const clone = x => JSON.parse(JSON.stringify(x));
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
  const button = (text, cls, fn) => { const b = el('button', text, cls || 'btn small'); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const md = (text, cls) => { const d = el('div', null, cls || 'darkroom-body'); if (window.RoomMarkdown) d.innerHTML = window.RoomMarkdown(text); else d.textContent = text; return d; };

  // view: '' (closed) | 'tv' | 'library'; in the library, work and entry name what is open (by id)
  let view = '', work = '', entry = '', channel = '', playing = '', opener = null;
  let live = null, draft = null, loading = null, loadError = false;

  /* ---------- the Library's data ---------- */
  const shelf = () => (((owner() && draft) || live || { works: [] }).works || []).filter(w => w && typeof w === 'object');
  async function load() {
    if (live) return live;
    if (!loading) loading = fetch(PATH, { cache: 'no-cache' })
      .then(r => { if (!r.ok) throw new Error('unavailable'); return r.json(); })
      .then(d => { if (!d || !Array.isArray(d.works)) throw new Error('invalid'); live = d; loadError = false; return d; })
      .catch(() => { loadError = true; return null; })
      .finally(() => { loading = null; if (view === 'library') render(); });
    return loading;
  }
  /** PageEdit: the owner's draft to show (or null for the live shelf). */
  function preview(d) {
    const next = d ? JSON.stringify(d) : '';
    if (next === (draft ? JSON.stringify(draft) : '')) return;   // the same draft saved again: redrawing would swallow a tap in progress
    draft = d ? clone(d) : null;
    if (view === 'library') render();
  }
  function picture(src, alt, cls) {
    if (!IMAGE.test(src || '')) return null;
    const img = el('img', null, cls); img.src = src; img.alt = alt || ''; img.loading = 'lazy'; img.decoding = 'async';
    img.addEventListener('error', () => img.remove());   // a file not added yet: show nothing rather than a broken picture
    return img;
  }

  /* ---------- the card ---------- */
  function open(kind, from) {
    opener = from || document.activeElement;
    view = kind; work = ''; entry = '';
    room.inert = true; card.hidden = false;
    render();
    $('#tvRoomCardTitle').focus({ preventScroll: true });
    if (kind === 'library') load();
  }
  function close(quiet) {
    if (card.hidden) return false;
    stop();
    card.hidden = true; room.inert = false; view = ''; work = ''; entry = '';
    $('#libraryOwner').hidden = true;
    if (!quiet && opener && opener.isConnected) opener.focus({ preventScroll: true });
    opener = null;
    return true;
  }
  /** Escape inside the card steps back one level (entry → work → shelf) before closing it. */
  function escape() {
    if (card.hidden) return false;
    if (view === 'library' && entry) { entry = ''; render(); $('#tvRoomCardTitle').focus({ preventScroll: true }); return true; }
    if (view === 'library' && work) { work = ''; render(); $('#tvRoomCardTitle').focus({ preventScroll: true }); return true; }
    return close();
  }
  function render() {
    const box = $('#tvRoomContent');
    box.replaceChildren();
    $('#libraryOwner').hidden = !(view === 'library' && !work && owner());
    if (view === 'tv') broadcast(box);
    else if (view === 'library') library(box);
  }

  /* ---------- the broadcast ---------- */
  const lineup = () => (window.Tube && window.Tube.lineup ? window.Tube.lineup() : []);
  function stop() { const s = $('#tvRoomScreen'); if (s) s.replaceChildren(); playing = ''; }
  function broadcast(box) {
    $('#tvRoomCardTitle').textContent = 'TV Room broadcast';
    const chans = lineup();
    let i = Math.max(0, chans.findIndex(c => c.id === channel));
    const ch = chans[i];
    channel = ch ? ch.id : '';
    const set = el('div', null, 'tvroom-set');
    const screen = el('div', null, 'tvroom-screen'); screen.id = 'tvRoomScreen';
    const p = ch && ch.program;
    if (!p) {
      const off = el('div', null, 'tube-offair'); off.append(el('span', 'OFF AIR'), el('small', chans.length ? 'Nothing on this channel right now.' : 'No broadcast scheduled. Catch every upload on the channel.'));
      screen.append(off);
    } else if (playing === `${ch.id}\n${p.id}\n${p.videoId}`) {
      screen.append(player(p));
    } else {
      const b = el('button', null, 'tube-thumb'); b.type = 'button'; b.id = 'tvRoomPlay';
      b.setAttribute('aria-label', `Play ${p.title} on channel ${ch.number}, ${ch.name}`);
      const img = el('img'); img.src = `https://i.ytimg.com/vi/${p.videoId}/hqdefault.jpg`; img.alt = ''; img.loading = 'lazy';
      const play = el('span', '▶', 'tube-play'); play.setAttribute('aria-hidden', 'true');
      b.append(img, play, el('span', p.title, 'tube-title'));
      b.addEventListener('click', () => { playing = `${ch.id}\n${p.id}\n${p.videoId}`; screen.replaceChildren(player(p)); });
      screen.append(b);
    }
    set.append(screen);
    const info = el('div', null, 'tvroom-info');
    info.append(el('p', ch ? `CH ${String(ch.number).padStart(2, '0')} · ${ch.name}` : 'The channel', 'tvroom-ch'));
    if (p) {
      info.append(el('h3', p.title));
      if (p.description) info.append(el('p', p.description, 'muted'));
      info.append(el('p', `${ch.rotation === 'weekly' ? 'Weekly rotation' : 'On air now'} · program ${ch.index + 1} of ${ch.count}`, 'muted small'));
    }
    const controls = el('div', null, 'row tvroom-controls');
    if (chans.length > 1) {
      const tune = d => () => { i = (i + d + chans.length) % chans.length; channel = chans[i].id; playing = ''; render(); const b = $(d > 0 ? '#tvRoomUp' : '#tvRoomDown'); if (b) b.focus(); };
      const down = button('◄ CH', 'btn small', tune(-1)); down.id = 'tvRoomDown'; down.setAttribute('aria-label', 'Previous channel');
      const up = button('CH ►', 'btn small', tune(1)); up.id = 'tvRoomUp'; up.setAttribute('aria-label', 'Next channel');
      controls.append(down, up);
    }
    if (p) { const a = el('a', 'Watch on YouTube', 'btn small'); a.href = p.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; controls.append(a); }
    const url = window.Tube && window.Tube.channelUrl;
    if (url) { const a = el('a', 'The channel', 'btn small'); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; controls.append(a); }
    if (owner()) { const a = el('a', 'Edit the programming on On Air', 'btn small'); a.href = '#youtube'; controls.append(a); }
    info.append(controls);
    if (chans.length > 1) {
      const presets = el('div', null, 'tvroom-presets'); presets.setAttribute('role', 'group'); presets.setAttribute('aria-label', 'Channels');
      chans.forEach((c, k) => {
        const b = button(String(c.number).padStart(2, '0'), `tube-preset${k === i ? ' on' : ''}`, () => { channel = c.id; playing = ''; render(); const n = $(`[data-tvroom-preset="${k}"]`); if (n) n.focus(); });
        b.dataset.tvroomPreset = k; b.title = c.name; b.setAttribute('aria-pressed', String(k === i)); b.setAttribute('aria-label', `Channel ${c.number}: ${c.name}`);
        presets.append(b);
      });
      info.append(presets);
    }
    set.append(info);
    box.append(set);
    if (owner() && window.Tube && window.Tube.lineup && previewingTv()) box.append(el('p', 'PREVIEW: the set shows your programming draft, not what is published.', 'tube-preview'));
  }
  const previewingTv = () => { const n = $('#tubePreviewNote'); return !!(n && !n.hidden); };
  function player(p) {
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${p.videoId}?autoplay=1&rel=0&loop=1&playlist=${p.videoId}`;
    f.title = `${p.title} (YouTube)`; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.setAttribute('allowfullscreen', ''); f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox');
    return f;
  }

  /* ---------- the Library ---------- */
  function library(box) {
    const works = shelf();
    if (owner() && draft) box.append(el('p', 'PREVIEW: the shelf shows your Library draft, not what is published.', 'tube-preview'));
    if (!live && !draft) { $('#tvRoomCardTitle').textContent = 'The Library'; box.append(el('p', loadError ? 'The shelf could not be loaded. Close and reopen to try again.' : 'Taking the books down…', 'muted')); return; }
    const w = works.find(x => x.id === work);
    if (!w) { work = ''; entry = ''; return shelfView(box, works); }
    const e = (w.entries || []).find(x => x.id === entry);
    if (!e) { entry = ''; return workView(box, w); }
    return entryView(box, w, e);
  }
  const meta = w => { const n = (w.entries || []).length; return [KINDS[w.kind] || '', STATUS[w.status] || '', n || !HTTPS.test(w.link || '') ? `${n} ${n === 1 ? 'entry' : 'entries'}` : `on ${site(w.link)}`].filter(Boolean).join(' · '); };
  function go(w, e, focus) { work = w || ''; entry = e || ''; render(); const t = focus && $(focus); (t || $('#tvRoomCardTitle')).focus({ preventScroll: true }); $('#tvRoomCard').scrollTop = 0; }
  function shelfView(box, works) {
    $('#tvRoomCardTitle').textContent = 'The Library';
    box.append(el('p', 'Made-up worlds and the stories from them. Pick a book off the shelf.', 'muted'));
    if (!works.length) { box.append(el('p', 'The shelves are empty for now.', 'empty')); return; }
    const list = el('ul', null, 'library-shelf');
    works.forEach(w => {
      const li = el('li'), b = el('button', null, 'library-spine'); b.type = 'button'; b.dataset.libraryWork = w.id;
      const cover = picture(w.cover, '', 'library-cover');
      if (cover) b.append(cover);
      b.append(el('strong', w.title), el('span', meta(w), 'muted small'));
      b.addEventListener('click', () => go(w.id, '', ''));
      li.append(b); list.append(li);
    });
    box.append(list);
  }
  function workView(box, w) {
    $('#tvRoomCardTitle').textContent = w.title;
    box.append(button('◄ Back to the shelf', 'btn small', () => go('', '', `[data-library-work="${w.id}"]`)));
    box.append(el('p', meta(w), 'muted small'));
    const cover = picture(w.cover, `Cover of ${w.title}`, 'library-image');
    if (cover) box.append(cover);
    if (w.summary) box.append(md(w.summary));
    if (HTTPS.test(w.link || '')) {
      const a = el('a', `Read ${w.title} on ${site(w.link)} ↗`, 'btn library-link'); a.href = w.link; a.target = '_blank'; a.rel = 'noopener noreferrer';
      box.append(a);
    }
    const entries = w.entries || [];
    if (!entries.length) { if (!HTTPS.test(w.link || '')) box.append(el('p', 'Nothing on these pages yet. Updates are on the way.', 'empty')); return; }
    box.append(el('h3', 'Contents'));
    const list = el('ol', null, 'library-contents');
    entries.forEach(e => {
      const li = el('li'), b = el('button', null, 'btn library-entry'); b.type = 'button'; b.dataset.libraryEntry = e.id;
      b.append(el('span', e.title));
      if (e.date) b.append(el('span', e.date, 'muted small'));
      b.addEventListener('click', () => go(w.id, e.id, ''));
      li.append(b); list.append(li);
    });
    box.append(list);
    const newest = entries.filter(e => e.date).sort((a, b) => b.date.localeCompare(a.date))[0];
    if (newest) box.append(el('p', `Latest: ${newest.title} (${newest.date})`, 'muted small'));
  }
  function entryView(box, w, e) {
    const entries = w.entries || [], at = entries.indexOf(e);
    $('#tvRoomCardTitle').textContent = e.title;
    box.append(button(`◄ ${w.title}`, 'btn small', () => go(w.id, '', `[data-library-entry="${e.id}"]`)));
    const art = el('article', null, 'library-page');
    art.append(el('p', [w.title, e.date].filter(Boolean).join(' · '), 'muted small'));
    const img = picture(e.image, e.caption || '', 'library-image');
    if (img) {
      const fig = el('figure', null, 'library-figure'); fig.append(img);
      if (e.caption) fig.append(el('figcaption', e.caption, 'muted small'));
      art.append(fig);
    }
    if (e.body) art.append(md(e.body));
    box.append(art);
    const nav = el('div', null, 'row library-nav');
    if (at > 0) { const b = button(`◄ ${entries[at - 1].title}`, 'btn small', () => go(w.id, entries[at - 1].id, '#libraryNext, #libraryPrev')); b.id = 'libraryPrev'; nav.append(b); }
    if (at < entries.length - 1) { const b = button(`${entries[at + 1].title} ►`, 'btn small', () => go(w.id, entries[at + 1].id, '#libraryNext, #libraryPrev')); b.id = 'libraryNext'; nav.append(b); }
    box.append(nav);
  }

  /* ---------- wiring ---------- */
  function enter() {
    const img = room.querySelector('img[data-src]');
    if (img) { img.src = img.dataset.src; img.removeAttribute('data-src'); }
    requestAnimationFrame(() => { room.scrollLeft = (room.scrollWidth - room.clientWidth) / 2; });
  }
  page.addEventListener('click', ev => {
    const b = ev.target.closest('[data-tvroom]');
    if (b && room.contains(b)) open(b.dataset.tvroom, b);
  });
  $('#tvRoomClose').addEventListener('click', () => close());
  // The programming changed (loaded, or the owner's draft): show it, unless something is playing that is still on air.
  document.addEventListener('tube:change', () => {
    if (view !== 'tv') return;
    const ch = lineup().find(c => c.id === channel), p = ch && ch.program;
    if (playing && p && playing === `${ch.id}\n${p.id}\n${p.videoId}`) return;
    playing = ''; render();
  });

  window.Library = { preview, load, _test: { shelf } };
  window.House.register({ id: 'tvroom', hash: 'tvroom', el: page, enter, leave: () => close(true), escape });
})();
