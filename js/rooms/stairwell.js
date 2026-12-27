/* The Stairwell: through the door at the end of the hallway (#stairwell). The posters show the AI-generated
 * portfolios: one collaborator's work each, or all of it. Nothing else in the scene does anything, except the bottom of
 * the stairs (#stairsEnd), which leads to another part of the house. Until that room exists it says it is under
 * construction; once its module registers, give the button data-house-door="<that room's id>".
 *
 * It has no data of its own. The pieces are the published pictures in the Darkroom's Experiments collection
 * (data/darkroom.json), so the owner adds and edits them in the Darkroom's Owner workspace. It only ever reads the
 * published file: private drafts are previewed in the Darkroom, never here. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const page = $('#stairwellRoom'), scene = $('#stairwellScene'), card = $('#stairwellCard'), box = $('#stairwellContent'), notice = $('#stairsNotice');
  if (!page || !scene || !card || !window.House) return;
  const PORTFOLIOS = { all: 'All', meredith: 'Meredith', muse: 'Muse', midjourney: 'Midjourney' };
  const INSTAGRAM = 'https://www.instagram.com/filius_caliginis_aeternae/';
  const ASSET = /^assets\/darkroom\/[a-z0-9-]+\.jpg$/;
  let pieces = null, failed = false, who = 'all', viewing = '', opener = null;

  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
  const button = (text, onClick, cls = 'btn small') => { const b = el('button', text, cls); b.type = 'button'; b.addEventListener('click', onClick); return b; };
  const shown = () => (pieces || []).filter(r => who === 'all' || r.collaborator === who);
  const meta = r => [r.collaborator && PORTFOLIOS[r.collaborator], r.series, r.date, r.source].filter(Boolean).join(' · ');
  const focusTitle = () => $('#stairwellCardTitle').focus({ preventScroll: true });

  async function load() {
    try {
      const res = await fetch('data/darkroom.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error('unavailable');
      const d = await res.json();
      pieces = d.records.filter(r => r && r.category === 'experiments' && ASSET.test(r.image || ''));
      failed = false;
    } catch (e) { failed = !pieces; }
    if (!card.hidden && !viewing) render();
  }

  function picture(r, lazy) {
    const img = el('img');
    img.alt = r.title; if (lazy) img.loading = 'lazy'; img.src = r.image;
    return img;
  }
  function view(id) { viewing = id; render(); card.scrollTop = 0; focusTitle(); }
  function backToWall() {
    const id = viewing;
    viewing = ''; render();
    const b = box.querySelector(`[data-piece="${CSS.escape(id)}"]`);
    if (b) b.focus(); else focusTitle();
  }
  function renderPiece(list, i) {
    const r = list[i];
    $('#stairwellCardTitle').textContent = r.title;
    const nav = el('div', null, 'row stairwell-nav');
    nav.append(button('◄ All pieces', backToWall));
    if (list.length > 1) {
      nav.append(button('Previous', () => view(list[(i + list.length - 1) % list.length].id)),
        button('Next', () => view(list[(i + 1) % list.length].id)), el('span', `${i + 1} of ${list.length}`, 'muted'));
    }
    box.append(nav, picture(r));
    if (meta(r)) box.append(el('p', meta(r), 'muted small'));
    if (r.body) {
      const body = el('div', null, 'darkroom-body');
      if (window.RoomMarkdown) body.innerHTML = window.RoomMarkdown(r.body); else body.textContent = r.body;
      box.append(body);
    }
  }
  function render() {
    box.replaceChildren();
    const list = shown(), at = list.findIndex(r => r.id === viewing);
    if (at >= 0) { renderPiece(list, at); return; }
    viewing = '';
    $('#stairwellCardTitle').textContent = who === 'all' ? 'AI-generated portfolios' : `${PORTFOLIOS[who]} portfolio`;
    const tabs = el('div', null, 'darkroom-ai-tabs');
    tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Portfolio');
    for (const [id, name] of Object.entries(PORTFOLIOS)) {
      const b = button(name, () => { who = id; render(); box.querySelector(`[data-portfolio="${id}"]`).focus(); }, 'btn small' + (who === id ? ' primary' : ''));
      b.dataset.portfolio = id; b.setAttribute('aria-pressed', String(who === id));
      tabs.append(b);
    }
    const insta = el('a', 'More AI-generated work on Instagram', 'btn small');
    insta.href = INSTAGRAM; insta.target = '_blank'; insta.rel = 'noopener noreferrer';
    box.append(tabs);
    if (!pieces) box.append(el('p', failed ? 'The portfolios could not be loaded. Close this and try the poster again.' : 'Loading the portfolios…', 'muted'));
    else if (!list.length) box.append(el('p', 'Nothing has been hung here yet.', 'empty'));
    else {
      const grid = el('div', null, 'darkroom-grid');
      for (const r of list) {
        const b = button(null, () => view(r.id), 'darkroom-record stairwell-piece');
        b.dataset.piece = r.id;
        b.append(picture(r, true), el('span', r.title, 'stairwell-name'));
        if (meta(r)) b.append(el('span', meta(r), 'muted small'));
        grid.append(b);
      }
      box.append(grid);
    }
    const more = el('p'); more.append(insta); box.append(more);
  }

  function open(id, from) {
    who = id; viewing = ''; opener = from;
    scene.inert = true; card.hidden = false; card.scrollTop = 0;
    if (failed) { failed = false; load(); }
    render(); focusTitle();
  }
  function close(quiet) {
    if (card.hidden && notice.hidden) return false;
    card.hidden = notice.hidden = true; scene.inert = false; viewing = ''; box.replaceChildren();
    if (!quiet && opener) opener.focus({ preventScroll: true });
    opener = null;
    return true;
  }
  function enter() {
    const img = scene.querySelector('img[data-src]');
    if (img) { img.src = img.dataset.src; img.removeAttribute('data-src'); }
    // On narrow screens the stairwell pans: start looking down the stairs.
    requestAnimationFrame(() => { scene.scrollLeft = (scene.scrollWidth - scene.clientWidth) / 2; });
    load();
  }

  scene.querySelectorAll('[data-stairwell]').forEach(b => b.addEventListener('click', () => open(b.dataset.stairwell, b)));
  $('#stairsEnd').addEventListener('click', ev => {
    if (ev.currentTarget.dataset.houseDoor) return;
    opener = ev.currentTarget; scene.inert = true; notice.hidden = false;
    $('#stairsNoticeTitle').focus({ preventScroll: true });
  });
  $('#stairsNoticeClose').addEventListener('click', () => close());
  $('#stairwellClose').addEventListener('click', () => close());
  window.House.register({ id: 'stairwell', hash: 'stairwell', el: page, enter, leave: () => close(true),
    escape: () => { if (viewing) { backToWall(); return true; } return close(); } });
})();
