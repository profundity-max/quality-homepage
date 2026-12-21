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
  } catch { response.writeHead(404); response.end(); }
});
await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1600, height: 1000 });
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
    W.upsert('members', { id: 'm-qc', username: 'qc.lead', name: 'QC领用人', role: '区域领用人', region: 'IPQC2', regions: ['IPQC2', 'IPQC3', 'OQC'], dept: '品质部', enabled: true }, 'QC分发区域测试领用人');
    W.upsert('members', { id: 'm-rel', username: 'rel.lead', name: 'Rel领用人', role: '区域领用人', region: '实验室二期', regions: ['实验室二期', '实验室三期'], dept: '品质部', enabled: true }, 'Rel Lab分发区域测试领用人');
    W.upsert('members', { id: 'm-metro', username: 'metro.lead', name: '量测领用人', role: '区域领用人', region: '量测室二期', regions: ['量测室二期', '量测室三期'], dept: '品质部', enabled: true }, 'Metrology Lab分发区域测试领用人');
    W.upsert('materials', { id: 'm-qc-dispatch', code: 'QC-D-001', name: 'QC分发测试物料', spec: '1盒', unit: '盒' }, 'QC分发区域测试物料');
    W.upsert('purchases', { id: 'p-qc-dispatch', mid: 'm-qc-dispatch', qty: 10, date: W.today(), dept: '品质部', approvalStatus: W.APPROVAL_APPROVED, approvedAt: `${W.today()} 09:00:00`, oaRequestUnit: 'MP IPQC', by: '申请人', approvedBy: '武欣雨' }, 'QC分发区域测试申领');
    W.upsert('arrivals', { id: 'a-qc-dispatch', pid: 'p-qc-dispatch', mid: 'm-qc-dispatch', arrQty: 10, arrDate: W.today() }, 'QC分发区域测试到货');
    W.upsert('receipts', { id: 'r-qc-dispatch', aid: 'a-qc-dispatch', recvQty: 10, recvBy: '文员', recvAt: `${W.today()} 10:00:00` }, 'QC分发区域测试签收');
    W.renderAll();
  });

  const regionParent = await page.evaluate(() => {
    const W = window.WZ;
    return Object.fromEntries(['IPQC2', 'IPQC3', 'OQC', '量测室二期', '量测室三期', '实验室二期', '实验室三期', 'QPM', 'AIM', 'SQE', 'PQE', 'IQC', '品质办公室'].map(region => [region, W.dispatchParentOfRegion(region)]));
  });
  assert.deepEqual(regionParent, {
    IPQC2: 'QC', IPQC3: 'QC', OQC: 'QC',
    量测室二期: 'Metrology Lab', 量测室三期: 'Metrology Lab',
    实验室二期: 'Rel Lab', 实验室三期: 'Rel Lab',
    QPM: 'QPM', AIM: 'AIM', SQE: 'SQE', PQE: 'PQE', IQC: 'IQC', 品质办公室: '品质办公室'
  });

  await page.locator('button[data-tab="dispatch"]').click();
  await page.waitForFunction(() => document.querySelector('#btnAddDispatch'));
  await page.locator('#btnAddDispatch').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('批量物料下发'));
  const labels = async selector => page.locator(`${selector} option`).evaluateAll(nodes => nodes.map(node => node.textContent.trim()));
  const values = async selector => page.locator(`${selector} option`).evaluateAll(nodes => nodes.map(node => node.value));
  assert.deepEqual(await labels('#fDispatchParent'), ['— 请选择 —', 'QC', 'Rel Lab', 'Metrology Lab', 'QPM', 'AIM', 'SQE', 'PQE', 'IQC', '品质办公室']);
  assert.equal(await page.locator('#fDispatchParent').inputValue(), '');
  assert.deepEqual(await labels('#fDispatchRegion'), ['— 请先选择上级部门 —']);
  assert.deepEqual(await labels('#fDispatchClaimant'), ['— 请先选择上级部门 —']);

  const expectedChildren = {
    QC: ['MP IPQC', 'NPI IPQC', 'OQC'],
    'Rel Lab': ['二期实验室', '三期实验室'],
    'Metrology Lab': ['二期量测室', '三期量测室'],
    QPM: ['QPM'], AIM: ['AIM'], SQE: ['SQE'], PQE: ['PQE'], IQC: ['IQC'], '品质办公室': ['品质办公室']
  };
  for (const [parent, children] of Object.entries(expectedChildren)) {
    await page.locator('#fDispatchParent').selectOption(parent);
    assert.deepEqual(await labels('#fDispatchRegion'), ['— 可不选 —', ...children], parent);
    assert.deepEqual(await values('#fDispatchRegion'), ['', ...(parent === 'QC' ? ['IPQC2', 'IPQC3', 'OQC'] : parent === 'Rel Lab' ? ['实验室二期', '实验室三期'] : parent === 'Metrology Lab' ? ['量测室二期', '量测室三期'] : [children[0]])], parent);
    assert.equal(await page.locator('#fDispatchRegion').inputValue(), '', `${parent} 分发区域默认可为空`);
  }

  await page.locator('#fDispatchParent').selectOption('');
  await page.locator('[data-dispatch-pick]').first().check();
  await page.locator('#fSave').click();
  assert.equal(await page.locator('#modalBox').isVisible(), true);
  assert.equal(await page.evaluate(() => window.WZ.list('dispatches').length), 0);

  await page.locator('#fDispatchParent').selectOption('QC');
  assert.deepEqual(await labels('#fDispatchClaimant'), ['QC领用人（区域领用人）']);
  await page.locator('#fDispatchClaimant').selectOption('m-qc');
  if (process.env.QC_DISPATCH_SHOT_DIR) {
    await mkdir(process.env.QC_DISPATCH_SHOT_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.QC_DISPATCH_SHOT_DIR, 'qc-dispatch-batch.png'), fullPage: true });
  }
  await page.locator('#fSave').click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));
  let dispatch = await page.evaluate(() => window.WZ.list('dispatches')[0]);
  assert.equal(dispatch.parentDept, 'QC');
  assert.equal(dispatch.region, '');
  assert.equal(dispatch.claimantId, 'm-qc');
  const parentOnlyRow = (await page.locator('#pane-dispatch tbody tr').first().textContent()).replace(/\s+/g, ' ');
  assert.match(parentOnlyRow, /QC/);
  assert.match(parentOnlyRow, /—/);

  const qcTotals = await page.evaluate(() => {
    const W = window.WZ;
    const month = W.thisMonth();
    const filters = { start: month, end: month, departments: ['dept:QC'] };
    const purchases = W.testHooks.mgmtFilteredPurchases(W.list('purchases'), filters);
    const consumption = W.testHooks.mgmtFilteredConsumption(W.testHooks.dashboardConsumptionDetails(), filters);
    const overview = W.testHooks.mgmtOverview(purchases, consumption);
    return { purchase: overview.purchaseQty, consumption: overview.consumptionQty };
  });
  assert.deepEqual(qcTotals, { purchase: 10, consumption: 10 });
  assert.equal(await page.locator('button[data-tab="management"], button[data-tab="dashboard"]').count(), 0);
  await page.waitForFunction(() => document.querySelector('[data-edit]'));

  await page.locator('[data-edit]').click();
  await page.waitForFunction(() => document.querySelector('#fRegionParent'));
  assert.equal(await page.locator('#fRegionParent').inputValue(), 'QC');
  assert.deepEqual(await labels('#fRegion'), ['— 可不选 —', 'MP IPQC', 'NPI IPQC', 'OQC']);
  assert.equal(await page.locator('#fRegion').inputValue(), '');
  await page.locator('#fRegionParent').selectOption('Rel Lab');
  assert.deepEqual(await labels('#fRegion'), ['— 可不选 —', '二期实验室', '三期实验室']);
  assert.deepEqual(await labels('#fClaimant'), ['Rel领用人（区域领用人）']);
  await page.locator('#fRegion').selectOption('实验室三期');
  await page.locator('#fClaimant').selectOption('m-rel');
  await page.locator('#fSave').click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));
  dispatch = await page.evaluate(() => window.WZ.list('dispatches')[0]);
  assert.equal(dispatch.parentDept, 'Rel Lab');
  assert.equal(dispatch.region, '实验室三期');
  assert.deepEqual(pageErrors, []);
  console.log('PASS 分发区域上级部门完整映射：上级部门必填、分发区域可选，QC/Rel Lab/Metrology Lab 等领用人联动正常');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
