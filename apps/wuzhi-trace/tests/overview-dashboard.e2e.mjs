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
try {
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1600, height: 1100 });
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.addInitScript(() => {
    if (location.protocol === 'about:') return;
    localStorage.setItem('WZ_ME', JSON.stringify({ name: '武欣雨', username: 'wuxinyu', role: '审核员', memberId: 'm-admin' }));
    localStorage.setItem('WZ_CLOUD', JSON.stringify({ auto: 0, adminKey: '' }));
  });

  await page.goto(origin, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelector('#pane-stockflow.act #sf-stage-month'));
  assert.equal(await page.locator('#tabs button.act').getAttribute('data-tab'), 'stockflow');
  assert.equal(await page.locator('#tabs button').count(), 10);
  assert.equal(await page.getByRole('button', { name: '总览仪表盘', exact: true }).count(), 0);
  assert.equal(await page.getByRole('button', { name: '管理看板', exact: true }).count(), 0);
  assert.equal(await page.getByRole('button', { name: '仪表盘', exact: true }).count(), 0);
  assert.equal(await page.locator('#pane-overview, #pane-management, #pane-dashboard').count(), 0);
  assert.equal(await page.locator('#tabs [data-tab="monthledger"]').count(), 0);
  assert.equal(await page.locator('#pane-monthledger').count(), 0);
  assert.match(await page.locator('#tabs [data-tab="stockflow"]').textContent(), /总仪表盘/);
  assert.equal(await page.locator('#tabs [data-tab="alerts"]').count(), 1);
  assert.equal(await page.locator('#pane-alerts').count(), 1);
  assert.match(await page.locator('#pane-stockflow').textContent(), /总仪表盘/);

  for (const legacy of ['overview', 'management', 'dashboard', 'monthledger']) {
    await page.goto('about:blank');
    await page.goto(`${origin}/#tab=${legacy}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.querySelector('#pane-stockflow.act #sf-stage-month'));
    assert.equal(await page.locator('#tabs button.act').getAttribute('data-tab'), 'stockflow');
    assert.equal(new URL(page.url()).hash, '#tab=stockflow');
  }

  assert.deepEqual(pageErrors, []);
  console.log('PASS 总仪表盘默认展示：旧总览仪表盘与库存结转页已移除，旧地址统一回退到总仪表盘');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
