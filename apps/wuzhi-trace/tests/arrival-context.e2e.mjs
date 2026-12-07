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
  await page.setViewportSize({ width: 1600, height: 900 });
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
    W.upsert('materials', { id: 'm-context', code: 'CTX-001', name: '到货上下文物料', spec: '1箱', unit: '箱' }, '到货上下文测试物料');
    W.upsert('purchases', {
      id: 'p-context',
      mid: 'm-context',
      qty: 10,
      date: W.today(),
      approvedAt: W.today() + ' 09:00:00',
      dept: '品质部',
      purpose: '验证到货自动带出申领上下文',
      approvalStatus: W.APPROVAL_APPROVED,
      approvalMode: W.APPROVAL_MODE_TWO_STEP,
      oaRequestUnit: '品质一课',
      project: 'AIM',
      projectStage: '量产',
      areaStation: 'MP IPQC AOI',
      location: '二期',
      detailedLocation: '3F东侧'
    }, '到货上下文测试申领');
    W.renderAll();
  });

  await page.getByRole('button', { name: '到货 & 签收' }).click();
  const pendingTable = page.locator('#pane-arrivals table').nth(0);
  const pendingText = (await pendingTable.textContent()).replace(/\s+/g, ' ');
  for (const label of ['申请课级单位', '项目', '项目阶段', '详细工站地点']) assert.match(pendingText, new RegExp(label));
  for (const value of ['品质一课', 'AIM', '量产', 'MP IPQC AOI / 二期 / 3F东侧']) assert.ok(pendingText.includes(value));

  await page.locator('[data-arrival-link="p-context"]').click();
  const modalText = (await page.locator('#arrivalLinkInfo').textContent()).replace(/\s+/g, ' ');
  for (const label of ['申请课级单位', '项目', '项目阶段', '详细工站地点']) assert.match(modalText, new RegExp(label));
  for (const value of ['品质一课', 'AIM', '量产', 'MP IPQC AOI / 二期 / 3F东侧']) assert.ok(modalText.includes(value));
  assert.equal(await page.locator('#fArrQty').inputValue(), '10');
  if (process.env.ARRIVAL_SHOT_DIR) {
    await mkdir(process.env.ARRIVAL_SHOT_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.ARRIVAL_SHOT_DIR, 'arrival-modal.png'), fullPage: true });
  }
  await page.locator('#fSave').click();

  const pendingAfterSave = (await page.locator('#pane-arrivals table').nth(0).textContent()).replace(/\s+/g, ' ');
  assert.match(pendingAfterSave, /暂无已核准待关联到货的申领单/);
  const arrivalTable = page.locator('#pane-arrivals table').nth(1);
  const arrivalText = (await arrivalTable.textContent()).replace(/\s+/g, ' ');
  for (const label of ['申请课级单位', '项目', '项目阶段', '详细工站地点']) assert.match(arrivalText, new RegExp(label));
  for (const value of ['品质一课', 'AIM', '量产', 'MP IPQC AOI / 二期 / 3F东侧']) assert.ok(arrivalText.includes(value));
  if (process.env.ARRIVAL_SHOT_DIR) {
    await page.screenshot({ path: join(process.env.ARRIVAL_SHOT_DIR, 'arrival-list.png'), fullPage: true });
  }

  await arrivalTable.locator('[data-edit]').click();
  const editText = (await page.locator('#arrivalLinkInfo').textContent()).replace(/\s+/g, ' ');
  assert.match(editText, /品质一课/);
  assert.match(editText, /MP IPQC AOI \/ 二期 \/ 3F东侧/);
  assert.deepEqual(pageErrors, []);
  console.log('PASS 到货签收自动带出申请课级单位、项目、项目阶段与详细工站地点');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
