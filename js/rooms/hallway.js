/* The Hallway: the first room outside The User's room, through the EXIT by its doorway (#hallway).
 *
 * A room module: it registers with the house (js/house.js), which handles the way in and out, the address, focus and
 * keyboard ownership. This file only knows what is inside the hallway.
 *
 * Every door leads somewhere different. Until its room is built a door says it is under construction; once a room
 * module registers, give the door data-house-door="<that room's id>" and the house walks through it.
 *
 * Hidden: the House blueprint fuse box darkens the hall, revealing a glowing ceiling seam. Follow it to discover
 * the attic. The discovery is remembered in this browser, not an authorization mechanism. The separate red glow
 * still opens the original riddle and thank-you note (data/hallway.json).
 *
 * The photo loads the first time the hallway is entered, so it never adds weight to the room's first load. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const page = $('#outside'), hall = $('#hall');
  if (!page || !hall || !window.House) return;
  // Where each door leads, until its room exists: the name its notice shows.
  const DOORS = {
    'door-3': { name: 'Door 7 · The Users Room' },
    'side-door': { name: 'Door 8 · The Darkroom' },
    'door-5': { name: 'Door 10 · Scrap Room' },
    'door-4': { name: 'Door 9 · TV Room & Library' },
  };
  const DISCOVERY_KEY = 'fitm.house.attic';
  let opener = null, data = null, step = 0, atticFound = false;
  // Carry forward discoveries from the earlier session-only prebuild.
  try { atticFound = localStorage.getItem(DISCOVERY_KEY) === '1'; } catch (e) { /* storage optional */ }
  try { atticFound = atticFound || sessionStorage.getItem(DISCOVERY_KEY) === '1'; } catch (e) { /* storage optional */ }
  if (atticFound) rememberAttic();
  const attic = $('.hotspot[data-hall="attic"]'), ceiling = $('.hotspot[data-hall="ceiling"]');
  const fuse = $('.hotspot[data-hall="fuse"]'), hatchButton = $('#hallHatch'), fuseButton = $('#hallFuse');
  const say = text => { $('#hallHint').textContent = text; };
  function rememberAttic() {
    atticFound = true;
    try { localStorage.setItem(DISCOVERY_KEY, '1'); } catch (e) { /* discovery works for this visit */ }
  }
  function updateAttic() {
    const off = hall.dataset.lamp === 'off';
    hall.dataset.atticFound = String(atticFound);
    ceiling.hidden = off || atticFound;
    attic.hidden = hatchButton.hidden = !atticFound && !off;
    const label = atticFound ? 'Ceiling hatch' : 'A line of light';
    attic.setAttribute('aria-label', label);
    attic.querySelector('.hs-name').textContent = hatchButton.textContent = label;
    for (const control of [fuse, fuseButton]) control.setAttribute('aria-pressed', String(off));
    $('.hotspot[data-hall="glow"]').hidden = !off;
  }

  function enter() {
    const img = hall.querySelector('img[data-src]');
    if (img) { img.src = img.dataset.src; img.removeAttribute('data-src'); }
    delete hall.dataset.lamp; say(''); updateAttic();
    // On narrow screens the hallway pans: start looking down the middle.
    requestAnimationFrame(() => { hall.scrollLeft = (hall.scrollWidth - hall.clientWidth) / 2; });
  }

  /* ---------- cards: a door's notice, the riddles ---------- */
  const openCard = () => [$('#doorNotice'), $('#riddle')].find(c => !c.hidden);
  function showCard(card, from) {
    opener = from; card.hidden = false; hall.inert = true;
    card.querySelector('h2').focus({ preventScroll: true });
  }
  function closeCard(quiet) {
    const card = openCard(); if (!card) return false;
    card.hidden = true; hall.inert = false;
    if (!quiet && opener) opener.focus({ preventScroll: true });
    opener = null;
    return true;
  }
  function door(btn) {
    const d = DOORS[btn.dataset.door] || { name: 'This door' };
    $('#doorName').textContent = d.name;
    showCard($('#doorNotice'), btn);
  }

  /* ---------- the hidden riddle ---------- */
  const markFound = id => { if (window.Found) window.Found.mark(id); };
  async function loadRiddles() {
    if (data) return data;
    try { const r = await fetch('data/hallway.json', { cache: 'no-cache' }); if (r.ok) data = await r.json(); } catch (e) { data = null; }
    return data;
  }
  function paintStep() {
    const R = data.riddles, q = R[step];
    $('#riddleStep').textContent = `Riddle ${step + 1} of ${R.length}`;
    $('#riddleQ').textContent = q.question;
    const box = $('#riddleChoices'); box.replaceChildren();
    q.choices.forEach((c, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn'; b.textContent = c;
      b.addEventListener('click', () => answer(i, b));
      box.appendChild(b);
    });
  }
  function answer(i, b) {
    const q = data.riddles[step];
    if (i !== q.answer) {
      b.classList.remove('wrong'); void b.offsetWidth; b.classList.add('wrong');
      $('#riddleSay').textContent = `Not quite. ${q.hint || 'Try again.'}`;
      return;
    }
    step++;
    if (step < data.riddles.length) { paintStep(); $('#riddleSay').textContent = 'Right. Next one.'; $('#riddleChoices .btn').focus(); return; }
    // solved: the thank-you note
    $('#riddleGame').hidden = true;
    const note = $('#riddleNote'); note.replaceChildren();
    String((data.thanks && data.thanks.message) || '').split(/\n\s*\n/).forEach(t => { const p = document.createElement('p'); p.textContent = t.trim(); note.appendChild(p); });
    $('#riddleSig').textContent = data.thanks && data.thanks.signature ? `— ${data.thanks.signature}` : '';
    $('#riddleThanks').hidden = false;
    $('#riddleTitle').textContent = 'A thank-you note';
    $('#riddleTitle').focus({ preventScroll: true });
    markFound('hallway-note');
  }
  async function riddle(btn) {
    $('#riddleTitle').textContent = 'A note under the door';
    $('#riddleThanks').hidden = true; $('#riddleGame').hidden = false; $('#riddleSay').textContent = '';
    showCard($('#riddle'), btn);
    const d = await loadRiddles();
    if (!d || !Array.isArray(d.riddles) || !d.riddles.length) { $('#riddleIntro').textContent = 'The note is too faded to read.'; $('#riddleGame').hidden = true; return; }
    $('#riddleIntro').textContent = d.intro || '';
    step = 0; paintStep();
  }

  /* ---------- wiring ---------- */
  $('#doorClose').addEventListener('click', () => closeCard());
  $('#riddleClose').addEventListener('click', () => closeCard());
  hall.querySelectorAll('.hotspot[data-door]').forEach(b => b.addEventListener('click', () => { if (!b.dataset.houseDoor) door(b); }));
  function toggleLights() {
    if (!window.House.owns('hallway')) return;
    const off = hall.dataset.lamp !== 'off';
    if (off) hall.dataset.lamp = 'off'; else delete hall.dataset.lamp;
    updateAttic();
    say(off ? 'The lights are out. Look around.' : 'The lights are on.');
  }
  [fuse, fuseButton].forEach(control => control.addEventListener('click', toggleLights));
  ceiling.addEventListener('click', () => {
    if (!ceiling.hidden) say("It won't budge. There's a thin line of light around the edge, but the hall is too bright to see it properly.");
  });
  $('.hotspot[data-hall="glow"]').addEventListener('click', ev => riddle(ev.currentTarget));

  function enterAttic(ev) {
    if (!window.House.owns('hallway') || attic.hidden) return;
    rememberAttic();
    updateAttic();
    window.House.go('hidden-attic', ev.currentTarget);
  }
  [attic, hatchButton].forEach(control => control.addEventListener('click', enterAttic));
  window.House.register({ id: 'hallway', hash: 'hallway', el: page, enter, leave: () => closeCard(true), escape: () => closeCard() });
  window.Hallway = { doors: DOORS, atticDiscovered: () => atticFound };
})();
