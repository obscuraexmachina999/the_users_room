/* The Scrap Room: Door 5 opens it, every way back works, its photo loads only on the way in, and a phone starts at the
 * window with the satellite dish. */
'use strict';
const { test, assert, isolate, watchErrors } = require('./harness');

async function open(browser, base, opts = {}, path = '') {
  const ctx = await browser.newContext(opts);
  await isolate(ctx);
  const page = await ctx.newPage();
  const errors = watchErrors(page);
  await page.goto(base + path);
  return { ctx, page, errors };
}
const current = page => page.evaluate(() => window.House.current);

test('scraproom: Door 5 opens it and every way back works', async ({ browser, base }) => {
  const { ctx, page, errors } = await open(browser, base, { viewport: { width: 1280, height: 800 } });
  const asked = [];
  page.on('request', r => asked.push(new URL(r.url()).pathname));
  await page.click('.hotspot[data-house-door="hallway"]');
  await page.waitForSelector('#outside:not([hidden])');
  assert.ok(!asked.some(p => p.endsWith('/assets/scraproom.jpg')), 'the photo loaded before the door was opened');
  for (const how of ['HUD', 'escape', 'history', 'scene']) {
    await page.click('#hall .hotspot[data-door="door-5"]');
    await page.waitForSelector('#scraproom:not([hidden])');
    assert.ok(page.url().endsWith('#scraproom'));
    assert.ok(await page.locator('#outside').isHidden(), 'the hallway is still showing');
    assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'scraproomTitle');
    if (how === 'HUD') await page.click('#scraproom .room-hud [data-house-back]');
    else if (how === 'escape') await page.keyboard.press('Escape');
    else if (how === 'history') await page.goBack();
    else await page.click('#scraproom .hotspot[data-house-back]');
    await page.waitForSelector('#outside:not([hidden])');
    assert.strictEqual(await current(page), 'hallway', how);
    assert.ok(await page.locator('#scraproom').isHidden(), how);
  }
  await page.waitForFunction(() => { const i = document.querySelector('#scraproom .scene-img'); return i.complete && i.naturalWidth === 1600; });
  // the way back to the hallway is the only thing to do here
  assert.ok(await page.$$eval('#scraproom button, #scraproom a, #scraproom input', els => els.length > 0 && els.every(e => e.hasAttribute('data-house-back'))));
  assert.deepStrictEqual(errors, [], errors.join(' | '));
  await ctx.close();
});

test('scraproom: opened by its address on a phone, it starts at the window and fits', async ({ browser, base }) => {
  const { ctx, page, errors } = await open(browser, base, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, '#scraproom');
  await page.waitForSelector('#scraproom:not([hidden])');
  await page.waitForFunction(() => document.getElementById('scraproomScene').scrollLeft > 0);
  // the dish is centred at about 84% across the photo
  const dish = await page.evaluate(() => { const b = document.querySelector('#scraproom .scene').getBoundingClientRect(); return b.left + b.width * .84; });
  assert.ok(dish > 0 && dish < 390, `the dish is out of view at ${dish}`);
  assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await page.tap('#scraproom .room-hud [data-house-back]');
  await page.waitForSelector('#outside:not([hidden])');
  assert.strictEqual(await current(page), 'hallway', 'the exit leads to the hallway');
  assert.ok(page.url().endsWith('#hallway'));
  // and by Escape
  await page.evaluate(() => { location.hash = '#scraproom'; });
  await page.waitForSelector('#scraproom:not([hidden])');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#outside:not([hidden])');
  assert.ok(await page.locator('#scraproom').isHidden());
  await page.tap('#hallHome');
  await page.waitForFunction(() => window.House.current === 'room');
  assert.deepStrictEqual(errors, [], errors.join(' | '));
  await ctx.close();
});
