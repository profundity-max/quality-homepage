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
  await page.evaluate(() => {
    const W = window.WZ;
    W.SYNC.authMode = 'standalone';
    W.SYNC.admin = true;
    W.SYNC.systemAdmin = true;
    W.setMe('武欣雨', '审核员');
    W.upsert('members', { id: 'm-qc', username: 'qc.multi', name: '原一菲', role: '区域领用人', region: 'IPQC2', regions: ['IPQC2', 'IPQC3', 'OQC'], dept: '品质部', enabled: true }, '多级下发测试签收人');
    W.upsert('members', { id: 'm-mp', username: 'mp.multi', name: '王巧平', role: '区域领用人', region: 'IPQC2', regions: ['IPQC2'], dept: '品质部', enabled: true }, '多级下发测试二级签收人');
    W.upsert('members', { id: 'm-mp2', username: 'mp2.multi', name: '张下游', role: '区域领用人', region: 'IPQC2', regions: ['IPQC2'], dept: '品质部', enabled: true }, '多级下发测试三级签收人');
    W.upsert('members', { id: 'm-aim', username: 'aim.multi', name: 'AIM领用人', role: '区域领用人', region: 'AIM', regions: ['AIM'], dept: '品质部', enabled: true }, '多级下发测试AIM签收人');
    W.upsert('materials', { id: 'm-multi', code: 'MULTI-001', name: '多级流转测试物料', spec: '1盒', unit: '盒' }, '多级流转测试物料');
    W.upsert('purchases', { id: 'p-multi', mid: 'm-multi', qty: 10, date: W.today(), dept: '品质部', approvalStatus: W.APPROVAL_APPROVED, approvedAt: `${W.today()} 09:00:00`, oaRequestUnit: 'MP IPQC', by: '申请人', approvedBy: '武欣雨' }, '多级流转测试申领');
    W.upsert('arrivals', { id: 'a-multi', pid: 'p-multi', mid: 'm-multi', arrQty: 10, arrDate: W.today() }, '多级流转测试到货');
    W.upsert('receipts', { id: 'r-multi', aid: 'a-multi', recvQty: 10, recvBy: '文员', recvAt: `${W.today()} 10:00:00` }, '多级流转测试签收');
    W.renderAll();
  });

  const drawSignature = async () => {
    const canvas = page.locator('#sigCanvas');
    const box = await canvas.boundingBox();
    assert.ok(box);
    await page.mouse.move(box.x + 60, box.y + 80);
    await page.mouse.down();
    await page.mouse.move(box.x + 150, box.y + 110, { steps: 8 });
    await page.mouse.move(box.x + 240, box.y + 70, { steps: 8 });
    await page.mouse.up();
  };

  await page.locator('button[data-tab="dispatch"]').click();
  await page.waitForFunction(() => document.querySelector('#btnAddDispatch'));
  await page.locator('#btnAddDispatch').click();
  await page.waitForFunction(() => document.querySelector('#fDispatchParent'));
  await page.locator('#fDispatchParent').selectOption('QC');
  await page.locator('#fDispatchClaimant').selectOption('m-qc');
  await page.locator('[data-dispatch-pick="a-multi"]').check();
  await page.locator('[data-dispatch-qty="a-multi"]').fill('10');
  await page.locator('#fSave').click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));
  const root = await page.evaluate(() => window.WZ.list('dispatches')[0]);
  assert.equal(root.parentDispatchId, '');
  assert.equal(root.dispatchLevel, 1);
  assert.equal(root.parentDept, 'QC');
  assert.equal(root.region, '');
  assert.equal(root.claimantName, '原一菲');
  assert.equal(root.qty, 10);
  assert.equal(await page.locator(`[data-dispatch-row="${root.id}"] [data-continue]`).count(), 0);
  assert.match((await page.locator(`[data-dispatch-row="${root.id}"]`).textContent()).replace(/\s+/g, ' '), /一级/);

  await page.evaluate(() => {
    const W = window.WZ;
    W.SYNC.admin = false;
    W.SYNC.systemAdmin = false;
    W.SYNC.authMode = 'standalone';
    W.setMe('原一菲', '区域领用人', 'IPQC2', ['IPQC2', 'IPQC3', 'OQC']);
    W.renderAll();
  });
  await page.waitForFunction(id => document.querySelector(`[data-dispatch-row="${id}"] [data-sign]`), root.id);
  await page.locator(`[data-dispatch-row="${root.id}"] [data-sign]`).click();
  await page.waitForFunction(() => document.querySelector('#sigCanvas'));
  await drawSignature();
  await page.locator('#fSave').click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));
  assert.ok(await page.evaluate(id => Boolean(window.WZ.signoffOf(id)), root.id));
  assert.equal(await page.locator(`[data-dispatch-row="${root.id}"] [data-continue]`).count(), 1);

  await page.locator(`[data-dispatch-row="${root.id}"] [data-continue]`).click();
  await page.waitForFunction(() => document.querySelector('#fChildSave'));
  assert.equal(await page.locator('#fChildParent').inputValue(), 'QC');
  assert.deepEqual(await page.locator('#fChildRegion option').allTextContents(), ['— 可不选 —', 'MP IPQC', 'NPI IPQC', 'OQC']);
  assert.equal(await page.locator('#fChildQty').inputValue(), '10');
  await page.locator('#fChildRegion').selectOption('IPQC2');
  await page.locator('#fChildClaimant').selectOption('m-mp');
  await page.locator('#fChildQty').fill('6');
  await page.locator('#fChildSave').click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));
  const child = await page.evaluate(rootId => window.WZ.list('dispatches').find(item => item.parentDispatchId === rootId), root.id);
  assert.equal(child.dispatchLevel, 2);
  assert.equal(child.parentDept, 'QC');
  assert.equal(child.region, 'IPQC2');
  assert.equal(child.claimantName, '王巧平');
  assert.equal(child.qty, 6);
  assert.equal(await page.evaluate(id => window.WZ.dispatchRemainingQty(window.WZ.get('dispatches', id)), root.id), 4);
  assert.match((await page.locator(`[data-dispatch-row="${root.id}"]`).textContent()).replace(/\s+/g, ' '), /已续发 6 · 余 4/);
  assert.match((await page.locator(`[data-dispatch-row="${child.id}"]`).textContent()).replace(/\s+/g, ' '), /二级/);

  await page.evaluate(() => {
    const W = window.WZ;
    W.SYNC.admin = false;
    W.SYNC.systemAdmin = false;
    W.SYNC.authMode = 'standalone';
    W.setMe('王巧平', '区域领用人', 'IPQC2');
    W.renderAll();
  });
  await page.waitForFunction(id => document.querySelector(`[data-dispatch-row="${id}"] [data-sign]`), child.id);
  await page.locator(`[data-dispatch-row="${child.id}"] [data-sign]`).click();
  await page.waitForFunction(() => document.querySelector('#sigCanvas'));
  await drawSignature();
  await page.locator('#fSave').click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));
  assert.equal(await page.locator(`[data-dispatch-row="${child.id}"] [data-continue]`).count(), 1);

  await page.locator(`[data-dispatch-row="${child.id}"] [data-continue]`).click();
  await page.waitForFunction(() => document.querySelector('#fChildSave'));
  assert.equal(await page.locator('#fChildRegion').inputValue(), 'IPQC2');
  await page.locator('#fChildClaimant').selectOption('m-mp2');
  await page.locator('#fChildQty').fill('6');
  await page.locator('#fChildSave').click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));
  const grandchild = await page.evaluate(parentId => window.WZ.list('dispatches').find(item => item.parentDispatchId === parentId), child.id);
  assert.equal(grandchild.dispatchLevel, 3);
  assert.equal(grandchild.claimantName, '张下游');
  assert.equal(grandchild.qty, 6);
  assert.equal(await page.locator(`[data-dispatch-row="${child.id}"] [data-continue]`).count(), 0);

  await page.locator(`[data-dispatch-row="${root.id}"] [data-flow]`).click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('下发流转记录'));
  assert.equal(await page.locator('#modalBox [data-flow-node]').count(), 3);
  const flowText = (await page.locator('#modalBox').textContent()).replace(/\s+/g, ' ');
  for (const value of ['一级', '二级', '三级', '原一菲', '王巧平', '张下游', '已签收', '待签收']) assert.ok(flowText.includes(value), `流程缺少 ${value}`);
  if (process.env.MULTI_DISPATCH_SHOT_DIR) {
    await mkdir(process.env.MULTI_DISPATCH_SHOT_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.MULTI_DISPATCH_SHOT_DIR, 'multi-level-dispatch-flow.png'), fullPage: true });
  }
  await page.locator('#modalBox button', { hasText: '关闭' }).click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));

  const summary = await page.evaluate(() => {
    const W = window.WZ;
    const root = W.list('dispatches').find(item => !item.parentDispatchId);
    const child = W.list('dispatches').find(item => item.parentDispatchId === root.id);
    const grandchild = W.list('dispatches').find(item => item.parentDispatchId === child.id);
    return {
      count: W.list('dispatches').length,
      rootRemaining: W.dispatchRemainingQty(root),
      childRemaining: W.dispatchRemainingQty(child),
      rootOnlyDispatched: W.dispatchedOf('a-multi'),
      stockUsed: W.stockOf('m-multi').usedTotal,
      dashboardCount: W.testHooks.dashboardConsumptionDetails().length,
      pendingGrandchild: W.pendingDocs()['待领用确认'].some(item => item.id === grandchild.id),
      continueLogs: W.list('logs').filter(log => log.entity === 'dispatches' && String(log.detail || '').includes('继续下发')).map(log => log.detail)
    };
  });
  assert.equal(summary.count, 3);
  assert.equal(summary.rootRemaining, 4);
  assert.equal(summary.childRemaining, 0);
  assert.equal(summary.rootOnlyDispatched, 10);
  assert.equal(summary.stockUsed, 10);
  assert.equal(summary.dashboardCount, 1);
  assert.equal(summary.pendingGrandchild, true);
  assert.equal(summary.continueLogs.length, 2);
  assert.ok(summary.continueLogs.some(detail => detail.includes('第2级')));
  assert.ok(summary.continueLogs.some(detail => detail.includes('第3级')));

  await page.evaluate(() => {
    const W = window.WZ;
    W.SYNC.admin = true;
    W.upsert('dispatches', {
      id: 'd-aim-root', mid: 'm-multi', parentDept: 'AIM', region: 'AIM', qty: 1, at: W.nowStr(),
      byWho: '武欣雨', claimantId: 'm-aim', claimantName: 'AIM领用人'
    }, '非QC部门继续下发限制测试');
    W.upsert('signoffs', { id: 's-aim-root', did: 'd-aim-root', signer: 'AIM领用人', sigAt: W.nowStr(), sigData: '' }, '非QC部门签收限制测试');
    W.renderAll();
  });
  await page.waitForFunction(() => document.querySelector('[data-dispatch-row="d-aim-root"]'));
  assert.equal(await page.locator('[data-dispatch-row="d-aim-root"] [data-continue]').count(), 0);
  assert.equal(await page.locator('[data-dispatch-row="d-aim-root"] [data-flow]').count(), 1);
  assert.deepEqual(pageErrors, []);
  console.log('PASS 多级流转下发：上级签收后可继续下发，三级下发记录、流程、电子签字、日志与库存去重均正常');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
