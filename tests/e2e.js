// Browser flow test. usage: node tests/e2e.js URL [screenshotDir]
const puppeteer = require('puppeteer-core'); const assert = require('assert');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const url = process.argv[2] || 'http://localhost:8101/', shots = process.argv[3];
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 850 });
  const errs = []; p.on('console', m => { if (['error', 'warning'].includes(m.type())) errs.push(m.text()); }); p.on('pageerror', e => errs.push(String(e)));
  await p.goto(url, { waitUntil: 'networkidle0' });
  const count = () => p.$$eval('.card', c => c.length);
  assert.strictEqual(await count(), 7, 'seed has 7 tickets');
  // validation
  await p.click('#newBtn'); await p.click('dialog button[type=submit]');
  assert.ok((await p.$$eval('dialog .err', e => e.map(x => x.textContent).filter(Boolean))).length >= 2, 'validation errors shown');
  // create with XSS-looking title
  await p.type('dialog input[name=title]', '<img src=x onerror=alert(1)> broken login'); await p.type('dialog input[name=requester]', 'x@y.zz');
  await p.select('dialog select[name=priority]', 'urgent'); await p.click('dialog button[type=submit]'); await sleep(200);
  assert.strictEqual(await count(), 8, 'ticket created');
  assert.strictEqual(await p.$$eval('#view img', i => i.length), 0, 'no injected img');
  assert.ok((await p.$eval('#view', v => v.textContent)).includes('<img src=x'), 'title rendered as text');
  // move via select
  const id = await p.$eval('.col[data-status=open] .card:last-child .id', e => e.textContent);
  await p.select(`.card:has(.id) select.mv[aria-label="Move ${id}"]`, 'resolved'); await sleep(200);
  assert.ok(await p.$eval('.col[data-status=resolved]', (c, t) => c.textContent.includes(t), id), 'moved');
  // drag and drop (synthetic DataTransfer)
  const moved = await p.evaluate(() => {
    const card = document.querySelector('.col[data-status=open] .card'); const tid = card.dataset.id;
    const dt = new DataTransfer(); dt.setData('text/plain', tid);
    card.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
    document.querySelector('.col[data-status=waiting]').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    return tid;
  }); await sleep(200);
  assert.ok(await p.$eval('.col[data-status=waiting]', (c, t) => c.textContent.includes(t), moved), 'drag drop moved ticket');
  // comment + persistence
  await p.click('.col[data-status=progress] .card .t'); await p.type('dialog textarea[aria-label="New comment"]', 'Looking into it'); 
  await p.evaluate(() => [...document.querySelectorAll('dialog button')].find(b => b.textContent === 'Add comment').click()); await sleep(100);
  assert.ok((await p.$eval('dialog', d => d.textContent)).includes('Looking into it'), 'comment added');
  await p.keyboard.press('Escape');
  await p.reload({ waitUntil: 'networkidle0' });
  assert.strictEqual(await count(), 8, 'persisted after reload');
  // search + filter
  await p.type('input[type=search]', 'vat'); await sleep(100); assert.strictEqual(await count(), 1, 'search filters');
  // insights
  await p.evaluate(() => [...document.querySelectorAll('nav button')].find(b => b.textContent === 'Insights').click()); await sleep(100);
  assert.ok((await p.$eval('#view', v => v.textContent)).includes('SLA compliance'), 'insights render');
  if (shots) { await p.screenshot({ path: shots + '/insights.png' }); }
  // delete
  await p.evaluate(() => [...document.querySelectorAll('nav button')].find(b => b.textContent === 'Board').click()); await sleep(100);
  await p.evaluate(() => { document.querySelector('input[type=search]').value=''; document.querySelector('input[type=search]').dispatchEvent(new Event('input')); }); await sleep(100);
  p.on('dialog', d => d.accept());
  if (shots) await p.screenshot({ path: shots + '/board.png' });
  await p.click('.col .card .t'); await p.evaluate(() => [...document.querySelectorAll('dialog button')].find(b => b.textContent === 'Delete').click()); await sleep(200);
  assert.strictEqual(await count(), 7, 'deleted');
  if (shots) { await p.setViewport({ width: 375, height: 800 }); await sleep(200); await p.screenshot({ path: shots + '/mobile.png' }); }
  assert.deepStrictEqual(errs, [], 'no console errors/warnings');
  await b.close(); console.log('E2E OK');
})().catch(e => { console.error('E2E FAIL', e.message); process.exit(1); });
