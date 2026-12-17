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
    W.upsert('materials', { id: 'm-one', code: 'M-001', name: '二期内六角', spec: '1盒', unit: '盒' }, '看板测试物料一');
    W.upsert('materials', { id: 'm-two', code: 'M-002', name: '三期胶带', spec: '1卷', unit: '卷' }, '看板测试物料二');
    W.upsert('purchases', { id: 'p1', mid: 'm-one', qty: 100, date: `${current}-02`, dept: '品质部', location: '二期', project: 'AIM', projectStage: 'MP', oaRequestUnit: '品质一课', approvalStatus: W.APPROVAL_APPROVED, approvedAt: `${current}-03 09:00:00`, by: '申请人', approvedBy: '武欣雨' }, '看板测试申领一');
    W.upsert('purchases', { id: 'p2', mid: 'm-two', qty: 50, date: `${current}-03`, dept: '品质管理部', location: '三期', project: 'AIM', projectStage: 'MP', oaRequestUnit: '品质二课', approvalStatus: W.APPROVAL_APPROVED, approvedAt: `${current}-04 09:00:00`, by: '申请人', approvedBy: '武欣雨' }, '看板测试申领二');
    W.upsert('purchases', { id: 'p3', mid: 'm-one', qty: 20, date: `${previous}-05`, dept: '品质部', location: '二期', project: 'AIM', projectStage: 'MP', oaRequestUnit: '品质一课', approvalStatus: W.APPROVAL_APPROVED, approvedAt: `${previous}-06 09:00:00`, by: '申请人', approvedBy: '武欣雨' }, '看板测试上月申领');
    W.upsert('arrivals', { id: 'a1', pid: 'p1', mid: 'm-one', arrQty: 100, arrDate: `${current}-04` }, '看板测试到货一');
    W.upsert('arrivals', { id: 'a2', pid: 'p2', mid: 'm-two', arrQty: 50, arrDate: `${current}-05` }, '看板测试到货二');
    W.upsert('arrivals', { id: 'a3', pid: 'p3', mid: 'm-one', arrQty: 20, arrDate: `${previous}-07` }, '看板测试上月到货');
    W.upsert('receipts', { id: 'r1', aid: 'a1', recvQty: 100, recvBy: '文员', recvAt: `${current}-06 09:00:00` }, '看板测试签收一');
    W.upsert('receipts', { id: 'r2', aid: 'a2', recvQty: 50, recvBy: '文员', recvAt: `${current}-07 09:00:00` }, '看板测试签收二');
    W.upsert('receipts', { id: 'r3', aid: 'a3', recvQty: 20, recvBy: '文员', recvAt: `${previous}-08 09:00:00` }, '看板测试上月签收');
    W.upsert('dispatches', { id: 'd1', aid: 'a1', mid: 'm-one', region: 'IPQC2', dept: '品质部', qty: 5, at: `${current}-10 10:00:00`, byWho: '文员', claimantId: 'mem-1', claimantName: '张一', subordinateLeaderName: '李主管' }, '看板测试下发一');
    W.upsert('dispatches', { id: 'd2', aid: 'a1', mid: 'm-one', region: 'IPQC3', dept: '品质部', qty: 7, at: `${current}-11 10:00:00`, byWho: '文员', claimantId: 'mem-2', claimantName: '李二', subordinateLeaderName: '王主管' }, '看板测试下发二');
    W.upsert('dispatches', { id: 'd3', aid: 'a2', mid: 'm-two', region: '量测室三期', dept: '品质管理部', qty: 3, at: `${current}-12 10:00:00`, byWho: '文员', claimantId: 'mem-3', claimantName: '王三', subordinateLeaderName: '赵主管' }, '看板测试下发三');
    W.upsert('dispatches', { id: 'd4', aid: 'a3', mid: 'm-one', region: 'IPQC2', dept: '品质部', qty: 4, at: `${previous}-10 10:00:00`, byWho: '文员', claimantId: 'mem-1', claimantName: '张一' }, '看板测试上月下发');
    W.upsert('signoffs', { id: 's1', did: 'd1', signer: '张一', sigAt: `${current}-11 12:00:00`, sigData: '' }, '看板测试电子签字');
    W.renderAll();
    return { current, previous };
  });

  await page.waitForFunction(() => document.querySelector('.dash-overview-card[data-overview-metric="purchase"] .v'));
  const overviewValue = async metric => Number(await page.locator(`.dash-overview-card[data-overview-metric="${metric}"] .v`).textContent());
  assert.match(await page.locator('.dash-overview').textContent(), /本月请购总数/);
  assert.match(await page.locator('.dash-overview').textContent(), /本月消耗总数/);
  assert.equal(await overviewValue('purchase'), 150);
  assert.equal(await overviewValue('consumption'), 15);

  const twoPhase = page.locator('[data-dash-phase="二期"]');
  const threePhase = page.locator('[data-dash-phase="三期"]');
  assert.match((await twoPhase.textContent()).replace(/\s+/g, ' '), /品质部/);
  assert.match((await threePhase.textContent()).replace(/\s+/g, ' '), /品质管理部/);
  const twoMaterial = page.locator('.dash-material-row[data-dash-material-phase="二期"][data-dash-material-dept="品质部"]');
  assert.equal(await twoMaterial.count(), 1);
  assert.match(await twoMaterial.textContent(), /二期内六角/);
  const twoNumbers = (await twoMaterial.locator('td.num-cell').allTextContents()).map(value => Number(value.trim()));
  assert.deepEqual(twoNumbers, [2, 12]);
  const threeMaterial = page.locator('.dash-material-row[data-dash-material-phase="三期"][data-dash-material-dept="品质管理部"]');
  assert.equal(await threeMaterial.count(), 1);
  const threeNumbers = (await threeMaterial.locator('td.num-cell').allTextContents()).map(value => Number(value.trim()));
  assert.deepEqual(threeNumbers, [1, 3]);

  await twoMaterial.click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('二期内六角 下发明细'));
  const detailText = (await page.locator('#modalBox').textContent()).replace(/\s+/g, ' ');
  assert.match(detailText, /2 笔/);
  assert.match(detailText, /数量 12/);
  assert.match(detailText, /MP IPQC/);
  assert.match(detailText, /NPI IPQC/);
  assert.match(detailText, /已电子签字/);
  assert.match(detailText, /待领用确认/);
  const modalDownload = page.waitForEvent('download');
  await page.locator('#dashDetailExport').click();
  const modalDownloadFile = await modalDownload;
  assert.match(modalDownloadFile.suggestedFilename(), /二期内六角_下发明细\.xlsx$/);
  await page.getByRole('button', { name: '返回看板' }).click();

  await page.locator('#dashDepts').selectOption(['品质管理部']);
  await page.waitForFunction(() => document.querySelector('.dash-overview-card[data-overview-metric="purchase"] .v')?.textContent === '50');
  assert.equal(await overviewValue('purchase'), 50);
  assert.equal(await overviewValue('consumption'), 3);
  assert.equal(await page.locator('.dash-kpi[data-dash-metric="purchase"] .v').textContent(), '1');
  assert.equal(await page.locator('[data-dash-phase="二期"] .dash-material-row').count(), 0);
  assert.equal(await page.locator('[data-dash-phase="三期"] .dash-material-row').count(), 1);
  assert.equal(await page.locator('[data-trend-series="purchase"] .trend-point-hit').last().getAttribute('data-trend-value'), '1');
  assert.equal(await page.locator('[data-trend-series="dispatch"] .trend-point-hit').last().getAttribute('data-trend-value'), '1');

  await page.locator('#dashDepts').selectOption(['品质部', '品质管理部']);
  await page.waitForFunction(() => document.querySelector('.dash-overview-card[data-overview-metric="purchase"] .v')?.textContent === '150');
  assert.equal(await overviewValue('consumption'), 15);
  assert.equal(await page.locator('.dash-kpi[data-dash-metric="purchase"] .v').textContent(), '2');
  assert.equal(await page.locator('[data-trend-series="purchase"] .trend-point-hit').last().getAttribute('data-trend-value'), '2');

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#dashExport').click();
  const download = await downloadPromise;
  assert.match(download.suggestedFilename(), new RegExp(`申领消耗统计_${months.current}_${months.current}\\.xlsx$`));
  const bytes = await readFile(await download.path());
  const parsed = await page.evaluate(async base64 => {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    const sheets = await window.WZ.xlsxRead(bytes);
    return {
      sheetNames: Object.keys(sheets),
      dispatchRows: sheets['下发明细'],
      materialRows: sheets['物资下发汇总']
    };
  }, bytes.toString('base64'));
  for (const sheetName of ['统计汇总', '物资下发汇总', '下发明细', '单据明细']) assert.ok(parsed.sheetNames.includes(sheetName));
  assert.equal(parsed.dispatchRows.length, 4);
  assert.ok(parsed.dispatchRows.some(row => row.includes('二期内六角') && row.includes('品质部') && row.includes('5')));
  assert.ok(parsed.dispatchRows.some(row => row.includes('三期胶带') && row.includes('品质管理部') && row.includes('3')));
  assert.ok(!parsed.dispatchRows.some(row => row.includes('上月下发')));
  assert.equal(parsed.materialRows.length, 3);
  if (process.env.DASHBOARD_CONSUMPTION_SHOT_DIR) {
    await mkdir(process.env.DASHBOARD_CONSUMPTION_SHOT_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.DASHBOARD_CONSUMPTION_SHOT_DIR, 'dashboard-consumption.png'), fullPage: true });
  }

  assert.deepEqual(pageErrors, []);
  console.log('PASS 仪表盘大盘数量汇总、二期/三期分部门下发明细、联动筛选与 Excel 导出');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
