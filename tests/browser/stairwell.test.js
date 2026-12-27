/* The Stairwell: through the door at the end of the hallway; it shows the published AI-generated pictures by portfolio. */
'use strict';
const path = require('path');
const fs = require('fs');
const { test, assert, isolate, watchErrors, mockGitHub } = require('./harness');

const rec = (id, over = {}) => ({ id, category: 'experiments', collaborator: '', title: 'Piece ' + id, body: '', date: '', source: '', series: '', image: `assets/darkroom/${id}.jpg`, ...over });
const ARCHIVE = { records: [
  rec('one', { collaborator: 'meredith', series: 'Neon rain', body: '' }), rec('two', { collaborator: 'midjourney', body: 'Made at **night**.', title: 'Piece two' }), rec('three'),
  rec('text-only', { collaborator: 'muse', image: '' }), rec('photograph', { category: 'gallery' }), rec('elsewhere', { image: 'https://example.com/x.jpg' }),
] };
async function open(browser, base, hash = '', opts = {}, archive = ARCHIVE) {
  const { gh, owner, ...context } = opts;
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...context });
  await isolate(ctx);
  await ctx.route('**/data/darkroom.json', r => (archive ? r.fulfill({ json: archive }) : r.fulfill({ status: 500, body: '' })));
  if (opts.gh) await ctx.route('https://api.github.com/**', opts.gh.handler);
  if (opts.owner) await ctx.addInitScript(() => { if (top !== window) return; localStorage.setItem('fitm.owner.on', '1'); sessionStorage.setItem('fitm.owner.token', 'github_pat_TEST' + 'a'.repeat(30)); });
  await ctx.route('**/assets/darkroom/*.jpg', r => r.fulfill({ path: path.resolve(__dirname, '../../assets/hallway.jpg') }));
  const page = await ctx.newPage(), errors = watchErrors(page);
  await page.goto(base + hash);
  return { ctx, page, errors };
}
const titles = page => page.$$eval('#stairwellContent .stairwell-piece .ai-card-text', l => l.map(x => x.textContent));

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
  const expected = { meredith: ['Piece one'], muse: [], midjourney: ['Made at **night**.'], all: ['Piece one', 'Made at **night**.', 'Piece three'] };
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
  assert.match(await page.textContent('#stairwellContent'), /Meredith[\s\S]*Piece one[\s\S]*Neon rain/);
  await page.getByRole('button', { name: 'Previous', exact: true }).click();
  assert.strictEqual(await page.textContent('#stairwellCardTitle'), 'Piece three');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  assert.strictEqual(await page.textContent('#stairwellCardTitle'), 'Piece one');
  await page.keyboard.press('Escape');
  assert.ok(await page.evaluate(() => document.activeElement.dataset.piece === 'one'));
  await page.click('[data-portfolio="midjourney"]');
  assert.deepStrictEqual(await titles(page), ['Made at **night**.']);
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#stairwellCard').isHidden());
  assert.strictEqual(await page.evaluate(() => House.current), 'stairwell');
  assert.deepStrictEqual(errors, []);
  await ctx.close();
});

