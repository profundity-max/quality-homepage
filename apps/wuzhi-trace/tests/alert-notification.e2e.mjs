import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const { createServer } = require('../src/http/create-server.js');

const publicDir = join(import.meta.dirname, '..', 'public');
const dataDir = await mkdtemp(join(tmpdir(), 'wz-alert-e2e-'));
const fixedNow = Date.parse('2026-12-24T01:00:00Z');
const record = (id, fields) => ({ id, ts: fixedNow, by: 'test', f: {}, ...fields });
const data = {
  tomb: {},
  materials: {
    m1: record('m1', { code: 'M001', name: '口罩', spec: '50只/盒', unit: '盒' }),
    m2: record('m2', { code: 'M002', name: '手套', spec: 'L码', unit: '盒' }),
  },
  members: {
    admin: record('admin', { name: '武欣雨', username: '武欣雨', role: '审核员', enabled: true }),
    leaderMp: record('leaderMp', { name: 'MP负责人', username: 'mp.lead', wecomUserId: 'mpWecom', role: '区域领用人', enabled: true }),
    leaderLab: record('leaderLab', { name: '实验室负责人', username: 'lab.lead', wecomUserId: 'labWecom', role: '区域领用人', enabled: true }),
  },
  purchases: {
    p1: record('p1', { mid: 'm1', qty: 100, date: '2026-12-07', requestSource: '行政请购', approvalStatus: '已核准', oaRequestUnit: 'MP IPQC', dept: '品质部' }),
    p2: record('p2', { mid: 'm2', qty: 50, date: '2026-12-07', requestSource: '行政请购', approvalStatus: '已核准', oaRequestUnit: '实验室', dept: '品质部' }),
  },
  arrivals: {
    a1: record('a1', { pid: 'p1', mid: 'm1', arrQty: 100, arrDate: '2026-12-08' }),
    a2: record('a2', { pid: 'p2', mid: 'm2', arrQty: 50, arrDate: '2026-12-08' }),
  },
  receipts: {
    r1: record('r1', { aid: 'a1', recvQty: 100, recvAt: '2026-12-09 10:00:00', recvBy: '文员' }),
    r2: record('r2', { aid: 'a2', recvQty: 50, recvAt: '2026-12-09 10:00:00', recvBy: '文员' }),
  },
  dispatches: {
    d1: record('d1', { aid: 'a1', mid: 'm1', qty: 80, at: '2026-12-10 10:00:00', region: 'IPQC2', claimantName: '张一' }),
    d2: record('d2', { aid: 'a2', mid: 'm2', qty: 10, at: '2026-12-10 10:00:00', region: '实验室二期', claimantName: '李二' }),
  },
  signoffs: {
    s2: record('s2', { did: 'd2', signer: '李二', sigAt: '2026-12-11 11:00:00' }),
  },
  logs: {},
};
await writeFile(join(dataDir, 'store.json'), JSON.stringify({ ver: 1, updatedAt: fixedNow, data }));

const wecomCalls = [];
const app = createServer({
  publicDir,
  dataDir,
  adminKey: 'e2e-admin',
  adminKeySource: 'env',
  ssoEnabled: false,
  systemAdminNames: '武欣雨,熊光芬',
  wecom: { corpId: 'corp', agentId: '1000002', secret: 'secret', apiBase: 'https://wecom.mock' },
  alertFetchImpl: async (url, options = {}) => {
    wecomCalls.push({ url: String(url), options });
    if (String(url).includes('/gettoken')) return { ok: true, json: async () => ({ errcode: 0, access_token: 'e2e-token', expires_in: 7200 }) };
    return { ok: true, json: async () => ({ errcode: 0, errmsg: 'ok' }) };
  },
  now: () => fixedNow,
  enableAlertScheduler: false,
});
await new Promise((resolve, reject) => { app.server.once('error', reject); app.server.listen(0, '127.0.0.1', resolve); });
const origin = `http://127.0.0.1:${app.server.address().port}`;
const browser = await chromium.launch({ headless: true });

