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
  await page.setViewportSize({ width: 1600, height: 900 });
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem('WZ_ME', JSON.stringify({ name: '武欣雨', username: 'wuxinyu', role: '审核员', memberId: 'm-admin' }));
    localStorage.setItem('WZ_CLOUD', JSON.stringify({ auto: 0, adminKey: '' }));
  });
  await page.goto(origin, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    const W = window.WZ;
    W.setMe('武欣雨', '审核员');
    W.SYNC.admin = true;
    W.SYNC.systemAdmin = true;
    W.upsert('members', { id: 'claimant-1', username: 'ipqc2', name: '张领用', role: '区域领用人', region: 'IPQC2', dept: '品质部', enabled: true }, '批量下发测试领用人');
    for (const [index, name, qty] of [[1, '批量下发物料A', 10], [2, '批量下发物料B', 7], [3, '批量下发物料C', 5]]) {
      W.upsert('materials', { id: `m${index}`, code: `BD-${index}`, name, spec: '1箱', unit: '箱' }, `批量下发测试物料${index}`);
      W.upsert('arrivals', { id: `a${index}`, mid: `m${index}`, arrQty: qty, arrDate: W.today() }, `批量下发测试到货${index}`);
      W.upsert('receipts', { id: `r${index}`, aid: `a${index}`, recvQty: qty, recvBy: '文员', recvAt: `${W.today()} 09:00:00` }, `批量下发测试签收${index}`);
    }
    W.renderAll();
  });

  await page.getByRole('button', { name: '到货 & 签收' }).click();
  assert.equal(await page.locator('[data-dispatch-pick]').count(), 3);
  assert.equal(await page.locator('#btnBatchDispatch').isDisabled(), true);
  await page.locator('[data-dispatch-pick="a1"]').check();
  await page.locator('[data-dispatch-pick="a2"]').check();
  assert.equal(await page.locator('#btnBatchDispatch').isDisabled(), false);
  assert.match(await page.locator('#arrDispatchSelectedCount').textContent(), /2/);

  await page.locator('#btnBatchDispatch').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('批量物料下发'));
  assert.equal(await page.locator('#modalBox [data-dispatch-pick]:checked').count(), 2);
  await page.locator('#modalBox [data-dispatch-qty="a1"]').fill('3');
  await page.locator('#modalBox [data-dispatch-qty="a2"]').fill('4');
  await page.locator('#fClaimant').selectOption('claimant-1');
  await page.locator('#fSubordinateLeader').fill('李负责人');
  if (process.env.BATCH_DISPATCH_SHOT_DIR) {
    await mkdir(process.env.BATCH_DISPATCH_SHOT_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.BATCH_DISPATCH_SHOT_DIR, 'batch-dispatch-modal.png'), fullPage: true });
  }
  await page.locator('#fSave').click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));

  const dispatches = await page.evaluate(() => window.WZ.list('dispatches').map(item => ({ aid: item.aid, qty: item.qty, claimantId: item.claimantId, region: item.region, leader: item.subordinateLeaderName })));
  assert.equal(dispatches.length, 2);
  assert.deepEqual(dispatches.map(item => item.aid).sort(), ['a1', 'a2']);
  assert.deepEqual(dispatches.map(item => Number(item.qty)).sort((a, b) => a - b), [3, 4]);
  assert.ok(dispatches.every(item => item.claimantId === 'claimant-1' && item.region === 'IPQC2' && item.leader === '李负责人'));

  await page.getByRole('button', { name: '分发 & 领用确认' }).click();
  assert.equal(await page.locator('#pane-dispatch tbody tr').count(), 2);
  assert.deepEqual(pageErrors, []);
  console.log('PASS 到货签收多选物料并批量下发');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
