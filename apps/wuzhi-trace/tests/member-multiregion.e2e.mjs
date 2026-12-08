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
  await page.setViewportSize({ width: 1600, height: 950 });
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
    W.renderAll();
  });
  await page.getByRole('button', { name: '设置 · 成员 · 导入导出' }).click();

  await page.locator('#btnAddMember').click();
  await page.locator('#fName').fill('多区域负责人');
  await page.locator('#fUsername').fill('multi.lead');
  await page.locator('#fRole').selectOption({ label: '区域领用人' });
  await page.locator('#fRegions').selectOption(['IPQC2', 'IPQC3']);
  await page.locator('#fSave').click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));
  await page.evaluate(() => window.WZ.renderAll());
  const lead = await page.evaluate(() => window.WZ.list('members').find(member => member.username === 'multi.lead'));
  assert.deepEqual(lead.regions, ['IPQC2', 'IPQC3']);
  assert.equal(lead.region, 'IPQC2');
  assert.match(await page.locator('#pane-settings').textContent(), /多区域负责人[\s\S]*MP IPQC、NPI IPQC/);

  await page.locator('#btnAddMember').click();
  await page.locator('#fName').fill('多区域隶属领用人');
  await page.locator('#fUsername').fill('multi.member');
  await page.locator('#fRole').selectOption({ label: '隶属区域领用人' });
  await page.locator('#fRegions').selectOption(['IPQC2', 'IPQC3']);
  await page.locator('#fSupervisor').selectOption(lead.id);
  await page.locator('#fSave').click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));
  await page.evaluate(() => window.WZ.renderAll());
  const subordinate = await page.evaluate(() => window.WZ.list('members').find(member => member.username === 'multi.member'));
  assert.deepEqual(subordinate.regions, ['IPQC2', 'IPQC3']);
  assert.equal(subordinate.supervisorId, lead.id);
  if (process.env.MEMBER_REGION_SHOT_DIR) {
    await mkdir(process.env.MEMBER_REGION_SHOT_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.MEMBER_REGION_SHOT_DIR, 'member-multiregion.png'), fullPage: true });
  }
  assert.deepEqual(pageErrors, []);
  console.log('PASS 成员区域多选与多区域上级绑定');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
