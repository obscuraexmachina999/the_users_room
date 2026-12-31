/* The Bazaar: listings, prices with shipping, payment-link allowlists and sold items. No real payment is made:
 * every outside address is blocked, and the test only reads the links the page builds. */
'use strict';
const { test, assert, isolate, watchErrors } = require('./harness');

const shop = {
  name: 'Test Bazaar', paypal: '', contact: 'mailto:shop@example.com', updatedAt: '2026-12-20T00:00:00.000Z',
  products: [
    { id: 'ship', name: 'Shipped item', kind: 'physical', condition: 'new', price: 20, shipping: 5.5, stripe: 'https://buy.stripe.com/test_123', description: 'x', images: [] },
    { id: 'quote', name: 'Quoted item', kind: 'physical', condition: 'used', price: 13.99, description: 'y', images: [] },
    { id: 'digi', name: 'Digital item', kind: 'digital', condition: 'new', price: 3, buy: 'https://someone.gumroad.com/l/abc', description: 'z', images: [] },
    { id: 'bad', name: 'Bad links', kind: 'physical', condition: 'new', price: 1, shipping: 0, stripe: 'https://evil.example/pay', buy: 'javascript:alert(1)', images: ['https://evil.example/x.jpg'] },
    { id: 'sold', name: 'Sold item', kind: 'physical', condition: 'new', price: 9, soldOut: true, images: [] },
  ],
};
const links = { cashapp: 'https://cash.app/' + '$' + 'TESTTAG' };
const CASH = links.cashapp;

test('store: listings, totals, payment allowlists and sold-out state', async ({ browser, base }) => {
  const ctx = await browser.newContext();
  await isolate(ctx);
  await ctx.route('**/data/shop.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(shop) }));
  await ctx.route('**/data/links.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(links) }));
  const page = await ctx.newPage();
  const errors = watchErrors(page);
  await page.goto(`${base}#shop`); await page.reload();
  await page.waitForSelector('.listing[data-listing="ship"]');
  assert.strictEqual(await page.$$eval('.listing', l => l.length), 5);
  const ship = await page.$eval('.listing[data-listing="ship"]', el => el.textContent.replace(/\s+/g, ' '));
  assert.ok(ship.includes('20') && ship.includes('+ ' + '$' + '5.50 shipping'), ship);
  const buttons = async id => {
    await page.click(`.listing[data-listing="${id}"]`);
    await page.waitForSelector('#listingDialog[open]');
    const out = await page.$$eval('#listingBody .product-buy a', as => as.map(a => ({ text: a.textContent.trim(), href: a.getAttribute('href'), target: a.target, rel: a.rel })));
    await page.keyboard.press('Escape');
    return out;
  };
  const s = await buttons('ship');
  assert.ok(s.some(b => /card/.test(b.text) && b.href === 'https://buy.stripe.com/test_123'), 'Stripe link missing');
  assert.ok(s.some(b => b.text.endsWith('25.50 · Cash App') && b.href === CASH + '/25.5'), 'Cash App total should include shipping: ' + JSON.stringify(s));
  assert.ok(s.every(b => b.target === '_blank' && /noopener/.test(b.rel)));
  const q = await buttons('quote');
  assert.ok(q.some(b => /item only/.test(b.text) && b.href === CASH + '/13.99'), 'quoted item must say the amount is the item only');
  const d = await buttons('digi');
  assert.ok(d.some(b => b.text === 'Buy on Gumroad ↗' && b.href === 'https://someone.gumroad.com/l/abc'));
  const bad = await buttons('bad');
  assert.ok(bad.every(b => b.href.startsWith('https://cash.app/')), 'a link outside the allowlists was shown: ' + JSON.stringify(bad));
  assert.strictEqual(await page.$('.listing[data-listing="bad"] img'), null, 'an outside image was shown');
  await page.click('.listing[data-listing="sold"]');
  await page.waitForSelector('#listingDialog[open]');
  assert.strictEqual(await page.$$eval('#listingBody .product-buy a', a => a.length), 0, 'sold item still offers payment');
  assert.match(await page.textContent('#listingBody .product-buy'), /Sold/);
  assert.deepStrictEqual(errors, [], errors.join(' | '));
  await ctx.close();
});

test('store: removing an item with browser storage full says so and keeps the item', async ({ browser, base }) => {
  const ctx = await browser.newContext(); await isolate(ctx);
  await ctx.route('**/data/shop.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(shop) }));
  const page = await ctx.newPage(), errors = watchErrors(page); page.on('dialog', d => d.accept());
  await page.addInitScript(() => {
    localStorage.setItem('fitm.owner.on', '1'); const set = Storage.prototype.setItem; window.full = true;
    Storage.prototype.setItem = function (k, v) { if (window.full && k === 'fitm.shop.v1') throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); };
  });
  await page.goto(`${base}#shop`); await page.reload(); await page.click('.listing[data-listing="ship"]'); await page.click('#listingDialog [data-edit-product="ship"]');
  await page.click('#productDelete'); assert.ok(await page.evaluate(() => document.querySelector('#productDialog').open), 'the editor stays open');
  assert.strictEqual(await page.locator('.listing[data-listing="ship"]').count(), 1);
  await page.evaluate(() => { window.full = false; }); await page.click('#productDelete');
  assert.strictEqual(await page.locator('.listing[data-listing="ship"]').count(), 0); assert.ok(!(await page.evaluate(() => document.querySelector('#productDialog').open)));
  assert.deepStrictEqual(errors, []); await ctx.close();
});
