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
  await page.setViewportSize({ width: 1600, height: 1000 });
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
    const previous2 = shift(current, -2);
    const addPurchase = (id, name, unit, month, status, project = 'AIM', stage = '量产') => {
      W.upsert('materials', { id: `m-${id}`, code: id.toUpperCase(), name, spec: '1箱', unit: '箱' }, name);
      W.upsert('purchases', {
        id, mid: `m-${id}`, qty: 10, date: `${month}-05`, approvedAt: `${month}-06 09:00:00`,
        dept: '品质部', by: '申请人', approvedBy: '核准人', approvalStatus: status,
        approvalMode: W.APPROVAL_MODE_TWO_STEP, oaRequestUnit: unit, project, projectStage: stage,
        areaStation: 'Rel Lab', location: '二期', detailedLocation: '2F'
      }, `看板测试申领 ${name}`);
    };
    addPurchase('p-dec-pending-receipt', '十二月待签收物料', '品质一课', current, W.APPROVAL_APPROVED);
    addPurchase('p-nov-full', '十一月全流程物料', '品质二课', previous, W.APPROVAL_APPROVED);
    addPurchase('p-dec-pending-arrival', '十二月待到货物料', '品质一课', current, W.APPROVAL_APPROVED);
    addPurchase('p-oct-pending-dispatch', '十月待下发货物料', 'QPM', previous2, W.APPROVAL_APPROVED, 'Everest', 'P2');
    W.upsert('arrivals', { id: 'a-dec-pending-receipt', pid: 'p-dec-pending-receipt', mid: 'm-p-dec-pending-receipt', arrQty: 10, arrDate: `${current}-08` }, '待签收到货');
    W.upsert('arrivals', { id: 'a-nov-full', pid: 'p-nov-full', mid: 'm-p-nov-full', arrQty: 10, arrDate: `${previous}-08` }, '全流程到货');
    W.upsert('receipts', { id: 'r-nov-full', aid: 'a-nov-full', recvQty: 10, recvBy: '文员', recvAt: `${previous}-09 10:00:00` }, '全流程签收');
    W.upsert('dispatches', { id: 'd-nov-full', aid: 'a-nov-full', mid: 'm-p-nov-full', region: 'IPQC2', dept: '品质部', qty: 10, at: `${previous}-10 11:00:00`, byWho: '分发员', claimantId: 'claimant', claimantName: '领用人' }, '全流程下发');
    W.upsert('signoffs', { id: 's-nov-full', did: 'd-nov-full', signer: '领用人', sigAt: `${previous}-11 12:00:00`, sigData: '' }, '全流程领用确认');
    W.upsert('arrivals', { id: 'a-oct-pending-dispatch', pid: 'p-oct-pending-dispatch', mid: 'm-p-oct-pending-dispatch', arrQty: 10, arrDate: `${previous2}-08` }, '待下发货到货');
    W.upsert('receipts', { id: 'r-oct-pending-dispatch', aid: 'a-oct-pending-dispatch', recvQty: 10, recvBy: '文员', recvAt: `${previous2}-09 10:00:00` }, '待下发货签收');
    W.renderAll();
    const last3 = [previous2, previous, current];
    const last6 = Array.from({ length: 6 }, (_, index) => shift(current, index - 5));
    return { current, previous, previous2, last3, last6 };
  });

  await page.waitForFunction(() => document.querySelector('.dash-kpi[data-dash-metric="purchase"]'));
  const cardValue = async metric => Number(await page.locator(`.dash-kpi[data-dash-metric="${metric}"] .v`).textContent());
  assert.equal(await cardValue('purchase'), 2);
  assert.equal(await cardValue('receipt'), 0);
  assert.equal(await cardValue('signoff'), 0);
  assert.equal(await cardValue('dispatch'), 0);
  assert.equal(await cardValue('pendingArrival'), 1);
  assert.equal(await cardValue('pendingReceipt'), 1);
  assert.equal(await cardValue('pendingDispatch'), 0);

  await page.locator('[data-dash-metric="pendingReceipt"][data-dash-dimension="品质一课"]').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('待签收'));
  const drillText = (await page.locator('#modalBox').textContent()).replace(/\s+/g, ' ');
  assert.match(drillText, /十二月待签收物料/);
  assert.match(drillText, /1 笔/);
  await page.getByRole('button', { name: '返回看板' }).click();

  await page.locator('.dash-region-row[data-dash-row="品质一课"]').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('全部环节'));
  const rowDrillText = (await page.locator('#modalBox').textContent()).replace(/\s+/g, ' ');
  assert.match(rowDrillText, /申领/);
  assert.match(rowDrillText, /待签收/);
  assert.match(rowDrillText, /待到货/);
  await page.getByRole('button', { name: '返回看板' }).click();

  await page.locator('#dashStart').fill(months.previous2);
  await page.locator('#dashEnd').fill(months.current);
  await page.locator('#dashApply').click();
  await page.waitForFunction(() => document.querySelector('.dash-kpi[data-dash-metric="purchase"] .v')?.textContent === '4');
  assert.equal(await cardValue('purchase'), 4);
  assert.equal(await cardValue('receipt'), 2);
  assert.equal(await cardValue('signoff'), 1);
  assert.equal(await cardValue('dispatch'), 1);
  assert.equal(await cardValue('pendingArrival'), 1);
  assert.equal(await cardValue('pendingReceipt'), 1);
  assert.equal(await cardValue('pendingDispatch'), 1);

  const trend = await page.evaluate(({ start, end }) => {
    const W = window.WZ;
    const records = W.testHooks.dashboardRecords();
    return W.testHooks.dashboardTrend(records, { dimensions: [], project: '', stage: '' }, start, end);
  }, { start: months.previous2, end: months.current });
  assert.equal(trend.length, 3);
  assert.equal(trend.reduce((sum, point) => sum + point.purchase, 0), 4);
  assert.equal(trend.reduce((sum, point) => sum + point.receipt, 0), 2);
  assert.equal(trend.reduce((sum, point) => sum + point.signoff, 0), 1);
  assert.equal(trend.reduce((sum, point) => sum + point.dispatch, 0), 1);
  assert.equal(trend.at(-1).backlog, 2);

  await page.locator('#trendStart').fill(months.previous2);
  await page.locator('#trendEnd').fill(months.previous);
  await page.locator('#trendApply').click();
  await page.waitForFunction(({ start, end }) => document.querySelector('#trendStart')?.value === start && document.querySelector('#trendEnd')?.value === end, { start: months.previous2, end: months.previous });
  assert.equal(await page.locator('[data-trend-series="purchase"] .trend-point-hit').count(), 2);
  await page.locator('[data-trend-quick="3"]').click();
  await page.waitForFunction(({ start, end }) => document.querySelector('#trendStart')?.value === start && document.querySelector('#trendEnd')?.value === end, { start: months.last3[0], end: months.current });
  assert.equal(await page.locator('[data-trend-quick="3"]').evaluate(element => element.classList.contains('active')), true);
  await page.locator('[data-trend-quick="6"]').click();
  await page.waitForFunction(({ start, end }) => document.querySelector('#trendStart')?.value === start && document.querySelector('#trendEnd')?.value === end, { start: months.last6[0], end: months.current });
  assert.equal(await page.locator('[data-trend-quick="6"]').evaluate(element => element.classList.contains('active')), true);

  const purchaseLegend = page.locator('[data-trend-toggle="purchase"]');
  await purchaseLegend.click();
  assert.equal(await purchaseLegend.evaluate(element => element.classList.contains('inactive')), true);
  assert.equal(await page.locator('[data-trend-series="purchase"]').evaluate(element => element.classList.contains('trend-series-hidden')), true);
  await purchaseLegend.click();
  assert.equal(await page.locator('[data-trend-series="purchase"]').evaluate(element => element.classList.contains('trend-series-hidden')), false);
  await page.locator('[data-trend-toggle="receipt"]').click();
  await page.locator('[data-trend-toggle="signoff"]').click();
  assert.equal(await page.locator('[data-trend-series="receipt"]').evaluate(element => element.classList.contains('trend-series-hidden')), true);
  assert.equal(await page.locator('[data-trend-series="signoff"]').evaluate(element => element.classList.contains('trend-series-hidden')), true);
  await page.locator('[data-trend-toggle="receipt"]').click();
  await page.locator('[data-trend-toggle="signoff"]').click();

  const chartWidth = await page.locator('.trend-svg').evaluate(element => element.getBoundingClientRect().width);
  assert.ok(chartWidth > 1200);
  await page.locator('[data-trend-toggle="backlog"]').click();
  const hoverPoint = page.locator('[data-trend-series="purchase"] .trend-point-hit').last();
  await hoverPoint.hover();
  await page.waitForFunction(() => document.querySelector('#trendTooltip')?.classList.contains('show'));
  assert.match(await page.locator('#trendTooltip').textContent(), /申领：\d+ 笔/);
  await page.locator('[data-trend-toggle="backlog"]').click();

  await page.locator('#dashDims').selectOption('MP IPQC');
  await page.locator('#dashApply').click();
  await page.waitForFunction(() => document.querySelector('.dash-kpi[data-dash-metric="signoff"] .v')?.textContent === '1');
  assert.equal(await cardValue('purchase'), 0);
  assert.equal(await cardValue('receipt'), 0);
  assert.equal(await cardValue('signoff'), 1);
  assert.equal(await cardValue('dispatch'), 1);

  await page.locator('#dashAllDims').click();
  await page.locator('#dashProject').selectOption('AIM');
  await page.locator('#dashStage').selectOption('量产');
  await page.locator('#dashApply').click();
  await page.waitForFunction(() => document.querySelector('.dash-kpi[data-dash-metric="purchase"] .v')?.textContent === '3');
  assert.equal(await cardValue('purchase'), 3);
  assert.equal(await cardValue('receipt'), 1);
  assert.equal(await cardValue('signoff'), 1);
  assert.equal(await cardValue('dispatch'), 1);
  assert.equal(await cardValue('pendingDispatch'), 0);
  const purchasePointValues = await page.locator('[data-trend-series="purchase"] .trend-point-hit').evaluateAll(points => points.map(point => Number(point.dataset.trendValue)));
  assert.deepEqual(purchasePointValues, [0, 0, 0, 0, 1, 2]);
  if (process.env.DASHBOARD_SHOT_DIR) {
    await mkdir(process.env.DASHBOARD_SHOT_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.DASHBOARD_SHOT_DIR, 'dashboard.png'), fullPage: true });
  }
  assert.deepEqual(pageErrors, []);
  console.log('PASS 工作台区域月度统计、积压、分列签收、下钻与趋势');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
