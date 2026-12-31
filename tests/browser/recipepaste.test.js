/* Pasting film recipes from an AI conversation into the Photography editor: the parser on realistic copies of
 * ChatGPT, Claude and Gemini chats, and the paste -> pick -> draft -> review -> publish flow (fake GitHub). */
'use strict';
const fs = require('fs');
const path = require('path');
const { test, assert, isolate, watchErrors, mockGitHub } = require('./harness');
const { validate } = require('../lib/schema');

const ROOT = path.resolve(__dirname, '../..');
const TOKEN = 'github_pat_TEST' + 'a'.repeat(30);
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const fixture = f => read(`tests/fixtures/recipes/${f}`);
const schema = JSON.parse(read('schemas/photo.schema.json'));
const F = 'data/photo.json';
const ED = `[data-pe-file="${F}"]`;

async function plainPage(browser, base) {
  const ctx = await browser.newContext();
  await isolate(ctx);
  const page = await ctx.newPage();
  const errors = watchErrors(page);
  await page.goto(base);
  await page.waitForFunction(() => window.RecipePaste);
  return { ctx, page, errors, parse: text => page.evaluate(t => window.RecipePaste.parse(t), text) };
}

test('recipes: a ChatGPT conversation gives each recipe with its name, base and signed values', async ({ browser, base }) => {
  const { ctx, page, errors, parse } = await plainPage(browser, base);
  const r = await parse(fixture('chatgpt.txt'));
  assert.deepStrictEqual(r.map(x => x.name), ['Golden Hour Gold', 'Blue Hour Cinema', 'Street Mono', 'Golden Hour Gold']);
  assert.deepStrictEqual(r.map(x => x.base), ['Classic Chrome', 'Eterna', 'Acros+R', 'Classic Chrome']);
  // Minus signs survive every separator style ("**Highlight:** -1", "Highlight – +1").
  assert.strictEqual(r[0].settings.Highlight, '-1');
  assert.strictEqual(r[0].settings['High ISO NR'], '-4');
  assert.strictEqual(r[0].settings.Sharpness, '-1');
  assert.strictEqual(r[1].settings['Exposure Compensation'], '-1/3');
  assert.strictEqual(r[2].settings.Highlight, '+1');
  assert.strictEqual(r[0].settings['White Balance'], 'Daylight, +3 Red & -4 Blue');
  assert.strictEqual(r[0].settings['Exposure Compensation'], '+1/3 to +2/3');
  assert.ok(!('Film Simulation' in r[0].settings), 'the film simulation is the base, not repeated in the settings');
  assert.strictEqual(Object.keys(r[0].settings).length, 13);
  // Notes: the description under the heading and "Best for" / "Why it works" lines.
  assert.strictEqual(r[0].note, 'A warm, nostalgic look inspired by Kodak Gold 200.\nBest for: sunsets, portraits, warm interiors.');
  assert.strictEqual(r[1].note, "Why it works: Eterna's low contrast keeps the shadows open.");
  // The revision later in the chat is a separate candidate with the new value.
  assert.strictEqual(r[3].settings.Color, '+1');
  assert.deepStrictEqual(errors, [], errors.join(' | '));
  await ctx.close();
});

