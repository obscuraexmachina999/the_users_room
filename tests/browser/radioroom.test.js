/* The Radio Room: Door 3 opens it; each object shows the journal's published music entries, and only those; the door
 * leads to the hallway; loading problems and an empty archive are said plainly. */
'use strict';
const { test, assert, isolate, watchErrors } = require('./harness');

const M = (id, title, model, category, date, extra = {}) => ({ id, type: 'music', title, model, category, date, body: `About **${title}**.`, tags: ['tape'], rating: 4, url: `https://example.com/${id}`, createdAt: `${date}T00:00:00Z`, updatedAt: `${date}T00:00:00Z`, ...extra });
const ENTRIES = [
  M('m1', 'Oldest', 'KloudBug', 'phonk', '2026-01-01'),
  M('m2', 'Newest', 'Kloudbug', 'phonk', '2026-03-01', { body: '<img src=x onerror="window.pwned=1"> text', url: 'javascript:window.pwned=1' }),
  M('m3', 'Middle', 'Another Band', 'numetal', '2026-02-01'),
  M('m4', 'Not public', 'Hidden Artist', 'rap', '2026-04-01', { visibility: 'draft' }),
  { id: 'l1', type: 'log', title: 'A log entry', date: '2026-05-01', body: 'x' },
];
async function open(browser, base, { opts = { viewport: { width: 1280, height: 800 } }, path = '#radio-room', entries = ENTRIES, reply } = {}) {
  const ctx = await browser.newContext(opts);
  await isolate(ctx);
  await ctx.route('**/data/journal.json', r => reply ? reply(r) : r.fulfill({ json: { version: 1, entries } }));
  const page = await ctx.newPage();
  const errors = watchErrors(page);
  await page.goto(base + path);
  const obj = async o => { await page.click(`#radioScene [data-radio="${o}"]`); await page.waitForSelector('#radioCard:not([hidden])'); };
  const done = async () => { assert.deepStrictEqual(errors, [], errors.join(' | ')); await ctx.close(); };
  return { page, obj, done };
}
const titles = page => page.$$eval('#radioContent .radio-tape strong', n => n.map(x => x.textContent));
const heading = page => page.textContent('#radioCardTitle');
const focusId = page => page.evaluate(() => document.activeElement.id);

test('radio room: Door 3 opens it, its photo loads only then, and every way back works', async ({ browser, base }) => {
  const { page, done } = await open(browser, base, { path: '' });
  const asked = [];
  page.on('request', r => asked.push(new URL(r.url()).pathname));
  await page.click('.hotspot[data-house-door="hallway"]');
  await page.waitForSelector('#outside:not([hidden])');
  assert.ok(!asked.some(p => p.endsWith('/assets/radioroom.jpg')));
  for (const how of ['door', 'button', 'escape', 'history']) {
    await page.click('#hall .hotspot[data-door="door-3"]');
    await page.waitForSelector('#radioRoom:not([hidden])');
    assert.ok(page.url().endsWith('#radio-room'));
    assert.strictEqual(await focusId(page), 'radioTitle');
    if (how === 'door') await page.click('#radioDoor');
    else if (how === 'button') await page.click('#radioRoom [data-house-back]');
    else if (how === 'escape') await page.keyboard.press('Escape');
    else await page.goBack();
    await page.waitForSelector('#outside:not([hidden])');
    assert.ok(await page.locator('#radioRoom').isHidden(), how);
  }
  await page.waitForFunction(() => { const i = document.querySelector('#radioRoom .scene-img'); return i.complete && i.naturalWidth === 1600; });
  await page.click('#hall .hotspot[data-door="door-3"]');
  await page.click('#radioRoom [data-house-home]');
  await page.waitForFunction(() => window.House.current === 'room');
  await done();
});

test('radio room: opened by its address, the door still leads to the hallway', async ({ browser, base }) => {
  const { page, done } = await open(browser, base);
  await page.waitForSelector('#radioRoom:not([hidden])');
  await page.click('#radioDoor');
  await page.waitForSelector('#outside:not([hidden])');
  assert.ok(page.url().endsWith('#hallway'));
  await page.click('#hallHome');
  await page.waitForFunction(() => window.House.current === 'room');
  await done();
});

test('radio room: the archive holds every published music entry, newest first, and nothing else', async ({ browser, base }) => {
  const { page, obj, done } = await open(browser, base);
  await obj('reel');
  await page.waitForSelector('#radioContent .radio-tape');
  assert.deepStrictEqual(await titles(page), ['Newest', 'Middle', 'Oldest']);
  await page.click('[data-entry="m2"]');
  assert.strictEqual(await heading(page), 'Newest');
  assert.strictEqual(await page.locator('#radioContent img, #radioContent a').count(), 0, 'markup or an unsafe link got through');
  assert.strictEqual(await page.evaluate(() => window.pwned), undefined);
  await page.keyboard.press('Escape'); // back to the list, on the entry just read
  assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.entry), 'm2');
  await page.click('[data-entry="m3"]');
  const a = page.locator('#radioContent a').first();
  assert.deepStrictEqual([await a.getAttribute('href'), await a.getAttribute('target'), await a.getAttribute('rel')], ['https://example.com/m3', '_blank', 'noopener noreferrer']);
  assert.strictEqual(await page.textContent('.radio-body strong'), 'Middle');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  assert.ok(await page.locator('#radioCard').isHidden());
  assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.radio), 'reel');
  await done();
});

