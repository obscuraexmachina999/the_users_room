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
  const hatch = page.locator('[data-hall="attic"]'), fuse = page.locator('[data-hall="fuse"]');
  assert.ok(await hatch.isHidden());
  assert.ok(await page.locator('#hallHatch').isHidden());
  await page.locator('[data-hall="ceiling"]').click();
  assert.match(await page.textContent('#hallHint'), /too bright/);
  await fuse.click();
  assert.strictEqual(await fuse.getAttribute('aria-pressed'), 'true');
  assert.ok(await hatch.isVisible());
  await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('.hall-hatch-glow')).opacity) > .9);
  await fuse.click();
  assert.ok(await hatch.isHidden(), 'the undiscovered hatch must disappear when the lights are turned back on');
  assert.strictEqual(await fuse.getAttribute('aria-pressed'), 'false');
  await fuse.click();
  await hatch.click();
  await page.waitForFunction(() => House.current === 'hidden-attic');
  await go(page, 'hidden-attic', 'hallway');
  assert.strictEqual(await fuse.getAttribute('aria-pressed'), 'false');
  assert.ok(await hatch.isVisible(), 'the discovered hatch should stay available with the lights on');
  await page.reload();
  await page.waitForFunction(() => House.current === 'hallway');
  assert.ok(await hatch.isVisible(), 'the discovery must persist after a reload');
  const anotherTab = await ctx.newPage();
  await anotherTab.goto(base + '#hidden-attic');
  await anotherTab.waitForFunction(() => House.current === 'hidden-attic');
  await anotherTab.close();
  await page.goto(base + '#radio-room');
  await page.waitForFunction(() => House.current === 'room');
  assert.ok(!(await page.evaluate(() => House.isRoomAddress('radio-room'))));
  assert.deepStrictEqual(errors, []);
  await ctx.close();
});


test('FUA: the fuse-box discovery works through the accessible hallway controls on mobile', async ({ browser, base }) => {
  const { ctx, page, errors } = await visit(browser, base, { width: 390, height: 844 }, '#hallway');
  await page.waitForFunction(() => House.current === 'hallway');
  const fuse = page.locator('#hallFuse'), hatch = page.locator('#hallHatch');
  assert.ok(await hatch.isHidden());
  await fuse.tap();
  assert.strictEqual(await fuse.getAttribute('aria-pressed'), 'true');
  assert.strictEqual(await hatch.textContent(), 'A line of light');
  await hatch.tap();
  await page.waitForFunction(() => House.current === 'hidden-attic');
  await go(page, 'hidden-attic', 'hallway');
  assert.strictEqual(await hatch.textContent(), 'Ceiling hatch');
  assert.ok(await hatch.isVisible());
  assert.deepStrictEqual(errors, []);
  await ctx.close();
});

test('FUA: walk around the house, through the alley, and into the kitchen', async ({ browser, base }) => {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const { ctx, page, errors } = await visit(browser, base, viewport);
    await page.waitForFunction(() => House.current === 'exterior-front');
    await go(page, 'exterior-front', 'bizarre-bazaar');
    await go(page, 'bizarre-bazaar', 'exterior-front');
    await go(page, 'exterior-front', 'bizarre-bazaar');
    await go(page, 'bizarre-bazaar', 'rear-passage');
    assert.strictEqual(await page.textContent('#fua-rear-passage-title'), 'The Alley');
    await go(page, 'rear-passage', 'kitchen');
    await go(page, 'kitchen', 'rear-passage');
    await go(page, 'rear-passage', 'bizarre-bazaar');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  }
});

test('FUA: alternate communal views load only when opened; shared television and forum return to the room', async ({ browser, base }) => {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const { ctx, page, errors } = await visit(browser, base, viewport, '#living-room');
    await page.waitForFunction(() => House.current === 'living-room');
    const room = page.locator('#fua-living-room');
    assert.ok(await room.locator('[data-fua-angle="b"] img').getAttribute('data-src'));
    assert.ok(await room.locator('[data-fua-angle="c"] img').getAttribute('data-src'));
    for (const key of ['b', 'c', 'a']) {
      await room.locator('[data-fua-angle-to="' + key + '"]').click();
      assert.ok(await room.locator('[data-fua-angle="' + key + '"]').isVisible());
      assert.strictEqual(await room.locator('[data-fua-angle-to="' + key + '"]').getAttribute('aria-pressed'), 'true');
      await page.waitForFunction(k => {
        const i = document.querySelector('[data-fua-angle="' + k + '"] img');
        return i.complete && i.naturalWidth > 1 && !i.dataset.src;
      }, key);
    }
    await room.locator('.fua-links [data-fua-section="youtube"]').click();
    await page.waitForSelector('#view-youtube.active');
    await page.locator('#fuaReturn').click();
    await page.waitForFunction(() => House.current === 'living-room');
    await room.locator('.fua-links [data-fua-board="fine-print"]').click();
    await page.waitForSelector('#view-forum.active .board-title');
    assert.strictEqual(await page.textContent('#view-forum .board-title'), 'The Fine Print');
    await page.locator('#fuaReturn').click();
    await page.waitForFunction(() => House.current === 'living-room');
    assert.ok(await page.locator('#fuaReturn').isHidden());
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  }
});
