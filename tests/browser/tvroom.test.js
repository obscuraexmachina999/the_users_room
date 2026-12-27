/* The TV Room behind Door 4: the way in and out (hallway, closet door home, Back, its address), the broadcast (the same
 * channels as On Air, safe embeds only), the Library (shelf, works, chapters, links, images from assets/library/ only,
 * everything escaped) and the owner's Library editor publishing through the review. */
'use strict';
const fs = require('fs'), path = require('path');
const { test, assert, isolate, watchErrors, mockGitHub } = require('./harness');
const { validate } = require('../lib/schema');
const ROOT = path.resolve(__dirname, '../..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const TOKEN = `github_pat_TEST${'a'.repeat(30)}`;

const TV = { version: 1, about: 'test', updatedAt: '2026-12-01T00:00:00Z', channels: [
  { id: 'live', name: 'Live', enabled: true, rotation: 'manual', onAir: 'a', programs: [{ id: 'a', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', title: 'Night shift <b>at</b> the farm', description: 'First program.' }] },
  { id: 'off', name: 'Switched off', enabled: false, rotation: 'manual', onAir: 'c', programs: [{ id: 'c', url: 'https://youtu.be/aqz-KE-bpKQ', title: 'Hidden', description: '' }] },
  { id: 'bad', name: 'Unsafe', enabled: true, rotation: 'manual', onAir: 'x', programs: [{ id: 'x', url: 'javascript:alert(1)', title: 'Nope', description: '' }, { id: 'y', url: 'https://evil.example/watch?v=dQw4w9WgXcQ', title: 'Nope 2', description: '' }] },
  { id: 'shorts', name: 'Shorts', enabled: true, rotation: 'manual', onAir: 'b', programs: [{ id: 'b', url: 'https://youtu.be/aqz-KE-bpKQ', title: 'Second channel', description: '' }] },
] };
const LIBRARY = { about: 'test', works: [
  { id: 'farm', title: 'The Singularity Farm', kind: 'series', status: 'in-progress', summary: 'A farm at the **end** of history. <img src=x onerror="window.pwned=1">', cover: 'assets/library/farm-cover.webp', link: '', entries: [
    { id: 'one', title: 'Chapter one', date: '2026-11-01', body: 'The silos hum.\n\n<script>window.pwned=2</script>', image: 'assets/library/silo.jpg', caption: 'The north silo at dusk' },
    { id: 'two', title: 'Update: the harvest', date: '2026-12-20', body: 'Corn that remembers.', image: 'https://tracker.example/pixel.gif', caption: '' },
    { id: 'three', title: 'Chapter three', date: '', body: 'Third.', image: '../secret.jpg', caption: '' },
  ] },
  { id: 'zine', title: 'The FUA Ezine', kind: 'zine', status: '', summary: '', cover: '', link: 'https://www.tumblr.com/the-fua-ezine', entries: [] },
  { id: 'bad-link', title: 'Bad link', kind: 'other', status: '', summary: '', cover: '', link: 'javascript:alert(1)', entries: [] },
] };

async function open(browser, base, { owner = false, hash = '#tvroom', viewport = { width: 1280, height: 800 }, tv = TV, library = LIBRARY, gh = null } = {}) {
  const ctx = await browser.newContext({ viewport });
  await isolate(ctx);
  if (gh) await ctx.route('https://api.github.com/**', gh.handler);
  if (tv) await ctx.route('**/data/tv.json', r => r.fulfill({ json: tv }));
  if (library) await ctx.route('**/data/library.json', r => r.fulfill({ json: library }));
  await ctx.route('**/assets/library/*', r => r.fulfill({ path: path.join(ROOT, 'assets/tvroom.webp'), contentType: 'image/webp' }));
  if (owner) await ctx.addInitScript(t => { if (top !== window) return; localStorage.setItem('fitm.owner.on', '1'); sessionStorage.setItem('fitm.owner.token', t); }, TOKEN);
  const page = await ctx.newPage();
  page.on('dialog', d => d.accept());
  const errors = watchErrors(page);
  await page.goto(base + hash);
  return { ctx, page, errors };
}

test('tvroom: Door 4 opens the TV Room; Back returns to the hallway and the closet door goes straight home', async ({ browser, base }) => {
  const { ctx, page, errors } = await open(browser, base, { hash: '#hallway' });
  await page.waitForSelector('#outside:not([hidden])');
  assert.strictEqual(await page.getAttribute('[data-door="door-4"]', 'aria-label'), 'Door 4: TV Room');
  assert.strictEqual(await page.getAttribute('#tvRoom img.scene-img', 'data-src'), 'assets/tvroom.webp', 'the TV Room photo loaded before anyone went in');
  await page.click('[data-door="door-4"]');
  await page.waitForSelector('#tvRoom:not([hidden])');
  assert.ok(page.url().endsWith('#tvroom'));
  assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'tvRoomTitle');
  assert.strictEqual(await page.getAttribute('#tvRoom img.scene-img', 'src'), 'assets/tvroom.webp');
  assert.ok(await page.evaluate(() => document.getElementById('outside').hidden && document.getElementById('room').inert));
  // The picture fills the screen without the room scrolling past it.
  assert.ok(await page.evaluate(() => { const r = document.querySelector('#tvRoomScene'); return r.scrollWidth <= r.clientWidth + 1; }), 'a label widens the room');
  // Escape and Back both step back to the hallway.
  await page.keyboard.press('Escape');
  await page.waitForSelector('#outside:not([hidden])');
  assert.ok(await page.evaluate(() => document.activeElement.dataset.door === 'door-4'), 'focus did not return to Door 4');
  await page.click('[data-door="door-4"]'); await page.waitForSelector('#tvRoom:not([hidden])');
  await page.click('#tvRoom .hud-row [data-house-back]');
  await page.waitForSelector('#outside:not([hidden])');
  // The closet door leads straight to The User's Room, retracing both doors (Forward walks back out).
  await page.click('[data-door="door-4"]'); await page.waitForSelector('#tvRoom:not([hidden])');
  await page.click('#tvRoomScene .hotspot[data-house-home]');
  await page.waitForSelector('#tvRoom', { state: 'hidden' });
  await page.waitForFunction(() => !location.hash);
  assert.ok(await page.evaluate(() => document.getElementById('outside').hidden && !document.getElementById('room').inert));
  // (The hallway was opened by its address, so its entry became home: Forward walks straight back into the TV Room.)
  await page.goForward(); await page.waitForSelector('#tvRoom:not([hidden])');
  // Opened by its address, the HUD's closet door goes home too.
  await page.goto(`${base}#tvroom`); await page.waitForSelector('#tvRoom:not([hidden])');
  await page.click('#tvRoom .hud-row [data-house-home]');
  await page.waitForSelector('#tvRoom', { state: 'hidden' });
  assert.deepStrictEqual(errors, [], errors.join(' | '));
  await ctx.close();
});

test('tvroom: the broadcast shows the On Air channels, switches channel and plays only safe, sandboxed embeds', async ({ browser, base }) => {
  const { ctx, page, errors } = await open(browser, base, { viewport: { width: 390, height: 844 } });
  await page.waitForSelector('#tvRoom:not([hidden])');
  await page.click('#tvRoom .hud-row [data-tvroom="tv"]');
  await page.waitForSelector('#tvRoomCard:not([hidden]) #tvRoomPlay');
  assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'tvRoomCardTitle');
  assert.ok(await page.evaluate(() => document.getElementById('tvRoomScene').inert), 'the room behind the card can still be used');
  // Only the enabled channels with a safe program are on: Live and Shorts (the unsafe and switched-off ones are not).
  assert.deepStrictEqual(await page.$$eval('[data-tvroom-preset]', b => b.map(x => x.getAttribute('aria-label'))), ['Channel 1: Live', 'Channel 2: Shorts']);
  assert.strictEqual(await page.textContent('.tvroom-ch'), 'CH 01 · Live');
  assert.strictEqual(await page.textContent('.tvroom-info h3'), 'Night shift <b>at</b> the farm', 'the title was not shown as text');
  assert.strictEqual(await page.$$eval('.tvroom-info b', b => b.length), 0);
  assert.strictEqual(await page.$$eval('#tvRoomScreen iframe', f => f.length), 0, 'a video loaded before it was pressed');
  await page.click('#tvRoomPlay');
  const frame = await page.$eval('#tvRoomScreen iframe', f => ({ src: f.src, sandbox: f.getAttribute('sandbox'), ref: f.referrerPolicy }));
  assert.strictEqual(frame.src, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&loop=1&playlist=dQw4w9WgXcQ');
  assert.match(frame.sandbox, /allow-scripts/); assert.doesNotMatch(frame.sandbox, /allow-top-navigation/);
  assert.strictEqual(frame.ref, 'strict-origin-when-cross-origin');
  // Changing channel stops the player and tunes in the next channel's program.
  await page.click('#tvRoomUp');
  assert.strictEqual(await page.textContent('.tvroom-ch'), 'CH 02 · Shorts');
  assert.strictEqual(await page.$$eval('#tvRoomScreen iframe', f => f.length), 0, 'the old program kept playing under the new channel');
  assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'tvRoomUp');
  await page.click('[data-tvroom-preset="0"]');
  assert.strictEqual(await page.textContent('.tvroom-ch'), 'CH 01 · Live');
  assert.strictEqual(await page.getAttribute('.tvroom-controls a[href^="https://www.youtube.com/watch"]', 'href'), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.strictEqual(await page.$$eval('.tvroom-controls a[href="#youtube"]', a => a.length), 0, 'visitors see the programming editor link');
  // Closing the card stops the video and gives focus back.
  await page.click('#tvRoomPlay');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#tvRoomCard', { state: 'hidden' });
  assert.strictEqual(await page.$$eval('#tvRoomScreen iframe', f => f.length), 0);
  assert.ok(await page.evaluate(() => document.activeElement.dataset.tvroom === 'tv'));
  assert.ok(await page.locator('#tvRoom').isVisible(), 'Escape left the room instead of closing the card');
  // The remote on the coffee table opens the broadcast too.
  await page.click('#tvRoomScene .hotspot[aria-label^="Remote"]', { force: true });
  await page.waitForSelector('#tvRoomCard:not([hidden])');
  assert.deepStrictEqual(errors, [], errors.join(' | '));
  await ctx.close();
});

test('tvroom: no programming means OFF AIR, not an error', async ({ browser, base }) => {
  const { ctx, page, errors } = await open(browser, base, { tv: { version: 1, about: 't', updatedAt: '', channels: [{ id: 'live', name: 'Live', enabled: true, rotation: 'manual', onAir: '', programs: [] }] } });
  await page.waitForSelector('#tvRoom:not([hidden])');
  await page.click('#tvRoomScene .hotspot[data-tvroom="tv"]');
  await page.waitForSelector('#tvRoomCard .tube-offair');
  assert.match(await page.textContent('#tvRoomCard .tube-offair'), /OFF AIR/);
  assert.strictEqual(await page.$$eval('#tvRoomCard [data-tvroom-preset], #tvRoomUp', b => b.length), 0);
  assert.deepStrictEqual(errors, [], errors.join(' | '));
  await ctx.close();
});

test('tvroom: the Library shelf, a work, its chapters in order, links, and only assets/library images, all escaped', async ({ browser, base }) => {
  const { ctx, page, errors } = await open(browser, base, { viewport: { width: 390, height: 844 } });
  await page.waitForSelector('#tvRoom:not([hidden])');
  await page.click('#tvRoom .hud-row [data-tvroom="library"]');
  await page.waitForSelector('.library-spine');
  assert.strictEqual(await page.textContent('#tvRoomCardTitle'), 'The Library');
  assert.deepStrictEqual(await page.$$eval('.library-spine strong', s => s.map(x => x.textContent)), ['The Singularity Farm', 'The FUA Ezine', 'Bad link']);
  assert.deepStrictEqual(await page.$$eval('.library-spine > span', s => s.map(x => x.textContent)), ['Series · In progress · 3 entries', 'Zine · on tumblr.com', 'Other · 0 entries']);
  assert.strictEqual(await page.$$eval('#libraryOwner:not([hidden])', x => x.length), 0, 'visitors see the Library editor');
  // A work: cover, summary as safe Markdown, contents.
  await page.click('[data-library-work="farm"]');
  assert.strictEqual(await page.textContent('#tvRoomCardTitle'), 'The Singularity Farm');
  assert.strictEqual(await page.getAttribute('.library-image', 'src'), 'assets/library/farm-cover.webp');
  assert.strictEqual(await page.textContent('.darkroom-body strong'), 'end');
  assert.strictEqual(await page.$$eval('#tvRoomContent img[src="x"]', i => i.length), 0, 'raw HTML in a summary was rendered');
  assert.deepStrictEqual(await page.$$eval('[data-library-entry]', b => b.map(x => x.dataset.libraryEntry)), ['one', 'two', 'three']);
  assert.match(await page.textContent('#tvRoomContent'), /Latest: Update: the harvest \(2026-12-20\)/);
  // A chapter: its image with caption, safe body, and the way to the next and previous ones.
  await page.click('[data-library-entry="one"]');
  assert.strictEqual(await page.textContent('#tvRoomCardTitle'), 'Chapter one');
  assert.strictEqual(await page.getAttribute('.library-figure img', 'src'), 'assets/library/silo.jpg');
  assert.strictEqual(await page.getAttribute('.library-figure img', 'alt'), 'The north silo at dusk');
  assert.strictEqual(await page.textContent('.library-figure figcaption'), 'The north silo at dusk');
  assert.strictEqual(await page.$$eval('#tvRoomContent script', s => s.length), 0);
  assert.strictEqual(await page.$$eval('#libraryPrev', b => b.length), 0);
  await page.click('#libraryNext');
  assert.strictEqual(await page.textContent('#tvRoomCardTitle'), 'Update: the harvest');
  assert.strictEqual(await page.$$eval('#tvRoomContent img', i => i.length), 0, 'an outside image was shown');
  await page.click('#libraryNext');
  assert.strictEqual(await page.textContent('#tvRoomCardTitle'), 'Chapter three');
  assert.strictEqual(await page.$$eval('#tvRoomContent img', i => i.length), 0, 'an image outside assets/library was shown');
  assert.strictEqual(await page.$$eval('#libraryNext', b => b.length), 0);
  // Escape steps back a level at a time: chapter, work, shelf, then closes the card.
  await page.keyboard.press('Escape');
  assert.strictEqual(await page.textContent('#tvRoomCardTitle'), 'The Singularity Farm');
  await page.keyboard.press('Escape');
  assert.strictEqual(await page.textContent('#tvRoomCardTitle'), 'The Library');
  // A book that lives elsewhere opens there, in a new tab; a link that is not https is never shown.
  await page.click('[data-library-work="zine"]');
  const link = await page.$eval('.library-link', a => ({ href: a.href, target: a.target, rel: a.rel, text: a.textContent }));
  assert.deepStrictEqual(link, { href: 'https://www.tumblr.com/the-fua-ezine', target: '_blank', rel: 'noopener noreferrer', text: 'Read The FUA Ezine on tumblr.com ↗' });
  await page.click('text=◄ Back to the shelf');
  assert.ok(await page.evaluate(() => document.activeElement.dataset.libraryWork === 'zine'), 'focus did not return to the book');
  await page.click('[data-library-work="bad-link"]');
  assert.strictEqual(await page.$$eval('.library-link, #tvRoomContent a', a => a.length), 0);
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await page.waitForSelector('#tvRoomCard', { state: 'hidden' });
  assert.strictEqual(await page.evaluate(() => window.pwned), undefined);
  assert.deepStrictEqual(errors, [], errors.join(' | '));
  await ctx.close();
});

test('tvroom: the published Library holds The Singularity Farm, the two Tumblr books and 40mm Too Close', async ({ browser, base }) => {
  const live = JSON.parse(read('data/library.json'));
  assert.deepStrictEqual(validate(JSON.parse(read('schemas/library.schema.json')), live), []);
  assert.deepStrictEqual(live.works.map(w => [w.title, w.link]), [
    ['The Singularity Farm', ''],
    ["The User's Room", 'https://www.tumblr.com/the-users-room'],
    ['The FUA Ezine', 'https://www.tumblr.com/the-fua-ezine'],
    ['40mm Too Close', 'https://open.substack.com/pub/40mmtooclose'],
  ]);
  const { ctx, page, errors } = await open(browser, base, { library: null });
  await page.waitForSelector('#tvRoom:not([hidden])');
  await page.click('#tvRoom .hud-row [data-tvroom="library"]');
  await page.waitForSelector('.library-spine');
  assert.strictEqual(await page.$$eval('.library-spine', b => b.length), 4);
  assert.deepStrictEqual(errors, [], errors.join(' | '));
  await ctx.close();
});

test('tvroom: the owner adds a Singularity Farm update in the Library editor, previews it on the shelf and publishes it through the review', async ({ browser, base }) => {
  const files = {};
  for (const f of fs.readdirSync(path.join(ROOT, 'data'))) files[`data/${f}`] = read(`data/${f}`);
  const gh = mockGitHub(files);
  const { ctx, page, errors } = await open(browser, base, { owner: true, library: null, tv: null, gh, viewport: { width: 390, height: 844 } });
  await page.waitForSelector('#tvRoom:not([hidden])');
  await page.click('#tvRoom .hud-row [data-tvroom="library"]');
  await page.waitForSelector('#libraryEditor .pe-form');
  assert.ok(await page.locator('#libraryOwner').isVisible());
  const ED = '#libraryEditor';
  // Open The Singularity Farm and add an update with writing and an image.
  await page.click(`${ED} details[data-pe-item="works.0"] > summary`);
  await page.fill(`${ED} [data-pe-f="works.0.summary"]`, 'Where the machines **grow** wheat.');
  await page.click(`${ED} [data-pe="add"][data-pe-list="works.0.entries"]`);
  await page.fill(`${ED} [data-pe-f="works.0.entries.0.title"]`, 'Update 1: First light');
  // Moving from the title to the writing box keeps the box: the id fills in without redrawing the form.
  await page.click(`${ED} [data-pe-f="works.0.entries.0.body"]`);
  assert.strictEqual(await page.inputValue(`${ED} [data-pe-f="works.0.entries.0.id"]`), 'update-1-first-light');
  assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.peF), 'works.0.entries.0.body', 'the writing box lost focus when the id filled in');
  await page.keyboard.type('The farm wakes.');
  await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
  await page.keyboard.type('- seeds'); await page.keyboard.press('Enter'); await page.keyboard.type('- signal');
  // An image outside assets/library is refused in the editor, and nothing is saved while it is wrong.
  await page.fill(`${ED} [data-pe-f="works.0.entries.0.image"]`, 'https://example.com/a.jpg');
  await page.locator(`${ED} [data-pe-f="works.0.entries.0.image"]`).dispatchEvent('change');
  assert.match(await page.textContent(`${ED} [data-pe-err="works.0.entries.0.image"]`), /assets\/library/);
  await page.fill(`${ED} [data-pe-f="works.0.entries.0.image"]`, 'assets/library/first-light.webp');
  await page.fill(`${ED} [data-pe-f="works.0.entries.0.caption"]`, 'Dawn over the server barns');
  await page.locator(`${ED} [data-pe-f="works.0.entries.0.caption"]`).dispatchEvent('change');
  await page.waitForFunction(() => { const d = PageEdit.draftOf('data/library.json'); return d && d.data.works[0].entries.length === 1 && d.data.works[0].entries[0].caption; });
  const draft = await page.evaluate(() => PageEdit.draftOf('data/library.json').data.works[0]);
  assert.strictEqual(draft.entries[0].id, 'update-1-first-light', 'the id did not follow the title');
  assert.strictEqual(draft.entries[0].image, 'assets/library/first-light.webp');
  // The shelf shows the draft as a preview.
  assert.match(await page.textContent('#tvRoomContent'), /PREVIEW/);
  assert.match(await page.textContent('[data-library-work="singularity-farm"]'), /1 entry/);
  await page.click('[data-library-work="singularity-farm"]');
  assert.ok(await page.locator('#libraryOwner').isHidden(), 'the editor covers the reading view');
  await page.click('[data-library-entry="update-1-first-light"]');
  assert.strictEqual(await page.getAttribute('.library-figure img', 'src'), 'assets/library/first-light.webp');
  assert.deepStrictEqual(await page.$$eval('.library-page li', l => l.map(x => x.textContent)), ['seeds', 'signal']);
  // Publish through the review, like any other section.
  await page.goto(`${base}#import`); await page.click('#ownerPublishBtn'); await page.waitForSelector('#publishReview[open]');
  for (const x of await page.$$('#prBody input[data-pr-file]')) {
    const name = await x.evaluate(n => n.closest('li').querySelector('strong').textContent);
    if (name === 'library.json') { if (!(await x.isChecked())) await x.check(); } else if (await x.isChecked()) await x.uncheck();
  }
  for (const x of await page.$$('#prBody input[data-pr-entry]')) if (await x.isChecked()) await x.uncheck();
  await page.click('#prGo'); await page.waitForFunction(() => /Published/.test(document.querySelector('#ownerStatus').textContent));
  const published = JSON.parse(gh.lastCommit.files['data/library.json']);
  assert.deepStrictEqual(validate(JSON.parse(read('schemas/library.schema.json')), published), []);
  assert.strictEqual(published.works[0].summary, 'Where the machines **grow** wheat.');
  assert.deepStrictEqual(published.works[0].entries.map(e => [e.id, e.title, e.image]), [['update-1-first-light', 'Update 1: First light', 'assets/library/first-light.webp']]);
  assert.strictEqual(published.works.length, 4, 'the other books were lost');
  for (const [f, text] of Object.entries(files)) if (f !== 'data/library.json') assert.strictEqual(gh.lastCommit.files[f], text, `${f} changed`);
  assert.deepStrictEqual(errors, [], errors.join(' | '));
  await ctx.close();
});

test('tvroom: Door 4, the closet door and every hallway and TV Room label stay in view at common screen sizes', async ({ browser, base }) => {
  // Door 4 reaches the top of the hallway picture: its label once sat above the window, out of sight at every size.
  const ctx = await browser.newContext();
  await isolate(ctx);
  const page = await ctx.newPage(), errors = watchErrors(page);
  for (const [width, height] of [[1280, 800], [1100, 700], [1440, 900], [1920, 1080], [1024, 768], [390, 844]]) {
    await page.setViewportSize({ width, height });
    for (const [hash, sel] of [['#hallway', '#hall'], ['#tvroom', '#tvRoomScene']]) {
      await page.goto(base + hash); await page.reload();
      await page.waitForSelector(`${sel} .scene-img`);
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      const out = await page.evaluate(s => {
        const room = document.querySelector(s), pic = room.querySelector('.scene').getBoundingClientRect();
        room.classList.add('labels');
        const top = Math.max(pic.top, 0), bottom = Math.min(pic.bottom, innerHeight);
        const bad = [...room.querySelectorAll('.hotspot:not([hidden]) .hs-label')].filter(l => {
          const r = l.getBoundingClientRect();
          return r.left < pic.left - .5 || r.right > pic.right + .5 || r.top < top - .5 || r.bottom > bottom + .5;
        }).map(l => l.closest('.hotspot').getAttribute('aria-label'));
        room.classList.remove('labels');
        return bad;
      }, sel);
      assert.deepStrictEqual(out, [], `${width}x${height} ${hash}: labels out of view`);
    }
    // the closet door is on the TV Room's right wall, the wall it shares with The User's Room, clear of the window's curtain
    const closet = await page.evaluate(() => { const h = document.querySelector('#tvRoomScene [data-house-home]'); return { left: parseFloat(h.style.left), width: parseFloat(h.style.width) }; });
    assert.ok(closet.left >= 95 && closet.left + closet.width <= 100, `the closet door hotspot is not on the right wall (${closet.left}%)`);
  }
  assert.deepStrictEqual(errors, [], errors.join(' | '));
  await ctx.close();
});