test('radio room: the radio tunes through the entries and the dial picks its genre', async ({ browser, base }) => {
  const { page, obj, done } = await open(browser, base);
  await obj('radio');
  await page.waitForSelector('#radioContent h3');
  const now = () => page.textContent('#radioContent h3');
  assert.strictEqual(await now(), 'Newest');
  await page.click('[data-tune="1"]'); assert.strictEqual(await now(), 'Middle');
  assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.tune), '1', 'focus left the button');
  assert.match(await page.textContent('#radioSay'), /Station 2 of 3: Middle, Another Band/);
  await page.click('[data-tune="1"]'); await page.click('[data-tune="1"]'); assert.strictEqual(await now(), 'Newest');
  await page.click('[data-tune="-1"]'); assert.strictEqual(await now(), 'Oldest');
  await page.click('#radioClose');
  await obj('dial');
  assert.deepStrictEqual(await page.$$eval('[data-genre]', n => n.map(x => x.textContent)), ['All (3)', 'Nu Metal (1)', 'Phonk (2)']);
  await page.click('[data-genre="phonk"]');
  assert.strictEqual(await page.getAttribute('[data-genre="phonk"]', 'aria-pressed'), 'true');
  assert.deepStrictEqual(await titles(page), ['Newest', 'Oldest']);
  await page.click('#radioClose');
  await obj('radio');
  assert.match(await page.textContent('.radio-station'), /Station 1 of 2 · Phonk/);
  await done();
});

test('radio room: the tapes list artists and genres, one shelf per artist however the name is typed', async ({ browser, base }) => {
  const { page, obj, done } = await open(browser, base);
  await obj('tapes');
  await page.waitForSelector('[data-artist]');
  assert.deepStrictEqual(await page.$$eval('[data-artist]', n => n.map(x => x.textContent)), ['Another Band (1)', 'Kloudbug (2)']);
  await page.click('[data-artist="kloudbug"]');
  assert.deepStrictEqual(await titles(page), ['Newest', 'Oldest']);
  await page.keyboard.press('Escape');
  await page.click('[data-shelf-genre="nu-metal"]');
  assert.deepStrictEqual(await titles(page), ['Middle']);
  await done();
});

test('radio room: the microphone, an empty archive and a failed load each say so', async ({ browser, base }) => {
  let r = await open(browser, base, { entries: [ENTRIES[4]] });
  await r.obj('mic');
  assert.match(await r.page.textContent('#radioContent'), /No interviews or commentary recorded yet/);
  await r.page.click('#radioClose');
  for (const o of ['radio', 'dial', 'reel', 'tapes']) {
    await r.obj(o);
    await r.page.waitForFunction(() => /No music has been published yet/.test(document.getElementById('radioContent').textContent));
    await r.page.click('#radioClose');
  }
  await r.done();
  let down = true;
  r = await open(browser, base, { reply: x => down ? x.fulfill({ status: 500, body: '' }) : x.fulfill({ json: { version: 1, entries: ENTRIES } }) });
  await r.obj('reel');
  await r.page.waitForFunction(() => /could not be loaded/.test(document.getElementById('radioContent').textContent));
  down = false;
  await r.page.click('#radioContent .btn');
  await r.page.waitForSelector('#radioContent .radio-tape');
  await r.done();
});

test('radio room: on a phone it starts at the radio, and every object can be tapped and fits', async ({ browser, base }) => {
  const { page, done } = await open(browser, base, { opts: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } });
  await page.waitForFunction(() => document.getElementById('radioScene').scrollLeft > 0);
  const x = await page.evaluate(() => { const b = document.querySelector('[data-radio="radio"]').getBoundingClientRect(); return b.left + b.width / 2; });
  assert.ok(x > 0 && x < 390, `the radio is out of view at ${x}`);
  for (const o of ['radio', 'dial', 'reel', 'tapes', 'mic']) {
    await page.tap(`[data-radio="${o}"]`);
    await page.waitForSelector('#radioCard:not([hidden])');
    const b = await page.locator('#radioCard').boundingBox();
    assert.ok(b.x >= 0 && b.x + b.width <= 390 && b.y >= 0 && b.y + b.height <= 844, `${o}: ${JSON.stringify(b)}`);
    assert.ok(await page.evaluate(() => { const c = document.getElementById('radioCard'); return c.scrollWidth <= c.clientWidth; }), `${o}: the card scrolls sideways`);
    await page.tap('#radioClose');
  }
  assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.ok(await page.evaluate(() => { const s = document.getElementById('radioScene'), i = s.querySelector('.scene'); return s.scrollWidth <= Math.ceil(i.getBoundingClientRect().width) + 1; }), 'a label widens the room');
  await done();
});