test('recipes: Claude-style plain lines, Markdown tables both ways round, and chats with no recipe', async ({ browser, base }) => {
  const { ctx, page, errors, parse } = await plainPage(browser, base);
  const c = await parse(fixture('claude.txt'));
  assert.strictEqual(c.length, 1);
  assert.strictEqual(c[0].name, 'Expired Superia 400');
  assert.strictEqual(c[0].base, 'Classic Negative');
  assert.strictEqual(c[0].settings.Color, '-1');
  assert.strictEqual(c[0].settings['Color Chrome FX Blue'], 'Off');
  assert.strictEqual(c[0].settings['Dynamic Range'], 'DR-Auto');
  const t = await parse(fixture('gemini-table.txt'));
  assert.deepStrictEqual(t.map(x => [x.name, x.base]), [['Soft Portra', 'Pro Neg. Std'], ['Velvia Pop', 'Velvia'], ['Neon Nights', 'Classic Chrome']]);
  assert.strictEqual(t[0].settings.Shadow, '-1');
  assert.strictEqual(t[0].note, 'Best for: Skin tones');
  assert.strictEqual(t[2].settings['White Balance'], 'Fluorescent 3, -1 Red & +4 Blue');
  // Talking about settings isn't a recipe.
  assert.deepStrictEqual(await parse(fixture('noise.txt')), []);
  assert.deepStrictEqual(await parse(''), []);
  assert.deepStrictEqual(await parse('Highlight: -1\nShadow: +1'), [], 'two settings are not enough');
  // No title anywhere: a placeholder name, so the required name is never blank.
  const anon = await parse('Film Simulation: Velvia\nHighlight: +1\nShadow: +1\nColor: +2');
  assert.strictEqual(anon.length, 1);
  assert.strictEqual(anon[0].name, 'Imported recipe 1');
  // Settings written without a colon.
  const loose = await parse('Kodachrome-ish\nClassic Chrome\nDR400\nHighlight +1\nShadow -1\nColor +2\nGrain Weak, Small');
  assert.strictEqual(loose.length, 1);
  assert.deepStrictEqual(loose[0].settings, { 'Dynamic Range': 'DR400', Highlight: '+1', Shadow: '-1', Color: '+2', 'Grain Effect': 'Weak, Small' });
  assert.strictEqual(loose[0].name, 'Kodachrome-ish');
  assert.strictEqual(loose[0].base, 'Classic Chrome');
  // Very long values and names are shortened to what the editor accepts, and every result passes the schema.
  const long = await parse(`# ${'N'.repeat(200)}\nFilm Simulation: ${'x'.repeat(200)}\nHighlight: -1\nShadow: +1\nColor: ${'y'.repeat(300)}`);
  assert.ok(long[0].name.length <= 80 && long[0].base.length <= 80 && long[0].settings.Color.length <= 80);
  // Markup in the text stays text.
  const html = await parse('## <img src=x onerror=alert(1)>\nFilm Simulation: <b>Velvia</b>\nHighlight: -1\nShadow: +1\nColor: +1');
  assert.strictEqual(html[0].name, '<img src=x onerror=alert(1)>');
  for (const set of [c, t, anon, loose, long, html]) {
    const file = { ...JSON.parse(read(F)), recipes: set.map(({ name, base: b, settings, note }) => ({ name, base: b, settings, note })) };
    assert.deepStrictEqual(validate(schema, file), []);
  }
  assert.deepStrictEqual(errors, [], errors.join(' | '));
  await ctx.close();
});

