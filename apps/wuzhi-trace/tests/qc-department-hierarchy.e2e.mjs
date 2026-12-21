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

  const summary = await page.evaluate(() => {
    const W = window.WZ;
    const month = W.thisMonth();
    const purchases = W.list('purchases');
    const consumption = W.testHooks.dashboardConsumptionDetails();
    const run = departments => {
      const filters = { start: month, end: month, departments };
      const filteredPurchases = W.testHooks.mgmtFilteredPurchases(purchases, filters);
      const filteredConsumption = W.testHooks.mgmtFilteredConsumption(consumption, filters);
      const overview = W.testHooks.mgmtOverview(filteredPurchases, filteredConsumption);
      return {
        purchase: overview.purchaseQty,
        consumption: overview.consumptionQty,
        phase2: overview.phase2Qty,
        phase3: overview.phase3Qty,
        purchaseDepts: [...new Set(filteredPurchases.map(item => item.mgmtSubDept))].sort(),
        consumptionDepts: [...new Set(filteredConsumption.map(item => item.mgmtSubDept))].sort()
      };
    };
    return {
      all: run([]),
      qc: run(['dept:QC']),
      mp: run(['sub:MP IPQC']),
      npi: run(['sub:NPI IPQC']),
      oqc: run(['sub:OQC']),
      aim: run(['sub:AIM'])
    };
  });
  assert.deepEqual(summary.qc, {
    purchase: 41, consumption: 15, phase2: 10, phase3: 5,
    purchaseDepts: ['MP IPQC', 'NPI IPQC', 'OQC'], consumptionDepts: ['MP IPQC', 'NPI IPQC', 'OQC']
  });
  assert.deepEqual(summary.mp, { purchase: 11, consumption: 3, phase2: 3, phase3: 0, purchaseDepts: ['MP IPQC'], consumptionDepts: ['MP IPQC'] });
  assert.deepEqual(summary.npi, { purchase: 13, consumption: 5, phase2: 0, phase3: 5, purchaseDepts: ['NPI IPQC'], consumptionDepts: ['NPI IPQC'] });
  assert.deepEqual(summary.oqc, { purchase: 17, consumption: 7, phase2: 7, phase3: 0, purchaseDepts: ['OQC'], consumptionDepts: ['OQC'] });
  assert.deepEqual(summary.aim, { purchase: 19, consumption: 9, phase2: 0, phase3: 9, purchaseDepts: ['AIM'], consumptionDepts: ['AIM'] });
  assert.equal(summary.all.purchase, 60);
  assert.deepEqual(summary.qc.purchaseDepts, ['MP IPQC', 'NPI IPQC', 'OQC']);
  assert.equal(await page.locator('button[data-tab="management"], button[data-tab="dashboard"]').count(), 0);
  assert.deepEqual(pageErrors, []);
  console.log(`PASS QC 上级部门：MP IPQC、NPI IPQC、OQC 归入 QC，${current} 部门汇总与下级部门筛选口径一致`);
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
