'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { calculatePeriodAlerts } = require('../src/domain/alert-calculator');
const { createWecomClient } = require('../src/application/wecom-client');
const {
  periodWindow,
  nextDueAt,
  alertIdFor,
  createAlertNotificationService,
} = require('../src/application/alert-notification-service');

const FIXED_NOW = Date.parse('2026-12-24T01:00:00Z');
const MONDAY_DUE = Date.parse('2026-12-21T01:05:00Z');

function record(id, fields) {
  return { id, ts: FIXED_NOW, by: 'test', f: {}, ...fields };
}

function makeState() {
  const data = {
    tomb: {},
    materials: {
      m1: record('m1', { code: 'M001', name: '口罩', spec: '50只/盒', unit: '盒' }),
      m2: record('m2', { code: 'M002', name: '手套', spec: 'L码', unit: '盒' }),
      m3: record('m3', { code: 'M003', name: '洗手液', spec: '500ml', unit: '瓶' }),
      m4: record('m4', { code: 'OA-1', name: 'OA测试物料', spec: 'OA', unit: '盒' }),
    },
    members: {
      admin: record('admin', { name: '武欣雨', username: '武欣雨', role: '审核员', enabled: true }),
      admin2: record('admin2', { name: '熊光芬', username: '熊光芬', role: '区域领用人', enabled: true }),
      leaderQc: record('leaderQc', { name: 'QC负责人', username: 'qc.lead', wecomUserId: 'qcWecom', role: '区域领用人', enabled: true }),
      leaderMp: record('leaderMp', { name: 'MP负责人', username: 'mp.lead', role: '区域领用人', enabled: true }),
      leaderLab: record('leaderLab', { name: '实验室负责人', username: 'lab.lead', wecomUserId: 'labWecom', role: '区域领用人', enabled: true }),
      outsider: record('outsider', { name: '无关人员', username: 'other', role: '区域领用人', enabled: true }),
      disabled: record('disabled', { name: '停用负责人', username: 'disabled', role: '区域领用人', enabled: false }),
    },
    purchases: {
      p1: record('p1', { mid: 'm1', qty: 100, date: '2026-12-07', requestSource: '行政请购', approvalStatus: '已核准', oaRequestUnit: 'MP IPQC', dept: '品质部' }),
      p2: record('p2', { mid: 'm2', qty: 50, date: '2026-12-07', requestSource: '行政请购', approvalStatus: '已核准', oaRequestUnit: '实验室', dept: '品质部' }),
      p3: record('p3', { mid: 'm3', qty: 20, date: '2026-12-07', requestSource: '行政请购', approvalStatus: '已核准', oaRequestUnit: 'QC', dept: '品质部' }),
      p4: record('p4', { mid: 'm4', qty: 999, date: '2026-12-07', requestSource: 'OA请购', approvalStatus: '已核准', oaRequestUnit: 'MP IPQC', dept: '品质部' }),
    },
    arrivals: {
      a1: record('a1', { pid: 'p1', mid: 'm1', arrQty: 100, arrDate: '2026-12-08' }),
      a2: record('a2', { pid: 'p2', mid: 'm2', arrQty: 50, arrDate: '2026-12-08' }),
      a3: record('a3', { pid: 'p3', mid: 'm3', arrQty: 20, arrDate: '2026-12-08' }),
      a4: record('a4', { pid: 'p4', mid: 'm4', arrQty: 999, arrDate: '2026-12-08' }),
    },
    receipts: {
      r1: record('r1', { aid: 'a1', recvQty: 100, recvAt: '2026-12-09 10:00:00', recvBy: '文员' }),
      r2: record('r2', { aid: 'a2', recvQty: 50, recvAt: '2026-12-09 10:00:00', recvBy: '文员' }),
      r3: record('r3', { aid: 'a3', recvQty: 20, recvAt: '2026-12-09 10:00:00', recvBy: '文员' }),
      r4: record('r4', { aid: 'a4', recvQty: 999, recvAt: '2026-12-09 10:00:00', recvBy: '文员' }),
    },
    dispatches: {
      d1: record('d1', { aid: 'a1', mid: 'm1', qty: 80, at: '2026-12-10 10:00:00', region: 'IPQC2', claimantName: '张一' }),
      d2: record('d2', { aid: 'a2', mid: 'm2', qty: 10, at: '2026-12-10 10:00:00', region: '实验室二期', claimantName: '李二' }),
      d3: record('d3', { aid: 'a3', mid: 'm3', qty: 5, at: '2026-12-10 10:00:00', region: 'QC', claimantName: '王三' }),
      d4: record('d4', { aid: 'a4', mid: 'm4', qty: 500, at: '2026-12-10 10:00:00', region: 'IPQC2', claimantName: 'OA' }),
    },
    signoffs: {
      s2: record('s2', { did: 'd2', signer: '李二', sigAt: '2026-12-11 11:00:00' }),
      s3: record('s3', { did: 'd3', signer: '王三', sigAt: '2026-12-11 11:00:00' }),
    },
    logs: {},
  };
  return { data };
}