test('recipes: paste a conversation in the Photography editor, pick recipes, preview and publish them through the review', async ({ browser, base }) => {
  const files = {};
  for (const f of fs.readdirSync(path.join(ROOT, 'data'))) files[`data/${f}`] = read(`data/${f}`);
  const live = JSON.parse(files[F]);
  live.recipes = [{ name: 'Street Mono', base: 'Acros', settings: { Highlight: '+2' }, note: 'Mine already.' }];
  files[F] = JSON.stringify(live, null, 2) + '\n';
  const gh = mockGitHub(files);
  const ctx = await browser.newContext();
  await isolate(ctx);
  await ctx.route('https://api.github.com/**', gh.handler);
  await ctx.route(u => u.hostname !== 'api.github.com' && u.pathname.endsWith(`/${F}`), r => r.fulfill({ status: 200, contentType: 'application/json', body: files[F] }));
  await ctx.addInitScript(tok => {
    if (window.top !== window || sessionStorage.getItem('test.init')) return;
    sessionStorage.setItem('test.init', '1');
    localStorage.setItem('fitm.owner.on', '1'); sessionStorage.setItem('fitm.owner.token', tok);
  }, TOKEN);
  const page = await ctx.newPage();
  const dialogs = [];
  page.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 390, height: 844 });   // a phone
  await page.goto(`${base}#photo`);
  await page.waitForSelector(`${ED} .pe-form`, { timeout: 10000 });

  // The paste box is labelled, and finding recipes doesn't touch the draft.
  await page.click(`${ED} details.pe-paste > summary`);
  const box = page.getByLabel('Pasted text for Photography');
  await box.fill(fixture('chatgpt.txt'));
  await page.click(`${ED} [data-pe="paste-find"]`);
  await page.waitForSelector(`${ED} .pe-paste-found`);
  assert.match(await page.textContent(`${ED} .pe-paste-found legend`), /Found 4 recipes/);
  assert.match(await page.textContent(`${ED} .pe-status`), /Found 4 recipes/);
  assert.strictEqual(await page.evaluate(() => localStorage.getItem('fitm.pages.v1')), null, 'finding recipes saved a draft');
  // Ticked by default: new recipes and the latest version of a revised one. Not ticked: the earlier version,
  // and a name already in the list.
  const picks = await page.$$eval(`${ED} [data-pe-paste-pick]`, b => b.map(x => [x.closest('label').querySelector('strong').textContent, x.checked]));
  assert.deepStrictEqual(picks, [['Golden Hour Gold', false], ['Blue Hour Cinema', true], ['Street Mono', false], ['Golden Hour Gold', true]]);
  assert.match(await page.textContent(`${ED} .pe-paste-found`), /already in your list/);
  assert.match(await page.textContent(`${ED} .pe-paste-found`), /a later version follows/);
  // The text box keeps its text when the form redraws (here: moving a gear item).
  await page.locator(`${ED} [data-pe="down"][data-pe-list="gear"][data-i="0"]`).evaluate(x => { x.closest('details').open = true; });
  await page.click(`${ED} [data-pe="down"][data-pe-list="gear"][data-i="0"]`);
  assert.match(await page.getByLabel('Pasted text for Photography').inputValue(), /Golden Hour Gold/);
  await page.click(`${ED} [data-pe="up"][data-pe-list="gear"][data-i="1"]`);

  // Add: two recipes go into the draft, after the existing one, and the box empties.
  await page.click(`${ED} [data-pe="paste-add"]`);
  assert.match(await page.textContent(`${ED} .pe-status`), /Added 2 recipes to the draft/);
  assert.strictEqual(await page.locator(`${ED} .pe-paste-found`).count(), 0);
  assert.strictEqual(await page.getByLabel('Pasted text for Photography').inputValue(), '', 'the pasted text stayed after adding');
  assert.strictEqual(await page.locator(`${ED} details.pe-paste`).evaluate(d => d.open), false);
  const draft = JSON.parse(await page.evaluate(() => localStorage.getItem('fitm.pages.v1')))[F].data;
  assert.deepStrictEqual(draft.recipes.map(r => r.name), ['Street Mono', 'Blue Hour Cinema', 'Golden Hour Gold']);
  assert.strictEqual(draft.recipes[2].settings.Color, '+1', 'the revised version was not the one added');
  assert.deepStrictEqual(validate(schema, draft), []);
  // Each added recipe is an ordinary list item: it can be edited like one.
  assert.strictEqual(await page.inputValue(`${ED} [data-pe-f="recipes.1.base"]`), 'Eterna');
  assert.strictEqual(await page.locator(`${ED} .pe-list legend`, { hasText: 'Film recipes' }).textContent(), 'Film recipes (3)');

  // Nothing pasted, nothing found: clear messages, no draft change.
  await page.click(`${ED} details.pe-paste > summary`);
  await page.click(`${ED} [data-pe="paste-find"]`);
  assert.match(await page.textContent(`${ED} .pe-status`), /Paste a conversation into the box first/);
  await page.getByLabel('Pasted text for Photography').fill(fixture('noise.txt'));
  await page.click(`${ED} [data-pe="paste-find"]`);
  assert.match(await page.textContent(`${ED} .pe-paste-none`), /No recipes found/);
  await page.click(`${ED} [data-pe="paste-clear"]`);
  assert.strictEqual(await page.getByLabel('Pasted text for Photography').inputValue(), '');
  assert.strictEqual(await page.locator(`${ED} .pe-paste-none`).count(), 0);
  assert.strictEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('fitm.pages.v1')))[F].data.recipes.length, 3, 'finding or clearing changed the draft');

  // Publish through the usual review: only photo.json changes, by exactly the two recipes.
  await page.goto(`${base}#import`);
  await page.click('#ownerPublishBtn');
  await page.waitForSelector('#publishReview[open]');
  for (const el of await page.$$('#prBody input[data-pr-file]')) {
    const name = await el.evaluate(x => x.closest('li').querySelector('strong').textContent);
    if (name !== 'photo.json' && await el.isChecked()) await el.uncheck();
  }
  for (const el of await page.$$('#prBody input[data-pr-entry]')) if (await el.isChecked()) await el.uncheck();
  await page.click('#prGo');
  await page.waitForFunction(() => /Published|Nothing|Could not/.test(document.querySelector('#ownerStatus').textContent));
  assert.match(await page.textContent('#ownerStatus'), /Published/);
  const out = JSON.parse(gh.lastCommit.files[F]);
  assert.deepStrictEqual(validate(schema, out), []);
  assert.deepStrictEqual(Object.keys(gh.lastCommit.files).filter(f => gh.lastCommit.files[f] !== files[f]), [F]);
  const want = JSON.parse(files[F]);
  want.recipes.push(draft.recipes[1], draft.recipes[2]);
  assert.deepStrictEqual(out, want);
  assert.deepStrictEqual(dialogs, []);
  assert.deepStrictEqual(errors, [], errors.join(' | '));
  await ctx.close();
});

