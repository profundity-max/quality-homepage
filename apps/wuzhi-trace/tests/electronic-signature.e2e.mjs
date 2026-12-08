import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';

const publicDir = join(import.meta.dirname, '..', 'public');
const contentTypes = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const server = createServer(async (request, response) => {
  const pathname = request.url === '/' ? '/index.html' : request.url.split('?')[0];
  try {
    const file = await readFile(join(publicDir, decodeURIComponent(pathname)));
    response.writeHead(200, { 'content-type': contentTypes[extname(pathname)] || 'application/octet-stream' });
    response.end(file);
  } catch {
    response.writeHead(404);
    response.end();
  }
});
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolve);
});
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1600, height: 950 });
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem('WZ_ME', JSON.stringify({ name: '张领用', username: 'leader', role: '区域领用人', region: 'IPQC2', memberId: 'lead-1' }));
    localStorage.setItem('WZ_CLOUD', JSON.stringify({ auto: 0, adminKey: '' }));
  });
  await page.goto(origin, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    const W = window.WZ;
    W.setMe('张领用', '区域领用人', 'IPQC2');
    W.upsert('materials', { id: 'm-sign', code: 'SIGN-1', name: '电子签字测试物料', spec: '1箱', unit: '箱' }, '电子签字测试物料');
    for (let index = 1; index <= 3; index += 1) {
      W.upsert('dispatches', {
        id: `d-${index}`, aid: `a-${index}`, mid: 'm-sign', region: 'IPQC2', dept: '品质部',
        subordinateLeaderName: '李负责人', qty: index, at: `2026-12-08 09:0${index}:00`,
        byWho: '分发员', claimantId: 'lead-1', claimantName: '张领用'
      }, `电子签字测试分发${index}`);
    }
    W.renderAll();
  });

  await page.getByRole('button', { name: '分发 & 电子签字' }).click();
  assert.equal(await page.getByText('物料分发 & 领用电子签字确认').count(), 1);
  assert.equal(await page.locator('[data-signoff-pick]').count(), 3);
  assert.equal(await page.locator('#btnBatchSignoff').isDisabled(), true);
  await page.locator('#signoffSelectAll').check();
  assert.equal(await page.locator('#btnBatchSignoff').isDisabled(), false);
  assert.match(await page.locator('#signoffPickCount').textContent(), /3/);
  await page.locator('#btnBatchSignoff').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('批量电子签字确认'));
  assert.equal(await page.locator('#modalBox tbody tr').count(), 3);

  const canvas = page.locator('#sigCanvas');
  const box = await canvas.boundingBox();
  assert.ok(box);
  await page.mouse.move(box.x + 60, box.y + 80);
  await page.mouse.down();
  await page.mouse.move(box.x + 150, box.y + 110, { steps: 8 });
  await page.mouse.move(box.x + 240, box.y + 70, { steps: 8 });
  await page.mouse.up();
  if (process.env.ELECTRONIC_SIGNATURE_SHOT_DIR) {
    await mkdir(process.env.ELECTRONIC_SIGNATURE_SHOT_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.ELECTRONIC_SIGNATURE_SHOT_DIR, 'batch-electronic-signature.png'), fullPage: true });
  }
  await page.locator('#fSave').click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));

  const signoffs = await page.evaluate(() => window.WZ.list('signoffs'));
  assert.equal(signoffs.length, 3);
  assert.ok(signoffs.every(signoff => signoff.signer === '张领用'));
  assert.ok(signoffs.every(signoff => String(signoff.sigData).startsWith('data:image/png')));
  assert.equal(new Set(signoffs.map(signoff => signoff.sigAt)).size, 1);
  assert.deepEqual(signoffs.map(signoff => signoff.did).sort(), ['d-1', 'd-2', 'd-3']);
  assert.deepEqual(pageErrors, []);
  console.log('PASS 分发领用批量电子签字');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
