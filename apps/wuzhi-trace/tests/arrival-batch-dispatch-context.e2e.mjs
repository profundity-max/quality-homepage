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
    localStorage.setItem('WZ_ME', JSON.stringify({ name: '武欣雨', username: 'wuxinyu', role: '审核员', memberId: 'm-admin' }));
    localStorage.setItem('WZ_CLOUD', JSON.stringify({ auto: 0, adminKey: '' }));
  });
  await page.goto(origin, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    const W = window.WZ;
    W.setMe('武欣雨', '审核员');
    W.SYNC.admin = true;
    W.SYNC.systemAdmin = true;
    W.upsert('members', { id: 'claim-1', username: 'ipqc2', name: '张领用', role: '区域领用人', region: 'IPQC2', regions: ['IPQC2', 'IPQC3'], dept: '品质部', enabled: true }, '测试领用人');
    const records = [
      { id: 'p-a', mid: 'm-a', name: '批量到货物料A', qty: 8, unit: '品质一课', project: 'AIM', stage: '量产', area: 'MP IPQC AOI', location: '二期', detail: '3F东侧' },
      { id: 'p-b', mid: 'm-b', name: '批量到货物料B', qty: 6, unit: '品质二课', project: 'Jupiter/Mars', stage: 'MP', area: 'Rel Lab', location: '三期', detail: '1F实验室' }
    ];
    for (const record of records) {
      W.upsert('materials', { id: record.mid, code: record.id.toUpperCase(), name: record.name, spec: '1箱', unit: '箱' }, record.name);
      W.upsert('purchases', {
        id: record.id,
        mid: record.mid,
        qty: record.qty,
        date: W.today(),
        approvedAt: `${W.today()} 09:00:00`,
        dept: '品质部',
        purpose: '批量到货与下发上下文测试',
        approvalStatus: W.APPROVAL_APPROVED,
        approvalMode: W.APPROVAL_MODE_TWO_STEP,
        oaRequestUnit: record.unit,
        project: record.project,
        projectStage: record.stage,
        areaStation: record.area,
        location: record.location,
        detailedLocation: record.detail
      }, `测试申领 ${record.name}`);
    }
    W.renderAll();
  });

  await page.getByRole('button', { name: '到货 & 签收' }).click();
  assert.equal(await page.locator('[data-arrival-pick]').count(), 2);
  assert.equal(await page.locator('#btnBatchArrival').isDisabled(), true);
  await page.locator('[data-arrival-pick="p-a"]').check();
  await page.locator('[data-arrival-pick="p-b"]').check();
  assert.equal(await page.locator('#btnBatchArrival').isDisabled(), false);
  assert.match(await page.locator('#arrivalPickCount').textContent(), /2/);
  await page.locator('#btnBatchArrival').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('批量登记到货'));
  assert.equal(await page.locator('#modalBox [data-arrival-qty]').count(), 2);
  const modalWidth = await page.locator('#modalBox').evaluate(element => element.getBoundingClientRect().width);
  assert.ok(modalWidth > 1000);
  if (process.env.ARRIVAL_BATCH_SHOT_DIR) {
    await mkdir(process.env.ARRIVAL_BATCH_SHOT_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.ARRIVAL_BATCH_SHOT_DIR, 'batch-arrival.png'), fullPage: true });
  }
  await page.locator('#fSave').click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));

  assert.equal(await page.evaluate(() => window.WZ.list('arrivals').length), 2);
  const arrivals = await page.evaluate(() => window.WZ.list('arrivals').map(item => ({ id: item.id, pid: item.pid, qty: item.arrQty })));
  assert.deepEqual(arrivals.map(item => item.pid).sort(), ['p-a', 'p-b']);
  assert.deepEqual(arrivals.map(item => Number(item.qty)).sort((a, b) => a - b), [6, 8]);

  assert.equal(await page.locator('[data-receipt-pick]').count(), 2);
  await page.locator('[data-receipt-pick]').nth(0).check();
  await page.locator('[data-receipt-pick]').nth(1).check();
  assert.equal(await page.locator('#btnBatchReceipt').isDisabled(), false);
  await page.locator('#btnBatchReceipt').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('批量实收签收'));
  assert.equal(await page.locator('#modalBox [data-receipt-qty]').count(), 2);
  await page.locator('#fSave').click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));
  assert.equal(await page.evaluate(() => window.WZ.list('receipts').length), 2);

  const receiptPicks = page.locator('[data-receipt-pick]');
  await receiptPicks.nth(0).check();
  await receiptPicks.nth(1).check();
  assert.equal(await page.locator('#btnBatchDispatch').isDisabled(), false);
  await page.locator('#btnBatchDispatch').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('批量物料下发'));
  assert.equal(await page.locator('#modalBox [data-dispatch-pick]:checked').count(), 2);
  const batchText = (await page.locator('#modalBox').textContent()).replace(/\s+/g, ' ');
  for (const value of ['品质一课', 'AIM', '量产', 'MP IPQC AOI / 二期 / 3F东侧', '品质二课', 'Jupiter/Mars', 'MP', 'Rel Lab / 三期 / 1F实验室']) assert.ok(batchText.includes(value));
  const dispatchModalWidth = await page.locator('#modalBox').evaluate(element => element.getBoundingClientRect().width);
  assert.ok(dispatchModalWidth > 1200);
  assert.equal(await page.locator('#fDispatchParent').inputValue(), '');
  await page.locator('#fDispatchParent').selectOption('QC');
  await page.locator('#fDispatchRegion').selectOption('IPQC3');
  await page.locator('#fDispatchClaimant').selectOption('claim-1');
  await page.locator('#fDispatchLeader').fill('李负责人');
  await page.locator('[data-dispatch-qty="' + arrivals.find(item => item.pid === 'p-a').id + '"]').fill('2');
  await page.locator('[data-dispatch-qty="' + arrivals.find(item => item.pid === 'p-b').id + '"]').fill('3');
  if (process.env.ARRIVAL_BATCH_SHOT_DIR) {
    await page.screenshot({ path: join(process.env.ARRIVAL_BATCH_SHOT_DIR, 'dispatch-context.png'), fullPage: true });
  }
  await page.locator('#fSave').click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));
  const dispatches = await page.evaluate(() => window.WZ.list('dispatches').map(item => ({ qty: item.qty, parentDept: item.parentDept, region: item.region, claimantId: item.claimantId })));
  assert.equal(dispatches.length, 2);
  assert.deepEqual(dispatches.map(item => Number(item.qty)).sort((a, b) => a - b), [2, 3]);
  assert.ok(dispatches.every(item => item.parentDept === 'QC' && item.region === 'IPQC3' && item.claimantId === 'claim-1'));
  assert.deepEqual(pageErrors, []);
  console.log('PASS 已核准到货多选批量登记与下发申领上下文自动关联');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