test('recipes: visitors never get the paste box', async ({ browser, base }) => {
  const ctx = await browser.newContext();
  await isolate(ctx);
  const page = await ctx.newPage();
  const errors = watchErrors(page);
  await page.goto(`${base}#photo`);
  await page.waitForFunction(() => window.RecipePaste);
  assert.strictEqual(await page.locator('.pe-paste, [data-pe-paste-text]').count(), 0);
  assert.deepStrictEqual(errors, [], errors.join(' | '));
  await ctx.close();
});

test('recipes: pasting a conversation into the Darkroom import with Film simulations makes one record per recipe', async ({ browser, base }) => {
  const files = {};
  for (const f of fs.readdirSync(path.join(ROOT, 'data'))) files[`data/${f}`] = read(`data/${f}`);
  const gh = mockGitHub(files);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await isolate(ctx);
  await ctx.route('https://api.github.com/**', gh.handler);
  await ctx.addInitScript(tok => { if (top !== window) return; localStorage.setItem('fitm.owner.on', '1'); sessionStorage.setItem('fitm.owner.token', tok); }, TOKEN);
  const page = await ctx.newPage();
  page.on('dialog', d => d.accept());
  const errors = watchErrors(page);
  await page.goto(`${base}#darkroom`);
  await page.click('#darkroomManage');
  await page.waitForSelector('#darkroomEditor .pe-form');
  const live = JSON.parse(files['data/darkroom.json']).records;   // the live archive may already hold records, recipes included
  const records = async () => (await page.evaluate(() => (PageEdit.draftOf('data/darkroom.json') || { data: null }).data)) ? (await page.evaluate(() => PageEdit.draftOf('data/darkroom.json').data.records)) : live;
  const before = live.length, liveRecipes = live.filter(r => r.category === 'recipes').length;
  await page.selectOption('#darkroomCategory', 'recipes');
  await page.getByLabel('Paste notes, a whole AI conversation or a JSON record list').fill(fixture('chatgpt.txt'));
  await page.click('#darkroomImport');
  await page.waitForFunction(() => /imported privately/.test(document.querySelector('#darkroomImportStatus').textContent));
  assert.match(await page.textContent('#darkroomImportStatus'), /3 recipe\(s\) found and imported privately, one record each; 1 earlier version\(s\) replaced/);
  const added = (await records()).slice(before);
  assert.deepStrictEqual(added.map(r => [r.category, r.title]), [['recipes', 'Golden Hour Gold'], ['recipes', 'Blue Hour Cinema'], ['recipes', 'Street Mono']]);
  // The revised Golden Hour Gold (Color +1) is the one kept, its settings one per line.
  assert.match(added[0].body, /^Film Simulation: Classic Chrome\nDynamic Range: DR400\nHighlight: -1\nShadow: \+1\nColor: \+1\n/);
  assert.match(added[1].body, /\n\nWhy it works: Eterna/);
  assert.strictEqual(await page.inputValue('#darkroomPaste'), '');
  // The same conversation again adds nothing.
  await page.fill('#darkroomPaste', fixture('chatgpt.txt'));
  await page.click('#darkroomImport');
  await page.waitForFunction(() => /already in Film simulations/.test(document.querySelector('#darkroomImportStatus').textContent));
  assert.strictEqual((await records()).length, before + 3);
  // Another collection, or text without recipes, keeps the old behaviour: one notes record.
  await page.fill('#darkroomPaste', fixture('noise.txt'));
  await page.click('#darkroomImport');
  await page.waitForFunction(() => /No recipes were found/.test(document.querySelector('#darkroomImportStatus').textContent));
  await page.selectOption('#darkroomCategory', 'studies');
  await page.fill('#darkroomPaste', fixture('claude.txt'));
  await page.click('#darkroomImport');
  await page.waitForFunction(n => PageEdit.draftOf('data/darkroom.json').data.records.length === n, before + 5);
  const last = (await records()).at(-1);
  assert.strictEqual(last.category, 'studies');
  assert.match(last.body, /You said|recipe that leans/);
  // The Darkroom editor has the same paste box, adding into Film simulations.
  await page.click('#darkroomEditor details.pe-paste > summary');
  await page.locator('#darkroomEditor [data-pe-paste-text]').fill(fixture('gemini-table.txt'));
  await page.click('#darkroomEditor [data-pe="paste-find"]');
  await page.click('#darkroomEditor [data-pe="paste-add"]');
  const all = await records();
  assert.deepStrictEqual(all.slice(-3).map(r => [r.category, r.title]), [['recipes', 'Soft Portra'], ['recipes', 'Velvia Pop'], ['recipes', 'Neon Nights']]);
  assert.match(all.at(-1).body, /^Film Simulation: Classic Chrome\nDynamic Range: DR200/);
  // Publishing: the records go out through the review like any other.
  await page.goto(`${base}#import`); await page.click('#ownerPublishBtn'); await page.waitForSelector('#publishReview[open]');
  for (const x of await page.$$('#prBody input[data-pr-file]')) {
    const name = await x.evaluate(n => n.closest('li').querySelector('strong').textContent);
    if (name === 'darkroom.json') await x.check(); else if (await x.isChecked()) await x.uncheck();
  }
  for (const x of await page.$$('#prBody input[data-pr-entry]')) if (await x.isChecked()) await x.uncheck();
  await page.click('#prGo'); await page.waitForFunction(() => /Published/.test(document.querySelector('#ownerStatus').textContent));
  const published = JSON.parse(gh.lastCommit.files['data/darkroom.json']);
  assert.strictEqual(published.records.filter(r => r.category === 'recipes').length, liveRecipes + 7, '6 recipes and the one notes record from text without recipes, on top of the live ones');
  assert.deepStrictEqual(published.records.slice(0, before), live, 'the live records changed');
  assert.deepStrictEqual(validate(JSON.parse(read('schemas/darkroom.schema.json')), published), []);
  assert.deepStrictEqual(errors, [], errors.join(' | '));
  await ctx.close();
});
