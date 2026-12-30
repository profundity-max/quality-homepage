import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';

const publicDir = join(import.meta.dirname, '..', 'public');
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
};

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
const address = server.address();
const origin = `http://127.0.0.1:${address.port}`;

const headers = ['序号', '申请人', '申请部门', '申请课级单位', '部门主管', '项目', '项目阶段',
  'Area\n详细工站', '制程\n（中文）', '物品类型', '存货编码', '存货名称', '规格型号',
  '描述（对物品详细解释）', '单位', '线体需求', '现有数量', '请购数量', '单价', '申请时间', '需求时间',
  '地点\n（一期/二期/三期）', '详细地点\n（哪个楼层，哪个位置）',
  '工程客户是否批准', '工程客户批准DRI', '工程客户批准时间',
  '物品分类\n（模治具/设备/耗材/备品备件/生产物料等）',
  '申请原因（用途）及数量逻辑\n（数量多的需要提供计算逻辑）',
  '预算名录                   （部门费用/设备预算/模治具）', '费用类别', '是否客户付费', 'BPM确认', '是否在预算内', '部门备注超预算原因'];
const row = (sequence, code, name, qty) => [sequence, '武欣雨', '品质部', '品质一课', '娄总', 'Jupiter', '量产',
  'MP IPQC AOI', '自动光学检测', '耗材', code, name, '9寸', `${name}测试`, '包', 'L2', 10, qty, 0.8,
  '2026-12-01', '2026-12-05', '二期', '3F', '是', '张三', '2026-11-30',
  '耗材', `${name}用途`, '部门费用', '耗材', '否', '已确认', '是', ''];

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem('WZ_ME', JSON.stringify({ name: '武欣雨', username: 'wuxinyu', role: '审核员', memberId: 'm-submit' }));
    localStorage.setItem('WZ_CLOUD', JSON.stringify({ auto: 0, adminKey: '' }));
  });
  await page.goto(origin, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    const W = window.WZ;
    W.setMe('武欣雨', '审核员');
    W.upsert('members', { id: 'm-approver', name: '娄总', username: 'louzong', role: '核准员', enabled: true }, '测试核准人');
    W.upsert('members', { id: 'm-submit', name: '武欣雨', username: 'wuxinyu', role: '审核员', enabled: true, approvalMode: 'direct_approve', approverId: 'm-approver' }, '测试提交人');
    W.renderAll();
  });
  await page.getByRole('button', { name: '申领台账' }).click();
  const adminTemplateResponse = await page.context().request.get(`${origin}/templates/${encodeURIComponent('行政备库存物料模板.xlsx')}`);
  assert.equal(adminTemplateResponse.status(), 200);
  assert.ok((await adminTemplateResponse.body()).length > 0);

  const base64 = await page.evaluate(async ({ headers, rows }) => {
    const hiddenRows = Array.from({ length: 10 }, (_, index) => {
      const hidden = [...rows[0]];
      hidden[0] = index + 1;
      hidden[10] = `HIDDEN-${index + 1}`;
      hidden[11] = `隐藏错误物料${index + 1}`;
      return hidden;
    });
    const bytes = await window.WZ.xlsxBuild([
      { name: '隐藏错误表', hidden: true, rows: [headers, ...hiddenRows] },
      { name: '申领台账', rows: [[], ['申领数据'], headers, ...rows] },
      { name: '导入模板', rows: [headers] },
    ]);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  }, {
    headers,
    rows: [row(1, 'CL-IMPORT-A', '导入测试A', 5), row(2, 'CL-IMPORT-B', '导入测试B', 7), row(3, 'CL-IMPORT-A', '导入测试A', 5), row(4, 'CL-IMPORT-B', '导入测试B', 0)],
  });
  const upload = { name: 'purchase-import.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(base64, 'base64') };

  await page.evaluate(() => {
    window.__MATERIAL_IMPORT_CALLS__ = [];
    const original = window.WZ.importMaterials;
    window.WZ.importMaterials = async materials => {
      window.__MATERIAL_IMPORT_CALLS__.push((materials || []).map(item => `${item.code || ''}::${item.name || ''}`));
      return original(materials);
    };
  });
  await page.locator('#btnPurchaseImport').click();
  await page.locator('#purchaseTemplateType').selectOption('oa');
  assert.equal(await page.locator('[data-download-oa]').count(), 1);
  assert.equal(await page.locator('a[download="行政备库存物料模板.xlsx"]').count(), 1);
  await page.locator('#purchaseImpFile').setInputFiles(upload);
  await page.locator('#purchaseImportStart').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('申领 Excel 导入结果'));
  let modalText = (await page.locator('#modalBox').textContent()).replace(/\s+/g, ' ');
  assert.match(modalText, /导入模板：OA模板/);
  assert.match(modalText, /本次读取工作表：申领台账/);
  assert.match(modalText, /已导入 4/);
  assert.match(modalText, /待补充 1/);
  assert.match(modalText, /失败 0/);
  assert.match(modalText, /行7：数量列为空或无法识别/);
  assert.equal(await page.evaluate(() => window.WZ.list('purchases').length), 4);
  assert.equal(await page.evaluate(() => window.WZ.list('purchases').filter(purchase => purchase.approvalStatus === window.WZ.APPROVAL_INCOMPLETE).length), 1);
  const materialImportCalls = await page.evaluate(() => window.__MATERIAL_IMPORT_CALLS__);
  assert.equal(materialImportCalls.length, 1);
  assert.deepEqual([...materialImportCalls[0]].sort(), ['CL-IMPORT-A::导入测试A', 'CL-IMPORT-B::导入测试B']);
  assert.ok(await page.evaluate(() => window.WZ.list('materials').some(item => item.code === 'CL-IMPORT-A' && item.name === '导入测试A')));
  await page.getByRole('button', { name: '完成', exact: true }).click();

  await page.locator('#btnPurchaseImport').click();
  await page.locator('#purchaseTemplateType').selectOption('oa');
  await page.locator('#purchaseImpFile').setInputFiles(upload);
  await page.locator('#purchaseImportStart').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('申领 Excel 导入结果'));
  modalText = (await page.locator('#modalBox').textContent()).replace(/\s+/g, ' ');
  assert.match(modalText, /已导入 4/);
  assert.match(modalText, /待补充 1/);
  assert.match(modalText, /失败 0/);
  assert.equal(await page.evaluate(() => window.WZ.list('purchases').length), 8);
  await page.getByRole('button', { name: '完成', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.purchase-ledger-table[data-purchase-template-type="oa"]'));
  const oaHeadersAfterImport = (await page.locator('.purchase-ledger-table thead th').allTextContents()).join('|');
  assert.match(oaHeadersAfterImport, /申请课级单位/);
  assert.match(oaHeadersAfterImport, /项目阶段/);
  assert.ok(!oaHeadersAfterImport.includes('月消耗量'));

  const duplicateCount = await page.evaluate(() => window.__TEST__.purchaseDuplicatePlan().deletable.length);
  assert.ok(duplicateCount >= 5);

  await page.evaluate(() => { window.WZ.SYNC.admin = true; window.WZ.renderAll(); });
  await page.getByRole('button', { name: '申领台账' }).click();
  await page.locator('#btnPurchaseDedupe').click();
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#dupCleanupGo').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('重复申领已清理'));
  assert.equal(await page.evaluate(() => window.WZ.list('purchases').length), 3);
  await page.getByRole('button', { name: '完成', exact: true }).click();

  const adminBase64 = await page.evaluate(async () => {
    const bytes = await window.WZ.xlsxBuild([{
      name: '行政模板',
      rows: [
        ['ONE品质部月请购备库存统计表'],
        ['No', '存货编码', '存货名称', '规格', '描述', '单位', '申购数量', '月消耗量', '上月剩余量', '提需部门', '具体用途'],
        [1, 'ADMIN-A', '行政测试A', '规格A', '描述A', '包', 4, 2, 10, '品质部', '用途A'],
        [2, 'ADMIN-B', '行政测试B', '规格B', '描述B', '个', '', 1, 5, '品质部', '用途B'],
      ],
    }]);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  });
  const adminUpload = {
    name: '行政模板测试.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from(adminBase64, 'base64'),
  };
  await page.locator('#btnPurchaseImport').click();
  await page.locator('#purchaseTemplateType').selectOption('oa');
  await page.locator('#purchaseImpFile').setInputFiles(adminUpload);
  await page.locator('#purchaseImportStart').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('模板类型不匹配'));
  modalText = (await page.locator('#modalBox').textContent()).replace(/\s+/g, ' ');
  assert.match(modalText, /您选择的是OA模板/);
  assert.match(modalText, /实际符合行政模板/);
  assert.equal(await page.evaluate(() => window.WZ.list('purchases').length), 3);

  await page.locator('#purchaseImportRetry').click();
  await page.locator('#purchaseTemplateType').selectOption('admin');
  await page.locator('#purchaseImpFile').setInputFiles(adminUpload);
  await page.locator('#purchaseImportStart').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('申领 Excel 导入结果'));
  modalText = (await page.locator('#modalBox').textContent()).replace(/\s+/g, ' ');
  assert.match(modalText, /导入模板：行政模板/);
  assert.match(modalText, /已导入 2/);
  assert.match(modalText, /待补充 1/);
  assert.match(modalText, /失败 0/);
  assert.equal(await page.evaluate(() => window.WZ.list('purchases').length), 5);
  assert.equal(await page.evaluate(() => window.WZ.list('purchases').filter(purchase => purchase.importTemplateType === 'admin' && purchase.requestSource === '行政请购' && purchase.monthlyConsumption === '2' && purchase.lastMonthRemaining === '10').length), 1);
  assert.equal(await page.evaluate(() => window.WZ.list('purchases').filter(purchase => purchase.importTemplateType === 'admin' && purchase.approvalStatus === window.WZ.APPROVAL_INCOMPLETE).length), 1);
  const adminStored = await page.evaluate(() => {
    const record = window.WZ.list('purchases').find(purchase => purchase.importTemplateType === 'admin' && purchase.monthlyConsumption === '2');
    return { lineDemand: record.lineDemand || '', currentQty: record.currentQty || '', oaApplicant: record.oaApplicant || '' };
  });
  assert.deepEqual(adminStored, { lineDemand: '', currentQty: '', oaApplicant: '' });
  await page.getByRole('button', { name: '完成', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.purchase-ledger-table[data-purchase-template-type="admin"]'));
  const adminHeaders = (await page.locator('.purchase-ledger-table thead th').allTextContents()).join('|');
  for (const label of ['No', '存货编码', '存货名称', '规格', '描述', '单位', '申购数量', '月消耗量', '上月剩余量', '提需部门', '具体用途']) assert.ok(adminHeaders.includes(label), label);
  for (const label of ['申请课级单位', '项目阶段', '线体需求', '现有数量']) assert.ok(!adminHeaders.includes(label), label);
  assert.equal(await page.locator('.purchase-ledger-table tbody tr').count(), 2);
  assert.equal(await page.locator('.purchase-ledger-table tbody tr', { hasText: 'CL-IMPORT' }).count(), 0);
  assert.equal(await page.locator('#buyUnit').count(), 0);
  const adminRow = page.locator('.purchase-ledger-table tbody tr', { hasText: 'ADMIN-A' });
  const adminCells = await adminRow.locator('td').allTextContents();
  assert.equal(adminCells[1].trim(), 'ADMIN-A');
  assert.equal(adminCells[6].trim(), '4');
  assert.equal(adminCells[7].trim(), '2');
  assert.equal(adminCells[8].trim(), '10');
  assert.equal(adminCells[9].trim(), '品质部');
  assert.equal(adminCells[10].trim(), '用途A');
  if (process.env.PURCHASE_TEMPLATE_SHOT_DIR) {
    await mkdir(process.env.PURCHASE_TEMPLATE_SHOT_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.PURCHASE_TEMPLATE_SHOT_DIR, 'purchase-admin-template.png'), fullPage: true });
  }

  await page.locator('[data-purchase-template="oa"]').click();
  await page.waitForFunction(() => document.querySelector('.purchase-ledger-table[data-purchase-template-type="oa"]'));
  assert.equal(await page.locator('#buyUnit').count(), 1);
  assert.equal(await page.locator('.purchase-ledger-table tbody tr').count(), 3);
  assert.equal(await page.locator('.purchase-ledger-table tbody tr', { hasText: 'ADMIN-A' }).count(), 0);
  const oaHeaders = (await page.locator('.purchase-ledger-table thead th').allTextContents()).join('|');
  assert.match(oaHeaders, /申请课级单位/);
  assert.ok(!oaHeaders.includes('月消耗量'));

  await page.locator('[data-purchase-template="admin"]').click();
  await page.waitForFunction(() => document.querySelector('.purchase-ledger-table[data-purchase-template-type="admin"]'));
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#btnPurchaseExport').click();
  const download = await downloadPromise;
  const bytes = await readFile(await download.path());
  const exported = await page.evaluate(async base64 => {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    const sheets = await window.WZ.xlsxRead(bytes);
    return { ledgerRows: sheets['申领台账'], templateHeaders: sheets['导入模板'][0] };
  }, bytes.toString('base64'));
  assert.ok(exported.ledgerRows[0].includes('月消耗量'));
  assert.ok(exported.templateHeaders.includes('月消耗量'));
  assert.ok(!exported.ledgerRows[0].includes('申请课级单位'));
  assert.equal(exported.ledgerRows.length, 3);
  assert.ok(exported.ledgerRows.slice(1).every(row => ['ADMIN-A', 'ADMIN-B'].includes(String(row[1]).trim())));
  assert.deepEqual(pageErrors, []);
  console.log('PASS 申领导入：OA/行政模板选择、严格表头校验、自动映射、待补充标记与手动清理');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
