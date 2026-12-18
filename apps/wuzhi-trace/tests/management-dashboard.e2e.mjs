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
    W.upsert('materials', { id: 'm-one', code: 'M-001', name: '二期内六角', spec: '1盒', unit: '盒' }, '管理看板测试物料一');
    W.upsert('materials', { id: 'm-two', code: 'M-002', name: '三期胶带', spec: '1卷', unit: '卷' }, '管理看板测试物料二');
    W.upsert('purchases', { id: 'p1', mid: 'm-one', qty: 100, date: `${current}-02`, dept: '品质部', location: '二期', project: 'AIM', projectStage: 'MP', oaRequestUnit: '量测室', approvalStatus: W.APPROVAL_APPROVED, approvedAt: `${current}-03 09:00:00`, by: '申请人', approvedBy: '武欣雨' }, '管理看板测试申领一');
    W.upsert('purchases', { id: 'p2', mid: 'm-two', qty: 50, date: `${current}-03`, dept: '品质管理部', location: '三期', project: 'AIM', projectStage: 'MP', oaRequestUnit: 'AIM', approvalStatus: W.APPROVAL_APPROVED, approvedAt: `${current}-04 09:00:00`, by: '申请人', approvedBy: '武欣雨' }, '管理看板测试申领二');
    W.upsert('purchases', { id: 'p3', mid: 'm-one', qty: 20, date: `${previous}-05`, dept: '品质部', location: '二期', project: 'AIM', projectStage: 'MP', oaRequestUnit: '量测室', approvalStatus: W.APPROVAL_APPROVED, approvedAt: `${previous}-06 09:00:00`, by: '申请人', approvedBy: '武欣雨' }, '管理看板测试上月申领');
    W.upsert('arrivals', { id: 'a1', pid: 'p1', mid: 'm-one', arrQty: 100, arrDate: `${current}-04` }, '管理看板测试到货一');
    W.upsert('arrivals', { id: 'a2', pid: 'p2', mid: 'm-two', arrQty: 50, arrDate: `${current}-05` }, '管理看板测试到货二');
    W.upsert('arrivals', { id: 'a3', pid: 'p3', mid: 'm-one', arrQty: 20, arrDate: `${previous}-07` }, '管理看板测试上月到货');
    W.upsert('receipts', { id: 'r1', aid: 'a1', recvQty: 100, recvBy: '文员', recvAt: `${current}-06 09:00:00` }, '管理看板测试签收一');
    W.upsert('receipts', { id: 'r2', aid: 'a2', recvQty: 50, recvBy: '文员', recvAt: `${current}-07 09:00:00` }, '管理看板测试签收二');
    W.upsert('receipts', { id: 'r3', aid: 'a3', recvQty: 20, recvBy: '文员', recvAt: `${previous}-08 09:00:00` }, '管理看板测试上月签收');
    W.upsert('dispatches', { id: 'd1', aid: 'a1', mid: 'm-one', region: '量测室二期', dept: '品质部', qty: 5, at: `${current}-10 10:00:00`, byWho: '文员', claimantId: 'mem-1', claimantName: '张一', subordinateLeaderName: '李主管' }, '管理看板测试下发一');
    W.upsert('dispatches', { id: 'd2', aid: 'a1', mid: 'm-one', region: '量测室三期', dept: '品质部', qty: 7, at: `${current}-11 10:00:00`, byWho: '文员', claimantId: 'mem-2', claimantName: '李二', subordinateLeaderName: '王主管' }, '管理看板测试下发二');
    W.upsert('dispatches', { id: 'd3', aid: 'a2', mid: 'm-two', region: 'AIM', dept: '品质管理部', qty: 3, at: `${current}-12 10:00:00`, byWho: '文员', claimantId: 'mem-3', claimantName: '王三', subordinateLeaderName: '赵主管' }, '管理看板测试下发三');
    W.upsert('dispatches', { id: 'd4', aid: 'a3', mid: 'm-one', region: '量测室二期', dept: '品质部', qty: 4, at: `${previous}-10 10:00:00`, byWho: '文员', claimantId: 'mem-1', claimantName: '张一' }, '管理看板测试上月下发');
    W.upsert('signoffs', { id: 's1', did: 'd1', signer: '张一', sigAt: `${current}-11 12:00:00`, sigData: '' }, '管理看板测试电子签字');
    W.renderAll();
    return { current, previous };
  });

  await page.locator('button[data-tab="management"]').click();
  await page.waitForFunction(() => document.querySelector('.mgmt-kpi-grid'));
  const kpi = async key => Number(await page.locator(`[data-mgmt-kpi="${key}"] .v`).textContent());
  assert.equal(await kpi('purchase'), 150);
  assert.equal(await kpi('consumption'), 15);
  assert.equal(await kpi('phase2'), 12);
  assert.equal(await kpi('phase3'), 3);
  assert.match(await page.locator('[data-mgmt-kpi="purchase"]').textContent(), /本月请购数量/);
  assert.match(await page.locator('[data-mgmt-kpi="consumption"]').textContent(), /本月消耗总数/);
  assert.match(await page.locator('[data-mgmt-kpi="phase2"]').textContent(), /二期下发总量/);
  assert.match(await page.locator('[data-mgmt-kpi="phase3"]').textContent(), /三期下发总数/);

  const departmentChart = page.locator('svg[data-mgmt-chart="department"]');
  const stackChart = page.locator('svg[data-mgmt-chart="phase-stack"]');
  const trendChart = page.locator('svg[data-mgmt-chart="trend"]');
  assert.equal(await departmentChart.count(), 1);
  assert.equal(await stackChart.count(), 1);
  assert.equal(await trendChart.count(), 1);
  const seriesValues = async (locator, series) => (await locator.locator(`[data-mgmt-series="${series}"]`).evaluateAll(nodes => nodes.map(node => Number(node.dataset.mgmtValue))));
  assert.deepEqual((await seriesValues(departmentChart, 'purchaseQty')).sort((a, b) => a - b), [50, 100]);
  assert.deepEqual((await seriesValues(departmentChart, 'consumptionQty')).sort((a, b) => a - b), [3, 12]);
  assert.deepEqual((await seriesValues(stackChart, 'phase2Qty')).sort((a, b) => a - b), [12]);
  assert.deepEqual((await seriesValues(stackChart, 'phase3Qty')).sort((a, b) => a - b), [3]);

  const materialRows = page.locator('[data-mgmt-material-row]');
  assert.equal(await materialRows.count(), 2);
  assert.match(await page.locator('[data-mgmt-material-row="m-one"]').textContent(), /二期内六角/);
  assert.match(await page.locator('[data-mgmt-material-row="m-one"]').textContent(), /12/);
  assert.match(await page.locator('[data-mgmt-material-row="m-two"]').textContent(), /三期胶带/);

  await page.locator('[data-mgmt-detail="phase2"]').click();
  await page.waitForFunction(() => document.querySelectorAll('[data-mgmt-dispatch-row]').length === 2);
  const phase2Text = (await page.locator('.mgmt-detail-body').textContent()).replace(/\s+/g, ' ');
  assert.match(phase2Text, /张一/);
  assert.match(phase2Text, /李二/);
  assert.match(phase2Text, /二期量测室/);
  assert.match(phase2Text, /三期量测室/);
  assert.match(phase2Text, /量测室/);

  await page.locator('[data-mgmt-detail="phase3"]').click();
  await page.waitForFunction(() => document.querySelectorAll('[data-mgmt-dispatch-row]').length === 1);
  const phase3Text = (await page.locator('.mgmt-detail-body').textContent()).replace(/\s+/g, ' ');
  assert.match(phase3Text, /王三/);
  assert.match(phase3Text, /三期胶带/);
  await page.locator('[data-mgmt-detail="material"]').click();
  await page.waitForFunction(() => document.querySelectorAll('[data-mgmt-material-row]').length === 2);

  await page.locator('#mgmtStart').fill(months.previous);
  await page.locator('#mgmtEnd').fill(months.current);
  await page.locator('#mgmtEnd').dispatchEvent('change');
  await page.waitForFunction(() => document.querySelector('[data-mgmt-kpi="purchase"] .v')?.textContent === '170');
  assert.equal(await kpi('consumption'), 19);
  assert.equal(await kpi('phase2'), 16);
  assert.equal(await kpi('phase3'), 3);
  assert.equal(await page.locator('svg[data-mgmt-chart="trend"] [data-mgmt-series="purchaseQty"] .mgmt-trend-point').count(), 2);
  assert.match(await page.locator('[data-mgmt-material-row="m-one"]').textContent(), /16/);

  const topDeptChips = page.locator('.mgmt-dept-chip[data-mgmt-dept^="dept:"]');
  const topDeptText = (await topDeptChips.allTextContents()).join('、');
  for (const parent of ['QC', 'Rel Lab', 'Metrology Lab', 'QPM', 'AIM', 'SQE', 'PQE', 'IQC', '品质办公室']) assert.match(topDeptText, new RegExp(parent));
  const subDeptChips = page.locator('.mgmt-dept-chip[data-mgmt-dept^="sub:"]');
  assert.ok(await subDeptChips.count() >= 11);
  assert.match((await subDeptChips.allTextContents()).join('、'), /量测室/);
  assert.match((await subDeptChips.allTextContents()).join('、'), /AIM/);

  await page.locator('.mgmt-dept-chip[data-mgmt-dept="sub:AIM"]').click();
  await page.waitForFunction(() => document.querySelector('[data-mgmt-kpi="purchase"] .v')?.textContent === '50');
  assert.equal(await kpi('consumption'), 3);
  assert.equal(await kpi('phase2'), 0);
  assert.equal(await kpi('phase3'), 3);
  assert.equal(await page.locator('[data-mgmt-material-row]').count(), 1);
  assert.match(await page.locator('.mgmt-chart-grid').textContent(), /按下级部门：请购量与消耗量对比/);
  assert.deepEqual(await seriesValues(page.locator('svg[data-mgmt-chart="department"]'), 'purchaseQty'), [50]);
  assert.deepEqual(await page.locator('svg[data-mgmt-chart="department"] rect[data-mgmt-series="purchaseQty"]').evaluateAll(nodes => nodes.map(node => node.dataset.mgmtChartDept)), ['AIM']);

  await page.locator('.mgmt-dept-chip[data-mgmt-dept="sub:量测室"]').click();
  await page.waitForFunction(() => document.querySelector('[data-mgmt-kpi="purchase"] .v')?.textContent === '170');
  assert.equal(await kpi('consumption'), 19);
  assert.equal(await kpi('phase2'), 16);
  assert.equal(await kpi('phase3'), 3);
  assert.deepEqual((await seriesValues(page.locator('svg[data-mgmt-chart="department"]'), 'purchaseQty')).sort((a, b) => a - b), [50, 120]);
  assert.deepEqual((await seriesValues(page.locator('svg[data-mgmt-chart="department"]'), 'consumptionQty')).sort((a, b) => a - b), [3, 16]);
  assert.deepEqual(new Set(await page.locator('svg[data-mgmt-chart="department"] rect[data-mgmt-series="purchaseQty"]').evaluateAll(nodes => nodes.map(node => node.dataset.mgmtChartDept))), new Set(['AIM', '量测室']));
  if (process.env.MGMT_SHOT_DIR) {
    await mkdir(process.env.MGMT_SHOT_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.MGMT_SHOT_DIR, 'management-dashboard-subdept.png'), fullPage: true });
  }

  await page.locator('.mgmt-dept-chip[data-mgmt-dept=""]').click();
  await page.waitForFunction(() => document.querySelector('[data-mgmt-kpi="purchase"] .v')?.textContent === '170');
  await page.locator('.mgmt-dept-chip[data-mgmt-dept="dept:AIM"]').click();
  await page.waitForFunction(() => document.querySelector('[data-mgmt-kpi="purchase"] .v')?.textContent === '50');
  assert.equal(await kpi('consumption'), 3);
  assert.equal(await kpi('phase2'), 0);
  assert.equal(await kpi('phase3'), 3);
  assert.match(await page.locator('.mgmt-chart-grid').textContent(), /按部门：请购量与消耗量对比/);
  assert.deepEqual(await page.locator('svg[data-mgmt-chart="department"] rect[data-mgmt-series="purchaseQty"]').evaluateAll(nodes => nodes.map(node => node.dataset.mgmtChartDept)), ['AIM']);

  await page.locator('.mgmt-dept-chip[data-mgmt-dept=""]').click();
  await page.waitForFunction(() => document.querySelector('[data-mgmt-kpi="purchase"] .v')?.textContent === '170');

  await page.locator('button[data-tab="dashboard"]').click();
  await page.waitForFunction(() => document.querySelector('.dash-overview-card[data-overview-metric="purchase"] .v'));
  assert.equal(await page.locator('.dash-overview-card[data-overview-metric="purchase"] .v').textContent(), '150');
  assert.equal(await page.locator('.dash-overview-card[data-overview-metric="consumption"] .v').textContent(), '15');

  if (process.env.MGMT_SHOT_DIR) {
    await page.locator('button[data-tab="management"]').click();
    await page.waitForFunction(() => document.querySelector('.mgmt-kpi-grid'));
    await mkdir(process.env.MGMT_SHOT_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.MGMT_SHOT_DIR, 'management-dashboard.png'), fullPage: true });
  }
  assert.deepEqual(pageErrors, []);
  console.log('PASS 管理看板四张大盘卡、部门对比图、二期三期堆叠图、月度趋势、明细切换与时间部门联动');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
