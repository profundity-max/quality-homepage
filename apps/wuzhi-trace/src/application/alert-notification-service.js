'use strict';

const crypto = require('node:crypto');
const { createNotificationStore } = require('./notification-store');
const { createWecomClient } = require('./wecom-client');
const { normalizeAdminNames } = require('./identity');
const {
  DEPARTMENT_TREE,
  DEPARTMENT_ORDER,
  calculatePeriodAlerts,
  scopeAncestors,
} = require('../domain/alert-calculator');

const ANCHOR_DATE = '2026-01-05';
const ALLOWED_INTERVALS = new Set([1, 2, 4]);
const ALLOWED_RECIPIENT_MODES = new Set([
  'assigned_and_admins',
  'admins_only',
  'assigned_only',
  'custom',
]);
const VALID_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const SCHEDULE_GRACE_MS = 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function pad(value) {
  return String(value).padStart(2, '0');
}

function localDateText(date) {
  const source = date instanceof Date ? date : new Date(date);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(source).filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function dateToUtc(text) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text || ''));
  if (!match) return NaN;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function addDays(text, days) {
  const date = new Date(dateToUtc(text) + Number(days) * 86400000);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function normalizeTime(value) {
  const text = String(value || '').trim();
  return VALID_TIME.test(text) ? text : '09:00';
}

function normalizeIntervalWeeks(value) {
  const number = Number(value);
  return ALLOWED_INTERVALS.has(number) ? number : 2;
}

function normalizeWeekday(value) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= 7 ? number : 1;
}

function normalizeWarnPct(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.min(100, number)) : 15;
}

function normalizeRecipientMode(value) {
  const text = String(value || '').trim();
  return ALLOWED_RECIPIENT_MODES.has(text) ? text : 'assigned_and_admins';
}

function periodWindow(now, config = {}, anchor = ANCHOR_DATE) {
  const intervalWeeks = normalizeIntervalWeeks(config.intervalWeeks);
  const spanDays = intervalWeeks * 7;
  const nowDate = now instanceof Date ? now : new Date(now);
  const nowMs = nowDate.getTime();
  const weekday = normalizeWeekday(config.weekday);
  const time = normalizeTime(config.time);
  const weekdayOffset = (weekday - 1 + 7) % 7;
  const anchorDueDate = addDays(anchor, weekdayOffset);
  const bucket = Math.floor(
    (dateToUtc(localDateText(nowDate)) - dateToUtc(anchorDueDate)) / (spanDays * DAY_MS),
  );
  let dueDate = addDays(anchorDueDate, bucket * spanDays);
  let dueAt = Date.parse(`${dueDate}T${time}:00+08:00`);
  if (dueAt > nowMs) {
    dueDate = addDays(dueDate, -spanDays);
    dueAt = Date.parse(`${dueDate}T${time}:00+08:00`);
  }
  const start = addDays(dueDate, -spanDays);
  const end = addDays(dueDate, -1);
  return {
    intervalWeeks,
    weekday,
    time,
    start,
    end,
    key: `${start}~${end}`,
    dueDate,
    dueAt,
    months: [...new Set([start.slice(0, 7), end.slice(0, 7)])],
  };
}

function nextDueAt(now, config, schedule = {}) {
  const current = periodWindow(now, config);
  const nowMs = new Date(now).getTime();
  if (schedule.lastPeriodKey !== current.key && nowMs < current.dueAt + SCHEDULE_GRACE_MS) {
    return current.dueAt;
  }
  return current.dueAt + current.intervalWeeks * 7 * DAY_MS;
}

function collectionValues(collection) {
  if (!collection) return [];
  return Array.isArray(collection) ? collection : Object.values(collection);
}

function memberList(state) {
  return collectionValues(state && state.data && state.data.members);
}

function memberMap(state) {
  return new Map(memberList(state).map((member) => [member.id, member]));
}

function memberWecomId(member) {
  return String(member && (member.wecomUserId || member.username) || '').trim();
}

function autoAdminMemberIds(state, systemAdminNames) {
  const names = normalizeAdminNames(systemAdminNames || '武欣雨,熊光芬');
  const members = memberList(state).filter((member) => member.enabled !== false);
  const ids = [];
  for (const name of names) {
    const normalized = String(name || '').trim().toLowerCase();
    const matched = members.find((member) => String(member.username || '').trim().toLowerCase() === normalized)
      || members.find((member) => String(member.name || '').trim().toLowerCase() === normalized);
    if (matched && !ids.includes(matched.id)) ids.push(matched.id);
  }
  return ids;
}

function uniqueExistingIds(value, members) {
  const memberIds = new Set(members.map((member) => member.id));
  return [...new Set((Array.isArray(value) ? value : []).map((item) => String(item || '').trim()))]
    .filter((id) => id && memberIds.has(id));
}

