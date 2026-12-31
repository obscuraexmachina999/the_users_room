'use strict';
const { test, assert, isolate, watchErrors } = require('./harness');

async function visit(browser, base, viewport, hash = '#exterior-front') {
  const ctx = await browser.newContext({ viewport, isMobile: viewport.width < 500, hasTouch: viewport.width < 500 });
  await isolate(ctx);
  const page = await ctx.newPage(), errors = watchErrors(page);
  await page.goto(base + hash);
  return { ctx, page, errors };
}
async function go(page, from, to) {
  await page.locator('[data-fua-scene="' + from + '"] .fua-links [data-fua-route="' + to + '"]').click();
  await page.waitForFunction(id => House.current === id, to);
}

test('FUA: the external route, ground floor, rear yard and both stairways walk in both directions', async ({ browser, base }) => {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const { ctx, page, errors } = await visit(browser, base, viewport);
    await page.waitForFunction(() => House.current === 'exterior-front');
    assert.ok(await page.evaluate(() => document.getElementById('room').inert));
    await go(page, 'exterior-front', 'entrance-foyer');
    await go(page, 'entrance-foyer', 'living-room');
    await go(page, 'living-room', 'entrance-foyer');
    await go(page, 'entrance-foyer', 'kitchen');
    await go(page, 'kitchen', 'rear-passage');
    await go(page, 'rear-passage', 'bizarre-bazaar');
    await page.locator('#fua-bizarre-bazaar .fua-links [data-fua-note]').first().click();
    assert.match(await page.textContent('#fuaNoteText'), /not taking money/);
    await page.keyboard.press('Escape');
    await go(page, 'bizarre-bazaar', 'rear-passage');
    await go(page, 'rear-passage', 'kitchen');
    await go(page, 'kitchen', 'entrance-foyer');
    await go(page, 'entrance-foyer', 'stairs-basement');
    await page.locator('#fua-stairs-basement .fua-links [data-fua-note]').click();
    assert.match(await page.textContent('#fuaNoteText'), /Try next time/);
    await page.keyboard.press('Escape');
    await go(page, 'stairs-basement', 'entrance-foyer');
    await go(page, 'entrance-foyer', 'stairs-upper');
    await go(page, 'stairs-upper', 'hallway');
    await page.locator('#hall [data-door="door-3"]').click();
    await page.waitForFunction(() => House.current === 'room');
    await page.goBack();
    await page.waitForFunction(() => House.current === 'hallway');
    assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  }
});

test('FUA: attic discovery is separate from the founder-only basement; direct addresses cannot open the locked room', async ({ browser, base }) => {
  const { ctx, page, errors } = await visit(browser, base, { width: 1280, height: 800 }, '#hidden-attic');
  await page.waitForFunction(() => House.current === 'hallway');
  assert.ok(page.url().endsWith('#hallway'));
  assert.ok(await page.locator('[data-hall="attic"]').isHidden());
  await page.locator('[data-hall="fuse"]').click();
  await page.locator('[data-hall="attic"]').click();
  await page.waitForFunction(() => House.current === 'hidden-attic');
  await go(page, 'hidden-attic', 'hallway');
  await page.goto(base + '#radio-room');
  await page.waitForFunction(() => House.current === 'room');
  assert.ok(!(await page.evaluate(() => House.isRoomAddress('radio-room'))));
  assert.deepStrictEqual(errors, []);
  await ctx.close();
});