function nextPeriodState() {
  const state = makeState();
  const text = JSON.stringify(state)
    .replaceAll('2026-12-07', '2026-12-21')
    .replaceAll('2026-12-08', '2026-12-22')
    .replaceAll('2026-12-09', '2026-12-23')
    .replaceAll('2026-12-10', '2026-12-24')
    .replaceAll('2026-12-11', '2026-12-25');
  return JSON.parse(text);
}

function mockFetch(calls, { failOn } = {}) {
  return async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (failOn && String(url).includes(failOn)) throw new Error('模拟企业微信故障');
    if (String(url).includes('/gettoken')) {
      return { ok: true, json: async () => ({ errcode: 0, access_token: 'test-token', expires_in: 7200 }) };
    }
    return { ok: true, json: async () => ({ errcode: 0, errmsg: 'ok' }) };
  };
}

function createService(stateRef, fetchImpl, nowValue = () => FIXED_NOW) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wz-notify-'));
  const service = createAlertNotificationService({
    dataDir,
    getState: () => stateRef.current,
    systemAdminNames: '武欣雨,熊光芬',
    publicBaseUrl: 'https://portal.example.test',
    wecom: { corpId: 'corp', agentId: '1000002', secret: 'secret', apiBase: 'https://wecom.mock' },
    fetchImpl,
    now: nowValue,
  });
  return { dataDir, service };
}

test('两周预警计算按物料+部门聚合，超领、积压规则正确且忽略 OA 请购', () => {
  const state = makeState();
  const result = calculatePeriodAlerts(state.data, {
    warnPct: 15,
    periodStart: '2026-12-07',
    periodEnd: '2026-12-20',
  });
  assert.deepEqual(result.months, ['2026-12']);
  assert.equal(result.alerts.length, 3);
  const mask = result.alerts.find((item) => item.materialId === 'm1');
  assert.equal(mask.key, '2026-12-07~2026-12-20|MP IPQC|m1');
  assert.deepEqual(mask.types, ['consumption', 'backlog']);
  assert.equal(mask.dept, 'MP IPQC');
  assert.equal(mask.closing, 20);
  assert.equal(mask.claim, 0);
  assert.equal(mask.ratio, null);
  const gloves = result.alerts.find((item) => item.materialId === 'm2');
  assert.deepEqual(gloves.types, ['backlog']);
  assert.equal(gloves.ratio, 4);
  assert.equal(gloves.excessPct, 300);
  assert.ok(!result.alerts.some((item) => item.materialId === 'm4'));
});

test('调度周期汇总上一个完整两周窗口，周一09:00触发并计算下次时间', () => {
  const config = { intervalWeeks: 2, weekday: 1, time: '09:00' };
  const window = periodWindow(new Date(FIXED_NOW), config);
  assert.equal(window.start, '2026-12-07');
  assert.equal(window.end, '2026-12-20');
  assert.equal(window.dueDate, '2026-12-21');
  assert.equal(window.dueAt, Date.parse('2026-12-21T09:00:00+08:00'));
  assert.equal(nextDueAt(new Date(FIXED_NOW), config, {}), Date.parse('2027-01-04T09:00:00+08:00'));
  assert.equal(nextDueAt(new Date(FIXED_NOW), config, { lastPeriodKey: window.key }), Date.parse('2027-01-04T09:00:00+08:00'));
  assert.equal(nextDueAt(new Date(Date.parse('2026-12-21T00:00:00Z')), config, {}), Date.parse('2026-12-21T09:00:00+08:00'));
  const beforeDue = periodWindow(new Date(Date.parse('2026-12-21T00:00:00Z')), config);
  assert.equal(beforeDue.start, '2026-11-23');
  assert.equal(beforeDue.end, '2026-12-06');
});

