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
  const today = await page.evaluate(() => {
    const W = window.WZ;
    W.setMe('武欣雨', '审核员');
    W.SYNC.admin = true;
    W.SYNC.systemAdmin = true;
    const date = W.today();
    const material = (id, code, name, unit) => W.upsert('materials', { id, code, name, spec: '1盒', unit, category: '耗材', safe: 2 }, `库存看板物料 ${name}`);
    material('m-a', 'INV-A', '手套', '盒');
    material('m-b', 'INV-B', '口罩', '盒');
    material('m-c', 'INV-C', '清洁剂', '瓶');
    material('m-d', 'INV-D', '胶带', '卷');
    const purchase = (id, mid, qty, unit, location) => W.upsert('purchases', {
      id, mid, qty, date, dept: '品质部', oaRequestUnit: unit, location,
      project: 'AIM', projectStage: 'MP', approvalStatus: W.APPROVAL_APPROVED,
      approvedAt: `${date} 09:00:00`, by: '申请人', approvedBy: '武欣雨'
    }, `库存看板申领 ${id}`);
    purchase('p-a', 'm-a', 10, 'MP IPQC', '二期');
    purchase('p-b', 'm-b', 8, 'OQC', '三期');
    purchase('p-c', 'm-c', 5, '量测室', '二期');
    purchase('p-d', 'm-d', 12, '实验室', '三期');
    const arrival = (id, pid, mid, qty) => W.upsert('arrivals', { id, pid, mid, arrQty: qty, arrDate: date }, `库存看板到货 ${id}`);
    arrival('a-a', 'p-a', 'm-a', 10);
    arrival('a-b', 'p-b', 'm-b', 8);
    arrival('a-c', 'p-c', 'm-c', 5);
    arrival('a-d', 'p-d', 'm-d', 12);
    const receipt = (id, aid, qty) => W.upsert('receipts', { id, aid, recvQty: qty, recvBy: '文员', recvAt: `${date} 10:00:00` }, `库存看板签收 ${id}`);
    receipt('r-a', 'a-a', 10);
    receipt('r-b', 'a-b', 8);
    receipt('r-c', 'a-c', 5);
    receipt('r-d', 'a-d', 12);
    W.upsert('dispatches', { id: 'd-a-root', aid: 'a-a', mid: 'm-a', parentDept: 'QC', region: 'IPQC2', qty: 4, at: `${date} 11:00:00`, byWho: '文员', claimantName: '张一' }, '库存看板一级下发一');
    W.upsert('dispatches', { id: 'd-a-child', aid: 'a-a', mid: 'm-a', parentDispatchId: 'd-a-root', dispatchLevel: 2, parentDept: 'QC', region: 'IPQC2', qty: 2, at: `${date} 12:00:00`, byWho: '张一', claimantName: '李二' }, '库存看板二级下发一');
    W.upsert('dispatches', { id: 'd-c-root', aid: 'a-c', mid: 'm-c', parentDept: 'Metrology Lab', region: '量测室二期', qty: 5, at: `${date} 11:00:00`, byWho: '文员', claimantName: '徐一' }, '库存看板一级下发三');
    W.upsert('dispatches', { id: 'd-d-root', aid: 'a-d', mid: 'm-d', parentDept: 'Rel Lab', region: '实验室三期', qty: 2, at: `${date} 11:00:00`, byWho: '文员', claimantName: '尹二' }, '库存看板一级下发四');
    W.renderAll();
    return date;
  });

  await page.locator('button[data-tab="inventory"]').click();
  await page.waitForFunction(() => document.querySelector('.inv-kpi-grid'));
  const kpi = async key => Number((await page.locator(`[data-inv-kpi="${key}"] .v`).textContent()).trim());
  const expectKpis = async (pendingBatches, pendingQty, stockQty, materialCount) => {
    assert.equal(await kpi('pendingBatches'), pendingBatches);
    assert.equal(await kpi('pendingQty'), pendingQty);
    assert.equal(await kpi('stockQty'), stockQty);
    assert.equal(await kpi('materialCount'), materialCount);
  };
  await expectKpis(3, 24, 24, 3);
  assert.equal(await page.locator('svg[data-inv-chart="region"]').count(), 1);
  assert.equal(await page.locator('svg[data-inv-chart="material"]').count(), 1);
  assert.equal(await page.locator('svg[data-inv-chart="phase"]').count(), 1);
  const regionNodes = page.locator('svg[data-inv-chart="region"] rect[data-inv-click="region"]');
  const regionBars = await regionNodes.evaluateAll(nodes => Object.fromEntries(nodes.map(node => [node.dataset.invRegion, Number(node.dataset.invValue)])));
  assert.deepEqual(regionBars, { OQC: 8, 实验室: 10, 'MP IPQC': 6 });
  assert.deepEqual([...new Set(await regionNodes.evaluateAll(nodes => nodes.map(node => node.getAttribute('fill'))))], ['#2563eb']);
  const materialNodes = page.locator('svg[data-inv-chart="material"] rect[data-inv-click="material"]');
  const materialBars = await materialNodes.evaluateAll(nodes => Object.fromEntries(nodes.map(node => [node.dataset.invMaterial, Number(node.dataset.invValue)])));
  assert.deepEqual(materialBars, { 'm-d': 10, 'm-b': 8, 'm-a': 6 });
  assert.deepEqual([...new Set(await materialNodes.evaluateAll(nodes => nodes.map(node => node.getAttribute('fill'))))], ['#16a34a']);
  const phaseBars = await page.locator('svg[data-inv-chart="phase"] rect[data-inv-click="phase"]').evaluateAll(nodes => Object.fromEntries(nodes.map(node => [`${node.dataset.invDept}|${node.dataset.invPhase}`, Number(node.dataset.invValue)])));
  assert.equal(phaseBars['Rel Lab|三期'], 10);
  assert.equal(phaseBars['QC|三期'], 8);
  assert.equal(phaseBars['QC|二期'], 6);

  await page.locator('#invDepts').selectOption(['QC']);
  await page.waitForFunction(() => document.querySelector('[data-inv-kpi="pendingBatches"] .v')?.textContent === '2');
  await expectKpis(2, 14, 14, 2);
  await page.locator('#invRegions').selectOption(['OQC']);
  await page.waitForFunction(() => document.querySelector('[data-inv-kpi="pendingQty"] .v')?.textContent === '8');
  await expectKpis(1, 8, 8, 1);
  await page.locator('#invReset').click();
  await page.waitForFunction(() => document.querySelector('[data-inv-kpi="pendingQty"] .v')?.textContent === '24');
  await page.locator('#invPhase').selectOption('三期');
  await page.waitForFunction(() => document.querySelector('[data-inv-kpi="pendingQty"] .v')?.textContent === '18');
  await expectKpis(2, 18, 18, 2);
  await page.locator('#invReset').click();
  await page.waitForFunction(() => document.querySelector('[data-inv-kpi="pendingQty"] .v')?.textContent === '24');

  await page.locator('svg[data-inv-chart="region"] rect[data-inv-region="OQC"]').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('OQC · 待下发明细'));
  assert.match((await page.locator('#modalBox').textContent()).replace(/\s+/g, ' '), /口罩/);
  const detailDownloadPromise = page.waitForEvent('download');
  await page.locator('#invDetailExport').click();
  const detailDownload = await detailDownloadPromise;
  assert.match(detailDownload.suggestedFilename(), /OQC_待下发明细_/);
  const detailBytes = await readFile(await detailDownload.path());
  const detailExport = await page.evaluate(async base64 => {
    const binary = atob(base64); const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    const sheets = await window.WZ.xlsxRead(bytes);
    return { sheetNames: Object.keys(sheets), rows: sheets['库存明细'] };
  }, detailBytes.toString('base64'));
  assert.deepEqual(detailExport.sheetNames, ['库存明细']);
  assert.ok(detailExport.rows.some(row => row.includes('口罩') && Number(row[16]) === 8));
  await page.getByRole('button', { name: '返回看板' }).click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));

  await page.locator('svg[data-inv-chart="material"] rect[data-inv-material="m-a"]').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('手套 · 现有库存明细'));
  assert.match((await page.locator('#modalBox').textContent()).replace(/\s+/g, ' '), /MP IPQC/);
  await page.getByRole('button', { name: '返回看板' }).click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));

  await page.locator('svg[data-inv-chart="phase"] rect[data-inv-dept="Rel Lab"][data-inv-phase="三期"]').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('Rel Lab · 三期 · 库存明细'));
  assert.match((await page.locator('#modalBox').textContent()).replace(/\s+/g, ' '), /胶带/);
  await page.getByRole('button', { name: '返回看板' }).click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));

  await page.locator('[data-inv-kpi="stockQty"]').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('现有库存明细'));
  const stockModalText = (await page.locator('#modalBox').textContent()).replace(/\s+/g, ' ');
  assert.match(stockModalText, /手套/);
  assert.match(stockModalText, /口罩/);
  assert.doesNotMatch(stockModalText, /清洁剂/);
  await page.getByRole('button', { name: '返回看板' }).click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));

  const overviewDownloadPromise = page.waitForEvent('download');
  await page.locator('#invExport').click();
  const overviewDownload = await overviewDownloadPromise;
  assert.match(overviewDownload.suggestedFilename(), /库存仪表盘_/);
  const overviewBytes = await readFile(await overviewDownload.path());
  const overviewExport = await page.evaluate(async base64 => {
    const binary = atob(base64); const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    const sheets = await window.WZ.xlsxRead(bytes);
    return { sheetNames: Object.keys(sheets), stockRows: sheets['库存明细'], pendingRows: sheets['待下发明细'], regionRows: sheets['区域汇总'] };
  }, overviewBytes.toString('base64'));
  for (const name of ['库存汇总', '部门汇总', '区域汇总', '物料库存', '库存明细', '待下发明细']) assert.ok(overviewExport.sheetNames.includes(name));
  assert.equal(overviewExport.stockRows.length, 4);
  assert.equal(overviewExport.pendingRows.length, 4);
  assert.ok(overviewExport.regionRows.some(row => row[0] === 'OQC' && Number(row[2]) === 8));

  if (process.env.INVENTORY_SHOT_DIR) {
    await mkdir(process.env.INVENTORY_SHOT_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.INVENTORY_SHOT_DIR, 'inventory-dashboard.png'), fullPage: true });
  }

  await page.evaluate(() => {
    const W = window.WZ;
    W.remove('materials', 'm-a', '库存看板测试删除物料');
    W.renderAll();
  });
  await page.waitForFunction(() => document.querySelector('[data-inv-kpi="stockQty"] .v')?.textContent === '18');
  await expectKpis(2, 18, 18, 2);
  assert.equal(await page.evaluate(() => window.WZ.testHooks.invAllRows().some(row => row.materialName === '（已删物料）')), false);
  const remainingMaterialNodes = page.locator('svg[data-inv-chart="material"] rect[data-inv-click="material"]');
  const remainingMaterialBars = await remainingMaterialNodes.evaluateAll(nodes => Object.fromEntries(nodes.map(node => [node.dataset.invMaterial, Number(node.dataset.invValue)])));
  assert.deepEqual(remainingMaterialBars, { 'm-d': 10, 'm-b': 8 });
  assert.deepEqual([...new Set(await remainingMaterialNodes.evaluateAll(nodes => nodes.map(node => node.getAttribute('fill'))))], ['#16a34a']);
  assert.doesNotMatch(await page.locator('#pane-inventory').textContent(), /（已删物料）|手套/);
  await page.locator('[data-inv-kpi="stockQty"]').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('现有库存明细'));
  assert.equal(await page.locator('#modalBox [data-inv-detail-row]').count(), 2);
  assert.doesNotMatch(await page.locator('#modalBox').textContent(), /（已删物料）|手套/);
  await page.getByRole('button', { name: '返回看板' }).click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));

  const afterDeleteDownloadPromise = page.waitForEvent('download');
  await page.locator('#invExport').click();
  const afterDeleteDownload = await afterDeleteDownloadPromise;
  const afterDeleteBytes = await readFile(await afterDeleteDownload.path());
  const afterDeleteExport = await page.evaluate(async base64 => {
    const binary = atob(base64); const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    const sheets = await window.WZ.xlsxRead(bytes);
    return { stockRows: sheets['库存明细'], materialRows: sheets['物料库存'], regionRows: sheets['区域汇总'] };
  }, afterDeleteBytes.toString('base64'));
  assert.equal(afterDeleteExport.stockRows.length, 3);
  assert.equal(afterDeleteExport.materialRows.length, 3);
  assert.ok(!afterDeleteExport.stockRows.some(row => row.includes('手套') || row.includes('m-a')));
  assert.ok(!afterDeleteExport.materialRows.some(row => row.includes('手套') || row.includes('m-a')));
  assert.ok(!afterDeleteExport.regionRows.some(row => row[0] === 'MP IPQC'));

  assert.deepEqual(pageErrors, []);
  console.log('PASS 库存仪表盘：待下发蓝色、现有库存绿色，筛选、图表、下钻、导出及删除物料同步均正常');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
