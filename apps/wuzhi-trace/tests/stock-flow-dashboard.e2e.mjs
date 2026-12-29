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
    localStorage.setItem('WZ_STOCK_FLOW_CFG', JSON.stringify({ warnPct: 35 }));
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
    const material = (id, code, name, spec, unit) => W.upsert('materials', { id, code, name, spec, unit, category: '耗材', safe: 0 }, `库存流转测试物料 ${name}`);
    material('m-gloves', 'ADM-001', '手套', 'L码；50双/袋', '盒');
    material('m-mask', 'ADM-002', '口罩', '50只/盒', '盒');
    material('m-liquid', 'ADM-003', '洗手液', '500ml/瓶', '瓶');
    material('m-paper', 'ADM-004', '打印纸', 'A4 70g', '包');
    material('m-oa', 'OA-001', 'OA测试物料', 'OA规格', '盒');
    const purchase = (id, mid, qty, date, unit, source = '行政请购') => W.upsert('purchases', {
      id, mid, qty, date, dept: '品质部', oaRequestUnit: unit, requestSource: source,
      project: 'Jupiter', projectStage: 'MP', approvalStatus: W.APPROVAL_APPROVED,
      approvedAt: `${date} 09:00:00`, by: '申请人', approvedBy: '武欣雨'
    }, `库存流转测试申领 ${id}`);
    purchase('p-gloves-prev2', 'm-gloves', 8, `${previous2}-02`, 'QC');
    purchase('p-gloves-prev', 'm-gloves', 5, `${previous}-03`, 'QC');
    purchase('p-gloves-curr', 'm-gloves', 20, `${current}-03`, 'QC');
    purchase('p-mask-curr', 'm-mask', 10, `${current}-04`, 'QC');
    purchase('p-liquid-prev2', 'm-liquid', 7, `${previous2}-03`, '实验室');
    purchase('p-paper-curr', 'm-paper', 12, `${current}-05`, 'PQE');
    purchase('p-oa-curr', 'm-oa', 99, `${current}-03`, 'QC', 'OA请购');
    const arrival = (id, pid, mid, qty, date) => W.upsert('arrivals', { id, pid, mid, arrQty: qty, arrDate: date }, `库存流转测试到货 ${id}`);
    arrival('a-gloves-prev2', 'p-gloves-prev2', 'm-gloves', 8, `${previous2}-05`);
    arrival('a-gloves-prev', 'p-gloves-prev', 'm-gloves', 4, `${previous}-05`);
    arrival('a-gloves-curr', 'p-gloves-curr', 'm-gloves', 1, `${current}-05`);
    arrival('a-mask-curr', 'p-mask-curr', 'm-mask', 8, `${current}-05`);
    arrival('a-liquid-prev2', 'p-liquid-prev2', 'm-liquid', 7, `${previous2}-05`);
    arrival('a-oa-curr', 'p-oa-curr', 'm-oa', 99, `${current}-05`);
    const receipt = (id, aid, qty, date) => W.upsert('receipts', { id, aid, recvQty: qty, recvBy: '文员', recvAt: `${date} 10:00:00` }, `库存流转测试签收 ${id}`);
    receipt('r-gloves-prev2', 'a-gloves-prev2', 8, `${previous2}-06`);
    receipt('r-gloves-prev', 'a-gloves-prev', 4, `${previous}-06`);
    receipt('r-gloves-curr', 'a-gloves-curr', 1, `${current}-06`);
    receipt('r-mask-curr', 'a-mask-curr', 8, `${current}-06`);
    receipt('r-liquid-prev2', 'a-liquid-prev2', 7, `${previous2}-06`);
    receipt('r-oa-curr', 'a-oa-curr', 99, `${current}-06`);
    const dispatch = (id, aid, mid, qty, date) => W.upsert('dispatches', { id, aid, mid, parentDept: 'QC', region: 'QC', qty, at: `${date} 11:00:00`, byWho: '文员', claimantName: '张一' }, `库存流转测试下发 ${id}`);
    dispatch('d-gloves-prev2', 'a-gloves-prev2', 'm-gloves', 2, `${previous2}-10`);
    dispatch('d-gloves-curr', 'a-gloves-curr', 'm-gloves', 5, `${current}-10`);
    dispatch('d-mask-curr', 'a-mask-curr', 'm-mask', 8, `${current}-12`);
    dispatch('d-oa-curr', 'a-oa-curr', 'm-oa', 20, `${current}-12`);
    W.upsert('signoffs', { id: 's-gloves-curr', did: 'd-gloves-curr', signer: '张一', sigAt: `${current}-11 12:00:00`, sigData: '' }, '库存流转测试领用签字');
    W.renderAll();
    return { current, previous, previous2 };
  });

  await page.locator('button[data-tab="stockflow"]').click();
  await page.waitForFunction(() => document.querySelector('#sf-stage-month'));
  const kpi = async key => Number((await page.locator(`[data-sf-kpi="${key}"] .v`).textContent()).replace(/,/g, '').trim());
  const waitKpi = (key, value) => page.waitForFunction(({ key, value }) => Number((document.querySelector(`[data-sf-kpi="${key}"] .v`)?.textContent || '').replace(/,/g, '').trim()) === value, { key, value });
  const expectKpis = async (opening, purchase, consumption, consumptionWarn, backlogWarn) => {
    assert.equal(await kpi('opening'), opening);
    assert.equal(await kpi('purchase'), purchase);
    assert.equal(await kpi('consumption'), consumption);
    assert.equal(await kpi('consumptionWarn'), consumptionWarn);
    assert.equal(await kpi('backlogWarn'), backlogWarn);
  };
  const selectDepts = async names => {
    await page.locator('#sfDeptPicker summary').click();
    await page.locator('#sfDeptClear').click();
    for (const name of names) {
      await page.locator(`#sfDeptPicker [data-sf-dept-option][value="${name}"]`).check();
    }
    await page.locator('#sfDeptApply').click();
  };
  await expectKpis(17, 42, 13, 1, 2);
  assert.equal(await page.locator('#tabs button').count(), 10);
  assert.equal(await page.locator('#tabs button.act').getAttribute('data-tab'), 'stockflow');
  assert.equal(await page.locator('#tabs [data-tab="overview"]').count(), 0);
  assert.equal(await page.locator('#pane-overview').count(), 0);
  assert.match(await page.locator('#tabs [data-tab="stockflow"]').textContent(), /总仪表盘/);
  assert.match(await page.locator('#pane-stockflow').textContent(), /总仪表盘/);
  assert.equal(await page.locator('.sf-filter-card .mgmt-filter-head h3').textContent(), '总仪表盘');
  assert.equal(await page.locator('#pane-stockflow .mgmt-filter-head .muted').count(), 0);
  assert.equal(await page.locator('#pane-stockflow .sf-filter-note').count(), 0);
  assert.equal(await page.locator('#pane-stockflow .sf-chart-caption').count(), 0);
  assert.equal(await page.locator('#pane-stockflow .sf-warning-rule-line').count(), 0);
  assert.equal(await page.locator('#pane-stockflow .ov-multi-hint').count(), 0);
  assert.equal(await page.locator('#pane-stockflow .mgmt-kpi .s').count(), 0);
  assert.equal(await page.locator('#pane-stockflow .sf-stage-head h3 .muted').count(), 0);
  assert.equal(await page.locator('#pane-stockflow .sf-stage-bar .muted').count(), 0);
  assert.equal(await page.locator('#sf-warning-section .sf-warning-filter-bar .sf-warning-count').count(), 0);
  assert.ok(!(await page.locator('#pane-stockflow').textContent()).includes('OA测试物料'));
  assert.equal(await page.locator('#sfWarnPct').inputValue(), '15');
  assert.equal(await page.locator('#sf-warning-section svg[data-sf-chart="warning-turnover"]').getAttribute('data-sf-threshold'), '1.15');
  assert.match(await page.locator('#sf-warning-section').textContent(), /阈值 1\.15/);
  assert.equal(await page.locator('#sfDeptSummary').textContent(), '全部部门');
  assert.equal(await page.locator('#pane-stockflow .mgmt-dept-chips').count(), 0);
  const allDeptOptionValues = await page.locator('#sfDeptPicker [data-sf-dept-option]').evaluateAll(nodes => nodes.map(node => node.value));
  for (const dept of ['QC', 'MP IPQC', 'NPI IPQC', 'OQC', 'Rel Lab', '二期实验室', '三期实验室', '实验室', 'Metrology Lab', '二期量测室', '三期量测室', '量测室', 'QPM', 'AIM', 'SQE', 'PQE', 'IQC', '品质办公室']) {
    assert.ok(allDeptOptionValues.includes(dept), `缺少部门筛选项：${dept}`);
  }
  assert.deepEqual(
    await page.locator('[data-sf-dept-group="QC"] [data-sf-dept-child]').evaluateAll(nodes => nodes.map(node => node.value)),
    ['NPI IPQC', 'MP IPQC', 'OQC']
  );
  assert.equal(await page.locator('[data-sf-dept-group="Rel Lab"] [data-sf-dept-child="二期实验室"]').count(), 1);
  assert.equal(await page.locator('[data-sf-dept-group="Rel Lab"] [data-sf-dept-child="三期实验室"]').count(), 1);
  assert.equal(await page.locator('[data-sf-dept-group="Metrology Lab"] [data-sf-dept-child="二期量测室"]').count(), 1);
  assert.equal(await page.locator('[data-sf-dept-group="Metrology Lab"] [data-sf-dept-child="三期量测室"]').count(), 1);
  await page.locator('#sfDeptPicker summary').click();
  const parentBox = await page.locator('[data-sf-dept-group="QC"] .sf-dept-tree-parent').boundingBox();
  const childBox = await page.locator('[data-sf-dept-group="QC"] .sf-dept-tree-child').first().boundingBox();
  assert.ok(parentBox && childBox && childBox.x > parentBox.x, '二级部门应缩进显示');
  await page.locator('#sfDeptClear').click();
  await page.locator('[data-sf-dept-group="QC"] [data-sf-dept-parent]').check();
  assert.equal(await page.locator('[data-sf-dept-group="QC"] [data-sf-dept-child]').evaluateAll(nodes => nodes.every(node => node.checked)), true);
  await page.locator('#sfDeptApply').click();
  await waitKpi('purchase', 30);
  await expectKpis(10, 30, 13, 1, 1);
  await selectDepts([]);
  await waitKpi('purchase', 42);

  const monthGroup = page.locator(`[data-sf-month-click="${months.current}"]`);
  assert.equal(await monthGroup.count(), 1);
  assert.equal(Number(await monthGroup.getAttribute('data-sf-opening')), 17);
  assert.equal(Number(await monthGroup.getAttribute('data-sf-purchase')), 42);
  assert.equal(Number(await monthGroup.getAttribute('data-sf-receipts')), 9);
  assert.equal(Number(await monthGroup.getAttribute('data-sf-consumption')), 13);
  assert.equal(Number(await monthGroup.getAttribute('data-sf-claim')), 5);
  assert.equal(Number(await monthGroup.getAttribute('data-sf-closing')), 13);
  assert.equal(Number(await monthGroup.getAttribute('data-sf-cons-warn')), 1);
  assert.equal(Number(await monthGroup.getAttribute('data-sf-backlog-warn')), 2);
  assert.equal(await monthGroup.locator('.sf-stack-opening').getAttribute('fill'), '#16a34a');
  assert.equal(await monthGroup.locator('.sf-stack-purchase').getAttribute('fill'), '#2563eb');
  assert.equal(await monthGroup.locator('.sf-bar-consumption').getAttribute('fill'), '#f59e0b');
  assert.equal(await monthGroup.locator('[data-sf-warning-jump]').count(), 1);
  assert.equal(await monthGroup.locator('circle[r="10"]').count(), 0);
  assert.equal(await monthGroup.locator('.sf-warning-dot').count(), 1);
  assert.equal(await monthGroup.locator('.sf-warning-dot[data-sf-warn-kind="consumption"]').getAttribute('fill'), '#dc2626');
  assert.equal(await monthGroup.locator('.sf-warning-dot[data-sf-warn-kind="backlog"]').count(), 0);
  const monthPurchaseBox = await monthGroup.locator('.sf-stack-purchase').boundingBox();
  const monthOpeningBox = await monthGroup.locator('.sf-stack-opening').boundingBox();
  const monthConsumptionBox = await monthGroup.locator('.sf-bar-consumption').boundingBox();
  assert.ok(monthPurchaseBox && monthOpeningBox && monthConsumptionBox);
  assert.ok(monthOpeningBox.y < monthPurchaseBox.y, '月度图应为本月请购在下、上月结余在上');
  assert.ok(Math.abs(monthOpeningBox.y + monthOpeningBox.height - monthPurchaseBox.y) < 1.5, '月度图请购与上月结余应无缝堆叠');
  assert.ok(monthConsumptionBox.x > monthPurchaseBox.x + 5, '当月消耗应为相邻独立柱');

  const qcGroup = page.locator('[data-sf-dept-click="QC"]');
  const labGroup = page.locator('[data-sf-dept-click="Rel Lab"]');
  const pqeGroup = page.locator('[data-sf-dept-click="PQE"]');
  assert.equal(Number(await qcGroup.getAttribute('data-sf-opening')), 10);
  assert.equal(Number(await qcGroup.getAttribute('data-sf-purchase')), 30);
  assert.equal(Number(await qcGroup.getAttribute('data-sf-consumption')), 13);
  assert.equal(Number(await qcGroup.getAttribute('data-sf-closing')), 6);
  assert.equal(Number(await qcGroup.getAttribute('data-sf-cons-warn')), 1);
  assert.equal(Number(await qcGroup.getAttribute('data-sf-backlog-warn')), 1);
  assert.equal(await qcGroup.locator('.sf-warning-dot').count(), 1);
  assert.equal(await qcGroup.locator('.sf-warning-dot[data-sf-warn-kind="backlog"]').count(), 0);
  assert.equal(await qcGroup.locator('.sf-warning-dot').getAttribute('fill'), '#dc2626');
  assert.equal(Number(await labGroup.getAttribute('data-sf-closing')), 7);
  assert.equal(Number(await labGroup.getAttribute('data-sf-backlog-warn')), 1);
  assert.equal(await labGroup.locator('.sf-warning-dot').count(), 0);
  assert.equal(await page.locator('#sf-stage-month circle[r="10"], #sf-stage-dept circle[r="10"]').count(), 0);
  assert.equal(Number(await pqeGroup.getAttribute('data-sf-purchase')), 12);
  assert.equal(await page.locator('[data-sf-chart="dept"] .sf-stack-purchase').first().getAttribute('fill'), '#2563eb');
  assert.equal(await page.locator('[data-sf-chart="dept"] .sf-stack-opening').first().getAttribute('fill'), '#16a34a');
  assert.equal(await page.locator('[data-sf-chart="dept"] .sf-bar-consumption').first().getAttribute('fill'), '#f59e0b');
  assert.deepEqual(
    (await page.locator('#sf-stage-dept .mgmt-chart-legend span').allTextContents()).map(text => text.trim()),
    ['上月结余', '本月请购', '当月消耗']
  );
  const qcPurchaseBox = await qcGroup.locator('.sf-stack-purchase').boundingBox();
  const qcOpeningBox = await qcGroup.locator('.sf-stack-opening').boundingBox();
  assert.ok(qcPurchaseBox && qcOpeningBox);
  assert.equal(await qcGroup.locator('.sf-stack-opening').getAttribute('data-sf-series'), 'opening');
  assert.ok(Math.abs(qcPurchaseBox.x - qcOpeningBox.x) < 1.5);
  assert.ok(qcOpeningBox.y < qcPurchaseBox.y, '部门图应为本月请购在下、上月结余在上');
  assert.ok(Math.abs(qcPurchaseBox.y - (qcOpeningBox.y + qcOpeningBox.height)) < 1.5);
  const qcBarLabels = (await qcGroup.locator('.mgmt-bar-label').allTextContents()).map(text => text.trim());
  assert.ok(qcBarLabels.includes('40'), '部门图堆叠应为上月结余 10 + 本月请购 30');
  assert.ok(qcBarLabels.includes('10'));
  assert.ok(!qcBarLabels.includes('36'), '部门图不应使用本月结余 6 参与堆叠');
  const qcTip = await qcGroup.locator('.sf-stack-purchase').getAttribute('data-mgmt-tip');
  assert.match(qcTip, /上月结余 10/);
  assert.match(qcTip, /本月请购 30/);
  assert.match(qcTip, /当月消耗 13/);
  assert.doesNotMatch(qcTip, /本月结余|期末结余/);

  await qcGroup.locator('.sf-stack-purchase').click();
  await page.waitForFunction(() => document.querySelector('#sf-stage-material svg[data-sf-chart="material"]'));
  assert.equal(await page.locator('#sf-stage-material .sf-material-table').count(), 0);
  const materialConsumptions = await page.locator('#sf-stage-material .sf-material-group').evaluateAll(nodes => nodes.map(node => Number(node.getAttribute('data-sf-consumption'))));
  assert.deepEqual(materialConsumptions, [...materialConsumptions].sort((left, right) => right - left), '物料明细应按消耗从多到少排序');
  const hierarchyRollup = await page.evaluate(() => {
    const base = { month: '2026-12', opening: 0, receipts: 0, claim: 0, purchaseCount: 1, receiptCount: 0, consumptionCount: 0, claimCount: 0, consumptionWarning: false, backlogWarning: false, consumptionWarningCount: 0, backlogWarningCount: 0, reasons: [], purchaseRecords: [], receiptRecords: [], dispatchRecords: [], claimRecords: [] };
    const flow = {
      warnings: [
        { month: '2026-12', dept: 'OQC', kind: 'consumption' },
        { month: '2026-12', dept: 'OQC', kind: 'backlog' },
        { month: '2026-12', dept: 'QC', kind: 'backlog' }
      ],
      materialRows: [
        { ...base, key: 'm-gloves::QC', dept: 'QC', materialId: 'm-gloves', materialCode: 'G001', materialName: '手套', materialSpec: 'L', unit: '盒', opening: 10, purchase: 20, receipts: 1, consumption: 5, closing: 6, claim: 5, consumptionCount: 1, claimCount: 1 },
        { ...base, key: 'm-stamp::OQC', dept: 'OQC', materialId: 'm-stamp', materialCode: 'S001', materialName: '原子印油', materialSpec: '9873', unit: 'PCS', purchase: 6, closing: 6 }
      ]
    };
    const departments = window.WZ.testHooks.sfDepartmentRows(flow, '2026-12', '2026-12');
    const materials = window.WZ.testHooks.sfDeptMaterialRows(flow, '2026-12', '2026-12', 'QC');
    const qcWarnings = window.WZ.testHooks.sfFilterWarningRows(flow.warnings, { dept: 'QC' });
    const oqcWarnings = window.WZ.testHooks.sfFilterWarningRows(flow.warnings, { dept: 'OQC' });
    return {
      departments: departments.map(row => ({ dept: row.dept, purchase: row.purchase, consumption: row.consumption, warningCount: row.consumptionWarningCount + row.backlogWarningCount, children: row.children.map(child => ({ dept: child.dept, purchase: child.purchase, consumption: child.consumption })) })),
      materials: materials.map(row => ({ key: row.key, materialId: row.materialId, consumption: row.consumption, childDepts: row.childDepts })),
      qcWarningDepts: qcWarnings.map(item => item.dept),
      oqcWarningDepts: oqcWarnings.map(item => item.dept),
      hierarchyLabel: window.WZ.testHooks.sfDeptHierarchyLabel('OQC')
    };
  });
  assert.deepEqual(hierarchyRollup.departments, [{
    dept: 'QC', purchase: 26, consumption: 5, warningCount: 3,
    children: [{ dept: 'QC', purchase: 20, consumption: 5 }, { dept: 'OQC', purchase: 6, consumption: 0 }]
  }], '二级部门 OQC 数量必须归入一级部门 QC');
  assert.deepEqual(hierarchyRollup.materials.map(row => row.key), ['m-gloves::QC', 'm-stamp::QC']);
  assert.deepEqual(hierarchyRollup.materials.map(row => row.childDepts), [['QC'], ['OQC']]);
  assert.deepEqual(hierarchyRollup.qcWarningDepts, ['OQC', 'OQC', 'QC']);
  assert.deepEqual(hierarchyRollup.oqcWarningDepts, ['OQC', 'OQC']);
  assert.equal(hierarchyRollup.hierarchyLabel, 'QC / OQC');
  const glovesGroup = page.locator('[data-sf-material-click="m-gloves::QC"]');
  const maskGroup = page.locator('[data-sf-material-click="m-mask::QC"]');
  assert.equal(await glovesGroup.count(), 1);
  assert.equal(await maskGroup.count(), 1);
  assert.equal(Number(await glovesGroup.getAttribute('data-sf-opening')), 10);
  assert.equal(Number(await glovesGroup.getAttribute('data-sf-purchase')), 20);
  assert.equal(Number(await glovesGroup.getAttribute('data-sf-consumption')), 5);
  assert.equal(Number(await glovesGroup.getAttribute('data-sf-closing')), 6);
  assert.equal(Number(await glovesGroup.getAttribute('data-sf-cons-warn')), 0);
  assert.equal(Number(await glovesGroup.getAttribute('data-sf-backlog-warn')), 1);
  assert.equal(Number(await maskGroup.getAttribute('data-sf-consumption')), 8);
  assert.equal(Number(await maskGroup.getAttribute('data-sf-closing')), 0);
  assert.equal(Number(await maskGroup.getAttribute('data-sf-cons-warn')), 1);
  assert.equal(await glovesGroup.locator('.sf-stack-purchase').getAttribute('fill'), '#2563eb');
  assert.equal(await glovesGroup.locator('.sf-stack-opening').getAttribute('fill'), '#16a34a');
  assert.equal(await glovesGroup.locator('.sf-bar-consumption').getAttribute('fill'), '#f59e0b');
  assert.equal(await glovesGroup.locator('.sf-material-purchase-label').textContent(), '20');
  assert.equal(await glovesGroup.locator('.sf-material-opening-label').textContent(), '10');
  assert.equal(Number(await glovesGroup.getAttribute('data-sf-closing')), 6);
  assert.equal(await glovesGroup.locator('.sf-material-consumption-label').textContent(), '5');
  assert.equal(await maskGroup.locator('.sf-material-purchase-label').textContent(), '10');
  assert.equal(await maskGroup.locator('.sf-material-opening-label').textContent(), '0');
  assert.match(await maskGroup.locator('.sf-material-opening-label').getAttribute('class'), /sf-material-outside-label/);
  assert.equal(await maskGroup.locator('.sf-material-opening-label').getAttribute('style'), null);
  assert.equal(await maskGroup.locator('.sf-material-consumption-label').textContent(), '8');
  assert.equal(await glovesGroup.locator('.mgmt-bar-label').count(), 3);
  assert.equal(await maskGroup.locator('.mgmt-bar-label').count(), 3);
  assert.equal(await glovesGroup.locator('.sf-material-values').count(), 0);
  const materialPurchaseStyle = await glovesGroup.locator('.sf-material-purchase-label').getAttribute('style');
  const materialOpeningStyle = await glovesGroup.locator('.sf-material-opening-label').getAttribute('style');
  assert.match(materialPurchaseStyle, /fill:#fff/);
  assert.doesNotMatch(materialPurchaseStyle, /stroke|paint-order/);
  assert.match(materialOpeningStyle, /fill:#fff/);
  assert.doesNotMatch(materialOpeningStyle, /stroke|paint-order/);
  assert.match(await glovesGroup.locator('.sf-material-consumption-label').getAttribute('style'), /fill:#f59e0b/);
  const compactLabels = await page.evaluate(() => {
    const html = window.WZ.testHooks.sfMaterialChart([{
      key: 'm-tiny', materialName: '小值物料', materialCode: 'TINY', purchase: 1, closing: 0,
      consumption: 0, opening: 0, receipts: 0, claim: 0, consumptionWarningCount: 0, backlogWarningCount: 0
    }], '');
    const host = document.createElement('div');
    host.innerHTML = html;
    return {
      purchase: [...host.querySelectorAll('.sf-material-purchase-label')].map(node => node.textContent.trim()),
      opening: [...host.querySelectorAll('.sf-material-opening-label')].map(node => node.textContent.trim()),
      consumption: [...host.querySelectorAll('.sf-material-consumption-label')].map(node => node.textContent.trim()),
      styles: [...host.querySelectorAll('.sf-material-purchase-label, .sf-material-opening-label')].map(node => node.getAttribute('style') || '')
    };
  });
  assert.deepEqual(compactLabels.purchase, ['1']);
  assert.deepEqual(compactLabels.opening, ['0']);
  assert.deepEqual(compactLabels.consumption, ['0']);
  assert.ok(compactLabels.styles.every(style => !/stroke|paint-order/.test(style)));
  const glovesTip = await glovesGroup.locator('.sf-stack-purchase').getAttribute('data-mgmt-tip');
  assert.match(glovesTip, /上月结余 10/);
  assert.match(glovesTip, /本月请购 20/);
  assert.match(glovesTip, /当月消耗 5/);
  assert.doesNotMatch(glovesTip, /本月结余/);
  assert.equal(await page.evaluate(() => window.WZ.testHooks.sfIntQty(1234)), '1,234');
  assert.equal(await page.evaluate(() => window.WZ.testHooks.sfIntQty(1234567)), '1,234,567');
  const glovesPurchaseBox = await glovesGroup.locator('.sf-stack-purchase').boundingBox();
  const glovesOpeningBox = await glovesGroup.locator('.sf-stack-opening').boundingBox();
  const glovesPurchaseLabelBox = await glovesGroup.locator('.sf-material-purchase-label').boundingBox();
  const glovesOpeningLabelBox = await glovesGroup.locator('.sf-material-opening-label').boundingBox();
  const maskConsumptionBox = await maskGroup.locator('.sf-bar-consumption').boundingBox();
  const maskConsumptionLabelBox = await maskGroup.locator('.sf-material-consumption-label').boundingBox();
  assert.ok(glovesPurchaseBox && glovesOpeningBox && glovesPurchaseLabelBox && glovesOpeningLabelBox && maskConsumptionBox && maskConsumptionLabelBox);
  assert.ok(Math.abs(glovesPurchaseBox.x - glovesOpeningBox.x) < 1.5);
  assert.ok(glovesOpeningBox.y < glovesPurchaseBox.y);
  assert.ok(glovesPurchaseLabelBox.y > glovesPurchaseBox.y && glovesPurchaseLabelBox.y < glovesPurchaseBox.y + glovesPurchaseBox.height);
  assert.ok(glovesOpeningLabelBox.y > glovesOpeningBox.y && glovesOpeningLabelBox.y < glovesOpeningBox.y + glovesOpeningBox.height);
  assert.ok(maskConsumptionLabelBox.y < maskConsumptionBox.y);
  assert.equal(await page.locator('[data-sf-export="material"]').count(), 1);
  assert.equal(await page.locator('[data-sf-export="month"]').count(), 1);
  assert.equal(await page.locator('[data-sf-export="dept"]').count(), 1);

  await glovesGroup.locator('.sf-stack-purchase').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('手套 · 库存明细'));
  const glovesModal = (await page.locator('#modalBox').textContent()).replace(/\s+/g, ' ');
  assert.match(glovesModal, /库存积压/);
  assert.match(glovesModal, /库存结余 6 > 领用 5 × 1\.15（超出比例 20\.0%）/);
  await page.getByRole('button', { name: '关闭', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));

  await maskGroup.locator('[data-sf-warning-jump]').click();
  await page.waitForFunction(() => document.querySelector('#sfWarnType')?.value === 'consumption' && document.querySelector('#sfWarnDept')?.value === 'QC');
  await page.waitForFunction(() => {
    const box = document.querySelector('#sf-warning-section')?.getBoundingClientRect();
    return box && box.top >= -100 && box.top < 600;
  });
  assert.equal(await page.locator('#sf-warning-section').count(), 1);
  assert.equal(await page.locator('#sf-warning-section svg[data-sf-chart="warning-turnover"]').count(), 1);
  assert.equal(await page.locator('#sf-warning-section svg[data-sf-chart="warning-distribution"]').count(), 0);
  assert.equal(await page.locator('#sf-warning-section svg[data-sf-chart="warning-trend"]').count(), 0);
  assert.equal(await page.locator('#sf-warning-section .sf-threshold-line').count(), 1);
  assert.equal(await page.locator('#sf-warning-section svg[data-sf-chart="warning-turnover"]').getAttribute('data-sf-threshold'), '1.15');
  assert.equal(await page.locator('#sf-warning-section .sf-warning-chart-card').count(), 1);
  assert.deepEqual(
    (await page.locator('#sf-warning-section .sf-warning-title-counts .tag').allTextContents()).map(text => text.trim()),
    ['超领 1 条', '积压 1 条']
  );
  assert.deepEqual(
    (await page.locator('#sf-warning-section .sf-warning-table thead th').allTextContents()).map(text => text.trim()),
    ['预警类型', '月份', '部门', '物品 ID', '物料名称', '库存', '领用', '库存/领用比', '超出比例', '触发规则']
  );

  await page.locator('#sfWarnFilterReset').click();
  await page.waitForFunction(() => document.querySelectorAll('#sf-warning-section .sf-warning-row').length === 3);
  assert.deepEqual(
    (await page.locator('#sf-warning-section .sf-warning-title-counts .tag').allTextContents()).map(text => text.trim()),
    ['超领 1 条', '积压 2 条']
  );
  const warningTableText = (await page.locator('#sf-warning-section .sf-warning-table').textContent()).replace(/\s+/g, ' ');
  assert.match(warningTableText, /超领/);
  assert.match(warningTableText, /积压/);
  assert.match(warningTableText, /口罩/);
  assert.match(warningTableText, /m-mask/);
  assert.match(warningTableText, /手套/);
  assert.match(warningTableText, /洗手液/);
  assert.match(warningTableText, /无领用/);
  assert.match(warningTableText, /当月消耗 8 大于领用 0/);

  const syntheticWarningChart = await page.evaluate(() => {
    const flow = {
      monthlyRows: [
        { month: '2026-01', opening: 0, purchase: 0, receipts: 5, consumption: 0, claim: 5, closing: 5, consumptionWarningCount: 0, backlogWarningCount: 0 },
        { month: '2026-02', opening: 5, purchase: 0, receipts: 6, consumption: 0, claim: 6, closing: 6, consumptionWarningCount: 0, backlogWarningCount: 0 }
      ],
      deptRowsByMonth: new Map()
    };
    return window.WZ.testHooks.sfWarningTurnoverChart(flow, '2026-01', '2026-02', 15, [], '');
  });
  assert.match(syntheticWarningChart, /class="sf-turnover-line"/);
  assert.match(syntheticWarningChart, /stroke="#2563eb"/);
  assert.match(syntheticWarningChart, /class="sf-threshold-line"/);
  assert.match(syntheticWarningChart, /stroke="#f59e0b"/);

  const warningPoint = page.locator(`[data-sf-warn-point-month="${months.current}"]`);
  assert.equal(await warningPoint.count(), 1);
  assert.equal(await warningPoint.getAttribute('data-sf-warn-types'), '超领,积压');
  assert.equal(await warningPoint.getAttribute('data-sf-warn-count'), '3');
  const pointTip = await warningPoint.getAttribute('data-mgmt-tip');
  assert.match(pointTip, /月份：/);
  assert.match(pointTip, /库存：13/);
  assert.match(pointTip, /领用：5/);
  assert.match(pointTip, /库存\/领用比：2\.60/);
  assert.match(pointTip, /超出比例：160\.0%/);
  assert.match(pointTip, /预警类型：超领 1 条、积压 2 条/);
  assert.equal(await warningPoint.locator('.sf-warn-point-tag.consumption').count(), 1);
  assert.equal(await warningPoint.locator('.sf-warn-point-tag.backlog').count(), 1);
  await warningPoint.locator('.sf-warn-point-hit').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('预警明细'));
  const pointModal = (await page.locator('#modalBox').textContent()).replace(/\s+/g, ' ');
  assert.match(pointModal, /口罩/);
  assert.match(pointModal, /手套/);
  assert.match(pointModal, /洗手液/);
  assert.match(pointModal, /触发规则/);
  await page.getByRole('button', { name: '关闭', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));

  await page.locator('#sfWarnDept').selectOption('QC');
  await page.waitForFunction(() => document.querySelector('#sfWarnDept')?.value === 'QC');
  assert.deepEqual(
    (await page.locator('#sf-warning-section .sf-warning-title-counts .tag').allTextContents()).map(text => text.trim()),
    ['超领 1 条', '积压 1 条']
  );
  await page.locator('#sfWarnFilterReset').click();
  await page.waitForFunction(() => document.querySelectorAll('#sf-warning-section .sf-warning-row').length === 3);

  await page.locator('#sfWarnType').selectOption('consumption');
  await page.waitForFunction(() => document.querySelectorAll('#sf-warning-section .sf-warning-row').length === 1);
  assert.match((await page.locator('#sf-warning-section .sf-warning-row').textContent()).replace(/\s+/g, ' '), /口罩/);
  assert.match((await page.locator('#sf-warning-section .sf-warning-row').textContent()).replace(/\s+/g, ' '), /超领/);
  await page.locator('#sfWarnType').selectOption('');
  await page.waitForFunction(() => document.querySelectorAll('#sf-warning-section .sf-warning-row').length === 3);

  await page.locator('#sf-warning-section .sf-warning-row').filter({ hasText: '口罩' }).click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('口罩 · 预警追溯'));
  const traceModal = (await page.locator('#modalBox').textContent()).replace(/\s+/g, ' ');
  assert.match(traceModal, /m-mask/);
  assert.match(traceModal, /判断依据/);
  assert.match(traceModal, /当月消耗 8 > 领用 0/);
  assert.match(traceModal, /原始流转记录/);
  await page.getByRole('button', { name: '关闭', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));

  const warningExportPromise = page.waitForEvent('download');
  await page.locator('#sf-warning-section [data-sf-warnings-export]').click();
  const warningDownload = await warningExportPromise;
  assert.match(warningDownload.suggestedFilename(), /总仪表盘_预警_/);
  const warningBytes = await readFile(await warningDownload.path());
  const warningExportRows = await page.evaluate(async base64 => {
    const binary = atob(base64); const buf = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) buf[index] = binary.charCodeAt(index);
    const sheets = await window.WZ.xlsxRead(buf);
    return sheets['预警明细'];
  }, warningBytes.toString('base64'));
  assert.deepEqual(warningExportRows[0].slice(0, 10), ['预警类型', '月份', '部门', '物品 ID', '物料名称', '库存', '领用', '库存/领用比', '超出比例', '触发规则']);
  const maskWarningExport = warningExportRows.find(row => row[3] === 'm-mask');
  const glovesWarningExport = warningExportRows.find(row => row[3] === 'm-gloves');
  assert.ok(maskWarningExport, '预警导出缺少口罩记录');
  assert.equal(maskWarningExport[0], '超领预警');
  assert.match(String(maskWarningExport[9]), /当月消耗 8 大于领用 0/);
  assert.ok(glovesWarningExport, '预警导出缺少手套记录');
  assert.equal(glovesWarningExport[0], '积压预警');
  assert.equal(Number(glovesWarningExport[7]), 1.2);
  assert.equal(Number(glovesWarningExport[8]), 20);

  if (process.env.STOCKFLOW_SHOT_DIR) {
    await mkdir(process.env.STOCKFLOW_SHOT_DIR, { recursive: true });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(100);
    await page.screenshot({ path: join(process.env.STOCKFLOW_SHOT_DIR, 'stockflow-dashboard.png'), fullPage: true });
  }

  await page.locator('[data-sf-kpi="consumptionWarn"]').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('超领预警明细'));
  const consumptionWarnings = (await page.locator('#modalBox').textContent()).replace(/\s+/g, ' ');
  assert.match(consumptionWarnings, /口罩/);
  assert.match(consumptionWarnings, /当月消耗 8 大于领用 0/);
  await page.getByRole('button', { name: '关闭', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));

  await page.locator('[data-sf-kpi="backlogWarn"]').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('积压预警明细'));
  const backlogWarnings = (await page.locator('#modalBox').textContent()).replace(/\s+/g, ' ');
  assert.match(backlogWarnings, /手套/);
  assert.match(backlogWarnings, /洗手液/);
  await page.getByRole('button', { name: '关闭', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));

  await page.locator('#sfWarnPct').fill('25');
  await page.locator('#sfWarnPct').dispatchEvent('change');
  await waitKpi('backlogWarn', 1);
  assert.equal(await kpi('consumptionWarn'), 1);
  assert.equal(await page.locator('#sf-warning-section svg[data-sf-chart="warning-turnover"]').getAttribute('data-sf-threshold'), '1.25');
  assert.match(await page.locator('#sf-warning-section').textContent(), /阈值 1\.25/);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('WZ_STOCK_FLOW_CFG') || '{}').version), 2);
  await page.locator('#sfWarnPct').fill('15');
  await page.locator('#sfWarnPct').dispatchEvent('change');
  await waitKpi('backlogWarn', 2);
  assert.equal(await page.locator('#sf-warning-section svg[data-sf-chart="warning-turnover"]').getAttribute('data-sf-threshold'), '1.15');
  assert.match(await page.locator('#sf-warning-section').textContent(), /阈值 1\.15/);

  await page.locator('#sfStart').fill(months.previous);
  await page.locator('#sfStart').dispatchEvent('change');
  await page.waitForFunction(previous => document.querySelectorAll('[data-sf-month-click]').length === 2 && document.querySelector(`[data-sf-month-click="${previous}"]`), months.previous);
  await expectKpis(13, 47, 13, 1, 4);
  const previousGroup = page.locator(`[data-sf-month-click="${months.previous}"]`);
  assert.equal(Number(await previousGroup.getAttribute('data-sf-opening')), 13);
  assert.equal(Number(await previousGroup.getAttribute('data-sf-purchase')), 5);
  assert.equal(Number(await previousGroup.getAttribute('data-sf-receipts')), 4);
  assert.equal(Number(await previousGroup.getAttribute('data-sf-consumption')), 0);
  assert.equal(Number(await previousGroup.getAttribute('data-sf-closing')), 17);
  assert.equal(Number(await previousGroup.getAttribute('data-sf-cons-warn')), 0);
  assert.equal(Number(await previousGroup.getAttribute('data-sf-backlog-warn')), 2);

  await previousGroup.locator('.sf-stack-opening').click();
  await waitKpi('opening', 13);
  await waitKpi('purchase', 5);
  await expectKpis(13, 5, 0, 0, 2);
  assert.match(await page.locator('.sf-stage-bar').textContent(), new RegExp(months.previous));
  assert.equal(Number(await page.locator('[data-sf-dept-click="QC"]').getAttribute('data-sf-closing')), 10);
  assert.equal(Number(await page.locator('[data-sf-dept-click="QC"]').getAttribute('data-sf-backlog-warn')), 1);
  assert.equal(Number(await page.locator('[data-sf-dept-click="Rel Lab"]').getAttribute('data-sf-closing')), 7);
  assert.equal(await page.locator('[data-sf-dept-click="PQE"]').count(), 0);
  await page.locator('[data-sf-back="month"]').click();
  await waitKpi('purchase', 47);
  await expectKpis(13, 47, 13, 1, 4);

  await page.locator('[data-sf-month-click="' + months.current + '"] .sf-stack-opening').click();
  await waitKpi('opening', 17);
  await expectKpis(17, 42, 13, 1, 2);
  await page.locator('[data-sf-back="month"]').click();
  await page.locator('[data-sf-range="month"]').click();
  await waitKpi('purchase', 42);
  await expectKpis(17, 42, 13, 1, 2);

  await selectDepts(['NPI IPQC']);
  await waitKpi('purchase', 0);
  await expectKpis(0, 0, 0, 0, 0);
  assert.equal(await page.locator('#sfDeptSummary').textContent(), 'NPI IPQC');
  await selectDepts([]);
  await waitKpi('purchase', 42);
  await expectKpis(17, 42, 13, 1, 2);
  assert.equal(await page.locator('#sfDeptSummary').textContent(), '全部部门');

  await selectDepts(['Rel Lab']);
  await waitKpi('opening', 7);
  await expectKpis(7, 0, 0, 0, 1);
  assert.equal(await page.locator('#sfDeptSummary').textContent(), 'Rel Lab');
  await selectDepts([]);
  await waitKpi('purchase', 42);
  await expectKpis(17, 42, 13, 1, 2);

  const exportPromise = page.waitForEvent('download');
  await page.locator('#sfExportAll').click();
  const download = await exportPromise;
  assert.match(download.suggestedFilename(), /总仪表盘_全部_/);
  const bytes = await readFile(await download.path());
  const exported = await page.evaluate(async base64 => {
    const binary = atob(base64); const buf = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) buf[index] = binary.charCodeAt(index);
    const sheets = await window.WZ.xlsxRead(buf);
    return { names: Object.keys(sheets), overview: sheets['概览'], months: sheets['月度汇总'], depts: sheets['部门汇总'], materials: sheets['物料明细'], warnings: sheets['预警明细'] };
  }, bytes.toString('base64'));
  for (const name of ['概览', '月度汇总', '部门汇总', '物料明细', '预警明细']) assert.ok(exported.names.includes(name), name);
  assert.ok(exported.overview.some(row => row.includes('总仪表盘（行政用品）')));
  const currentMonthExport = exported.months.find(row => row[0] === months.current);
  assert.ok(currentMonthExport, '导出缺少当前月份');
  assert.equal(Number(currentMonthExport[1]), 17);
  assert.equal(Number(currentMonthExport[2]), 42);
  assert.equal(Number(currentMonthExport[6]), 13);
  assert.equal(exported.depts.length, 4);
  assert.deepEqual(exported.depts[0].slice(0, 3), ['期间', '一级部门', '二级部门构成']);
  assert.equal(exported.materials.length, 5);
  assert.deepEqual(exported.materials[0].slice(0, 4), ['期间', '一级部门', '二级部门', '存货编码']);
  assert.ok(!exported.materials.some(row => row.includes('OA测试物料')));
  assert.deepEqual(exported.warnings[0].slice(0, 10), ['预警类型', '月份', '部门', '物品 ID', '物料名称', '库存', '领用', '库存/领用比', '超出比例', '触发规则']);
  assert.ok(exported.warnings.length >= 4);
  assert.ok(exported.warnings.some(row => row.includes('口罩') && row.includes('超领预警')));
  assert.ok(exported.overview.some(row => row[0] === '预警筛选' && row[1] === '全部预警 · 全部部门'));

  await page.evaluate(() => {
    const start = document.querySelector('#sfStart');
    const end = document.querySelector('#sfEnd');
    start.value = '2000-01';
    end.value = '2000-01';
    end.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForFunction(() => document.querySelector('#sf-stage-month .mgmt-chart-empty'));
  await expectKpis(0, 0, 0, 0, 0);
  assert.match(await page.locator('#sf-stage-month').textContent(), /暂无数据/);
  assert.equal(await page.locator('#sf-warning-section .mgmt-chart-empty').count(), 1);
  assert.match(await page.locator('#sf-warning-section').textContent(), /暂无数据/);

  assert.deepEqual(pageErrors, []);
  console.log('PASS 总仪表盘：实物流水口径、全量部门筛选、月度堆叠柱、部门对比柱、物料明细、库存周转与预警趋势、超领/积压阈值、导出与空数据占位均正常');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
