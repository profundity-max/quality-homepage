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
  await page.setViewportSize({ width: 1600, height: 1100 });
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem('WZ_ME', JSON.stringify({ name: '武欣雨', username: 'wuxinyu', role: '审核员', memberId: 'm-admin' }));
    localStorage.setItem('WZ_CLOUD', JSON.stringify({ auto: 0, adminKey: '' }));
  });
  await page.goto(origin, { waitUntil: 'networkidle' });
  const current = await page.evaluate(() => {
    const W = window.WZ;
    W.setMe('武欣雨', '审核员');
    W.SYNC.admin = true;
    W.SYNC.systemAdmin = true;
    const month = W.thisMonth();
    W.upsert('materials', { id: 'm-qc', code: 'QC-001', name: 'QC测试物料', spec: '1盒', unit: '盒' }, 'QC部门层级测试物料');
    const purchase = (id, qty, unit, dept, location) => W.upsert('purchases', {
      id, mid: 'm-qc', qty, date: `${month}-02`, dept, oaRequestUnit: unit, location,
      project: 'AIM', projectStage: 'MP', approvalStatus: W.APPROVAL_APPROVED,
      approvedAt: `${month}-03 09:00:00`, by: '申请人', approvedBy: '武欣雨'
    }, `QC部门层级测试申领 ${id}`);
    purchase('p-mp', 11, 'MP IPQC', '品质部', '二期');
    purchase('p-npi', 13, 'NPI IPQC', '品质管理部', '三期');
    purchase('p-oqc', 17, 'OQC', '品质部', '二期');
    purchase('p-aim', 19, 'AIM', '品质部', '三期');
    const arrival = (id, pid, qty) => W.upsert('arrivals', { id, pid, mid: 'm-qc', arrQty: qty, arrDate: `${month}-04` }, `QC部门层级测试到货 ${id}`);
    arrival('a-mp', 'p-mp', 11);
    arrival('a-npi', 'p-npi', 13);
    arrival('a-oqc', 'p-oqc', 17);
    arrival('a-aim', 'p-aim', 19);
    const dispatch = (id, aid, region, dept, qty) => W.upsert('dispatches', {
      id, aid, mid: 'm-qc', region, dept, qty, at: `${month}-10 10:00:00`, byWho: '文员', claimantName: '领用人'
    }, `QC部门层级测试下发 ${id}`);
    dispatch('d-mp', 'a-mp', 'IPQC2', '品质部', 3);
    dispatch('d-npi', 'a-npi', 'IPQC3', '品质管理部', 5);
    dispatch('d-oqc', 'a-oqc', 'OQC', '品质部', 7);
    dispatch('d-aim', 'a-aim', 'AIM', '品质部', 9);
    W.renderAll();
    return month;
  });

  await page.locator('button[data-tab="management"]').click();
  await page.waitForFunction(() => document.querySelector('.mgmt-kpi-grid'));
  const kpi = async key => Number((await page.locator(`[data-mgmt-kpi="${key}"] .v`).textContent()).trim());
  const qcChip = page.locator('.mgmt-dept-chip[data-mgmt-dept="dept:QC"]');
  assert.equal(await qcChip.count(), 1);
  assert.equal((await qcChip.textContent()).trim(), 'QC');
  assert.equal(await page.locator('.mgmt-dept-chip[data-mgmt-dept="sub:MP IPQC"]').getAttribute('title'), '上级部门：QC');
  assert.equal(await page.locator('.mgmt-dept-chip[data-mgmt-dept="sub:NPI IPQC"]').getAttribute('title'), '上级部门：QC');
  assert.equal(await page.locator('.mgmt-dept-chip[data-mgmt-dept="sub:OQC"]').getAttribute('title'), '上级部门：QC');

  await qcChip.click();
  await page.waitForFunction(() => document.querySelector('[data-mgmt-kpi="purchase"] .v')?.textContent === '41');
  assert.equal(await kpi('consumption'), 15);
  assert.equal(await kpi('phase2'), 10);
  assert.equal(await kpi('phase3'), 5);
  const departmentChart = page.locator('svg[data-mgmt-chart="department"]');
  assert.deepEqual(await departmentChart.locator('rect[data-mgmt-series="purchaseQty"]').evaluateAll(nodes => nodes.map(node => ({ dept: node.dataset.mgmtChartDept, value: Number(node.dataset.mgmtValue) }))), [{ dept: 'QC', value: 41 }]);
  assert.equal(await departmentChart.locator('rect[data-mgmt-chart-dept="AIM"]').count(), 0);

  await page.locator('.mgmt-dept-chip[data-mgmt-dept=""]').click();
  await page.waitForFunction(() => document.querySelector('[data-mgmt-kpi="purchase"] .v')?.textContent === '60');
  await page.locator('.mgmt-dept-chip[data-mgmt-dept="sub:MP IPQC"]').click();
  await page.waitForFunction(() => document.querySelector('[data-mgmt-kpi="purchase"] .v')?.textContent === '11');
  assert.equal(await kpi('consumption'), 3);
  assert.equal(await kpi('phase2'), 3);
  assert.equal(await kpi('phase3'), 0);
  assert.deepEqual(await departmentChart.locator('rect[data-mgmt-series="purchaseQty"]').evaluateAll(nodes => nodes.map(node => node.dataset.mgmtChartDept)), ['MP IPQC']);

  await page.locator('.mgmt-dept-chip[data-mgmt-dept=""]').click();
  await page.waitForFunction(() => document.querySelector('[data-mgmt-kpi="purchase"] .v')?.textContent === '60');
  await page.locator('.mgmt-dept-chip[data-mgmt-dept="sub:NPI IPQC"]').click();
  await page.waitForFunction(() => document.querySelector('[data-mgmt-kpi="purchase"] .v')?.textContent === '13');
  assert.equal(await kpi('consumption'), 5);
  assert.equal(await kpi('phase2'), 0);
  assert.equal(await kpi('phase3'), 5);

  await page.locator('.mgmt-dept-chip[data-mgmt-dept=""]').click();
  await page.waitForFunction(() => document.querySelector('[data-mgmt-kpi="purchase"] .v')?.textContent === '60');
  await page.locator('.mgmt-dept-chip[data-mgmt-dept="sub:OQC"]').click();
  await page.waitForFunction(() => document.querySelector('[data-mgmt-kpi="purchase"] .v')?.textContent === '17');
  assert.equal(await kpi('consumption'), 7);
  assert.equal(await kpi('phase2'), 7);
  assert.equal(await kpi('phase3'), 0);

  await page.locator('.mgmt-dept-chip[data-mgmt-dept=""]').click();
  await page.waitForFunction(() => document.querySelector('[data-mgmt-kpi="purchase"] .v')?.textContent === '60');
  await page.locator('.mgmt-dept-chip[data-mgmt-dept="sub:MP IPQC"]').click();
  await page.locator('.mgmt-dept-chip[data-mgmt-dept="sub:NPI IPQC"]').click();
  await page.locator('.mgmt-dept-chip[data-mgmt-dept="sub:OQC"]').click();
  await page.waitForFunction(() => document.querySelector('[data-mgmt-kpi="purchase"] .v')?.textContent === '41');
  assert.equal(await kpi('consumption'), 15);
  assert.equal(await kpi('phase2'), 10);
  assert.equal(await kpi('phase3'), 5);
  assert.deepEqual(new Set(await departmentChart.locator('rect[data-mgmt-series="purchaseQty"]').evaluateAll(nodes => nodes.map(node => node.dataset.mgmtChartDept))), new Set(['MP IPQC', 'NPI IPQC', 'OQC']));
  if (process.env.QC_SHOT_DIR) {
    await mkdir(process.env.QC_SHOT_DIR, { recursive: true });
    await page.locator('.mgmt-dept-chip[data-mgmt-dept=""]').click();
    await page.waitForFunction(() => document.querySelector('[data-mgmt-kpi="purchase"] .v')?.textContent === '60');
    await page.screenshot({ path: join(process.env.QC_SHOT_DIR, 'qc-department-hierarchy.png'), fullPage: true });
  }
  assert.deepEqual(pageErrors, []);
  console.log(`PASS QC 上级部门：MP IPQC、NPI IPQC、OQC 归入 QC，${current} 管理看板汇总与下级部门筛选一致`);
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