try {
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1600, height: 1100 });
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  const asAdmin = async () => {
    await page.goto(origin);
    await page.evaluate(origin => {
      localStorage.setItem('WZ_SERVER', origin);
      localStorage.setItem('WZ_ME', JSON.stringify({ name: '武欣雨', username: '武欣雨', role: '审核员' }));
      localStorage.setItem('WZ_CLOUD', JSON.stringify({ auto: 0, adminKey: 'e2e-admin' }));
    }, origin);
  };
  await page.addInitScript(() => {
    if (!localStorage.getItem('WZ_SERVER')) localStorage.setItem('WZ_SERVER', location.origin);
  });
  await asAdmin();
  await page.goto(`${origin}/?tab=alerts`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#pane-alerts.act .alert-table', { timeout: 15000 });
  assert.equal(await page.locator('#tabs button').count(), 10);
  assert.equal(await page.locator('#tabs [data-tab="alerts"]').textContent(), '库存预警');
  assert.equal(await page.locator('#pane-alerts .alert-row').count(), 2);
  assert.match(await page.locator('#pane-alerts').textContent(), /待处理/);
  assert.match(await page.locator('#pane-alerts').textContent(), /MP IPQC/);
  assert.match(await page.locator('#pane-alerts').textContent(), /实验室/);

  await page.locator('#alertOpenSettings').click();
  await page.waitForSelector('#alertNotifySettings select[data-alert-scope="MP IPQC"]', { timeout: 15000 });
  assert.match(await page.locator('#alertNotifySettings').textContent(), /企业微信应用已配置/);
  assert.match(await page.locator('#alertNotifySettings').textContent(), /部门 \/ 二级部门负责人/);
  const memberTemplate = await page.evaluate(() => window.WZ.testHooks.templateRows('members')[0]);
  assert.ok(memberTemplate.includes('企业微信 UserID'));
  await page.locator('#alertNotifyEnabled').check();
  await page.locator('#alertNotifyAdmins option[value="admin"]').evaluate(node => { node.selected = true; });
  await page.locator('#alertNotifyAdmins option[value="admin"]').evaluate(node => { node.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.locator('#alertNotifyAdmins').selectOption([]);
  // 用 JS 选择 admin 后保存，确保管理员与二级负责人配置写入服务端
  await page.evaluate(() => {
    const adminSelect = document.querySelector('#alertNotifyAdmins');
    [...adminSelect.options].forEach(option => { option.selected = option.value === 'admin'; });
    const mpSelect = document.querySelector('#alertNotifySettings select[data-alert-scope="MP IPQC"]');
    [...mpSelect.options].forEach(option => { option.selected = option.value === 'leaderMp'; });
    const labSelect = document.querySelector('#alertNotifySettings select[data-alert-scope="实验室"]');
    [...labSelect.options].forEach(option => { option.selected = option.value === 'leaderLab'; });
  });
  await page.locator('#alertNotifySave').click();
  await page.waitForFunction(() => document.querySelector('#alertNotifySettings')?.textContent?.includes('下次自动推送'));
  const savedConfig = await page.evaluate(() => window.WZ.alertConfigGet().then(res => res.config));
  assert.equal(savedConfig.enabled, true);
  assert.equal(savedConfig.intervalWeeks, 2);
  assert.equal(savedConfig.weekday, 1);
  assert.equal(savedConfig.time, '09:00');
  assert.equal(savedConfig.recipientMode, 'assigned_and_admins');
  assert.deepEqual(savedConfig.assignments['MP IPQC'], ['leaderMp']);
  assert.deepEqual(savedConfig.assignments['实验室'], ['leaderLab']);

  await page.locator('#alertNotifyPreview').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('预警汇总预览'));
  assert.match(await page.locator('#modalBox').textContent(), /预警 2 条/);
  assert.match(await page.locator('#modalBox').textContent(), /MP负责人/);
  assert.match(await page.locator('#modalBox').textContent(), /实验室负责人/);
  await page.locator('#modalBox .btn.pri').click();

  page.once('dialog', dialog => dialog.accept());
  await page.locator('#alertNotifyPush').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('预警推送结果'));
  assert.ok(wecomCalls.some(call => call.url.includes('/message/send')));
  const sentPayloads = wecomCalls.filter(call => call.url.includes('/message/send')).map(call => JSON.parse(call.options.body));
  assert.ok(sentPayloads.some(payload => payload.touser === 'mpWecom' || payload.touser === 'mp.lead'));
  assert.ok(sentPayloads.some(payload => payload.touser === 'labWecom' || payload.touser === 'lab.lead'));
  assert.ok(sentPayloads.every(payload => payload.msgtype === 'textcard' && payload.textcard.btntxt === '查看预警明细'));
  await page.locator('#modalBox .btn.pri').click();

  // 负责人身份打开预警中心，只看到自己负责的 MP IPQC 预警，并完成处理回写
  await page.evaluate(() => {
    localStorage.setItem('WZ_ME', JSON.stringify({ name: 'MP负责人', username: 'mp.lead', role: '区域领用人' }));
    localStorage.setItem('WZ_CLOUD', JSON.stringify({ auto: 0, adminKey: '' }));
  });
  await page.goto(`${origin}/?tab=alerts`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#pane-alerts.act .alert-table', { timeout: 15000 });
  assert.equal(await page.locator('#pane-alerts .alert-row').count(), 1);
  assert.match(await page.locator('#pane-alerts').textContent(), /MP IPQC/);
  assert.doesNotMatch(await page.locator('#pane-alerts').textContent(), /实验室/);
  await page.locator('#pane-alerts .alert-row').click();
  await page.waitForSelector('#modalBox #alertMarkResolved');
  await page.locator('#alertProcessNote').fill('已通知现场处理');
  await page.locator('#alertMarkResolved').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('已处理'));
  await page.locator('#modalBox .acts .btn').first().click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));
  assert.match(await page.locator('#pane-alerts .alert-row').first().textContent(), /已处理/);

  // 管理员重新进入，能看到负责人回写的状态
  await asAdmin();
  await page.goto(`${origin}/?tab=alerts`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#pane-alerts.act .alert-table', { timeout: 15000 });
  assert.match(await page.locator('#pane-alerts').textContent(), /已处理/);
  assert.match(await page.locator('#pane-alerts').textContent(), /已通知现场处理/);

  await page.locator('#pane-alerts .alert-row').first().click();
  await page.waitForSelector('#modalBox #alertMarkPending');
  await page.locator('#alertMarkPending').click();
  await page.waitForFunction(() => document.querySelector('#modalBox')?.textContent?.includes('待处理'));
  await page.locator('#modalBox .acts .btn').first().click();
  await page.waitForFunction(() => !document.querySelector('#modalMask')?.classList.contains('show'));
  assert.match(await page.locator('#pane-alerts .alert-row').first().textContent(), /待处理/);

  assert.deepEqual(pageErrors, []);
  console.log('PASS 库存预警企业微信通知：负责人配置、管理员全量/负责人分区、预览与模拟推送、周期去重、处理回写与管理员可见均正常');
} finally {
  await browser.close();
  await app.close();
  await rm(dataDir, { recursive: true, force: true });
}
