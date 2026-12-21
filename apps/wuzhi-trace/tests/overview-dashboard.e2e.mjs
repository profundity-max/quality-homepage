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
    W.upsert('materials', { id: 'm-oqc', code: 'OQC-MAT', name: 'OQC手套', spec: '1盒', unit: '盒' }, '总览看板物料一');
    W.upsert('materials', { id: 'm-aim', code: 'AIM-MAT', name: 'AIM清洁剂', spec: '1瓶', unit: '瓶' }, '总览看板物料二');
    W.upsert('materials', { id: 'm-lab', code: 'LAB-MAT', name: '实验室溶剂', spec: '1瓶', unit: '瓶' }, '总览看板物料三');
    const purchase = (id, mid, qty, date, dept, unit, location, source) => W.upsert('purchases', {
      id, mid, qty, date, dept, oaRequestUnit: unit, location, requestSource: source,
      project: 'AIM', projectStage: 'MP', approvalStatus: W.APPROVAL_APPROVED,
      approvedAt: `${date} 09:00:00`, by: '申请人', approvedBy: '核准人'
    }, `总览看板申领 ${id}`);
    purchase('p-admin-oqc', 'm-oqc', 100, `${current}-02`, '品质管理部', 'OQC', '二期', '行政请购');
    purchase('p-oa-aim', 'm-aim', 200, `${current}-03`, '品质部', 'AIM', '三期', 'OA请购');
    purchase('p-oa-lab', 'm-lab', 50, `${current}-04`, '品质部', '实验室', '二期', 'OA请购');
    purchase('p-prev-oqc', 'm-oqc', 30, `${previous}-05`, '品质部', 'OQC', '二期', 'OA请购');
    const arrival = (id, pid, mid, qty, date) => W.upsert('arrivals', { id, pid, mid, arrQty: qty, arrDate: date }, `总览看板到货 ${id}`);
    arrival('a1', 'p-admin-oqc', 'm-oqc', 100, `${current}-05`);
    arrival('a2', 'p-oa-aim', 'm-aim', 200, `${current}-06`);
    arrival('a3', 'p-oa-lab', 'm-lab', 50, `${current}-07`);
    arrival('a4', 'p-prev-oqc', 'm-oqc', 30, `${previous}-06`);
    W.upsert('dispatches', { id: 'd1', aid: 'a1', mid: 'm-oqc', region: 'OQC', dept: '品质管理部', qty: 80, at: `${current}-10 10:00:00`, byWho: '文员', claimantName: '张一' }, '总览看板下发一');
    W.upsert('dispatches', { id: 'd2', aid: 'a2', mid: 'm-aim', region: 'AIM', dept: '品质部', qty: 60, at: `${current}-11 10:00:00`, byWho: '文员', claimantName: '李二' }, '总览看板下发二');
    W.upsert('dispatches', { id: 'd3', aid: 'a2', mid: 'm-aim', region: 'AIM', dept: '品质部', qty: 40, at: `${current}-12 10:00:00`, byWho: '文员', claimantName: '王三' }, '总览看板下发三');
    W.upsert('dispatches', { id: 'd4', aid: 'a3', mid: 'm-lab', region: '实验室二期', dept: '品质部', qty: 50, at: `${current}-13 10:00:00`, byWho: '文员', claimantName: '赵四' }, '总览看板下发四');
    W.upsert('dispatches', { id: 'd5', aid: 'a4', mid: 'm-oqc', region: 'OQC', dept: '品质部', qty: 30, at: `${previous}-10 10:00:00`, byWho: '文员', claimantName: '张一' }, '总览看板上月下发');
    W.upsert('signoffs', { id: 's1', did: 'd1', signer: '张一', sigAt: `${current}-14 12:00:00`, sigData: '' }, '总览看板签字一');
    W.upsert('signoffs', { id: 's2', did: 'd2', signer: '李二', sigAt: `${current}-15 12:00:00`, sigData: '' }, '总览看板签字二');
    W.upsert('signoffs', { id: 's3', did: 'd5', signer: '张一', sigAt: `${current}-16 12:00:00`, sigData: '' }, '总览看板跨月签字');
    W.renderAll();
    return { current, previous, previous2 };
  });

  await page.waitForFunction(() => document.querySelector('.ov-category-grid'));
  assert.equal(await page.locator('#tabs button.act').getAttribute('data-tab'), 'overview');
  assert.equal(await page.locator('button[data-tab="management"], button[data-tab="dashboard"]').count(), 0);
  assert.equal(await page.locator('#pane-management, #pane-dashboard').count(), 0);
  assert.equal(await page.getByRole('button', { name: '管理看板', exact: true }).count(), 0);
  assert.equal(await page.getByRole('button', { name: '仪表盘', exact: true }).count(), 0);
  const categoryValue = async (type, metric) => Number((await page.locator(`[data-ov-category="${type}"] [data-ov-category-metric="${metric}"] .v`).textContent()).trim());
  const categoryText = async type => (await page.locator(`[data-ov-category="${type}"]`).textContent()).replace(/\s+/g, ' ');
  const waitCategory = (type, metric, value) => page.waitForFunction(({ type, metric, value }) => document.querySelector(`[data-ov-category="${type}"] [data-ov-category-metric="${metric}"] .v`)?.textContent?.trim() === String(value), { type, metric, value });
  assert.equal(await page.locator('.ov-kpi-grid').count(), 0);
  assert.equal(await page.locator('[data-ov-kpi]').count(), 0);
  assert.equal(await categoryValue('admin', 'purchase'), 100);
  assert.equal(await categoryValue('admin', 'dispatch'), 80);
  assert.equal(await categoryValue('oa', 'purchase'), 250);
  assert.equal(await categoryValue('oa', 'dispatch'), 150);
  assert.match(await categoryText('admin'), /行政用品.*当月请购总数量.*100.*当月下发消耗总数量.*80/);
  assert.match(await categoryText('oa'), /OA耗材.*当月请购总数量.*250.*当月下发消耗总数量.*150/);

  const chart = name => page.locator(`svg[data-ov-chart="${name}"]`);
  assert.equal(await chart('type').count(), 1);
  assert.equal(await chart('department').count(), 1);
  assert.equal(await chart('phase').count(), 1);
  assert.equal(await chart('trend').count(), 1);
  const typeBars = await chart('type').locator('rect[data-ov-click="type"]').evaluateAll(nodes => nodes.map(node => ({ type: node.dataset.ovType, metric: node.dataset.ovMetric, value: Number(node.dataset.ovValue) })));
  assert.ok(typeBars.some(bar => bar.type === 'admin' && bar.metric === 'purchaseQty' && bar.value === 100));
  assert.ok(typeBars.some(bar => bar.type === 'admin' && bar.metric === 'consumptionQty' && bar.value === 80));
  assert.ok(typeBars.some(bar => bar.type === 'oa' && bar.metric === 'purchaseQty' && bar.value === 250));
  assert.ok(typeBars.some(bar => bar.type === 'oa' && bar.metric === 'consumptionQty' && bar.value === 90));
  const deptBars = await chart('department').locator('rect[data-ov-click="dept"]').evaluateAll(nodes => nodes.map(node => ({ dept: node.dataset.ovDept, value: Number(node.dataset.ovValue) })));
  assert.ok(deptBars.some(bar => bar.dept === 'AIM' && bar.value === 100));
  assert.ok(deptBars.some(bar => bar.dept === 'OQC' && bar.value === 80));
  assert.ok(deptBars.some(bar => bar.dept === '实验室' && bar.value === 50));
  assert.ok(deptBars.length >= 3);
  assert.ok(deptBars.every(bar => bar.value > 0));
  const phaseSegments = await chart('phase').locator('rect[data-ov-click="dept"]').evaluateAll(nodes => nodes.map(node => ({ dept: node.dataset.ovDept, value: Number(node.dataset.ovValue) })));
  assert.equal(phaseSegments.filter(item => item.dept !== 'AIM' && item.dept !== 'OQC' && item.dept !== '实验室').length, 0);
  assert.ok(phaseSegments.some(item => item.dept === 'OQC' && item.value === 80));
  assert.ok(phaseSegments.some(item => item.dept === 'AIM' && item.value === 100));
  assert.ok(phaseSegments.some(item => item.dept === '实验室' && item.value === 50));

  await page.locator('svg[data-ov-chart="type"] rect[data-ov-type="admin"][data-ov-metric="purchaseQty"]').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('行政用品 · 部门明细'));
  assert.equal(await page.locator('#modalBox [data-ov-drill-dept="OQC"]').count(), 1);
  const typeDrillText = (await page.locator('#modalBox').textContent()).replace(/\s+/g, ' ');
  assert.match(typeDrillText, /请购量\s*100/);
  assert.match(typeDrillText, /下发量\s*80/);
  await page.locator('#modalBox [data-ov-drill-dept="OQC"]').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('OQC · 行政用品 · 二期/三期下发明细'));
  const deptDrillText = (await page.locator('#modalBox').textContent()).replace(/\s+/g, ' ');
  assert.match(deptDrillText, /二期下发量\s*80/);
  assert.match(deptDrillText, /OQC手套/);
  const drillDownloadPromise = page.waitForEvent('download');
  await page.locator('#ovDeptExport').click();
  const drillDownload = await drillDownloadPromise;
  assert.match(drillDownload.suggestedFilename(), /OQC_二期三期下发明细/);
  const drillBytes = await readFile(await drillDownload.path());
  const drillExport = await page.evaluate(async base64 => {
    const binary = atob(base64); const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    const sheets = await window.WZ.xlsxRead(bytes);
    return { sheetNames: Object.keys(sheets), materialRows: sheets['物资汇总'], dispatchRows: sheets['下发明细'] };
  }, drillBytes.toString('base64'));
  assert.ok(drillExport.sheetNames.includes('物资汇总'));
  assert.ok(drillExport.sheetNames.includes('下发明细'));
  assert.equal(drillExport.materialRows.length, 2);
  assert.equal(drillExport.dispatchRows.length, 2);
  await page.locator('#modalBox [data-ov-material-key="m-oqc"]').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('OQC手套 下发明细'));
  const detailText = (await page.locator('#modalBox').textContent()).replace(/\s+/g, ' ');
  assert.match(detailText, /OQC手套/);
  assert.match(detailText, /1 笔 · 数量 80/);
  assert.match(detailText, /OQC/);
  await page.getByRole('button', { name: '返回看板' }).click();

  await page.locator('svg[data-ov-chart="department"] rect[data-ov-dept="AIM"]').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('AIM · 全部用品分类 · 二期/三期下发明细'));
  assert.match((await page.locator('#modalBox').textContent()).replace(/\s+/g, ' '), /三期下发量\s*100/);
  await page.getByRole('button', { name: '返回看板' }).click();
  await page.waitForFunction(() => document.querySelector('.ov-category-grid'));
  assert.equal((await page.locator('#ovDeptSummary').textContent()).trim(), '全部部门');
  assert.equal(await categoryValue('admin', 'purchase'), 100);
  assert.equal(await categoryValue('admin', 'dispatch'), 80);
  assert.equal(await categoryValue('oa', 'purchase'), 250);
  assert.equal(await categoryValue('oa', 'dispatch'), 150);
  assert.equal(await chart('department').locator('rect[data-ov-click="dept"]').count(), 3);

  await page.locator('#ovDeptPicker summary').click();
  await page.locator('[data-ov-dept-option][value="AIM"]').check();
  await page.locator('[data-ov-dept-option][value="OQC"]').check();
  assert.equal((await page.locator('#ovDeptSummary').textContent()).trim(), 'AIM、OQC');
  await page.locator('#ovDeptApply').click();
  await waitCategory('oa', 'purchase', 200);
  assert.equal((await page.locator('#ovDeptSummary').textContent()).trim(), 'AIM、OQC');
  assert.equal(await categoryValue('admin', 'purchase'), 100);
  assert.equal(await categoryValue('admin', 'dispatch'), 80);
  assert.equal(await categoryValue('oa', 'purchase'), 200);
  assert.equal(await categoryValue('oa', 'dispatch'), 100);
  const selectedDeptBars = await chart('department').locator('rect[data-ov-click="dept"]').evaluateAll(nodes => nodes.map(node => node.dataset.ovDept).sort());
  assert.deepEqual(selectedDeptBars, ['AIM', 'OQC']);
  const selectedPhaseDepts = await chart('phase').locator('rect[data-ov-click="dept"]').evaluateAll(nodes => [...new Set(nodes.map(node => node.dataset.ovDept))].sort());
  assert.deepEqual(selectedPhaseDepts, ['AIM', 'OQC']);
  assert.match(await page.locator('.ov-phase-card').textContent(), /2 个部门：二期 \/ 三期下发构成/);

  await page.locator('#ovType').selectOption('admin');
  await waitCategory('admin', 'purchase', 100);
  assert.equal(await categoryValue('oa', 'purchase'), 0);
  assert.deepEqual((await chart('department').locator('rect[data-ov-click="dept"]').evaluateAll(nodes => nodes.map(node => ({ dept: node.dataset.ovDept, value: Number(node.dataset.ovValue) })))).filter(item => item.value > 0), [{ dept: 'OQC', value: 80 }]);

  await page.locator('#ovType').selectOption('');
  await waitCategory('oa', 'purchase', 200);
  await page.locator('#ovDeptPicker summary').click();
  await page.locator('#ovDeptClear').click();
  await page.locator('#ovDeptApply').click();
  await waitCategory('oa', 'purchase', 250);
  assert.equal((await page.locator('#ovDeptSummary').textContent()).trim(), '全部部门');
  await page.locator('#ovType').selectOption('admin');
  await waitCategory('admin', 'purchase', 100);
  assert.equal(await categoryValue('admin', 'purchase'), 100);
  assert.equal(await categoryValue('admin', 'dispatch'), 80);
  assert.equal(await categoryValue('oa', 'purchase'), 0);
  assert.equal(await categoryValue('oa', 'dispatch'), 0);
  assert.equal(await chart('type').locator('rect[data-ov-type="oa"]').count(), 0);
  const adminDeptBars = await chart('department').locator('rect[data-ov-click="dept"]').evaluateAll(nodes => nodes.map(node => ({ dept: node.dataset.ovDept, value: Number(node.dataset.ovValue) })).filter(item => item.value > 0));
  assert.deepEqual(adminDeptBars, [{ dept: 'OQC', value: 80 }]);
  await page.locator('#ovType').selectOption('');
  await waitCategory('oa', 'purchase', 250);

  await page.locator('[data-ov-range="3"]').click();
  await page.waitForFunction(({ start, end }) => document.querySelector('#ovStart')?.value === start && document.querySelector('#ovEnd')?.value === end, { start: months.previous2, end: months.current });
  assert.equal(await categoryValue('oa', 'purchase'), 280);
  assert.equal(await chart('trend').locator('.mgmt-trend-point').count(), 3);
  await page.locator('#ovStart').fill(months.previous);
  await page.locator('#ovEnd').fill(months.previous);
  await page.locator('#ovEnd').dispatchEvent('change');
  await waitCategory('oa', 'purchase', 30);
  assert.equal(await categoryValue('admin', 'purchase'), 0);
  assert.equal(await categoryValue('oa', 'purchase'), 30);
  assert.equal(await categoryValue('oa', 'dispatch'), 30);
  await page.locator('[data-ov-range="month"]').click();
  await waitCategory('oa', 'purchase', 250);
  assert.equal(await categoryValue('admin', 'purchase'), 100);
  assert.equal(await categoryValue('admin', 'dispatch'), 80);
  assert.equal(await categoryValue('oa', 'purchase'), 250);
  assert.equal(await categoryValue('oa', 'dispatch'), 150);

  await page.locator('[data-ov-category="admin"] [data-ov-category-drill]').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('行政用品 · 部门明细'));
  await page.getByRole('button', { name: '返回看板' }).click();
  await page.waitForFunction(() => document.querySelector('.ov-category-grid'));

  const overviewDownloadPromise = page.waitForEvent('download');
  await page.locator('#ovExport').click();
  const overviewDownload = await overviewDownloadPromise;
  assert.match(overviewDownload.suggestedFilename(), /总览仪表盘_/);
  const overviewBytes = await readFile(await overviewDownload.path());
  const overviewExport = await page.evaluate(async base64 => {
    const binary = atob(base64); const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    const sheets = await window.WZ.xlsxRead(bytes);
    return { sheetNames: Object.keys(sheets), summaryRows: sheets['总览汇总'], dispatchRows: sheets['下发明细'], departmentRows: sheets['部门汇总'] };
  }, overviewBytes.toString('base64'));
  for (const name of ['总览汇总', '部门汇总', '下发明细']) assert.ok(overviewExport.sheetNames.includes(name));
  assert.ok(overviewExport.summaryRows.some(row => row.includes('行政用品') && row.includes('OA耗材')));
  assert.ok(overviewExport.dispatchRows.some(row => row.includes('行政用品')));
  assert.equal(overviewExport.dispatchRows.length, 5);
  assert.ok(overviewExport.dispatchRows.some(row => row.includes('OQC手套')));
  assert.ok(overviewExport.departmentRows.length >= 12);

  if (process.env.OVERVIEW_SHOT_DIR) {
    await mkdir(process.env.OVERVIEW_SHOT_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.OVERVIEW_SHOT_DIR, 'overview-dashboard.png'), fullPage: true });
    await page.locator('#ovDeptPicker summary').click();
    await page.screenshot({ path: join(process.env.OVERVIEW_SHOT_DIR, 'overview-department-multiselect.png'), fullPage: true });
    await page.locator('#ovDeptPicker summary').click();
  }
  for (const legacy of ['management', 'dashboard']) {
    await page.goto(`${origin}/index.html?legacy=${legacy}#tab=${legacy}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.querySelector('#pane-overview.act .ov-category-grid'));
    assert.equal(new URL(page.url()).hash, '#tab=overview');
    assert.equal(await page.locator('button[data-tab="management"], button[data-tab="dashboard"]').count(), 0);
    assert.equal(await page.locator('#pane-management, #pane-dashboard').count(), 0);
  }
  assert.deepEqual(pageErrors, []);
  console.log('PASS 总览仪表盘：部门多选联动正常，旧管理看板/仪表盘页签已移除且旧地址回退到总览仪表盘');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
