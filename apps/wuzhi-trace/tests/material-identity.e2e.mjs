import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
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

async function buildWorkbook(page, sheets) {
  return page.evaluate(async workbookSheets => {
    const bytes = await window.WZ.xlsxBuild(workbookSheets);
    let binary = '';
    for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
    return btoa(binary);
  }, sheets);
}

try {
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1600, height: 1100 });
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem('WZ_ME', JSON.stringify({ name: '武欣雨', username: 'wuxinyu', role: '审核员', memberId: 'm-submit' }));
    localStorage.setItem('WZ_CLOUD', JSON.stringify({ auto: 0, adminKey: '' }));
  });
  await page.goto(origin, { waitUntil: 'networkidle' });
  const context = await page.evaluate(() => {
    const W = window.WZ;
    W.setMe('武欣雨', '审核员');
    W.SYNC.admin = true;
    W.SYNC.systemAdmin = true;
    W.upsert('members', { id: 'm-approver', name: '娄总', username: 'louzong', role: '核准员', enabled: true }, '物料核对测试核准人');
    W.upsert('members', { id: 'm-submit', name: '武欣雨', username: 'wuxinyu', role: '审核员', enabled: true, approvalMode: 'direct_approve', approverId: 'm-approver' }, '物料核对测试提交人');
    W.upsert('materials', { id: 'mat-ink-old', code: 'INK-OLD', name: '墨盒', spec: '旧规格', unit: '个', category: '耗材', safe: 1 }, '物料核对测试旧墨盒');
    W.upsert('materials', { id: 'mat-conflict', code: 'INK-CONFLICT', name: '硒鼓', spec: '原规格', unit: '个', category: '耗材', safe: 2 }, '物料核对测试编码冲突');
    W.upsert('materials', { id: 'mat-exact', code: 'INK-EXACT', name: '标签纸', spec: '旧规格', unit: '卷', category: '耗材', safe: 1 }, '物料核对测试精确匹配');
    W.renderAll();
    return { oaHeaders: W.testHooks.OA_HEADERS.slice(), today: W.today() };
  });

  await page.locator('button[data-tab="materials"]').click();
  await page.waitForFunction(() => document.querySelector('#oaImpFile'));
  const materialWorkbook = await buildWorkbook(page, [{
    name: '物料档案',
    rows: [
      ['序号', '存货编码', '存货名称', '规格型号', '单位', '物品分类', '安全库存', '描述'],
      [1, 'INK-NEW', '墨盒', '新规格', '个', '耗材', 4, '同名不同码新增墨盒'],
      [2, 'INK-CONFLICT', '墨盒', '冲突规格', '个', '耗材', 5, '编码相同名称冲突'],
      [3, 'INK-EXACT', '标签纸', '更新规格', '卷', '耗材', 6, '编码和名称一致更新'],
    ],
  }]);
  const materialUpload = {
    name: '物料档案双字段核对.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from(materialWorkbook, 'base64'),
  };
  await page.locator('#oaImpFile').setInputFiles(materialUpload);
  await page.waitForFunction(() => document.querySelector('#oaImpSummary')?.textContent?.includes('冲突 1'));
  const materialSummary = (await page.locator('#oaImpSummary').textContent()).replace(/\s+/g, ' ');
  assert.match(materialSummary, /新增 1/);
  assert.match(materialSummary, /更新 1/);
  assert.match(materialSummary, /冲突 1/);
  await page.locator('#oaImpGo').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('物料导入结果'));
  const materialResult = (await page.locator('#modalBox').textContent()).replace(/\s+/g, ' ');
  assert.match(materialResult, /成功 2/);
  assert.match(materialResult, /失败 1/);
  assert.match(materialResult, /存货编码「INK-CONFLICT」已存在.*不一致/);
  await page.getByRole('button', { name: '完成', exact: true }).click();

  let materialAudit = await page.evaluate(() => {
    const W = window.WZ;
    return {
      old: W.get('materials', 'mat-ink-old'),
      conflict: W.get('materials', 'mat-conflict'),
      exact: W.get('materials', 'mat-exact'),
      newInk: W.list('materials').filter(material => material.code === 'INK-NEW'),
      inkMaterials: W.list('materials').filter(material => material.name === '墨盒').map(material => ({ id: material.id, code: material.code })),
    };
  });
  assert.equal(materialAudit.old.code, 'INK-OLD');
  assert.equal(materialAudit.old.name, '墨盒');
  assert.equal(materialAudit.old.spec, '旧规格');
  assert.equal(materialAudit.conflict.name, '硒鼓');
  assert.equal(materialAudit.conflict.spec, '原规格');
  assert.equal(materialAudit.exact.spec, '更新规格');
  assert.equal(materialAudit.exact.safe, 6);
  assert.equal(materialAudit.newInk.length, 1);
  assert.notEqual(materialAudit.newInk[0].id, 'mat-ink-old');
  assert.equal(materialAudit.newInk[0].name, '墨盒');
  assert.equal(materialAudit.inkMaterials.length, 2);
  assert.deepEqual(new Set(materialAudit.inkMaterials.map(item => item.code)), new Set(['INK-OLD', 'INK-NEW']));

  const oaRow = (sequence, code, name, qty, date) => [sequence, '武欣雨', '品质部', '品质一课', '娄总', 'Jupiter', '量产',
    'MP IPQC AOI', '自动光学检测', '耗材', code, name, '9寸', `${name}双字段核对`, '包', 'L2', 10, qty, 0.8,
    date, date, '二期', '3F', '是', '张三', date, '耗材', `${name}用途`, '部门费用', '耗材', '否', '已确认', '是', ''];
  const oaWorkbook = await buildWorkbook(page, [{
    name: '申领台账',
    rows: [
      context.oaHeaders,
      oaRow(1, 'INK-BUY-OA', '墨盒', 3, context.today),
      oaRow(2, 'INK-CONFLICT', '墨盒', 2, context.today),
      oaRow(3, 'INK-OLD', '墨盒', 1, context.today),
    ],
  }]);
  await page.getByRole('button', { name: '申领台账' }).click();
  await page.waitForFunction(() => document.querySelector('#btnPurchaseImport'));
  await page.locator('#btnPurchaseImport').click();
  await page.locator('#purchaseTemplateType').selectOption('oa');
  await page.locator('#purchaseImpFile').setInputFiles({
    name: 'OA物料双字段核对.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from(oaWorkbook, 'base64'),
  });
  await page.locator('#purchaseImportStart').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('申领 Excel 导入结果'));
  const oaResult = (await page.locator('#modalBox').textContent()).replace(/\s+/g, ' ');
  assert.match(oaResult, /已导入 2/);
  assert.match(oaResult, /失败 1/);
  assert.match(oaResult, /存货编码「INK-CONFLICT」已存在.*未导入/);
  await page.getByRole('button', { name: '完成', exact: true }).click();

  const oaAudit = await page.evaluate(() => {
    const W = window.WZ;
    const purchases = W.list('purchases').filter(purchase => purchase.importTemplateType === 'oa').map(purchase => {
      const material = W.get('materials', purchase.mid);
      return { mid: purchase.mid, code: material && material.code, name: material && material.name, qty: purchase.qty };
    });
    const newInk = W.list('materials').find(material => material.code === 'INK-BUY-OA');
    return { purchases, newInk, conflict: W.get('materials', 'mat-conflict') };
  });
  assert.equal(oaAudit.newInk.name, '墨盒');
  assert.notEqual(oaAudit.newInk.id, 'mat-ink-old');
  assert.ok(oaAudit.purchases.some(item => item.code === 'INK-BUY-OA' && item.mid === oaAudit.newInk.id && item.qty === 3));
  assert.ok(oaAudit.purchases.some(item => item.code === 'INK-OLD' && item.mid === 'mat-ink-old' && item.qty === 1));
  assert.ok(!oaAudit.purchases.some(item => item.code === 'INK-CONFLICT'));
  assert.equal(oaAudit.conflict.name, '硒鼓');

  const adminHeaders = ['No', '存货编码', '存货名称', '规格', '描述', '单位', '申购数量', '月消耗量', '上月剩余量', '提需部门', '具体用途'];
  const adminWorkbook = await buildWorkbook(page, [{
    name: '行政模板',
    rows: [
      ['ONE品质部月请购备库存统计表'],
      adminHeaders,
      [1, 'INK-ADMIN', '墨盒', '行政规格', '行政导入同名不同码', '个', 4, 2, 10, '品质部', '行政用途A'],
      [2, 'INK-OLD', '墨盒', '旧规格', '行政导入双字段一致', '个', 5, 2, 10, '品质部', '行政用途B'],
    ],
  }]);
  await page.locator('#btnPurchaseImport').click();
  await page.locator('#purchaseTemplateType').selectOption('admin');
  await page.locator('#purchaseImpFile').setInputFiles({
    name: '行政物料双字段核对.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from(adminWorkbook, 'base64'),
  });
  await page.locator('#purchaseImportStart').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('申领 Excel 导入结果'));
  const adminResult = (await page.locator('#modalBox').textContent()).replace(/\s+/g, ' ');
  assert.match(adminResult, /导入模板：行政模板/);
  assert.match(adminResult, /已导入 2/);
  assert.match(adminResult, /失败 0/);
  await page.getByRole('button', { name: '完成', exact: true }).click();

  const finalAudit = await page.evaluate(() => {
    const W = window.WZ;
    const adminPurchases = W.list('purchases').filter(purchase => purchase.importTemplateType === 'admin').map(purchase => {
      const material = W.get('materials', purchase.mid);
      return { mid: purchase.mid, code: material && material.code, name: material && material.name, qty: purchase.qty };
    });
    const ink = W.list('materials').filter(material => material.name === '墨盒').map(material => ({ id: material.id, code: material.code }));
    return {
      adminPurchases,
      ink,
      helper: {
        sameNameNewCode: W.materialImportMatch(W.list('materials'), 'INK-OTHER', '墨盒').status,
        sameCodeDifferentName: W.materialImportMatch(W.list('materials'), 'INK-OLD', '错误名称').status,
        exactPair: W.materialImportMatch(W.list('materials'), 'INK-OLD', '墨盒').status,
        nameOnly: W.materialImportMatch(W.list('materials'), '', '墨盒').status,
      },
    };
  });
  const adminNew = finalAudit.adminPurchases.find(item => item.code === 'INK-ADMIN');
  assert.equal(adminNew.name, '墨盒');
  assert.equal(adminNew.qty, 4);
  assert.notEqual(adminNew.mid, 'mat-ink-old');
  assert.ok(finalAudit.adminPurchases.some(item => item.code === 'INK-OLD' && item.mid === 'mat-ink-old' && item.qty === 5));
  assert.deepEqual(new Set(finalAudit.ink.map(item => item.code)), new Set(['INK-OLD', 'INK-NEW', 'INK-BUY-OA', 'INK-ADMIN']));
  assert.deepEqual(finalAudit.helper, {
    sameNameNewCode: 'new',
    sameCodeDifferentName: 'conflict',
    exactPair: 'matched',
    nameOnly: 'new',
  });
  assert.deepEqual(pageErrors, []);
  console.log('PASS 物料导入双字段核对：同名不同码独立建档，编码相同名称不同拒绝匹配，OA/行政模板均按“存货编码 + 存货名称”精确关联');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
