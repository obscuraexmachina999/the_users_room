/* The Stairwell: through the door at the end of the hallway; it shows the published AI-generated pictures by portfolio. */
'use strict';
const path = require('path');
const { test, assert, isolate, watchErrors } = require('./harness');

const rec = (id, over = {}) => ({ id, category: 'experiments', collaborator: '', title: 'Piece ' + id, body: '', date: '', source: '', series: '', image: `assets/darkroom/${id}.jpg`, ...over });
const ARCHIVE = { records: [
  rec('one', { collaborator: 'meredith', series: 'Neon rain', body: 'Made at **night**.' }), rec('two', { collaborator: 'midjourney' }), rec('three'),
  rec('text-only', { collaborator: 'muse', image: '' }), rec('photograph', { category: 'gallery' }), rec('elsewhere', { image: 'https://example.com/x.jpg' }),
] };
async function open(browser, base, hash = '', opts = {}, archive = ARCHIVE) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...opts });
  await isolate(ctx);
  await ctx.route('**/data/darkroom.json', r => (archive ? r.fulfill({ json: archive }) : r.fulfill({ status: 500, body: '' })));
  await ctx.route('**/assets/darkroom/*.jpg', r => r.fulfill({ path: path.resolve(__dirname, '../../assets/hallway.jpg') }));
  const page = await ctx.newPage(), errors = watchErrors(page);
  await page.goto(base + hash);
  return { ctx, page, errors };
}
const titles = page => page.$$eval('#stairwellContent .stairwell-name', l => l.map(x => x.textContent));

test('stairwell: the far door leads in, its photo loads only then, and Back and Home lead out', async ({ browser, base }) => {
  const { ctx, page, errors } = await open(browser, base);
  const asked = [];
  page.on('request', r => asked.push(new URL(r.url()).pathname));
  await page.click('.hotspot[data-house-door="hallway"]');
  await page.waitForLoadState('networkidle');
  assert.ok(!asked.some(p => p.endsWith('/stairwell.jpg')));
  await page.click('#hall [data-door="far-door"]');
  await page.waitForFunction(() => document.querySelector('#stairwellScene img').naturalWidth === 1600);
  assert.ok(page.url().endsWith('#stairwell'));
  assert.ok(await page.locator('#outside').isHidden());
  assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'stairwellTitle');
  await page.click('#stairwellBack');
  await page.waitForFunction(() => House.current === 'hallway');
  await page.goForward();
  await page.waitForFunction(() => House.current === 'stairwell');
  await page.click('#stairwellHome');
  await page.waitForFunction(() => House.current === 'room');
  assert.deepStrictEqual(errors, []);
  await ctx.close();
});

test('stairwell: each poster opens its portfolio, showing only published AI pictures', async ({ browser, base }) => {
  const { ctx, page, errors } = await open(browser, base, '#stairwell');
  const expected = { meredith: ['Piece one'], muse: [], midjourney: ['Piece two'], all: ['Piece one', 'Piece two', 'Piece three'] };
  for (const [who, want] of Object.entries(expected)) {
    await page.click(`[data-stairwell="${who}"]`);
    await page.waitForSelector('#stairwellContent .stairwell-piece, #stairwellContent .empty');
    assert.deepStrictEqual(await titles(page), want, who);
    assert.strictEqual(await page.getAttribute(`[data-portfolio="${who}"]`, 'aria-pressed'), 'true');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#stairwellCard', { state: 'hidden' });
    assert.ok(await page.evaluate(w => document.activeElement.dataset.stairwell === w, who), 'focus did not return to the poster');
  }
  assert.deepStrictEqual(errors, []);
  await ctx.close();
});

test('stairwell: a piece opens larger, Next goes on, and Esc steps back one thing at a time', async ({ browser, base }) => {
  const { ctx, page, errors } = await open(browser, base, '#stairwell');
  await page.click('[data-stairwell="all"]');
  await page.click('[data-piece="one"]');
  assert.strictEqual(await page.textContent('#stairwellCardTitle'), 'Piece one');
  assert.match(await page.textContent('#stairwellContent'), /Meredith · Neon rain[\s\S]*Made at night/);
  await page.getByRole('button', { name: 'Previous', exact: true }).click();
  assert.strictEqual(await page.textContent('#stairwellCardTitle'), 'Piece three');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  assert.strictEqual(await page.textContent('#stairwellCardTitle'), 'Piece one');
  await page.keyboard.press('Escape');
  assert.ok(await page.evaluate(() => document.activeElement.dataset.piece === 'one'));
  await page.click('[data-portfolio="midjourney"]');
  assert.deepStrictEqual(await titles(page), ['Piece two']);
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#stairwellCard').isHidden());
  assert.strictEqual(await page.evaluate(() => House.current), 'stairwell');
  assert.deepStrictEqual(errors, []);
  await ctx.close();
});

test('stairwell: only the posters and the bottom of the stairs do anything; the stairs are under construction', async ({ browser, base }) => {
  const { ctx, page, errors } = await open(browser, base, '#stairwell');
  assert.deepStrictEqual(await page.$$eval('#stairwellScene .hotspot', l => l.map(b => b.dataset.stairwell || b.id)), ['meredith', 'muse', 'midjourney', 'all', 'stairsEnd']);
  await page.click('#stairsEnd');
  assert.match(await page.textContent('#stairsNotice'), /Under construction/);
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#stairsNotice').isHidden());
  assert.strictEqual(await page.evaluate(() => House.current + ' ' + document.activeElement.id), 'stairwell stairsEnd');
  assert.deepStrictEqual(errors, []);
  await ctx.close();
});

test('stairwell: on a phone it pans, every poster can be tapped, and the card fits', async ({ browser, base }) => {
  const { ctx, page, errors } = await open(browser, base, '#stairwell', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  for (const who of ['meredith', 'muse', 'midjourney', 'all']) {
    await page.locator(`[data-stairwell="${who}"]`).scrollIntoViewIfNeeded();
    await page.tap(`[data-stairwell="${who}"]`);
    const b = await page.locator('#stairwellCard').boundingBox();
    assert.ok(b.x >= 0 && b.x + b.width <= 390 && b.y >= 0 && b.y + b.height <= 844, JSON.stringify(b));
    await page.tap('#stairwellClose');
  }
  assert.deepStrictEqual(errors, []);
  await ctx.close();
});

test('stairwell: when the archive cannot load it says so, and the poster tries again', async ({ browser, base }) => {
  const { ctx, page, errors } = await open(browser, base, '#stairwell', {}, null);
  await page.click('[data-stairwell="all"]');
  await page.getByText('could not be loaded').waitFor();
  await page.click('#stairwellClose');
  await ctx.unroute('**/data/darkroom.json');
  await ctx.route('**/data/darkroom.json', r => r.fulfill({ json: ARCHIVE }));
  await page.click('[data-stairwell="all"]');
  await page.waitForSelector('.stairwell-piece');
  assert.deepStrictEqual(errors, []);
  await ctx.close();
});