function sanitizeAssignments(value, members) {
  const result = {};
  const memberIds = new Set(members.map((member) => member.id));
  if (!value || typeof value !== 'object') return result;
  for (const [rawScope, rawIds] of Object.entries(value)) {
    const scope = String(rawScope || '').trim();
    if (!scope || scope.length > 100) continue;
    const ids = [...new Set((Array.isArray(rawIds) ? rawIds : []).map((item) => String(item || '').trim()))]
      .filter((id) => id && memberIds.has(id));
    if (ids.length) result[scope] = ids;
  }
  return result;
}

function effectiveConfig(rawConfig, state, systemAdminNames) {
  const config = rawConfig && typeof rawConfig === 'object' ? rawConfig : {};
  const members = memberList(state);
  const configuredAdmins = uniqueExistingIds(config.adminMemberIds, members);
  const adminMemberIds = configuredAdmins.length
    ? configuredAdmins
    : autoAdminMemberIds(state, systemAdminNames);
  return {
    enabled: Boolean(config.enabled),
    intervalWeeks: normalizeIntervalWeeks(config.intervalWeeks),
    weekday: normalizeWeekday(config.weekday),
    time: normalizeTime(config.time),
    warnPct: normalizeWarnPct(config.warnPct),
    recipientMode: normalizeRecipientMode(config.recipientMode),
    adminMemberIds,
    customMemberIds: uniqueExistingIds(config.customMemberIds, members),
    assignments: sanitizeAssignments(config.assignments, members),
    updatedAt: Number(config.updatedAt) || 0,
    updatedBy: String(config.updatedBy || ''),
  };
}

function normalizeIncomingConfig(input, state, systemAdminNames, currentConfig, identity, nowMs) {
  const source = input && typeof input === 'object' ? input : {};
  const members = memberList(state);
  const existing = effectiveConfig(currentConfig, state, systemAdminNames);
  const intervalWeeks = source.intervalWeeks == null ? existing.intervalWeeks : Number(source.intervalWeeks);
  if (!ALLOWED_INTERVALS.has(intervalWeeks)) throw Object.assign(new Error('推送频率仅支持每周、每两周或每四周'), { statusCode: 400 });
  const weekday = source.weekday == null ? existing.weekday : Number(source.weekday);
  if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) throw Object.assign(new Error('推送星期必须为周一至周日'), { statusCode: 400 });
  const time = source.time == null ? existing.time : String(source.time || '').trim();
  if (!VALID_TIME.test(time)) throw Object.assign(new Error('推送时间格式必须为 HH:mm'), { statusCode: 400 });
  const warnPct = source.warnPct == null ? existing.warnPct : normalizeWarnPct(source.warnPct);
  const recipientMode = normalizeRecipientMode(source.recipientMode == null ? existing.recipientMode : source.recipientMode);
  const configuredAdmins = uniqueExistingIds(source.adminMemberIds == null ? existing.adminMemberIds : source.adminMemberIds, members);
  return {
    enabled: source.enabled == null ? existing.enabled : Boolean(source.enabled),
    intervalWeeks,
    weekday,
    time,
    warnPct,
    recipientMode,
    adminMemberIds: configuredAdmins.length ? configuredAdmins : autoAdminMemberIds(state, systemAdminNames),
    customMemberIds: uniqueExistingIds(source.customMemberIds == null ? existing.customMemberIds : source.customMemberIds, members),
    assignments: sanitizeAssignments(source.assignments == null ? existing.assignments : source.assignments, members),
    updatedAt: nowMs,
    updatedBy: String(identity && identity.name || ''),
  };
}

function formatQty(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0';
  return Number.isInteger(number) ? number.toLocaleString('en-US') : number.toFixed(2).replace(/\.?0+$/, '');
}

function formatType(types) {
  return (types || []).map((type) => type === 'consumption' ? '超领' : '积压').join('、') || '—';
}

function formatRatio(alert) {
  if (Number(alert.claim) > 0) return (Number(alert.closing) / Number(alert.claim)).toFixed(2);
  return Number(alert.claim) === 0 && Number(alert.closing) > 0 ? '无领用' : '—';
}

function formatExcess(alert) {
  if (Number(alert.claim) > 0) return `${(((Number(alert.closing) - Number(alert.claim)) / Number(alert.claim)) * 100).toFixed(1)}%`;
  return Number(alert.claim) === 0 && Number(alert.closing) > 0 ? '无领用' : '—';
}

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));
}

function truncateUtf8(text, maxBytes) {
  let result = '';
  let bytes = 0;
  for (const char of String(text || '')) {
    const size = Buffer.byteLength(char, 'utf8');
    if (bytes + size > maxBytes) break;
    result += char;
    bytes += size;
  }
  return result;
}

function alertSnapshot(alert) {
  return {
    closing: Number(alert.closing) || 0,
    claim: Number(alert.claim) || 0,
    consumption: Number(alert.consumption) || 0,
    types: [...(alert.types || [])].sort(),
  };
}