test('stairwell: the posters, the bottom of the stairs and turning around are all the scene does; the stairs are under construction', async ({ browser, base }) => {
  const { ctx, page, errors } = await open(browser, base, '#stairwell');
  assert.deepStrictEqual(await page.$$eval('#stairwellScene .hotspot', l => l.map(b => b.dataset.stairwell || b.id)), ['meredith', 'muse', 'midjourney', 'all', 'stairsEnd', 'stairsTurn']);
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

test('stairwell: turning around leads into the upstairs hallway, by the door or by address, and home still works', async ({ browser, base }) => {
  const { ctx, page, errors } = await open(browser, base);
  await page.click('.hotspot[data-house-door="hallway"]');
  await page.click('#hall [data-door="far-door"]');
  await page.click('#stairsTurn');
  await page.waitForFunction(() => House.current === 'hallway');
  await page.goto('about:blank');
  await page.goto(base + '#stairwell');
  await page.click('#stairsTurn');
  await page.waitForFunction(() => House.current === 'hallway');
  assert.ok(page.url().endsWith('#hallway'));
  assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'hallTitle');
  await page.click('#hallHome');
  await page.waitForFunction(() => House.current === 'room' && !location.hash);
  assert.deepStrictEqual(errors, []);
  await ctx.close();
});

test('stairwell: visitors are offered no way to add a card', async ({ browser, base }) => {
  const { ctx, page, errors } = await open(browser, base, '#stairwell');
  assert.ok(await page.locator('#stairwellAdd').isHidden());
  await page.click('[data-stairwell="all"]');
  await page.waitForSelector('.stairwell-piece');
  assert.strictEqual(await page.getByRole('button', { name: '+ Add a card' }).count(), 0);
  assert.ok(await page.locator('#stairwellForm').isHidden());
  assert.deepStrictEqual(errors, []);
  await ctx.close();
});

test('stairwell: the owner adds cards (AI, image, description) as drafts and publishes them through the review', async ({ browser, base }) => {
  const root = path.resolve(__dirname, '../..'), files = {};
  for (const f of fs.readdirSync(path.join(root, 'data'))) files['data/' + f] = fs.readFileSync(path.join(root, 'data', f), 'utf8');
  const start = { records: ARCHIVE.records.filter(r => r.id !== 'elsewhere') };
  files['data/darkroom.json'] = JSON.stringify(start);
  const gh = mockGitHub(files);
  const { ctx, page, errors } = await open(browser, base, '#stairwell', { owner: true, gh }, start);
  page.on('dialog', d => d.accept());
  const said = t => page.waitForFunction(x => document.querySelector('#stairwellStatus').textContent.includes(x), t);
  await page.click('[data-stairwell="muse"]');
  await page.click('#stairwellContent >> text=+ Add a card');
  assert.strictEqual(await page.inputValue('#stairwellAi'), 'muse', 'the portfolio did not choose its AI');
  // each part is asked for, and nothing typed is lost
  await page.fill('#stairwellText', 'Rain over <b>the</b> tower');
  await page.click('#stairwellSave'); await said('Choose a JPEG');
  await page.setInputFiles('#stairwellFile', { name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not an image') });
  await page.click('#stairwellSave'); await said('could not be decoded');
  assert.strictEqual(await page.inputValue('#stairwellText'), 'Rain over <b>the</b> tower');
  assert.strictEqual(await page.evaluate(() => PageEdit.draftOf('data/darkroom.json')), null, 'a failed card left a draft');
  await page.setInputFiles('#stairwellFile', path.join(root, 'assets/hallway.jpg'));
  await page.fill('#stairwellText', ' ');
  await page.click('#stairwellSave'); await said('brief description');
  await page.fill('#stairwellText', 'Rain over <b>the</b> tower');
  await page.click('#stairwellSave'); await said('Card saved');
  assert.deepStrictEqual(await titles(page), ['Rain over <b>the</b> tower']);
  assert.strictEqual(await page.textContent('.stairwell-piece .ai-card-name'), 'Muse');
  assert.strictEqual(await page.locator('.ai-card-draft').count(), 1);
  // another AI, by name, from the corner panel
  await page.click('#stairwellClose');
  await page.click('#stairwellAdd');
  await page.selectOption('#stairwellAi', 'other');
  await page.setInputFiles('#stairwellFile', path.join(root, 'assets/hallway.jpg'));
  await page.fill('#stairwellText', 'Second card');
  await page.click('#stairwellSave'); await said('name the AI');
  await page.fill('#stairwellOther', 'Test Engine');
  await page.click('#stairwellSave'); await said('Card saved');
  assert.strictEqual(await page.locator('.stairwell-piece .ai-card-name').last().textContent(), 'Test Engine');
  assert.strictEqual((await titles(page)).length, 5);
  assert.strictEqual(gh.head, 'c0', 'something was published before the review');
  // the review
  await page.click('#stairwellContent >> text=Review and publish');
  await page.click('#ownerPublishBtn'); await page.waitForSelector('#publishReview[open]');
  for (const x of await page.$$('#prBody input[data-pr-file]')) await x.setChecked(await x.evaluate(n => n.closest('li').querySelector('strong').textContent === 'darkroom.json'));
  for (const x of await page.$$('#prBody input[data-pr-entry]')) await x.setChecked(false);
  await page.click('#prGo');
  await page.waitForFunction(() => /Published/.test(document.querySelector('#ownerStatus').textContent));
  const out = JSON.parse(gh.lastCommit.files['data/darkroom.json']).records.slice(start.records.length);
  assert.deepStrictEqual(out.map(r => [r.category, r.collaborator, r.source, r.body]), [['experiments', 'muse', '', 'Rain over <b>the</b> tower'], ['experiments', '', 'Test Engine', 'Second card']]);
  const tree = Object.values(gh.trees).at(-1).tree;
  out.forEach(r => assert.ok(tree.some(e => e.path === r.image && e.sha), 'an image was not committed'));
  assert.deepStrictEqual(errors, []);
  await ctx.close();
});
