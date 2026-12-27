'use strict';
const fs = require('fs'), path = require('path');
const {test,assert,isolate,watchErrors,mockGitHub}=require('./harness');
const PATH='data/darkroom.json';
async function open(browser,base,{owner=false,hash='',gh=null,archive=null,viewport={width:1280,height:800},mobile=false}={}){
  const ctx=await browser.newContext({viewport,hasTouch:mobile,isMobile:mobile});
  await isolate(ctx);
  if(gh)await ctx.route('https://api.github.com/**',gh.handler);
  if(archive){
    await ctx.route('**/data/darkroom.json',r=>r.fulfill({json:archive}));
    await ctx.route('**/assets/darkroom/*.jpg',r=>r.fulfill({path:path.resolve(__dirname,'../../assets/darkroom.webp'),contentType:'image/webp'}));
  }
  if(owner)await ctx.addInitScript(()=>{if(top!==window)return;localStorage.setItem('fitm.owner.on','1');sessionStorage.setItem('fitm.owner.token','github_pat_TEST'+'a'.repeat(30));});
  const page=await ctx.newPage(),errors=watchErrors(page);
  page.on('dialog',d=>d.accept());
  await page.goto(base+hash);
  return {ctx,page,errors};
}
test('darkroom: original room, hallway, darkroom and back without loading either scene too soon',async({browser,base})=>{
  const {ctx,page,errors}=await open(browser,base);
  const req=[];page.on('request',r=>req.push(new URL(r.url()).pathname));
  await page.reload();await page.waitForLoadState('networkidle');
  assert.ok(!req.some(x=>x.endsWith('/darkroom.webp')));
  await page.click('[data-house-door="hallway"]');
  await page.click('[data-house-door="darkroom"]');
  await page.waitForFunction(()=>document.querySelector('#darkroomScene img').naturalWidth===1776);
  assert.ok(req.some(x=>x.endsWith('/darkroom.webp')));
  assert.equal(await page.evaluate(()=>House.current),'darkroom');
  assert.ok(await page.locator('#outside').isHidden());
  assert.ok(await page.locator('#darkroomManage').isHidden());
  await page.click('#darkroomIndex'); await page.getByRole('button',{name:'Gear inventory',exact:true}).click();
  await page.waitForSelector('#darkroomContent .darkroom-record');
  assert.match(await page.textContent('#darkroomContent'),/X-T4/);
  await page.keyboard.press('Escape');await page.keyboard.press('Escape');
  await page.waitForFunction(()=>House.current==='hallway');
  await page.keyboard.press('Escape');await page.waitForFunction(()=>House.current==='room');
  assert.deepEqual(errors,[]);await ctx.close();
});
test('darkroom: safelight reveals an optional local discovery, and mobile contents are usable',async({browser,base})=>{
  const {ctx,page,errors}=await open(browser,base,{hash:'#darkroom',viewport:{width:390,height:844},mobile:true});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  await page.tap('#darkroomIndex');await page.getByRole('button',{name:'Exhibitions',exact:true}).tap();
  assert.match(await page.textContent('#darkroomContent'),/Nothing has been published/);
  const portfolio=page.getByRole('link',{name:'View my 500px portfolio'});
  assert.equal(await portfolio.getAttribute('href'),'https://500px.com/p/aviewfrombelow85?type=brand&theme=dark');
  assert.equal(await portfolio.getAttribute('target'),'_blank');
  assert.equal(await portfolio.getAttribute('rel'),'noopener noreferrer');
  await page.tap('#darkroomClose');await page.tap('#darkroomIndex');
  await page.getByRole('button',{name:'Contact sheets and archives',exact:true}).tap();
  const archive=page.getByRole('link',{name:'Browse my Flickr archive'});
  assert.equal(await archive.getAttribute('href'),'https://flickr.com/photos/204411237@N06');
  assert.equal(await archive.getAttribute('target'),'_blank');
  assert.equal(await archive.getAttribute('rel'),'noopener noreferrer');
  await page.tap('#darkroomClose');await page.tap('#darkroomIndex');
  await page.getByRole('button',{name:'Experiments',exact:true}).tap();
  const generated=page.getByRole('link',{name:'Browse my AI-generated work on Instagram'});
  assert.equal(await generated.getAttribute('href'),'https://www.instagram.com/filius_caliginis_aeternae/');
  assert.equal(await generated.getAttribute('target'),'_blank');
  assert.equal(await generated.getAttribute('rel'),'noopener noreferrer');
  await page.tap('#darkroomClose');
  await page.locator('[data-darkroom="light"]').scrollIntoViewIfNeeded();await page.tap('[data-darkroom="light"]');
  await page.locator('[data-darkroom="secret"]').scrollIntoViewIfNeeded();await page.tap('[data-darkroom="secret"]');
  const filters=page.locator('#darkroomFilterSelect');
  assert.equal(await filters.locator('option').count(),7);
  await filters.selectOption('mono');
  assert.match(await page.locator('.darkroom-lab-photo').evaluate(n=>n.style.filter),/grayscale/);
  await page.getByRole('button',{name:'Show original',exact:true}).tap();
  assert.equal(await page.locator('.darkroom-lab-photo').evaluate(n=>n.style.filter),'brightness(1)');
  await page.getByRole('button',{name:'Show filtered',exact:true}).tap();
  await page.getByRole('button',{name:'Check exposure'}).tap();
  await filters.selectOption('dawn'); await page.getByRole('button',{name:'Check exposure'}).tap();
  await filters.selectOption('negative'); await page.getByRole('button',{name:'Check exposure'}).tap();
  assert.match(await page.textContent('#darkroomContent'),/Contact sheet complete/);
  await page.getByRole('button',{name:'Reset all filters'}).tap();
  assert.equal(await filters.inputValue(),'original');
  assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('fitm.found.v1'))['darkroom-frame']));
  assert.deepEqual(errors,[]);await ctx.close();
});
test('darkroom: filter lab works on individual photographs across categories without editing originals',async({browser,base})=>{
  const photo=(id,category)=>({id,category,title:'Frame '+id,body:'',date:'',source:'',series:'',image:'assets/darkroom/'+id+'.jpg'});
  const archive={records:[photo('one','gallery'),photo('two','studies')]};
  const {ctx,page,errors}=await open(browser,base,{hash:'#darkroom',archive});
  await page.click('#darkroomIndex');
  assert.equal(await page.getByRole('button',{name:'The unexposed frame',exact:true}).count(),0);
  await page.click('#darkroomClose');
  await page.click('[data-darkroom="light"]');await page.click('[data-darkroom="secret"]');
  const choose=page.locator('#darkroomFrameSelect'),filter=page.locator('#darkroomFilterSelect');
  await choose.locator('option[value=one]').waitFor({state:'attached'});
  await choose.selectOption('one'); await filter.selectOption('warm');
  await choose.selectOption('two'); await filter.selectOption('blue');
  await choose.selectOption('room-artwork'); await filter.selectOption('vivid');
  await page.click('#darkroomClose'); await page.click('#darkroomIndex');
  await page.getByRole('button',{name:'Exhibitions',exact:true}).click();
  const image=page.locator('#darkroomContent img');
  assert.match(await image.evaluate(n=>n.style.filter),/sepia/);
  assert.ok((await image.getAttribute('src')).endsWith('/one.jpg'));
  await page.click('#darkroomClose');await page.click('#darkroomIndex');await page.getByRole('button',{name:'Studies and research',exact:true}).click();
  assert.match(await image.evaluate(n=>n.style.filter),/hue-rotate/);
  await page.click('#darkroomClose');await page.click('#darkroomIndex');
  await page.getByRole('button',{name:'The unexposed frame',exact:true}).click();await page.getByRole('button',{name:'Reset all filters'}).click();
  assert.equal(await page.locator('#darkroomScene .scene-img').evaluate(n=>n.style.getPropertyValue('--darkroom-filter')),'brightness(1)');
  await choose.selectOption('one');assert.equal(await filter.inputValue(),'original');
  assert.deepEqual(errors,[]);await ctx.close();
});
test('darkroom: collaborator tabs filter AI learning and experiments, while unassigned older records remain visible',async({browser,base})=>{
  const rec=(id,category,collaborator)=>({id,category,title:'Record '+id,body:'Example notes',date:'',source:'',series:'',image:'',...(collaborator?{collaborator}:{})});
  const archive={records:[rec('meredith-lesson','learning','meredith'),rec('muse-lesson','learning','muse'),rec('legacy','learning'),rec('midjourney-art','experiments','midjourney'),rec('muse-art','experiments','muse')]};
  const {ctx,page,errors}=await open(browser,base,{hash:'#darkroom',archive,viewport:{width:390,height:844},mobile:true});
  const section=async name=>{await page.tap('#darkroomIndex');await page.getByRole('button',{name,exact:true}).tap();};
  const tab=name=>page.getByRole('group',{name:'AI collaborator'}).getByRole('button',{name,exact:true});
  const cards=page.locator('#darkroomContent .darkroom-record');
  await section('Learning with AI');await page.getByText('Record legacy',{exact:true}).waitFor();
  assert.equal(await cards.count(),3);
  await tab('Meredith').tap();assert.equal(await cards.count(),1);assert.match(await cards.first().textContent(),/meredith-lesson/);
  assert.equal(await tab('Meredith').getAttribute('aria-pressed'),'true');
  await tab('Muse').tap();assert.equal(await cards.count(),1);assert.match(await cards.first().textContent(),/muse-lesson/);
  await tab('Midjourney').tap();assert.equal(await cards.count(),0);
  await tab('All').tap();assert.equal(await cards.count(),3);
  await page.tap('#darkroomClose');await section('Experiments');
  await tab('Midjourney').tap();assert.equal(await cards.count(),1);assert.match(await cards.first().textContent(),/midjourney-art/);
  await tab('Muse').tap();assert.equal(await cards.count(),1);assert.match(await cards.first().textContent(),/muse-art/);
  assert.deepEqual(errors,[]);await ctx.close();
});
test('darkroom: owner imports text and photos, and publishes them with the photo re-encoded (no metadata) as its own asset',async({browser,base})=>{
  const root=path.resolve(__dirname,'../..'), files={};
  for(const f of fs.readdirSync(path.join(root,'data')))files['data/'+f]=fs.readFileSync(path.join(root,'data',f),'utf8');
  const gh=mockGitHub(files);
  const before=JSON.parse(files[PATH]).records.length;   // the live archive may already hold records
  const {ctx,page,errors}=await open(browser,base,{owner:true,hash:'#darkroom',gh});
  await page.click('#darkroomManage');
  await page.waitForSelector('#darkroomEditor .pe-form');
  assert.equal(await page.evaluate(()=>Darkroom.photoUploads),true);
  assert.match(await page.getAttribute('#darkroomFiles','accept'),/image\/jpeg/,'the file picker does not offer photos');
  // text import, with a collaborator, edited afterwards
  await page.selectOption('#darkroomCategory','learning');
  await page.selectOption('#darkroomCollaborator','meredith');
  await page.fill('#darkroomPaste',JSON.stringify([{title:'QA lesson',body:'Example public text',series:'Test'}]));
  await page.click('#darkroomImport');await page.waitForFunction(()=>document.querySelector('#darkroomImportStatus').textContent.includes('imported privately'));
  assert.equal(gh.head,'c0');
  await page.locator(`#darkroomEditor details[data-pe-item="records.${before}"] summary`).click();
  await page.locator(`#darkroomEditor select[data-pe-f="records.${before}.collaborator"]`).selectOption('muse');
  await page.waitForFunction(n=>PageEdit.draftOf('data/darkroom.json').data.records[n].collaborator==='muse',before);
  // a photograph carrying camera and GPS metadata (a JPEG with an Exif block), imported into Exhibitions
  await page.selectOption('#darkroomCategory','gallery');
  const jpeg=await page.evaluate(async()=>{
    const c=document.createElement('canvas');c.width=64;c.height=48;const g=c.getContext('2d');g.fillStyle='#c33';g.fillRect(0,0,64,48);g.fillStyle='#3c3';g.fillRect(16,12,32,24);
    const b=new Uint8Array(await (await new Promise(r=>c.toBlob(r,'image/jpeg',.9))).arrayBuffer());
    // splice an APP1 Exif segment holding a marker string right after SOI
    const tag=new TextEncoder().encode('Exif\0\0SECRET-GPS-51.5007N-0.1246W');
    const seg=new Uint8Array(4+tag.length);seg.set([0xFF,0xE1,(tag.length+2)>>8,(tag.length+2)&255]);seg.set(tag,4);
    const out=new Uint8Array(b.length+seg.length);out.set(b.slice(0,2));out.set(seg,2);out.set(b.slice(2),2+seg.length);
    return Array.from(out);
  });
  assert.ok(Buffer.from(jpeg).includes('SECRET-GPS'),'the test photo has no metadata to remove');
  await page.setInputFiles('#darkroomFiles',[{name:'IMG_2041 private-street-name.jpg',mimeType:'image/jpeg',buffer:Buffer.from(jpeg)}]);
  await page.click('#darkroomImport');
  await page.waitForFunction(n=>(PageEdit.draftOf('data/darkroom.json')?.data.records.length||0)===n+2,before);
  const staged=await page.evaluate(n=>PageEdit.draftOf('data/darkroom.json').data.records[n+1],before);
  assert.match(staged.asset,/^assets\/darkroom\/[0-9a-f-]{36}\.jpg$/,'the asset path is not a fresh random name');
  assert.ok(!staged.asset.includes('private'),'the original file name reached the asset path');
  // publish the archive: the photo goes up as its own blob, re-encoded, and the record points at it
  await page.goto(base+'#import');await page.click('#ownerPublishBtn');await page.waitForSelector('#publishReview[open]');
  for(const x of await page.$$('#prBody input[data-pr-file]')){
    const name=await x.evaluate(n=>n.closest('li').querySelector('strong').textContent);
    if(name==='darkroom.json'){assert.equal(await x.isChecked(),false,'archive must be explicitly selected');await x.check();}else if(await x.isChecked())await x.uncheck();
  }
  for(const x of await page.$$('#prBody input[data-pr-entry]'))if(await x.isChecked())await x.uncheck();
  await page.click('#prGo');await page.waitForFunction(()=>/Published/.test(document.querySelector('#ownerStatus').textContent));
  const published=JSON.parse(gh.lastCommit.files[PATH]);
  assert.equal(published.records.length,before+2);
  assert.equal(published.records[before].collaborator,'muse');
  assert.equal(published.records[before].image,'');
  const photo=published.records[before+1];
  assert.equal(photo.image,staged.asset,'the record does not point at its asset');
  assert.ok(!('asset' in photo),'the draft-only asset field was published');
  const tree=Object.values(gh.trees).at(-1).tree;
  const entry=tree.find(x=>x.path===staged.asset);
  assert.ok(entry && entry.sha,'the photo was not committed as its own file');
  const blob=gh.blobs[entry.sha];
  assert.ok(blob,'the photo blob was not uploaded');
  const bytes=Buffer.from(blob.content,'base64');
  assert.equal(bytes.slice(0,2).toString('hex'),'ffd8','the uploaded photo is not a JPEG');
  assert.ok(!bytes.includes('SECRET-GPS')&&!bytes.includes('Exif'),'metadata survived into the published photo');
  // after publishing, the draft keeps the published reference, not the inline copy
  await page.waitForFunction(()=>{const d=PageEdit.draftOf('data/darkroom.json');return !d||d.data.records.every(r=>!/^data:/.test(r.image||''));});
  assert.deepEqual(errors,[]);await ctx.close();
});