function sameSnapshot(left, right) {
  if (!left || !right) return false;
  return JSON.stringify(alertSnapshot(left)) === JSON.stringify(alertSnapshot(right));
}

function alertIdFor(key) {
  return `al_${crypto.createHash('sha1').update(String(key)).digest('hex').slice(0, 16)}`;
}

function alertLink(publicBaseUrl) {
  const base = String(publicBaseUrl || 'http://quality-server.local:8080').replace(/\/+$/, '');
  return `${base}/apps/wuzhi-trace/launch?tab=alerts`;
}

function buildTextCard({ alertList, period, pendingCount, publicBaseUrl }) {
  const consumptionCount = alertList.filter((item) => item.types.includes('consumption')).length;
  const backlogCount = alertList.filter((item) => item.types.includes('backlog')).length;
  const header = `<div class="gray">统计周期：${escapeHtml(period.start)} 至 ${escapeHtml(period.end)}｜超领 ${consumptionCount} 条｜积压 ${backlogCount} 条｜待处理 ${pendingCount} 条</div>`;
  const footerTotal = `<div class="gray">共 ${alertList.length} 条，点击查看全部预警明细并处理</div>`;
  let description = header;
  let included = 0;
  const maxBytes = 500;
  for (const alert of alertList) {
    const carriedPeriod = alert.carriedOver && alert.periodStart && alert.periodEnd
      ? `｜原周期 ${escapeHtml(alert.periodStart)} 至 ${escapeHtml(alert.periodEnd)}`
      : '';
    const line = `<div class="normal">${included + 1}.[${escapeHtml(formatType(alert.types))}] ${escapeHtml(alert.dept)}｜${escapeHtml(alert.materialName)}｜物品ID ${escapeHtml(alert.materialId || '—')}｜库存 ${escapeHtml(formatQty(alert.closing))}｜领用 ${escapeHtml(formatQty(alert.claim))}｜领用比 ${escapeHtml(formatRatio(alert))}｜超出比例 ${escapeHtml(formatExcess(alert))}${carriedPeriod}</div>`;
    const remaining = alertList.length - included - 1;
    const footer = remaining > 0
      ? `<div class="gray">共 ${alertList.length} 条，另有 ${remaining} 条，点击查看全部预警明细并处理</div>`
      : footerTotal;
    if (Buffer.byteLength(description + line + footer, 'utf8') > maxBytes && included > 0) break;
    description += line;
    included += 1;
  }
  const remaining = alertList.length - included;
  description += remaining > 0
    ? `<div class="gray">共 ${alertList.length} 条，另有 ${remaining} 条，点击查看全部预警明细并处理</div>`
    : footerTotal;
  if (Buffer.byteLength(description, 'utf8') > maxBytes) {
    description = truncateUtf8(description.replace(/<[^>]+>/g, ''), maxBytes - 12);
  }
  return {
    title: `库存预警汇总（待处理 ${pendingCount} 条）`,
    description,
    url: alertLink(publicBaseUrl),
    btntxt: '查看预警明细',
    included,
    total: alertList.length,
  };
}

function currentAlerts(state, config, nowDate) {
  const period = periodWindow(nowDate, config);
  const calculated = calculatePeriodAlerts(state.data, {
    warnPct: config.warnPct,
    periodStart: period.start,
    periodEnd: period.end,
  });
  return { period, alerts: calculated.alerts, months: calculated.months };
}

function overlayState(alert, stored, nowMs) {
  const existing = stored || {};
  const snapshot = alertSnapshot(alert);
  const wasResolved = existing.status === 'resolved';
  const resolvedUnchanged = wasResolved && sameSnapshot(existing.resolvedSnapshot, snapshot);
  return {
    ...alert,
    id: alertIdFor(alert.key),
    status: resolvedUnchanged ? 'resolved' : 'pending',
    resolvedAt: resolvedUnchanged ? Number(existing.resolvedAt) || 0 : 0,
    resolvedBy: resolvedUnchanged ? String(existing.resolvedBy || '') : '',
    resolveNote: resolvedUnchanged ? String(existing.resolveNote || '') : '',
    resolvedSnapshot: resolvedUnchanged ? existing.resolvedSnapshot : null,
    firstSeenAt: Number(existing.firstSeenAt) || nowMs,
    lastSeenAt: nowMs,
    lastPushedAt: Number(existing.lastPushedAt) || 0,
    pushCount: Number(existing.pushCount) || 0,
    history: Array.isArray(existing.history) ? existing.history : [],
    resolvedUnchanged,
  };
}

function scopesForMember(memberId, config) {
  const ids = String(memberId || '');
  if (!ids) return [];
  return Object.entries(config.assignments || {})
    .filter(([, memberIds]) => Array.isArray(memberIds) && memberIds.includes(ids))
    .map(([scope]) => scope);
}

