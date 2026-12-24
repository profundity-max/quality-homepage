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
    localStorage.setItem('WZ_MONTH_LEDGER_CFG', JSON.stringify({ version: 1, backlogPct: 15 }));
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
    const next = shift(current, 1);
    const material = (id, code, name, spec, unit) => W.upsert('materials', { id, code, name, spec, unit, category: '耗材', safe: 0 }, `月度结转测试物料 ${name}`);
    material('ml-mask', 'ML-001', '口罩', '50只/盒', '盒');
    material('ml-gloves', 'ML-002', '手套', 'L码', '盒');
    const purchase = (id, mid, qty, date, monthlyConsumption = '') => W.upsert('purchases', {
      id, mid, qty, date, dept: '品质部', oaRequestUnit: 'QC', requestSource: '行政请购',
      importTemplateType: 'admin', monthlyConsumption, approvalStatus: W.APPROVAL_APPROVED,
      approvedAt: `${date} 09:00:00`, by: '申请人', approvedBy: '武欣雨'
    }, `月度结转测试申领 ${id}`);
    purchase('ml-p-old', 'ml-mask', 9, `${previous2}-02`, '9');
    purchase('ml-p-current-mask', 'ml-mask', 80, `${current}-01`, '/');
    purchase('ml-p-current-gloves', 'ml-gloves', 100, `${current}-02`, '/');
    purchase('ml-p-next', 'ml-mask', 40, `${next}-02`, '30');
    const arrival = (id, pid, mid, qty, date) => W.upsert('arrivals', { id, pid, mid, arrQty: qty, arrDate: date }, `月度结转测试到货 ${id}`);
    arrival('ml-a-current-mask', 'ml-p-current-mask', 'ml-mask', 80, `${current}-03`);
    arrival('ml-a-current-gloves', 'ml-p-current-gloves', 'ml-gloves', 100, `${current}-03`);
    arrival('ml-a-next', 'ml-p-next', 'ml-mask', 40, `${next}-03`);
    const receipt = (id, aid, qty, date) => W.upsert('receipts', { id, aid, recvQty: qty, recvBy: '文员', recvAt: `${date} 10:00:00` }, `月度结转测试签收 ${id}`);
    receipt('ml-r-current-mask', 'ml-a-current-mask', 80, `${current}-04`);
    receipt('ml-r-current-gloves', 'ml-a-current-gloves', 100, `${current}-04`);
    receipt('ml-r-next', 'ml-a-next', 40, `${next}-04`);
    const dispatch = (id, aid, mid, qty, date) => W.upsert('dispatches', {
      id, aid, mid, qty, at: `${date} 11:00:00`, parentDept: 'QC', region: 'IPQC2', claimantName: '张一', byWho: '文员'
    }, `月度结转测试下发 ${id}`);
    dispatch('ml-d-old', 'ml-a-old', 'ml-mask', 5, `${previous}-05`);
    dispatch('ml-d-current-mask', 'ml-a-current-mask', 'ml-mask', 10, `${current}-05`);
    dispatch('ml-d-current-gloves', 'ml-a-current-gloves', 'ml-gloves', 60, `${current}-05`);
    dispatch('ml-d-next', 'ml-a-next', 'ml-mask', 20, `${next}-05`);
    window.goTab('monthledger');
    return { current, previous, previous2, next };
  });

  await page.waitForSelector('#pane-monthledger .ml-month-group');
  assert.equal(await page.locator('#tabs button').count(), 9);
  assert.equal(await page.locator('#tabs button.act').getAttribute('data-tab'), 'monthledger');
  assert.equal(await page.locator('#tabs [data-tab="stockflow"]').count(), 1);
  assert.equal(await page.locator('#tabs [data-tab="inventory"]').count(), 1);

  const calc = await page.evaluate(({ current, next }) => {
    const W = window.WZ;
    const ledger = W.testHooks.mlBuildLedger({ thresholdPct: 15 });
    const currentMonth = W.testHooks.calcMonth(current, ledger);
    const nextMonth = W.testHooks.calcMonth(next, ledger);
    const summary = W.testHooks.mlRangeSummary(ledger.activeMonths, ledger);
    return {
      startMonth: ledger.startMonth,
      activeMonths: ledger.activeMonths,
      currentMonth: {
        opening: currentMonth.opening,
        inbound: currentMonth.inbound,
        consumption: currentMonth.consumption,
        closing: currentMonth.closing,
        pending: currentMonth.consumptionPending,
        partial: currentMonth.consumptionPartial,
        claim: currentMonth.claim
      },
      nextMonth: {
        opening: nextMonth.opening,
        inbound: nextMonth.inbound,
        consumption: nextMonth.consumption,
        closing: nextMonth.closing,
        pending: nextMonth.consumptionPending,
        claim: nextMonth.claim,
        consumptionWarningCount: nextMonth.consumptionWarningCount,
        backlogWarningCount: nextMonth.backlogWarningCount
      },
      summary: {
        opening: summary.opening,
        inbound: summary.inbound,
        consumption: summary.consumption,
        closing: summary.closing,
        claim: summary.claim,
        pending: summary.consumptionPending,
        partial: summary.consumptionPartial,
        pendingDataMonths: summary.consumptionPendingDataMonths
      }
    };
  }, months);
  assert.equal(calc.startMonth, months.current);
  assert.deepEqual(calc.activeMonths, [months.current, months.next]);
  assert.deepEqual(calc.currentMonth, {
    opening: 0, inbound: 180, consumption: 0, closing: 180, pending: true, partial: false, claim: 70
  });
  assert.deepEqual(calc.nextMonth, {
    opening: 180, inbound: 40, consumption: 30, closing: 190, pending: false, claim: 20,
    consumptionWarningCount: 1, backlogWarningCount: 1
  });
  assert.deepEqual(calc.summary, {
    opening: 0, inbound: 220, consumption: 30, closing: 190, claim: 90,
    pending: false, partial: true, pendingDataMonths: [months.current]
  });

  assert.equal(await page.locator('.ml-month-group').count(), 2);
  assert.deepEqual(await page.locator('.ml-month-group').evaluateAll(nodes => nodes.map(node => node.dataset.mlMonth)), [months.current, months.next]);
  const currentGroup = page.locator(`.ml-month-group[data-ml-month="${months.current}"]`);
  const nextGroup = page.locator(`.ml-month-group[data-ml-month="${months.next}"]`);
  assert.equal(await currentGroup.getAttribute('data-ml-opening'), '0');
  assert.equal(await currentGroup.getAttribute('data-ml-inbound'), '180');
  assert.equal(await currentGroup.getAttribute('data-ml-closing'), '180');
  assert.equal(await currentGroup.getAttribute('data-ml-consumption-pending'), '1');
  assert.equal(await currentGroup.locator('.ml-bar-consumption').count(), 0);
  assert.equal(await currentGroup.locator('.ml-pending-label').textContent(), '待补录');
  assert.equal(await currentGroup.locator('.ml-start-badge').textContent(), '建账月');
  assert.equal(await nextGroup.getAttribute('data-ml-opening'), '180');
  assert.equal(await nextGroup.getAttribute('data-ml-inbound'), '40');
  assert.equal(await nextGroup.getAttribute('data-ml-consumption'), '30');
  assert.equal(await nextGroup.getAttribute('data-ml-closing'), '190');
  assert.equal(await nextGroup.locator('.ml-bar-consumption').getAttribute('fill'), '#f59e0b');
  assert.equal(await nextGroup.locator('.ml-warn-dot[data-ml-warn-kind="consumption"] .ml-warn-dot-text').textContent(), '1');
  assert.equal(await nextGroup.locator('.ml-warn-dot[data-ml-warn-kind="backlog"] .ml-warn-dot-text').textContent(), '1');

  const kpi = async key => (await page.locator(`[data-ml-kpi="${key}"] .v`).textContent()).trim();
  assert.equal(await kpi('opening'), '0');
  assert.equal(await kpi('inbound'), '220');
  assert.equal(await kpi('claim'), '90');
  assert.equal(await kpi('consumption'), '30');
  assert.equal(await kpi('closing'), '190');
  assert.match(await page.locator('#mlThreshold').inputValue(), /^15$/);
  assert.match(await page.locator('#mlInfo').getAttribute('title'), /期末结余=期初\+入库−消耗/);
  assert.match(await page.locator('.ml-updated').textContent(), /数据更新：.+批次 #\d+/);

  await page.locator('#mlInfo').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('期末结余 = 期初结余 + 本月入库 − 本月消耗'));
  assert.match(await page.locator('#modalBox').textContent(), /未补录显示“待补录”/);
  assert.match(await page.locator('#modalBox').textContent(), /数据更新/);
  await page.locator('#modalBox .btn.pri').click();

  await currentGroup.locator('.ml-bar-inbound').click();
  await page.waitForSelector('#ml-stage-dept svg[data-ml-chart="department"]');
  assert.equal(await page.locator('.ml-dept-group').count(), 1);
  const qcGroup = page.locator('[data-ml-dept-click="QC"]');
  assert.equal(await qcGroup.getAttribute('data-ml-dept-opening'), '0');
  assert.equal(await qcGroup.getAttribute('data-ml-dept-inbound'), '180');
  assert.equal(await qcGroup.getAttribute('data-ml-dept-claim'), '70');
  assert.equal(await qcGroup.getAttribute('data-ml-dept-closing'), '180');
  assert.equal(await qcGroup.locator('.ml-dept-consumption').count(), 0);
  assert.equal(await qcGroup.locator('.ml-pending-label').textContent(), '待补录');

  await qcGroup.locator('.ml-dept-hit').click({ position: { x: 25, y: 45 } });
  await page.waitForSelector('#ml-stage-material .ml-material-table');
  assert.equal(await page.locator('.ml-material-row').count(), 2);
  const maskRow = page.locator('.ml-material-row').filter({ hasText: '口罩' }).first();
  assert.equal(await maskRow.getAttribute('data-ml-material-opening'), '0');
  assert.equal(await maskRow.getAttribute('data-ml-material-inbound'), '80');
  assert.equal(await maskRow.getAttribute('data-ml-material-claim'), '10');
  assert.equal(await maskRow.getAttribute('data-ml-material-closing'), '80');
  assert.equal(await maskRow.getAttribute('data-ml-material-pending'), '1');
  assert.match(await maskRow.textContent(), /待补录/);
  await maskRow.click();
  await page.waitForSelector('.ml-material-detail-row');
  assert.equal(await page.locator('.ml-material-row.selected').count(), 1);
  const selectedShadow = await maskRow.locator('td').first().evaluate(node => getComputedStyle(node).boxShadow);
  assert.notEqual(selectedShadow, 'none');
  const trace = await page.locator('.ml-material-detail-row').textContent();
  assert.match(trace, /ml-r-current-mask/);
  assert.match(trace, /ml-d-current-mask/);
  assert.match(trace, /待补录/);

  const materialExportPromise = page.waitForEvent('download');
  await page.locator('#ml-stage-material [data-ml-export="material"]').click();
  const materialDownload = await materialExportPromise;
  assert.match(materialDownload.suggestedFilename(), /申领库存结转_物料_/);
  const materialBytes = await readFile(await materialDownload.path());
  const materialExport = await page.evaluate(async base64 => {
    const binary = atob(base64);
    const buffer = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) buffer[index] = binary.charCodeAt(index);
    const sheets = await window.WZ.xlsxRead(buffer);
    return sheets['物料明细'];
  }, materialBytes.toString('base64'));
  assert.equal(materialExport.length, 3);
  assert.ok(materialExport.slice(1).every(row => row[0] === months.current && row[1] === 'QC'));

  await page.locator('#mlWarningsBtn').click();
  await page.waitForSelector('#modalBox .ml-warning-row');
  assert.equal(await page.locator('#modalBox .ml-warning-row').count(), 2);
  const warningText = await page.locator('#modalBox').textContent();
  assert.match(warningText, /超领/);
  assert.match(warningText, /积压/);
  assert.match(warningText, /口罩/);
  await page.locator('#modalBox .ml-warning-row').first().click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('预警依据'));
  assert.match(await page.locator('#modalBox').textContent(), /触发依据/);
  await page.locator('#modalBox .btn.pri').click();

  const setRange = async (start, end) => {
    await page.evaluate(({ start, end }) => {
      const startInput = document.querySelector('#mlStart');
      const endInput = document.querySelector('#mlEnd');
      startInput.value = start;
      endInput.value = end;
      endInput.dispatchEvent(new Event('change', { bubbles: true }));
    }, { start, end });
    await page.waitForTimeout(50);
  };
  await setRange(months.current, months.current);
  assert.equal(await page.locator('.ml-month-group').count(), 1);
  assert.equal(await page.locator('.ml-month-group').getAttribute('data-ml-month'), months.current);
  assert.equal(await kpi('consumption'), '待补录');
  assert.equal(await kpi('closing'), '180');
  await setRange(months.previous2, months.current);
  assert.equal(await page.locator('.ml-month-group').count(), 1);
  assert.equal(await page.locator('.ml-month-group').getAttribute('data-ml-month'), months.current);
  assert.equal(await page.locator(`.ml-month-group[data-ml-month="${months.previous2}"]`).count(), 0);
  assert.equal(await page.locator(`.ml-month-group[data-ml-month="${months.previous}"]`).count(), 0);

  await page.locator('[data-ml-range="all"]').click();
  await page.waitForFunction(() => document.querySelectorAll('.ml-month-group').length === 2);
  await page.locator('#mlThreshold').fill('1000');
  await page.locator('#mlThreshold').dispatchEvent('change');
  await page.waitForFunction(() => document.querySelector('.ml-warning-title')?.textContent?.includes('积压 0'));
  assert.match(await page.locator('.ml-warning-title').textContent(), /超领 1/);
  assert.match(await page.locator('.ml-warning-title').textContent(), /积压 0/);
  await page.locator('#mlThreshold').fill('15');
  await page.locator('#mlThreshold').dispatchEvent('change');
  await page.waitForFunction(() => document.querySelector('.ml-warning-title')?.textContent?.includes('积压 1'));

  const exportPromise = page.waitForEvent('download');
  await page.locator('#mlExportAll').click();
  const download = await exportPromise;
  assert.match(download.suggestedFilename(), /申领库存结转_全部_/);
  const bytes = await readFile(await download.path());
  const exported = await page.evaluate(async base64 => {
    const binary = atob(base64);
    const buffer = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) buffer[index] = binary.charCodeAt(index);
    const sheets = await window.WZ.xlsxRead(buffer);
    return {
      names: Object.keys(sheets),
      overview: sheets['概览'],
      months: sheets['月度库存结转'],
      depts: sheets['部门对比'],
      materials: sheets['物料明细'],
      warnings: sheets['预警明细'],
      info: sheets['统计口径']
    };
  }, bytes.toString('base64'));
  for (const name of ['概览', '月度库存结转', '部门对比', '物料明细', '预警明细', '统计口径']) assert.ok(exported.names.includes(name), name);
  const currentExport = exported.months.find(row => row[0] === months.current);
  const nextExport = exported.months.find(row => row[0] === months.next);
  assert.ok(currentExport && nextExport);
  assert.equal(currentExport[3], '待补录');
  assert.equal(Number(nextExport[1]), 180);
  assert.equal(Number(nextExport[3]), 30);
  assert.equal(Number(nextExport[6]), 190);
  assert.equal(exported.warnings.length, 3);
  assert.ok(exported.warnings.some(row => row.includes('超领预警') && row.includes('口罩')));
  assert.ok(exported.warnings.some(row => row.includes('积压预警') && row.includes('口罩')));
  assert.ok(exported.info.some(row => row.some(cell => String(cell).includes('本月消耗')) && row.some(cell => String(cell).includes('月消耗量'))));

  await page.locator('#tabs [data-tab="stockflow"]').click();
  await page.waitForSelector('#pane-stockflow.act #sf-stage-month');
  assert.equal(await page.locator('#pane-stockflow.act').count(), 1);
  await page.locator('#tabs [data-tab="monthledger"]').click();
  await page.waitForSelector('#pane-monthledger.act .ml-month-group');

  assert.deepEqual(pageErrors, []);
  console.log('PASS 库存结转看板：单一 calcMonth 口径、建账月、待补录、月度→部门→物料下钻、预警、阈值、月份范围与 Excel 导出正常');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