test('darkroom: the Home button goes straight back into The User\'s Room, and Forward walks back out', async ({ browser, base }) => {
  const { ctx, page, errors } = await open(browser, base);
  await page.click('[data-house-door="hallway"]');
  await page.waitForSelector('#outside:not([hidden])');
  await page.click('[data-house-door="darkroom"]');
  await page.waitForSelector('#darkroomRoom:not([hidden])');
  await page.click('#darkroomHome');
  await page.waitForSelector('#darkroomRoom', { state: 'hidden' });
  assert.strictEqual(await page.evaluate(() => window.House.current), 'room');
  assert.ok(!new URL(page.url()).hash, page.url());
  assert.ok(await page.locator('#outside').isHidden());
  assert.ok(!(await page.evaluate(() => document.getElementById('room').inert)));
  assert.ok(await page.evaluate(() => document.activeElement.matches('[data-house-door="hallway"]')), 'focus not on the exit');
  await page.goForward();
  await page.waitForSelector('#outside:not([hidden])');
  await page.goForward();
  await page.waitForSelector('#darkroomRoom:not([hidden])');
  assert.deepStrictEqual(errors, [], errors.join(' | '));
  await ctx.close();
});

for (const [label, opts] of [['desktop', {}], ['phone', { viewport: { width: 390, height: 844 }, mobile: true }]]) {
  test(`darkroom: photography lives only here, and old #photo addresses lead here (${label})`, async ({ browser, base }) => {
    const { ctx, page, errors } = await open(browser, base, opts);
    // Nothing photographic is left in the main room, its menu or its TV.
    assert.strictEqual(await page.locator('#room [data-view="photo"], .tab[data-view="photo"], #view-photo, [data-photo]').count(), 0);
    // An old address, followed from inside the TV, then opened directly.
    await page.goto(`${base}#log`);
    await page.waitForSelector('#terminal:not([hidden])');
    await page.evaluate(() => { location.hash = 'photo'; });
    await page.waitForSelector('#darkroomRoom:not([hidden])');
    assert.strictEqual(new URL(page.url()).hash, '#darkroom');
    assert.ok(await page.isHidden('#terminal'));
    await page.goto(`${base}?direct#photo`);
    await page.waitForSelector('#darkroomRoom:not([hidden])');
    assert.strictEqual(new URL(page.url()).hash, '#darkroom');
    // The stats and the cameras are behind the camera.
    await page.click('#darkroomIndex');
    await page.getByRole('button', { name: 'Gear inventory', exact: true }).click();
    await page.waitForFunction(() => /15,000\+/.test(document.querySelector('#darkroomStats')?.textContent || ''));
    assert.strictEqual(await page.locator('#darkroomStats .stat').count(), 7);
    assert.strictEqual(await page.locator('#darkroomGear .darkroom-record').count(), 5);
    assert.strictEqual(await page.locator('[data-darkroom-edit]').count(), 0, 'a visitor sees an owner button');
    const wide = await page.evaluate(() => { const c = document.querySelector('#darkroomCard'); return [c.scrollWidth - c.clientWidth, document.documentElement.scrollWidth - document.documentElement.clientWidth]; });
    assert.ok(wide.every(x => x <= 2), `sideways overflow: ${wide}`);
    await page.click('#darkroomClose');
    await page.click('#darkroomHome');
    await page.waitForFunction(() => window.House.current === 'room');
    assert.ok(await page.isHidden('#terminal'));
    assert.deepStrictEqual(errors, [], errors.join(' | '));
    await ctx.close();
  });
}
