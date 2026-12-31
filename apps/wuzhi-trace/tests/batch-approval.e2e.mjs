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
    const file = await readFile(join(publicDir, pathname));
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
  await page.setViewportSize({ width: 1440, height: 900 });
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
    W.upsert('materials', { id: 'm1', code: 'BATCH-1', name: '批量审批测试物料', unit: '包', safe: 1 }, '批量审批测试物料');
    for (const id of ['p1', 'p2']) {
      W.upsert('purchases', { id, mid: 'm1', qty: 2, date: '2026-12-01', dept: '品质部', oaRequestUnit: '品质一课', purpose: '批量审核', approvalStatus: W.APPROVAL_PENDING, approvalMode: W.APPROVAL_MODE_TWO_STEP }, '批量审核测试');
    }
    W.upsert('purchases', { id: 'p3', mid: 'm1', qty: 3, date: '2026-12-01', dept: '生产部', oaRequestUnit: '品质二课', purpose: '批量核准', approvalStatus: W.APPROVAL_WAITING, approvalMode: W.APPROVAL_MODE_DIRECT_APPROVE }, '批量核准测试');
    W.renderAll();
  });
  await page.getByRole('button', { name: '申领台账' }).click();
  assert.equal(await page.locator('[data-batch-id]:not([disabled])').count(), 3);
  // 管理员编辑申领：申请部门下拉只列上级部门，历史部门原值自动保留。
  await page.locator('#pane-purchases [data-edit="p1"]').click();
  await page.waitForSelector('#fDept');
  const deptOptions = await page.locator('#fDept option').evaluateAll(nodes => nodes.map(node => ({ value: node.value, text: node.textContent.trim(), selected: node.selected })));
  assert.deepEqual(deptOptions.map(option => option.value), ['', 'QC', 'Rel Lab', 'Metrology Lab', 'QPM', 'AIM', 'SQE', 'PQE', 'IQC', '品质办公室', '品质部']);
  assert.equal(deptOptions.find(option => option.value === '品质部').text, '品质部（原值）');
  assert.equal(deptOptions.find(option => option.value === '品质部').selected, true);
  await page.getByRole('button', { name: '取消', exact: true }).click();
  if (process.env.BATCH_SHOT_DIR) {
    await mkdir(process.env.BATCH_SHOT_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.BATCH_SHOT_DIR, 'purchases.png'), fullPage: true });
  }

  await page.locator('#batchSelectAll').check();
  await page.locator('#btnBatchReview').click();
  await page.locator('#batchApprovalNote').fill('批量审核通过');
  await page.locator('#batchApprovalSave').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('批量审核通过结果'));
  assert.equal(await page.evaluate(() => ['p1', 'p2'].every(id => window.WZ.get('purchases', id).approvalStatus === window.WZ.APPROVAL_WAITING)), true);
  await page.getByRole('button', { name: '完成', exact: true }).click();

  await page.locator('#batchSelectAll').check();
  await page.locator('#btnBatchApprove').click();
  await page.locator('#batchApprovalNote').fill('批量核准通过');
  await page.locator('#batchApprovalSave').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('批量核准通过结果'));
  assert.equal(await page.evaluate(() => ['p1', 'p2', 'p3'].every(id => window.WZ.get('purchases', id).approvalStatus === window.WZ.APPROVAL_APPROVED)), true);
  await page.getByRole('button', { name: '完成', exact: true }).click();

  await page.evaluate(() => {
    const W = window.WZ;
    for (const [id, dept, unit] of [['r1', '品质部', '品质一课'], ['r2', '生产部', '品质二课'], ['r3', '品质部', '品质一课']]) {
      W.upsert('purchases', { id, mid: 'm1', qty: 1, date: '2026-12-02', dept, oaRequestUnit: unit, purpose: '按申请课级单位退回', approvalStatus: W.APPROVAL_PENDING, approvalMode: W.APPROVAL_MODE_TWO_STEP }, '按申请课级单位退回测试');
    }
    W.renderAll();
  });
  await page.getByRole('button', { name: '申领台账' }).click();
  await page.locator('#buyUnit').selectOption('品质一课');
  assert.equal(await page.locator('[data-batch-id]:not([disabled])').count(), 2);
  await page.locator('#btnBatchUnitReject').click();
  await page.locator('#batchApprovalNote').fill('资料不完整');
  await page.locator('#batchApprovalSave').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('批量退回结果'));
  assert.equal(await page.evaluate(() => ['r1', 'r3'].every(id => {
    const purchase = window.WZ.get('purchases', id);
    return purchase.approvalStatus === window.WZ.APPROVAL_REJECTED && purchase.rejectionReason === '资料不完整';
  })), true);
  assert.equal(await page.evaluate(() => window.WZ.get('purchases', 'r2').approvalStatus), '待审核');
  await page.getByRole('button', { name: '完成', exact: true }).click();

  for (const tab of ['stockflow', 'inventory', 'materials', 'purchases', 'arrivals', 'dispatch', 'query', 'settings']) {
    await page.locator(`button[data-tab="${tab}"]`).click();
    assert.equal(await page.locator('#main').evaluate(element => element.classList.contains('wide-pane')), true);
    assert.ok(await page.locator('#main').evaluate(element => element.getBoundingClientRect().width) >= 1200);
  }
  if (process.env.BATCH_SHOT_DIR) {
    await page.screenshot({ path: join(process.env.BATCH_SHOT_DIR, 'settings.png'), fullPage: true });
  }
  assert.deepEqual(pageErrors, []);
  console.log('PASS 批量审批与全页签满宽布局');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
