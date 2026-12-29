import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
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
  const months = await page.evaluate(() => {
    const W = window.WZ;
    W.setMe('武欣雨', '审核员');
    W.SYNC.admin = true;
    W.SYNC.systemAdmin = true;
    const shift = (month, offset) => {
      const [year, value] = month.split('-').map(Number);
      const date = new Date(Date.UTC(year, value - 1 + offset, 1));
      return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
    };
    const current = W.thisMonth();
    const previous = shift(current, -1);
    const material = (id, code, name, spec, unit) => W.upsert('materials', { id, code, name, spec, unit, category: '耗材', safe: 0 }, `OA仪表盘测试物料 ${name}`);
    material('m-oa-glove', 'OA-001', 'OA手套', 'L码', '包');
    material('m-oa-ink', 'OA-002', 'OA墨盒', '36BK', 'PCS');
    material('m-admin-only', 'ADM-001', '行政专用物料', 'A4', '包');
    const purchase = (id, mid, qty, date, unit, source) => W.upsert('purchases', {
      id, mid, qty, date, dept: '品质部', oaRequestUnit: unit, requestSource: source,
      project: 'Jupiter', projectStage: 'MP', approvalStatus: W.APPROVAL_APPROVED,
      approvedAt: `${date} 09:00:00`, by: '申请人', approvedBy: '武欣雨'
    }, `OA仪表盘测试申领 ${id}`);
    purchase('p-oa-prev', 'm-oa-glove', 10, `${previous}-02`, 'QC', 'OA请购');
    purchase('p-oa-glove', 'm-oa-glove', 12, `${current}-03`, 'QC', 'OA请购');
    purchase('p-oa-ink', 'm-oa-ink', 4, `${current}-04`, 'OQC', 'OA请购');
    purchase('p-admin-only', 'm-admin-only', 99, `${current}-03`, 'QC', '行政请购');
    const arrival = (id, pid, mid, qty, date) => W.upsert('arrivals', { id, pid, mid, arrQty: qty, arrDate: date }, `OA仪表盘测试到货 ${id}`);
    arrival('a-oa-prev', 'p-oa-prev', 'm-oa-glove', 8, `${previous}-05`);
    arrival('a-oa-glove', 'p-oa-glove', 'm-oa-glove', 6, `${current}-05`);
    arrival('a-oa-ink', 'p-oa-ink', 'm-oa-ink', 4, `${current}-05`);
    arrival('a-admin-only', 'p-admin-only', 'm-admin-only', 99, `${current}-05`);
    const receipt = (id, aid, qty, date) => W.upsert('receipts', { id, aid, recvQty: qty, recvBy: '文员', recvAt: `${date} 10:00:00` }, `OA仪表盘测试签收 ${id}`);
    receipt('r-oa-prev', 'a-oa-prev', 8, `${previous}-05`);
    receipt('r-oa-glove', 'a-oa-glove', 6, `${current}-05`);
    receipt('r-oa-ink', 'a-oa-ink', 4, `${current}-05`);
    receipt('r-admin-only', 'a-admin-only', 99, `${current}-05`);
    const dispatch = (id, aid, mid, qty, date, region) => W.upsert('dispatches', {
      id, aid, mid, qty, at: `${date} 11:00:00`, parentDept: 'QC', region, byWho: '文员', claimantName: '张一'
    }, `OA仪表盘测试下发 ${id}`);
    dispatch('d-oa-prev', 'a-oa-prev', 'm-oa-glove', 4, `${previous}-10`, 'QC');
    dispatch('d-oa-glove', 'a-oa-glove', 'm-oa-glove', 5, `${current}-08`, 'QC');
    dispatch('d-admin-only', 'a-admin-only', 'm-admin-only', 50, `${current}-08`, 'QC');
    W.upsert('signoffs', { id: 's-oa-prev', did: 'd-oa-prev', signer: '张一', sigAt: `${previous}-11 12:00:00`, sigData: '' }, 'OA仪表盘测试签字');
    W.upsert('signoffs', { id: 's-admin-only', did: 'd-admin-only', signer: '张一', sigAt: `${current}-09 12:00:00`, sigData: '' }, 'OA仪表盘测试签字');
    W.renderAll();
    return { current, previous };
  });

  await page.locator('button[data-tab="oadashboard"]').click();
  await page.waitForSelector('#pane-oadashboard #oa-stage-month');
  assert.equal(await page.locator('#tabs button').count(), 10);
  assert.equal(await page.locator('#tabs button.act').getAttribute('data-tab'), 'oadashboard');
  assert.equal(await page.locator('#pane-oadashboard .mgmt-filter-head h3').textContent(), 'OA耗材仪表盘');
  assert.equal(await page.locator('#pane-oadashboard .sf-stage-card').count(), 3);
  assert.equal(await page.locator('#pane-oadashboard .sf-warning-section').count(), 1);
  const kpi = async key => Number((await page.locator(`#pane-oadashboard [data-sf-kpi="${key}"] .v`).textContent()).replace(/,/g, '').trim());
  assert.equal(await kpi('opening'), 4);
  assert.equal(await kpi('purchase'), 16);
  assert.equal(await kpi('consumption'), 5);
  assert.equal(await kpi('consumptionWarn'), 1);
  assert.equal(await kpi('backlogWarn'), 2);

  // 删除的上游记录不得进入看板：签收被删除后的孤立分发不计入消耗，被删除物料的全链路也不计数。
  const deletionCheck = await page.evaluate(({ current, previous }) => {
    const W = window.WZ;
    const upsertPurchase = (id, mid, qty, date, unit) => W.upsert('purchases', {
      id, mid, qty, date, dept: '品质部', oaRequestUnit: unit, requestSource: 'OA请购',
      project: 'Jupiter', projectStage: 'MP', approvalStatus: W.APPROVAL_APPROVED,
      approvedAt: `${date} 09:00:00`, by: '申请人', approvedBy: '武欣雨'
    }, `OA仪表盘删除链路测试 ${id}`);
    // 场景 A：历史上月签收被删除，但对应分发仍留在库中，不得让上月结余变负。
    W.upsert('materials', { id: 'm-oa-orphan', code: 'OA-ORPHAN', name: 'OA孤立分发物料', spec: '', unit: 'PCS', category: '耗材', safe: 0 }, 'OA仪表盘删除链路测试物料');
    upsertPurchase('p-oa-orphan', 'm-oa-orphan', 9, `${previous}-06`, 'QC');
    W.upsert('arrivals', { id: 'a-oa-orphan', pid: 'p-oa-orphan', mid: 'm-oa-orphan', arrQty: 9, arrDate: `${previous}-06` }, 'OA仪表盘删除链路测试到货');
    W.upsert('receipts', { id: 'r-oa-orphan', aid: 'a-oa-orphan', recvQty: 9, recvBy: '文员', recvAt: `${previous}-06 10:00:00` }, 'OA仪表盘删除链路测试签收');
    W.upsert('dispatches', { id: 'd-oa-orphan', aid: 'a-oa-orphan', mid: 'm-oa-orphan', qty: 9, at: `${previous}-07 11:00:00`, parentDept: 'QC', region: 'QC', byWho: '文员', claimantName: '张一' }, 'OA仪表盘删除链路测试下发');
    W.remove('receipts', 'r-oa-orphan');
    // 场景 B：整条链路仍在，但物料已被删除，本月请购与消耗都不得计数。
    W.upsert('materials', { id: 'm-oa-removed', code: 'OA-REMOVED', name: 'OA已删除物料', spec: '', unit: 'PCS', category: '耗材', safe: 0 }, 'OA仪表盘删除链路测试物料');
    upsertPurchase('p-oa-removed', 'm-oa-removed', 33, `${current}-06`, 'QC');
    W.upsert('arrivals', { id: 'a-oa-removed', pid: 'p-oa-removed', mid: 'm-oa-removed', arrQty: 33, arrDate: `${current}-06` }, 'OA仪表盘删除链路测试到货');
    W.upsert('receipts', { id: 'r-oa-removed', aid: 'a-oa-removed', recvQty: 33, recvBy: '文员', recvAt: `${current}-06 10:00:00` }, 'OA仪表盘删除链路测试签收');
    W.upsert('dispatches', { id: 'd-oa-removed', aid: 'a-oa-removed', mid: 'm-oa-removed', qty: 33, at: `${current}-07 11:00:00`, parentDept: 'QC', region: 'QC', byWho: '文员', claimantName: '张一' }, 'OA仪表盘删除链路测试下发');
    W.remove('materials', 'm-oa-removed');
    W.renderAll();
    return {
      orphanReceiptExists: Boolean(W.get('receipts', 'r-oa-orphan')),
      orphanDispatchExists: Boolean(W.get('dispatches', 'd-oa-orphan')),
      removedMaterialExists: Boolean(W.get('materials', 'm-oa-removed')),
      removedPurchaseExists: Boolean(W.get('purchases', 'p-oa-removed')),
    };
  }, months);
  assert.deepEqual(deletionCheck, {
    orphanReceiptExists: false,
    orphanDispatchExists: true,
    removedMaterialExists: false,
    removedPurchaseExists: true,
  });
  await page.waitForSelector('#pane-oadashboard #oa-stage-month');
  assert.equal(await kpi('opening'), 4);
  assert.equal(await kpi('purchase'), 16);
  assert.equal(await kpi('consumption'), 5);

  const oaDeptNames = await page.locator('#pane-oadashboard [data-sf-dept-click]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-sf-dept-click')));
  assert.deepEqual(oaDeptNames, ['QC']);
  assert.equal(Number(await page.locator('#pane-oadashboard [data-sf-dept-click="QC"]').getAttribute('data-sf-purchase')), 16);
  assert.equal(Number(await page.locator('#pane-oadashboard [data-sf-dept-click="QC"]').getAttribute('data-sf-consumption')), 5);
  const oaQcTip = await page.locator('#pane-oadashboard [data-sf-dept-click="QC"] .sf-stack-purchase').getAttribute('data-mgmt-tip');
  assert.match(oaQcTip, /二级部门：QC 请购12 \/ 消耗5；OQC 请购4 \/ 消耗0/);

  await page.locator('#pane-oadashboard [data-sf-dept-click="QC"] .sf-stack-purchase').click();
  await page.waitForSelector('#pane-oadashboard #oa-stage-material svg[data-sf-chart="material"]');
  const oaMaterials = await page.locator('#pane-oadashboard #oa-stage-material [data-sf-material-click]').evaluateAll(nodes => nodes.map(node => ({
    key: node.getAttribute('data-sf-material-click'),
    purchase: Number(node.getAttribute('data-sf-purchase')),
    consumption: Number(node.getAttribute('data-sf-consumption')),
  })));
  assert.deepEqual(oaMaterials, [
    { key: 'm-oa-glove::QC', purchase: 12, consumption: 5 },
    { key: 'm-oa-ink::QC', purchase: 4, consumption: 0 },
  ]);
  assert.ok(!oaMaterials.some(row => row.key.includes('m-admin-only')));

  // OA 筛选状态不应影响行政总仪表盘。
  await page.locator('button[data-tab="stockflow"]').click();
  await page.waitForSelector('#pane-stockflow #sf-stage-month');
  assert.equal(await page.locator('#pane-stockflow [data-sf-kpi="purchase"] .v').textContent(), '99');
  assert.equal(await page.locator('#pane-stockflow [data-sf-kpi="consumption"] .v').textContent(), '50');
  await page.locator('button[data-tab="oadashboard"]').click();
  await page.waitForSelector('#pane-oadashboard #oa-stage-month');
  assert.equal(await page.locator('#pane-oadashboard [data-sf-kpi="purchase"] .v').textContent(), '16');

  const exportPromise = page.waitForEvent('download');
  await page.locator('#oaExportAll').click();
  const download = await exportPromise;
  assert.match(download.suggestedFilename(), /OA耗材仪表盘_全部_/);
  const bytes = await readFile(await download.path());
  const exported = await page.evaluate(async base64 => {
    const binary = atob(base64); const buf = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) buf[index] = binary.charCodeAt(index);
    const sheets = await window.WZ.xlsxRead(buf);
    return { names: Object.keys(sheets), overview: sheets['概览'], depts: sheets['部门汇总'], materials: sheets['物料明细'] };
  }, bytes.toString('base64'));
  assert.ok(exported.names.includes('概览') && exported.names.includes('部门汇总') && exported.names.includes('物料明细'));
  assert.equal(exported.overview[0][0], 'OA耗材仪表盘');
  assert.deepEqual(exported.depts[0].slice(0, 3), ['期间', '一级部门', '二级部门构成']);
  assert.ok(exported.materials.some(row => row.includes('OA手套')));
  assert.ok(exported.materials.some(row => row.includes('OA墨盒')));
  assert.ok(!exported.materials.some(row => row.includes('行政专用物料')));

  assert.deepEqual(pageErrors, []);
  console.log('PASS OA耗材仪表盘：独立页签、OA数据隔离、删除链路不计数、层级归并、消耗降序、预警与导出正常');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