function alertMatchesScopes(alert, scopes) {
  if (!scopes.length) return false;
  const ancestors = scopeAncestors(alert.dept);
  return ancestors.some((scope) => scopes.includes(scope));
}

function alertMaterialScopeKey(alert) {
  return `${String(alert && alert.dept || '')}|${String(alert && alert.materialId || '')}`;
}

function carryoverPendingAlerts(stored, currentAlerts, state) {
  const currentScopes = new Set(currentAlerts.map(alertMaterialScopeKey));
  const materialIds = new Set(collectionValues(state && state.data && state.data.materials).map((item) => item.id));
  const latestByScope = new Map();
  for (const [id, raw] of Object.entries((stored && stored.alerts) || {})) {
    if (!raw || typeof raw !== 'object') continue;
    if (!materialIds.has(raw.materialId)) continue;
    const scopeKey = alertMaterialScopeKey(raw);
    if (!scopeKey || scopeKey === '|' || currentScopes.has(scopeKey)) continue;
    const item = { ...raw, id: String(raw.id || id) };
    const existing = latestByScope.get(scopeKey);
    if (!existing
      || String(item.periodEnd || '').localeCompare(String(existing.periodEnd || '')) > 0
      || String(item.lastSeenAt || '').localeCompare(String(existing.lastSeenAt || '')) > 0) {
      latestByScope.set(scopeKey, item);
    }
  }
  return [...latestByScope.values()]
    .filter((alert) => alert.status !== 'resolved')
    .map((alert) => ({
      ...alert,
      status: 'pending',
      carriedOver: true,
      resolvedAt: 0,
      resolvedBy: '',
      resolveNote: '',
      resolvedSnapshot: null,
    }));
}

function canManage(identity) {
  return Boolean(identity && (identity.systemAdmin || identity.admin));
}

function canConfigure(identity) {
  return Boolean(identity && identity.systemAdmin);
}

function canUpdateAlert(identity, alert, config) {
  if (canManage(identity)) return true;
  if (!identity || !identity.memberId) return false;
  const memberScopes = scopesForMember(identity.memberId, config);
  return alertMatchesScopes(alert, memberScopes);
}

function publicMember(member, adminMemberIds) {
  return {
    id: member.id,
    name: member.name || '',
    username: member.username || '',
    wecomUserId: member.wecomUserId || '',
    role: member.role || '',
    dept: member.dept || '',
    regions: Array.isArray(member.regions) ? member.regions : (member.region ? [member.region] : []),
    enabled: member.enabled !== false,
    isAdmin: adminMemberIds.includes(member.id),
    wecomBound: Boolean(memberWecomId(member)),
  };
}

function publicAlert(alert, identity, config) {
  return {
    id: alert.id,
    key: alert.key,
    month: alert.month,
    periodStart: alert.periodStart || '',
    periodEnd: alert.periodEnd || '',
    dept: alert.dept,
    topDept: alert.topDept || '',
    materialId: alert.materialId || '',
    materialCode: alert.materialCode || '',
    materialName: alert.materialName || '',
    materialSpec: alert.materialSpec || '',
    unit: alert.unit || '',
    types: alert.types || [],
    typeLabels: (alert.types || []).map((type) => type === 'consumption' ? '超领' : '积压'),
    opening: Number(alert.opening) || 0,
    purchase: Number(alert.purchase) || 0,
    receipts: Number(alert.receipts) || 0,
    consumption: Number(alert.consumption) || 0,
    claim: Number(alert.claim) || 0,
    closing: Number(alert.closing) || 0,
    ratio: alert.ratio,
    excessPct: alert.excessPct,
    reasons: Array.isArray(alert.reasons) ? alert.reasons : [],
    status: alert.status || 'pending',
    resolvedAt: Number(alert.resolvedAt) || 0,
    resolvedBy: alert.resolvedBy || '',
    resolveNote: alert.resolveNote || '',
    firstSeenAt: Number(alert.firstSeenAt) || 0,
    lastSeenAt: Number(alert.lastSeenAt) || 0,
    lastPushedAt: Number(alert.lastPushedAt) || 0,
    pushCount: Number(alert.pushCount) || 0,
    carriedOver: Boolean(alert.carriedOver),
    history: Array.isArray(alert.history) ? alert.history.slice(-30) : [],
    canUpdate: canUpdateAlert(identity, alert, config),
  };
}

