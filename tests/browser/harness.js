/* Tiny browser test harness on Playwright. Specs call test(name, async ({ page, base, ... }) => {}). */
'use strict';
const assert = require('assert');
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

/* Pages never reach the internet in tests: every outside request is answered here. */
async function isolate(ctx, stubs = {}) {
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => {
    const url = route.request().url();
    for (const [pattern, reply] of Object.entries(stubs)) if (url.includes(pattern)) return route.fulfill(typeof reply === 'function' ? reply(route.request()) : reply);
    return route.fulfill({ status: 204, body: '' });
  });
}

/* Collect script errors so every test can assert there were none. */
function watchErrors(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return errors;
}

/** Close whatever the Darkroom has open. */
async function darkroomClear(page, base) {
  await page.goto(`${base}#darkroom`);
  await page.waitForSelector('#darkroomRoom:not([hidden])');
  if (await page.isVisible('#darkroomCard')) await page.click('#darkroomClose');
}
/** Owner: the cameras, stats and recipes form, in the Darkroom's Owner workspace. */
async function photoEditor(page, base) {
  await darkroomClear(page, base);
  await page.click('#darkroomManage');
  await page.waitForSelector('#darkroomPhotoEditor .pe-form', { timeout: 10000 });
}
/** Open one of the Darkroom's collections from its Contents. */
async function darkroomSection(page, base, name) {
  await darkroomClear(page, base);
  await page.click('#darkroomIndex');
  await page.click(`.darkroom-index button:text-is("${name}")`);
}

module.exports = { photoEditor, darkroomSection, test, tests, assert, isolate, watchErrors };

/* A fake GitHub API for owner-mode tests: no real credentials, no network. */
function mockGitHub(initialFiles) {
  const state = { head: 'c0', commits: { c0: { ...initialFiles } }, trees: {}, blobs: {}, patches: [], failPatch: 0, log: [] };
  let n = 0;
  const json = (status, body) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
  state.handler = route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname, m = req.method();
    state.log.push(`${m} ${p}`);
    const auth = req.headers().authorization || '';
    if (!/^Bearer github_pat_TEST/.test(auth)) return route.fulfill(json(401, { message: 'Bad credentials' }));
    if (m === 'GET' && /\/repos\/[^/]+\/[^/]+$/.test(p)) return route.fulfill(json(200, { permissions: { push: true } }));
    if (m === 'GET' && p.endsWith('/git/ref/heads/main')) return route.fulfill(json(200, { object: { sha: state.head } }));
    const cm = p.match(/\/contents\/(.+)$/);
    if (m === 'GET' && cm) {
      const files = state.commits[url.searchParams.get('ref')] || state.commits[state.head];
      const t = files[cm[1]];
      return t == null ? route.fulfill(json(404, {})) : route.fulfill(json(200, { content: Buffer.from(t).toString('base64') }));
    }
    const gc = p.match(/\/git\/commits\/(\w+)$/);
    if (m === 'GET' && gc) return route.fulfill(json(200, { sha: gc[1], tree: { sha: `t-${gc[1]}` } }));
    if (m === 'POST' && p.endsWith('/git/blobs')) { const sha = `b${++n}`; state.blobs[sha] = JSON.parse(req.postData()); return route.fulfill(json(201, { sha })); }
    if (m === 'POST' && p.endsWith('/git/trees')) { const body = JSON.parse(req.postData()); const sha = `t${++n}`; state.trees[sha] = body; return route.fulfill(json(201, { sha })); }
    if (m === 'POST' && p.endsWith('/git/commits')) {
      const body = JSON.parse(req.postData()); const sha = `c${++n}`;
      const files = { ...state.commits[body.parents[0]] };
      for (const e of state.trees[body.tree].tree) if (e.content != null) files[e.path] = e.content;
      state.commits[sha] = files; state.lastCommit = { sha, ...body, files };
      return route.fulfill(json(201, { sha }));
    }
    if (m === 'PATCH' && p.endsWith('/git/refs/heads/main')) {
      const body = JSON.parse(req.postData());
      state.patches.push(body);
      if (state.failPatch) { state.failPatch--; return route.fulfill(json(422, { message: 'Update is not a fast forward' })); }
      state.head = body.sha; return route.fulfill(json(200, {}));
    }
    return route.fulfill(json(500, { message: `unmocked ${m} ${p}` }));
  };
  /** Someone else pushes a commit that changes these files. */
  state.push = files => { const sha = `c${++n}`; state.commits[sha] = { ...state.commits[state.head], ...files }; state.head = sha; };
  return state;
}
module.exports.mockGitHub = mockGitHub;
