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
    W.upsert('members', { id: 'm-other', username: 'lab.lead', name: '品质领用人', role: '区域领用人', region: '量测室二期', regions: ['量测室二期'], dept: '品质部', enabled: true }, '品质分发区域测试领用人');
    W.upsert('materials', { id: 'm-qc-dispatch', code: 'QC-D-001', name: 'QC分发测试物料', spec: '1盒', unit: '盒' }, 'QC分发区域测试物料');
    W.upsert('purchases', { id: 'p-qc-dispatch', mid: 'm-qc-dispatch', qty: 10, date: W.today(), dept: '品质部', approvalStatus: W.APPROVAL_APPROVED, approvedAt: `${W.today()} 09:00:00`, oaRequestUnit: 'MP IPQC', by: '申请人', approvedBy: '武欣雨' }, 'QC分发区域测试申领');
    W.upsert('arrivals', { id: 'a-qc-dispatch', pid: 'p-qc-dispatch', mid: 'm-qc-dispatch', arrQty: 10, arrDate: W.today() }, 'QC分发区域测试到货');
    W.upsert('receipts', { id: 'r-qc-dispatch', aid: 'a-qc-dispatch', recvQty: 10, recvBy: '文员', recvAt: `${W.today()} 10:00:00` }, 'QC分发区域测试签收');
    W.renderAll();
  });

  await page.locator('button[data-tab="dispatch"]').click();
  await page.waitForFunction(() => document.querySelector('#btnAddDispatch'));
  await page.locator('#btnAddDispatch').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('批量物料下发'));
  const labels = async selector => page.locator(`${selector} option`).evaluateAll(nodes => nodes.map(node => node.textContent.trim()));
  assert.deepEqual(await labels('#fDispatchParent'), ['QC', '品质部']);
  assert.equal(await page.locator('#fDispatchParent').inputValue(), 'QC');
  assert.deepEqual(await labels('#fDispatchRegion'), ['MP IPQC', 'NPI IPQC', 'OQC']);
  assert.deepEqual(await labels('#fDispatchClaimant'), ['QC领用人（区域领用人）']);

  await page.locator('#fDispatchParent').selectOption('品质部');
  const qualityRegions = await labels('#fDispatchRegion');
  assert.ok(qualityRegions.includes('二期量测室'));
  assert.ok(!qualityRegions.includes('OQC'));
  assert.ok(!qualityRegions.includes('MP IPQC'));
  assert.ok(!qualityRegions.includes('NPI IPQC'));
  assert.equal(await page.locator('#fDispatchRegion').inputValue(), '量测室二期');
  assert.deepEqual(await labels('#fDispatchClaimant'), ['品质领用人（区域领用人）']);

  await page.locator('#fDispatchParent').selectOption('QC');
  assert.deepEqual(await labels('#fDispatchRegion'), ['MP IPQC', 'NPI IPQC', 'OQC']);
  await page.locator('#fDispatchRegion').selectOption('OQC');
  await page.locator('#fDispatchClaimant').selectOption('m-qc');
  await page.locator('[data-dispatch-pick]').first().check();
  if (process.env.QC_DISPATCH_SHOT_DIR) {
    await mkdir(process.env.QC_DISPATCH_SHOT_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.QC_DISPATCH_SHOT_DIR, 'qc-dispatch-batch.png'), fullPage: true });
  }
  await page.locator('#fSave').click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));
  let dispatch = await page.evaluate(() => window.WZ.list('dispatches')[0]);
  assert.equal(dispatch.region, 'OQC');
  assert.equal(dispatch.claimantId, 'm-qc');

  await page.locator('[data-edit]').click();
  await page.waitForFunction(() => document.querySelector('#fRegionParent'));
  assert.equal(await page.locator('#fRegionParent').inputValue(), 'QC');
  assert.deepEqual(await labels('#fRegion'), ['MP IPQC', 'NPI IPQC', 'OQC']);
  assert.equal(await page.locator('#fRegion').inputValue(), 'OQC');
  await page.locator('#fRegionParent').selectOption('品质部');
  assert.ok((await labels('#fRegion')).includes('二期量测室'));
  await page.locator('#fRegionParent').selectOption('QC');
  await page.locator('#fRegion').selectOption('IPQC3');
  await page.locator('#fClaimant').selectOption('m-qc');
  await page.locator('#fSave').click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));
  dispatch = await page.evaluate(() => window.WZ.list('dispatches')[0]);
  assert.equal(dispatch.region, 'IPQC3');
  assert.deepEqual(pageErrors, []);
  console.log('PASS QC 分发区域层级：选 QC 后仅显示 MP IPQC / NPI IPQC / OQC，批量下发与编辑联动正常');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