function createAlertNotificationService({
  dataDir,
  getState,
  systemAdminNames = '武欣雨,熊光芬',
  publicBaseUrl = 'http://quality-server.local:8080',
  wecom = {},
  fetchImpl,
  now = () => Date.now(),
}) {
  const store = createNotificationStore({ dataDir, now: () => new Date(now()) });
  const wecomClient = createWecomClient({ ...wecom, fetchImpl, now });
  let mutationQueue = Promise.resolve();

  function withLock(task) {
    const run = mutationQueue.then(task, task);
    mutationQueue = run.then(() => null, () => null);
    return run;
  }

  function currentState() {
    return getState();
  }

  function configFor(state, stored) {
    return effectiveConfig(stored && stored.config, state, systemAdminNames);
  }

  function buildPlan(state, stored, config, nowDate) {
    const nowMs = nowDate.getTime();
    const { period, alerts, months } = currentAlerts(state, config, nowDate);
    const currentMap = new Map(alerts.map((alert) => [alert.id || alertIdFor(alert.key), overlayState(alert, stored.alerts[alertIdFor(alert.key)], nowMs)]));
    const currentAlertsWithIds = [...currentMap.values()];
    const carryover = carryoverPendingAlerts(stored, currentAlertsWithIds, state);
    const notificationAlerts = [...currentAlertsWithIds, ...carryover];
    const eligible = [
      ...currentAlertsWithIds.filter((alert) => !alert.resolvedUnchanged),
      ...carryover,
    ];
    const allMembers = memberMap(state);
    const adminIds = config.adminMemberIds.filter((id) => allMembers.has(id));
    const customIds = config.customMemberIds.filter((id) => allMembers.has(id));
    const recipientMap = new Map();
    const ensureRecipient = (memberId, allAlerts = false) => {
      const member = allMembers.get(memberId);
      if (!member || member.enabled === false) return null;
      if (!recipientMap.has(memberId)) recipientMap.set(memberId, { member, allAlerts, alerts: [] });
      const recipient = recipientMap.get(memberId);
      if (allAlerts) recipient.allAlerts = true;
      return recipient;
    };

    if (config.recipientMode === 'assigned_and_admins' || config.recipientMode === 'admins_only') {
      for (const id of adminIds) ensureRecipient(id, true);
    }
    if (config.recipientMode === 'custom') {
      for (const id of customIds) ensureRecipient(id, true);
    }
    if (config.recipientMode === 'assigned_and_admins' || config.recipientMode === 'assigned_only') {
      for (const alert of eligible) {
        const scopes = scopeAncestors(alert.dept);
        for (const scope of scopes) {
          for (const memberId of config.assignments[scope] || []) ensureRecipient(memberId, false);
        }
      }
    }

    const recipients = [];
    const skipped = [];
    for (const recipient of recipientMap.values()) {
      const sourceAlerts = recipient.allAlerts ? eligible : eligible.filter((alert) => alertMatchesScopes(alert, scopesForMember(recipient.member.id, config)));
      const pendingAlerts = sourceAlerts.filter((alert) => {
        const deliveryKey = `${alert.id}|${recipient.member.id}|${period.key}`;
        return !stored.deliveries[deliveryKey];
      });
      if (!pendingAlerts.length) continue;
      const wecomId = memberWecomId(recipient.member);
      const sortedAlerts = pendingAlerts.slice().sort((left, right) =>
        String(left.month).localeCompare(String(right.month))
        || DEPARTMENT_ORDER.indexOf(left.dept) - DEPARTMENT_ORDER.indexOf(right.dept)
        || String(left.materialName).localeCompare(String(right.materialName), 'zh-CN')
      );
      if (!wecomId) {
        skipped.push({
          memberId: recipient.member.id,
          name: recipient.member.name || '',
          reason: '未配置企业微信 UserID 或品集账号',
          alertCount: sortedAlerts.length,
        });
        continue;
      }
      const pendingCount = sortedAlerts.filter((alert) => alert.status === 'pending').length;
      const card = buildTextCard({ alertList: sortedAlerts, period, pendingCount, publicBaseUrl });
      recipients.push({
        member: recipient.member,
        wecomId,
        alerts: sortedAlerts.map((alert) => ({ id: alert.id, key: alert.key, month: alert.month, dept: alert.dept, materialId: alert.materialId, materialName: alert.materialName, types: alert.types, status: alert.status })),
        deliveryKeys: sortedAlerts.map((alert) => `${alert.id}|${recipient.member.id}|${period.key}`),
        pendingCount,
        card,
      });
    }

    const settledAlerts = new Map();
    for (const alert of currentAlertsWithIds) settledAlerts.set(alert.id, alert);
    for (const [id, storedAlert] of Object.entries(stored.alerts || {})) {
      if (!settledAlerts.has(id)) {
        // 历史预警仍可在预警中心查看，但不进入本轮推送。
        settledAlerts.set(id, storedAlert);
      }
    }
    const consumptionCount = notificationAlerts.filter((alert) => (alert.types || []).includes('consumption')).length;
    const backlogCount = notificationAlerts.filter((alert) => (alert.types || []).includes('backlog')).length;
    const pendingCount = notificationAlerts.filter((alert) => alert.status === 'pending').length;
    return {
      nowMs,
      period,
      months,
      alerts: currentAlertsWithIds,
      carryover,
      allAlerts: [...settledAlerts.values()],
      eligible,
      recipients,
      skipped,
      summary: {
        total: notificationAlerts.length,
        eligible: eligible.length,
        pending: pendingCount,
        consumption: consumptionCount,
        backlog: backlogCount,
        recipients: recipients.length,
        skippedRecipients: skipped.length,
      },
    };
  }

  function runRecord(plan, nowMs, status, extra = {}) {
    return {
      id: `run_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      at: nowMs,
      status,
      dryRun: Boolean(extra.dryRun),
      periodStart: plan.period.start,
      periodEnd: plan.period.end,
      periodKey: plan.period.key,
      summary: plan.summary,
      sent: extra.sent || 0,
      failed: extra.failed || 0,
      skipped: extra.skipped || 0,
      errors: extra.errors || [],
      recipients: (plan.recipients || []).map((recipient) => ({
        memberId: recipient.member.id,
        name: recipient.member.name || '',
        alertCount: recipient.alerts.length,
        pendingCount: recipient.pendingCount,
      })),
      skippedRecipients: plan.skipped || [],
    };
  }

  async function getConfig(identity) {
    if (!canConfigure(identity)) throw Object.assign(new Error('仅系统管理员可查看预警推送配置'), { statusCode: 403 });
    const stored = store.load();
    const state = currentState();
    const config = configFor(state, stored);
    const members = memberList(state);
    return {
      ok: true,
      config,
      members: members
        .filter((member) => member.enabled !== false)
        .sort((left, right) => String(left.name || '').localeCompare(String(right.name || ''), 'zh-CN'))
        .map((member) => publicMember(member, config.adminMemberIds)),
      departmentTree: DEPARTMENT_TREE,
      departmentOrder: DEPARTMENT_ORDER,
      wecom: {
        configured: wecomClient.configured,
        publicBaseUrl: String(publicBaseUrl || '').replace(/\/+$/, ''),
      },
      schedule: {
        lastPeriodKey: stored.schedule.lastPeriodKey || '',
        lastScheduledAt: Number(stored.schedule.lastScheduledAt) || 0,
        lastAttemptAt: Number(stored.schedule.lastAttemptAt) || 0,
        lastError: stored.schedule.lastError || '',
        nextDueAt: nextDueAt(now(), config, stored.schedule),
        currentPeriod: periodWindow(now(), config),
      },
      runs: (stored.runs || []).slice(-20).reverse(),
      canConfigure: canConfigure(identity),
    };
  }

  async function saveConfig(identity, payload) {
    if (!canConfigure(identity)) throw Object.assign(new Error('仅系统管理员可修改预警推送配置'), { statusCode: 403 });
    return withLock(async () => {
      const stored = store.load();
      const state = currentState();
      const nextConfig = normalizeIncomingConfig(payload, state, systemAdminNames, stored.config, identity, now());
      const next = {
        ...stored,
        config: nextConfig,
      };
      store.save(next);
      store.appendAudit({ actor: identity.name || '', action: 'config.update', detail: { enabled: nextConfig.enabled, intervalWeeks: nextConfig.intervalWeeks, weekday: nextConfig.weekday, time: nextConfig.time, recipientMode: nextConfig.recipientMode } });
      return getConfig(identity);
    });
  }

  async function listAlerts(identity, filters = {}) {
    const stored = store.load();
    const state = currentState();
    const config = configFor(state, stored);
    const nowDate = new Date(now());
    const current = currentAlerts(state, config, nowDate);
    const nowMs = nowDate.getTime();
    const merged = new Map();
    for (const alert of current.alerts) {
      const id = alertIdFor(alert.key);
      merged.set(id, publicAlert(overlayState(alert, stored.alerts[id], nowMs), identity, config));
    }
    for (const [id, item] of Object.entries(stored.alerts || {})) {
      if (merged.has(id)) continue;
      merged.set(id, publicAlert({ ...item, id }, identity, config));
    }
    let alerts = [...merged.values()];
    const admin = canManage(identity);
    if (!admin) {
      const memberScopes = scopesForMember(identity && identity.memberId, config);
      alerts = alerts.filter((alert) => alertMatchesScopes(alert, memberScopes) || alert.canUpdate);
    }
    if (filters.status) alerts = alerts.filter((alert) => alert.status === filters.status);
    if (filters.type) alerts = alerts.filter((alert) => (alert.types || []).includes(filters.type));
    if (filters.dept) alerts = alerts.filter((alert) => alert.dept === filters.dept);
    if (filters.month) alerts = alerts.filter((alert) => alert.month === filters.month);
    alerts.sort((left, right) =>
      (left.status === 'pending' ? 0 : 1) - (right.status === 'pending' ? 0 : 1)
      || String(right.month).localeCompare(String(left.month))
      || String(left.dept).localeCompare(String(right.dept), 'zh-CN')
      || String(left.materialName).localeCompare(String(right.materialName), 'zh-CN')
    );
    const summary = {
      total: alerts.length,
      pending: alerts.filter((alert) => alert.status === 'pending').length,
      resolved: alerts.filter((alert) => alert.status === 'resolved').length,
      consumption: alerts.filter((alert) => alert.types.includes('consumption')).length,
      backlog: alerts.filter((alert) => alert.types.includes('backlog')).length,
      currentPeriod: current.period,
      lastScheduledAt: Number(stored.schedule.lastScheduledAt) || 0,
    };
    return {
      ok: true,
      alerts,
      summary,
      filters: {
        status: filters.status || '',
        type: filters.type || '',
        dept: filters.dept || '',
        month: filters.month || '',
      },
      canManage: admin,
      canConfigure: canConfigure(identity),
      myScopes: scopesForMember(identity && identity.memberId, config),
      period: current.period,
    };
  }

  async function updateAlertStatus(identity, payload) {
    const id = String(payload && payload.id || '').trim();
    const status = String(payload && payload.status || '').trim();
    if (!id || !['pending', 'resolved'].includes(status)) {
      throw Object.assign(new Error('预警状态只能为待处理或已处理'), { statusCode: 400 });
    }
    return withLock(async () => {
      const stored = store.load();
      const state = currentState();
      const config = configFor(state, stored);
      const nowDate = new Date(now());
      const current = currentAlerts(state, config, nowDate);
      const currentMatch = current.alerts.find((alert) => alertIdFor(alert.key) === id);
      const existing = stored.alerts[id] || null;
      const base = currentMatch
        ? overlayState(currentMatch, existing, nowDate.getTime())
        : existing;
      if (!base) throw Object.assign(new Error('预警记录不存在'), { statusCode: 404 });
      if (!canUpdateAlert(identity, base, config)) throw Object.assign(new Error('仅管理员或对应部门/区域负责人可处理该预警'), { statusCode: 403 });
      const note = String(payload && payload.note || '').trim().slice(0, 300);
      const previousStatus = base.status || 'pending';
      const history = Array.isArray(base.history) ? base.history.slice() : [];
      const updated = {
        ...base,
        id,
        status,
        updatedAt: nowDate.getTime(),
        updatedBy: String(identity && identity.name || ''),
        resolvedAt: status === 'resolved' ? nowDate.getTime() : 0,
        resolvedBy: status === 'resolved' ? String(identity && identity.name || '') : '',
        resolveNote: status === 'resolved' ? note : '',
        resolvedSnapshot: status === 'resolved' ? alertSnapshot(base) : null,
        history,
      };
      if (previousStatus !== status || note) {
        history.push({
          at: nowDate.getTime(),
          by: String(identity && identity.name || ''),
          from: previousStatus,
          to: status,
          note,
        });
      }
      updated.history = history.slice(-60);
      const next = { ...stored, alerts: { ...stored.alerts, [id]: updated } };
      store.save(next);
      store.appendAudit({ actor: identity.name || '', action: 'alert.status', detail: { id, from: previousStatus, to: status, note } });
      return { ok: true, alert: publicAlert(updated, identity, config) };
    });
  }

  async function run(options = {}) {
    const scheduled = Boolean(options.scheduled);
    const manual = Boolean(options.manual);
    const dryRun = Boolean(options.dryRun);
    const nowDate = options.now ? new Date(options.now) : new Date(now());
    return withLock(async () => {
      const stored = store.load();
      const state = currentState();
      const config = configFor(state, stored);
      if (!config.enabled && !manual) {
        return { ok: true, skipped: 'disabled', reason: '预警自动推送未启用', dryRun, period: periodWindow(nowDate, config) };
      }
      const plan = buildPlan(state, stored, config, nowDate);
      if (dryRun) {
        return {
          ok: true,
          dryRun: true,
          period: plan.period,
          summary: plan.summary,
          recipients: plan.recipients.map((recipient) => ({
            memberId: recipient.member.id,
            name: recipient.member.name || '',
            wecomId: recipient.wecomId,
            alertCount: recipient.alerts.length,
            pendingCount: recipient.pendingCount,
            card: recipient.card,
          })),
          skippedRecipients: plan.skipped,
        };
      }
      if (scheduled) {
        const current = periodWindow(nowDate, config);
        if (stored.schedule.lastPeriodKey === current.key || nowDate.getTime() < current.dueAt) {
          return { ok: true, skipped: 'not_due', period: current, nextDueAt: nextDueAt(nowDate, config, stored.schedule) };
        }
        if (nowDate.getTime() - current.dueAt > SCHEDULE_GRACE_MS) {
          const next = { ...stored, schedule: { ...stored.schedule, lastPeriodKey: current.key, lastError: '错过本周期推送窗口，等待下一周期' } };
          store.save(next);
          return { ok: true, skipped: 'missed_window', period: current, nextDueAt: nextDueAt(nowDate, config, next.schedule) };
        }
        if (Number(stored.schedule.lastAttemptAt) && nowDate.getTime() - Number(stored.schedule.lastAttemptAt) < 15 * 60 * 1000 && stored.schedule.lastError) {
          return { ok: true, skipped: 'retry_wait', period: current, lastError: stored.schedule.lastError };
        }
      }
      const nowMs = nowDate.getTime();
      if (!wecomClient.configured) {
        const runInfo = runRecord(plan, nowMs, 'skipped_not_configured', { errors: ['企业微信应用未配置（需 WZ_WECOM_CORP_ID / WZ_WECOM_AGENT_ID / WZ_WECOM_CORP_SECRET）'] });
        const next = {
          ...stored,
          alerts: Object.fromEntries(plan.allAlerts.map((alert) => [alert.id, alert])),
          runs: [...stored.runs, runInfo].slice(-100),
          schedule: scheduled
            ? { ...stored.schedule, lastPeriodKey: plan.period.key, lastAttemptAt: nowMs, lastError: runInfo.errors[0] }
            : stored.schedule,
        };
        store.save(next);
        return { ok: false, error: runInfo.errors[0], run: runInfo, period: plan.period, summary: plan.summary };
      }

      const sent = [];
      const failed = [];
      const deliveries = { ...stored.deliveries };
      const alertUpdates = new Map(plan.allAlerts.map((alert) => [alert.id, { ...alert }]));
      for (const recipient of plan.recipients) {
        try {
          await wecomClient.sendTextCard({
            touser: recipient.wecomId,
            ...recipient.card,
          });
          sent.push({
            memberId: recipient.member.id,
            name: recipient.member.name || '',
            wecomId: recipient.wecomId,
            alertCount: recipient.alerts.length,
            pendingCount: recipient.pendingCount,
          });
          for (const key of recipient.deliveryKeys) deliveries[key] = nowMs;
          for (const alert of recipient.alerts) {
            const currentAlert = alertUpdates.get(alert.id);
            if (currentAlert) {
              currentAlert.lastPushedAt = nowMs;
              currentAlert.pushCount = (Number(currentAlert.pushCount) || 0) + 1;
            }
          }
        } catch (error) {
          failed.push({
            memberId: recipient.member.id,
            name: recipient.member.name || '',
            error: error && error.message ? error.message : String(error),
          });
        }
      }
      const runInfo = runRecord(plan, nowMs, failed.length ? 'partial_failure' : 'sent', {
        sent: sent.length,
        failed: failed.length,
        skipped: plan.skipped.length,
        errors: failed.map((item) => `${item.name || item.memberId}：${item.error}`),
      });
      runInfo.sentRecipients = sent;
      runInfo.failedRecipients = failed;
      const nextAlerts = { ...stored.alerts };
      for (const [id, alert] of alertUpdates) nextAlerts[id] = alert;
      const next = {
        ...stored,
        alerts: nextAlerts,
        deliveries,
        runs: [...stored.runs, runInfo].slice(-100),
        schedule: scheduled
          ? (failed.length
            ? { ...stored.schedule, lastAttemptAt: nowMs, lastError: runInfo.errors.join('；') }
            : { ...stored.schedule, lastPeriodKey: plan.period.key, lastScheduledAt: nowMs, lastError: '' })
          : stored.schedule,
      };
      store.save(next);
      store.appendAudit({
        actor: options.actor || 'scheduler',
        action: options.manual ? 'run.manual' : 'run.scheduled',
        detail: { period: plan.period.key, sent: sent.length, failed: failed.length, alerts: plan.summary.total },
      });
      return {
        ok: failed.length === 0,
        dryRun: false,
        period: plan.period,
        summary: plan.summary,
        sent,
        failed,
        skippedRecipients: plan.skipped,
        run: runInfo,
      };
    });
  }

  function startScheduler(intervalMs = 60000) {
    const timer = setInterval(() => {
      run({ scheduled: true, manual: false }).catch((error) => {
        console.error('库存预警定时任务失败', error);
      });
    }, Math.max(10000, Number(intervalMs) || 60000));
    if (typeof timer.unref === 'function') timer.unref();
    return () => clearInterval(timer);
  }

  return {
    alertLink,
    buildTextCard,
    canConfigure,
    canManage,
    getConfig,
    saveConfig,
    listAlerts,
    updateAlertStatus,
    run,
    startScheduler,
    wecomConfigured: () => wecomClient.configured,
    notificationStore: store,
  };
}

module.exports = {
  ANCHOR_DATE,
  periodWindow,
  nextDueAt,
  formatRatio,
  formatExcess,
  formatType,
  buildTextCard,
  alertIdFor,
  createAlertNotificationService,
};
