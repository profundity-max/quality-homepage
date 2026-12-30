import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const { createApplication } = require('../server');

const dataDir = await mkdtemp(join(tmpdir(), 'wuzhi-import-reject-'));
const app = createApplication({
  ...process.env,
  PORT: '0',
  SHARE_DATA_DIR: dataDir,
  QNEXUS_SSO: '1',
  WZ_ADMIN_KEY: 'test-admin-key',
});
await new Promise((resolve, reject) => {
  app.server.once('error', reject);
  app.server.listen(0, '127.0.0.1', resolve);
});
const origin = `http://127.0.0.1:${app.server.address().port}`;
const headersFor = (username, displayName, role) => ({
  'content-type': 'application/json',
  'x-q-nexus-subject': `subject-${username}`,
  'x-q-nexus-username-b64': Buffer.from(username).toString('base64url'),
  'x-q-nexus-display-name-b64': Buffer.from(displayName).toString('base64url'),
  'x-q-nexus-role': role,
});
const admin = headersFor('wuxinyu', '武欣雨', 'editor');
const mkOp = (coll, id, fields) => {
  const ts = Date.now();
  return { coll, id, ts, baseTs: 0, rec: { id, ts, by: '武欣雨', ...fields, f: Object.fromEntries(Object.keys(fields).map(key => [key, ts])) } };
};
const seed = await fetch(origin + '/api/ops', {
  method: 'POST',
  headers: admin,
  body: JSON.stringify({
    ops: [
      mkOp('members', 'm-huang', { name: '黄辉', username: 'huanghui', role: '审核员', dept: '品质部', enabled: true }),
      mkOp('members', 'm-lou', { name: '娄总', username: 'louzong', role: '核准员', dept: '品质部', enabled: true }),
      mkOp('members', 'm-yin', {
        name: '尹文彬', username: '8532', role: '区域领用人', region: '实验室二期', regions: ['实验室二期'], dept: '品质部', enabled: true,
        approvalMode: 'two_step', reviewerId: 'm-huang', approverId: 'm-lou',
      }),
    ],
  }),
});
const seeded = await seed.json();
assert.equal(seeded.rejected.length, 0, JSON.stringify(seeded.rejected));

const headers = ['序号', '申请人', '申请部门', '申请课级单位', '部门主管', '项目', '项目阶段',
  'Area\n详细工站', '制程\n（中文）', '物品类型', '存货编码', '存货名称', '规格型号',
  '描述（对物品详细解释）', '单位', '线体需求', '现有数量', '请购数量', '单价', '申请时间', '需求时间',
  '地点\n（一期/二期/三期）', '详细地点\n（哪个楼层，哪个位置）',
  '工程客户是否批准', '工程客户批准DRI', '工程客户批准时间',
  '物品分类\n（模治具/设备/耗材/备品备件/生产物料等）',
  '申请原因（用途）及数量逻辑\n（数量多的需要提供计算逻辑）',
  '预算名录                   （部门费用/设备预算/模治具）', '费用类别', '是否客户付费', 'BPM确认', '是否在预算内', '部门备注超预算原因'];
const row = [1, '尹文彬', '品质部', '实验室二期', '娄总', 'Jupiter', '量产',
  'Rel Lab', '实验', '耗材', 'E2E-REJECT-MAT', '实验驳回物料', '9寸', '用于驳回提示测试', '包', 'L2', 10, 5, 0.8,
  '2026-12-30', '2027-01-05', '二期', '3F', '是', '张三', '2026-12-30',
  '耗材', '测试用途', '部门费用', '耗材', '否', '已确认', '是', ''];

const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ extraHTTPHeaders: headersFor('8532', '尹文彬', 'reader') });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto(origin, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.WZ && window.WZ.list('members').length >= 3, null, { timeout: 15000 });

  const base64 = await page.evaluate(async ({ headers, rows }) => {
    const bytes = await window.WZ.xlsxBuild([{ name: '导入模板', rows: [headers, ...rows] }]);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  }, { headers, rows: [row] });
  const upload = {
    name: 'reject-import.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from(base64, 'base64'),
  };

  let rejectedPurchaseId = '';
  await page.route('**/api/ops', async route => {
    const body = JSON.parse(route.request().postData() || '{}');
    const purchaseOp = (body.ops || []).find(operation => operation.coll === 'purchases');
    if (!purchaseOp) return route.continue();
    rejectedPurchaseId = purchaseOp.id;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        ver: 1,
        seq: 1,
        applied: [],
        rejected: [{ coll: 'purchases', id: purchaseOp.id, reason: '模拟驳回：审批路由与成员名单不一致' }],
        touched: 0,
        serverTime: Date.now(),
      }),
    });
  });

  await page.getByRole('button', { name: '申领台账' }).click();
  await page.locator('#btnPurchaseImport').click();
  await page.locator('#purchaseTemplateType').selectOption('oa');
  await page.locator('#purchaseImpFile').setInputFiles(upload);
  await page.locator('#purchaseImportStart').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('申领 Excel 导入结果'), null, { timeout: 15000 });
  const modalText = (await page.locator('#modalBox').textContent()).replace(/\s+/g, ' ');
  assert.match(modalText, /服务器驳回 1/);
  assert.match(modalText, /有 1 条被服务器驳回、未写入台账/);
  assert.match(modalText, /行2：服务器驳回「实验驳回物料 ×5」：模拟驳回：审批路由与成员名单不一致/);

  const store = await fetch(origin + '/api/store', { headers: admin }).then(response => response.json());
  assert.ok(Object.values(store.data.materials || {}).some(material => material.code === 'E2E-REJECT-MAT'));
  assert.ok(!Object.values(store.data.purchases || {}).some(purchase => purchase.id === rejectedPurchaseId));
  assert.deepEqual(pageErrors, []);
  await context.close();
  console.log('PASS 申领导入服务器驳回：结果弹窗显示驳回计数与逐条明确原因');
} finally {
  await browser.close();
  await app.close().catch(() => undefined);
  await rm(dataDir, { recursive: true, force: true });
}