test('企业微信客户端缓存 access_token 并按应用消息 textcard 发送', async () => {
  const calls = [];
  const client = createWecomClient({
    corpId: 'corp',
    agentId: '1000002',
    secret: 'secret',
    apiBase: 'https://wecom.mock',
    fetchImpl: mockFetch(calls),
    now: () => FIXED_NOW,
  });
  assert.equal(client.configured, true);
  await client.sendTextCard({ touser: 'u1', title: '测试', description: '内容', url: 'https://portal.example.test' });
  await client.sendTextCard({ touser: 'u2', title: '测试2', description: '内容2', url: 'https://portal.example.test' });
  assert.equal(calls.filter((call) => call.url.includes('/gettoken')).length, 1);
  const sends = calls.filter((call) => call.url.includes('/message/send'));
  assert.equal(sends.length, 2);
  const payload = JSON.parse(sends[0].options.body);
  assert.equal(payload.msgtype, 'textcard');
  assert.equal(payload.agentid, 1000002);
  assert.equal(payload.textcard.btntxt, '查看预警明细');
});

test('预警通知服务：负责人匹配、全量管理员、周期去重、状态回写与复发纳入', async () => {
  const stateRef = { current: makeState() };
  const calls = [];
  const { dataDir, service } = createService(stateRef, mockFetch(calls));
  try {
    const admin = { name: '武欣雨', username: '武欣雨', systemAdmin: true, admin: true, memberId: 'admin' };
    const leaderLab = { name: '实验室负责人', username: 'lab.lead', systemAdmin: false, admin: false, memberId: 'leaderLab' };
    const outsider = { name: '无关人员', username: 'other', systemAdmin: false, admin: false, memberId: 'outsider' };

    await assert.rejects(() => service.getConfig(leaderLab), (error) => error.statusCode === 403);

    const initial = await service.getConfig(admin);
    assert.deepEqual(initial.config.adminMemberIds.sort(), ['admin', 'admin2']);
    await service.saveConfig(admin, {
      enabled: true,
      intervalWeeks: 2,
      weekday: 1,
      time: '09:00',
      warnPct: 15,
      recipientMode: 'assigned_and_admins',
      assignments: {
        QC: ['leaderQc'],
        'MP IPQC': ['leaderMp'],
        实验室: ['leaderLab'],
      },
    });

    const preview = await service.run({ manual: true, dryRun: true, now: FIXED_NOW });
    assert.equal(preview.summary.total, 3);
    assert.equal(preview.summary.consumption, 1);
    assert.equal(preview.summary.backlog, 3);
    const previewByMember = new Map(preview.recipients.map((item) => [item.memberId, item]));
    assert.equal(previewByMember.get('admin').alertCount, 3);
    assert.equal(previewByMember.get('admin2').alertCount, 3);
    assert.equal(previewByMember.get('leaderQc').alertCount, 2);
    assert.equal(previewByMember.get('leaderMp').alertCount, 1);
    assert.equal(previewByMember.get('leaderLab').alertCount, 1);
    const labCard = previewByMember.get('leaderLab').card;
    assert.match(labCard.title, /待处理 1 条/);
    assert.match(labCard.description, /统计周期：2026-12-07 至 2026-12-20/);
    assert.match(labCard.description, /实验室/);
    assert.match(labCard.description, /手套/);
    assert.match(labCard.description, /物品ID m2/);
    assert.match(labCard.description, /库存 40/);
    assert.match(labCard.description, /领用 10/);
    assert.match(labCard.description, /领用比 4\.00/);
    assert.match(labCard.description, /超出比例 300\.0%/);
    assert.match(labCard.url, /\/apps\/wuzhi-trace\/launch\?tab=alerts$/);
    assert.equal(calls.length, 0);

    const firstRun = await service.run({ manual: true, dryRun: false, now: FIXED_NOW });
    assert.equal(firstRun.ok, true);
    assert.equal(firstRun.sent.length, 5);
    assert.equal(calls.filter((call) => call.url.includes('/message/send')).length, 5);
    const secondRun = await service.run({ manual: true, dryRun: false, now: FIXED_NOW });
    assert.equal(secondRun.sent.length, 0);
    assert.equal(calls.filter((call) => call.url.includes('/message/send')).length, 5);

    const scoped = await service.listAlerts(leaderLab);
    assert.equal(scoped.alerts.length, 1);
    assert.equal(scoped.alerts[0].dept, '实验室');
    assert.equal(scoped.alerts[0].canUpdate, true);
    await assert.rejects(
      () => service.updateAlertStatus(outsider, { id: scoped.alerts[0].id, status: 'resolved' }),
      (error) => error.statusCode === 403,
    );
    const resolved = await service.updateAlertStatus(leaderLab, {
      id: scoped.alerts[0].id,
      status: 'resolved',
      note: '已通知领用',
    });
    assert.equal(resolved.alert.status, 'resolved');
    assert.equal(resolved.alert.resolvedBy, '实验室负责人');

    stateRef.current = nextPeriodState();
    const nextRun = await service.run({ manual: true, dryRun: false, now: Date.parse('2027-01-05T01:00:00Z') });
    assert.equal(nextRun.ok, true);
    assert.ok(nextRun.sent.some((item) => item.memberId === 'leaderLab'));
    const adminAlerts = await service.listAlerts(admin);
    const labStored = adminAlerts.alerts.find((item) => item.dept === '实验室' && item.periodStart === '2026-12-21');
    assert.equal(labStored.status, 'pending');
    assert.equal(labStored.closing, resolved.alert.closing);
    assert.deepEqual(labStored.types, resolved.alert.types);
    assert.notEqual(labStored.id, resolved.alert.id);
    const previousLab = adminAlerts.alerts.find((item) => item.id === resolved.alert.id);
    assert.equal(previousLab.status, 'resolved');
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('预警通知服务：未处理历史预警跨周期继续汇总，已处理预警不重复推送', async () => {
  const stateRef = { current: makeState() };
  const calls = [];
  const { dataDir, service } = createService(stateRef, mockFetch(calls));
  try {
    const admin = { name: '武欣雨', username: '武欣雨', systemAdmin: true, admin: true, memberId: 'admin' };
    const leaderLab = { name: '实验室负责人', username: 'lab.lead', systemAdmin: false, admin: false, memberId: 'leaderLab' };
    await service.saveConfig(admin, {
      enabled: true,
      intervalWeeks: 2,
      weekday: 1,
      time: '09:00',
      warnPct: 15,
      recipientMode: 'assigned_and_admins',
      assignments: { QC: ['leaderQc'], 'MP IPQC': ['leaderMp'], 实验室: ['leaderLab'] },
    });
    await service.run({ manual: true, dryRun: false, now: FIXED_NOW });
    const labAlerts = await service.listAlerts(leaderLab);
    await service.updateAlertStatus(leaderLab, {
      id: labAlerts.alerts[0].id,
      status: 'resolved',
      note: '已闭环',
    });

    stateRef.current = makeState();
    stateRef.current.data.purchases = {};
    stateRef.current.data.arrivals = {};
    stateRef.current.data.receipts = {};
    stateRef.current.data.dispatches = {};
    stateRef.current.data.signoffs = {};
    const preview = await service.run({ manual: true, dryRun: true, now: Date.parse('2027-01-05T01:00:00Z') });
    const mpPreview = preview.recipients.find((item) => item.memberId === 'leaderMp');
    assert.ok(mpPreview);
    assert.match(mpPreview.card.description, /原周期 2026-12-07 至 2026-12-20/);
    assert.ok(!preview.recipients.some((item) => item.memberId === 'leaderLab'));
    const nextRun = await service.run({ manual: true, dryRun: false, now: Date.parse('2027-01-05T01:00:00Z') });
    assert.equal(nextRun.ok, true);
    assert.equal(nextRun.summary.total, 2);
    assert.equal(nextRun.summary.pending, 2);
    assert.ok(nextRun.sent.some((item) => item.memberId === 'leaderMp'));
    assert.ok(!nextRun.sent.some((item) => item.memberId === 'leaderLab'));
    const repeated = await service.run({ manual: true, dryRun: true, now: Date.parse('2027-01-05T01:00:00Z') });
    assert.equal(repeated.recipients.length, 0);
    const adminAlerts = await service.listAlerts(admin);
    const pendingScopes = adminAlerts.alerts.filter((item) => item.status === 'pending').map((item) => item.dept).sort();
    assert.deepEqual(pendingScopes, ['MP IPQC', 'QC']);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('接收人范围配置：仅管理员、仅负责人、自定义全量', async () => {
  const stateRef = { current: makeState() };
  const calls = [];
  const { dataDir, service } = createService(stateRef, mockFetch(calls));
  try {
    const admin = { name: '武欣雨', username: '武欣雨', systemAdmin: true, admin: true, memberId: 'admin' };
    const base = {
      enabled: true,
      intervalWeeks: 2,
      weekday: 1,
      time: '09:00',
      warnPct: 15,
      assignments: { QC: ['leaderQc'], 实验室: ['leaderLab'] },
    };
    await service.saveConfig(admin, { ...base, recipientMode: 'admins_only' });
    let preview = await service.run({ manual: true, dryRun: true, now: FIXED_NOW });
    assert.deepEqual(preview.recipients.map((item) => item.memberId).sort(), ['admin', 'admin2']);

    await service.saveConfig(admin, { ...base, recipientMode: 'assigned_only' });
    preview = await service.run({ manual: true, dryRun: true, now: FIXED_NOW });
    assert.ok(!preview.recipients.some((item) => item.memberId === 'admin'));

    await service.saveConfig(admin, { ...base, recipientMode: 'custom', customMemberIds: ['leaderLab'] });
    preview = await service.run({ manual: true, dryRun: true, now: FIXED_NOW });
    assert.deepEqual(preview.recipients.map((item) => item.memberId), ['leaderLab']);
    assert.equal(preview.recipients[0].alertCount, 3);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('定时任务在周一09:05触发一次，本周后续检查不重复推送', async () => {
  const stateRef = { current: makeState() };
  const calls = [];
  const { dataDir, service } = createService(stateRef, mockFetch(calls), () => MONDAY_DUE);
  try {
    const admin = { name: '武欣雨', username: '武欣雨', systemAdmin: true, admin: true, memberId: 'admin' };
    await service.saveConfig(admin, {
      enabled: true,
      intervalWeeks: 2,
      weekday: 1,
      time: '09:00',
      recipientMode: 'admins_only',
      assignments: {},
    });
    const run = await service.run({ scheduled: true, now: MONDAY_DUE });
    assert.equal(run.ok, true);
    assert.equal(run.skipped, undefined);
    assert.ok(run.sent.length >= 1);
    const second = await service.run({ scheduled: true, now: MONDAY_DUE + 5 * 60 * 1000 });
    assert.equal(second.skipped, 'not_due');
    assert.equal(calls.filter((call) => call.url.includes('/message/send')).length, run.sent.length);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('通知服务在企业微信未配置时保存预警但不误发消息', async () => {
  const stateRef = { current: makeState() };
  const calls = [];
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wz-notify-unconfigured-'));
  const service = createAlertNotificationService({
    dataDir,
    getState: () => stateRef.current,
    systemAdminNames: '武欣雨,熊光芬',
    fetchImpl: mockFetch(calls),
    now: () => FIXED_NOW,
  });
  try {
    const admin = { name: '武欣雨', username: '武欣雨', systemAdmin: true, admin: true, memberId: 'admin' };
    await service.saveConfig(admin, { enabled: true, recipientMode: 'admins_only' });
    const result = await service.run({ manual: true, dryRun: false, now: FIXED_NOW });
    assert.equal(result.ok, false);
    assert.match(result.error, /企业微信应用未配置/);
    assert.equal(calls.length, 0);
    const alerts = await service.listAlerts(admin);
    assert.equal(alerts.alerts.length, 3);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
