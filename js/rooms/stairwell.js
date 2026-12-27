/* The Stairwell: through the door at the end of the hallway (#stairwell). The posters show the AI-generated
 * portfolios: one collaborator's work each, or all of it. Turning around (#stairsTurn) goes back into the upstairs
 * hallway. The bottom of the stairs (#stairsEnd) leads to another part of the house. Until that room exists it says it is under
 * construction; once its module registers, give the button data-house-door="<that room's id>".
 *
 * It has no data of its own. The cards are the pictures in the Darkroom's Experiments collection (data/darkroom.json).
 * In owner mode "+ Add a card" takes an image, the AI used and a description, and Darkroom.addCard puts them in the
 * Darkroom's private draft, which goes out through the usual review. The owner sees draft cards here, marked as drafts;
 * visitors only ever see the published file. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const page = $('#stairwellRoom'), scene = $('#stairwellScene'), card = $('#stairwellCard'), box = $('#stairwellContent'), notice = $('#stairsNotice');
  if (!page || !scene || !card || !window.House) return;
  const PORTFOLIOS = { all: 'All', meredith: 'Meredith', muse: 'Muse', midjourney: 'Midjourney' };
  const INSTAGRAM = 'https://www.instagram.com/filius_caliginis_aeternae/';
  const ASSET = /^assets\/darkroom\/[a-z0-9-]+\.jpg$/;
  const DRAFT_IMAGE = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
  const form = $('#stairwellForm'), say = $('#stairwellStatus');
  let adding = false, saving = false;
  let pieces = null, failed = false, who = 'all', viewing = '', opener = null;

  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
  const button = (text, onClick, cls = 'btn small') => { const b = el('button', text, cls); b.type = 'button'; b.addEventListener('click', onClick); return b; };
  const owner = () => !!(window.Owner && window.Owner.isOn());
  const draft = () => (owner() && window.PageEdit ? window.PageEdit.draftOf('data/darkroom.json') : null);
  const hung = (records, image) => records.filter(r => r && r.category === 'experiments' && image(r.image || ''));
  /** The owner's draft if there is one, otherwise what is published; null until something has loaded. */
  function cards() {
    const d = draft();
    return d ? hung(d.data.records, s => ASSET.test(s) || DRAFT_IMAGE.test(s)) : pieces;
  }
  const isDraft = r => DRAFT_IMAGE.test(r.image);
  const shown = () => (cards() || []).filter(r => who === 'all' || r.collaborator === who);
  const aiName = r => (r.collaborator && PORTFOLIOS[r.collaborator]) || r.source || 'AI';
  const meta = r => [r.series, r.date, r.collaborator && r.source].filter(Boolean).join(' · ');
  const focusTitle = () => $('#stairwellCardTitle').focus({ preventScroll: true });

  async function load() {
    try {
      const res = await fetch('data/darkroom.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error('unavailable');
      const d = await res.json();
      pieces = hung(d.records, s => ASSET.test(s));
      failed = false;
    } catch (e) { failed = !pieces; }
    if (!card.hidden && !viewing && !adding) render();
  }

  function picture(r, lazy) {
    const img = el('img');
    img.alt = r.title; if (lazy) img.loading = 'lazy'; img.src = r.image;
    return img;
  }
  /** The strip at the top of every card: which AI made it. */
  function plate(r) {
    const p = el('span', null, 'ai-card-plate');
    p.append(el('span', aiName(r), 'ai-card-name'));
    if (isDraft(r)) p.append(el('span', 'Draft', 'ai-card-draft'));
    return p;
  }
  function view(id) { say.textContent = ''; viewing = id; render(); card.scrollTop = 0; focusTitle(); }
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
    const big = el('article', null, 'ai-card ai-card-open'), body = el('div', null, 'ai-card-text darkroom-body');
    if (window.RoomMarkdown) body.innerHTML = window.RoomMarkdown(r.body || r.title); else body.textContent = r.body || r.title;
    big.append(plate(r), picture(r), body);
    if (meta(r)) big.append(el('p', meta(r), 'muted small'));
    box.append(nav, big);
  }
  function render() {
    box.replaceChildren();
    form.hidden = !adding; box.hidden = adding;
    if (adding) { $('#stairwellCardTitle').textContent = 'Add a card'; return; }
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
    if (owner()) {
      const row = el('div', null, 'row stairwell-nav');
      row.append(button('+ Add a card', add));
      if (draft()) {
        const go = el('a', 'Review and publish', 'btn small'); go.href = '#import';
        row.append(go, el('span', 'Previewing your private draft. In the review, tick darkroom.json.', 'muted small'));
      }
      box.append(row);
    }
    if (!cards()) box.append(el('p', failed ? 'The portfolios could not be loaded. Close this and try the poster again.' : 'Loading the portfolios…', 'muted'));
    else if (!list.length) box.append(el('p', 'Nothing has been hung here yet.', 'empty'));
    else {
      const grid = el('div', null, 'darkroom-grid stairwell-grid');
      for (const r of list) {
        const b = button(null, () => view(r.id), 'ai-card stairwell-piece');
        b.dataset.piece = r.id;
        b.append(plate(r), picture(r, true), el('span', r.body || r.title, 'ai-card-text'));
        grid.append(b);
      }
      box.append(grid);
    }
    const more = el('p'); more.append(insta); box.append(more);
  }

  /* ---------- owner mode: add a card ---------- */
  function add() {
    if (!owner()) return;
    if (!saving && who !== 'all') $('#stairwellAi').value = who;
    adding = true; viewing = ''; say.textContent = '';
    otherRow(); render(); card.scrollTop = 0; focusTitle();
  }
  function stopAdding() { adding = false; say.textContent = ''; render(); focusTitle(); }
  function otherRow() { $('#stairwellOtherRow').hidden = $('#stairwellAi').value !== 'other'; }
  async function save(ev) {
    ev.preventDefault();
    if (saving || !owner()) return;
    const ai = $('#stairwellAi').value, other = ai === 'other', name = $('#stairwellOther').value.trim();
    if (other && !name) { say.textContent = 'Not saved: name the AI you used.'; $('#stairwellOther').focus(); return; }
    saving = true; $('#stairwellSave').disabled = true; say.textContent = 'Saving…';
    try {
      const id = await window.Darkroom.addCard({ file: $('#stairwellFile').files[0], collaborator: other ? '' : ai, source: other ? name : '', description: $('#stairwellText').value });
      form.reset(); otherRow();
      if (card.hidden || !adding) return; // walked away while it saved: the card is in the draft
      adding = false; who = other ? 'all' : ai; render();
      say.textContent = 'Card saved as a private draft.';
      const b = box.querySelector(`[data-piece="${CSS.escape(id)}"]`);
      if (b) b.focus();
    } catch (e) { say.textContent = `Not saved: ${e.message}`; }
    finally { saving = false; $('#stairwellSave').disabled = false; }
  }

  function open(id, from) {
    who = id; viewing = ''; adding = false; say.textContent = ''; opener = from;
    scene.inert = true; card.hidden = false; card.scrollTop = 0;
    if (failed) { failed = false; load(); }
    render(); focusTitle();
  }
  function close(quiet) {
    if (card.hidden && notice.hidden) return false;
    card.hidden = notice.hidden = true; scene.inert = false; viewing = ''; adding = false; box.replaceChildren();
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
  $('#stairwellAdd').addEventListener('click', ev => { if (owner()) { open('all', ev.currentTarget); add(); } });
  $('#stairwellAi').addEventListener('change', otherRow);
  $('#stairwellCancel').addEventListener('click', stopAdding);
  form.addEventListener('submit', save);
  $('#stairsEnd').addEventListener('click', ev => {
    if (ev.currentTarget.dataset.houseDoor) return;
    opener = ev.currentTarget; scene.inert = true; notice.hidden = false;
    $('#stairsNoticeTitle').focus({ preventScroll: true });
  });
  // Turn around: always the hallway, also when the stairwell was opened by its address and has no door behind it in
  // the history (House.back would go home then). That entry becomes the hallway's, so the way home still works.
  $('#stairsTurn').addEventListener('click', () => {
    if (history.state && history.state.fitmHouse === 'stairwell') { window.House.back(); return; }
    history.replaceState(null, '', '#hallway');
    window.House.go('hallway');
  });
  $('#stairsNoticeClose').addEventListener('click', () => close());
  $('#stairwellClose').addEventListener('click', () => close());
  window.House.register({ id: 'stairwell', hash: 'stairwell', el: page, enter, leave: () => close(true),
    escape: () => { if (adding) { stopAdding(); return true; } if (viewing) { backToWall(); return true; } return close(); } });
})();
