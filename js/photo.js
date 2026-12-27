/* Photography data (data/photo.json): the cameras, shooting stats and custom film recipes. The Darkroom
 * (js/rooms/darkroom.js) is the only place that shows them; this file loads them and builds the pieces. */
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmt = n => (Number.isFinite(n) ? n.toLocaleString('en-US') : '—');
  let data = { since: '', images: null, recipesMade: null, gear: [], recipes: [] };
  let failed = false;

  let live = null, draft = null;   // the published file, and the owner's draft shown as a preview (js/pageedit.js)
  function use(d) {
    data = {
      since: /^\d{4}-\d{2}$/.test(d.since) ? d.since : '',
      images: Number.isFinite(+d.images) && d.images !== null && d.images !== '' ? +d.images : null,
      recipesMade: Number.isFinite(+d.recipesMade) && d.recipesMade !== null && d.recipesMade !== '' ? +d.recipesMade : null,
      gear: (Array.isArray(d.gear) ? d.gear : []).filter(g => g && g.body).map(g => ({ brand: String(g.brand || ''), body: String(g.body), status: g.status === 'current' ? 'current' : 'sold', note: String(g.note || '') })),
      recipes: (Array.isArray(d.recipes) ? d.recipes : []).filter(r => r && r.name).map(r => ({ name: String(r.name), base: String(r.base || ''), note: String(r.note || ''), settings: r.settings && typeof r.settings === 'object' ? Object.entries(r.settings).map(([k, v]) => [String(k), String(v)]) : [] })),
    };
  }
  function apply() {
    if (draft || live) use(draft || live);
    window.Darkroom?.refresh();
  }
  async function load() {
    if (location.protocol === 'file:') return;
    try {
      const res = await fetch('data/photo.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      live = await res.json();
      failed = false;
    } catch (e) { failed = true; console.warn('Could not load data/photo.json', e); }
    apply();
  }
  /** Owner mode: show a draft (or null for the live version). */
  function preview(d) { draft = d && typeof d === 'object' ? d : null; apply(); }

  function months() {
    if (!data.since) return null;
    const [y, m] = data.since.split('-').map(Number), now = new Date();
    return Math.max(1, (now.getFullYear() - y) * 12 + now.getMonth() + 1 - m);
  }
  const sinceLabel = () => data.since ? new Date(data.since + '-15').toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : '—';

  function statsHTML() {
    const brands = new Set(data.gear.map(g => g.brand).filter(Boolean));
    const tile = (n, l) => `<div class="stat"><div class="num">${esc(n)}</div><div class="label">${esc(l)}</div></div>`;
    const mo = months();
    return [
      tile(data.images != null ? `${fmt(data.images)}+` : '—', 'Images taken'),
      tile(sinceLabel(), 'Shooting since'),
      tile(mo != null ? `${mo}` : '—', 'Months behind the lens'),
      tile(mo && data.images ? `~${fmt(Math.round(data.images / (mo * 30.4)))}` : '—', 'Frames per day, average'),
      tile(String(brands.size), 'Camera brands'),
      tile(String(data.gear.length), 'Camera bodies'),
      tile(fmt(Math.max(data.recipesMade || 0, data.recipes.length)), 'Custom film recipes'),
    ].join('');
  }
  /** Film recipes with their settings; empty when there are none. */
  function recipesHTML() {
    const cards = data.recipes.map(r => `
      <article class="recipe-card">
        <h4>${esc(r.name)}</h4>
        ${r.base ? `<p class="recipe-base">Base: ${esc(r.base)}</p>` : ''}
        ${r.settings.length ? `<dl>${r.settings.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}
        ${r.note ? `<p class="muted">${esc(r.note)}</p>` : ''}
      </article>`).join('');
    return cards && `<div class="recipe-grid">${cards}</div>`;
  }

  function init() {
    window.Photo.ready = load();
    return window.Photo.ready;
  }
  window.Photo = { init, preview, statsHTML, recipesHTML, gear: () => data.gear, failed: () => failed && !draft };
})();
