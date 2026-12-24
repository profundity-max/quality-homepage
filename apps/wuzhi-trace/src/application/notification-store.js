'use strict';

const fs = require('node:fs');
const path = require('node:path');

const NOTIFICATION_VERSION = 1;
const MAX_RUNS = 100;
const MAX_ALERT_HISTORY = 60;

function defaultState() {
  return {
    version: NOTIFICATION_VERSION,
    config: {
      enabled: false,
      intervalWeeks: 2,
      weekday: 1,
      time: '09:00',
      warnPct: 15,
      recipientMode: 'assigned_and_admins',
      adminMemberIds: [],
      customMemberIds: [],
      assignments: {},
      updatedAt: 0,
      updatedBy: '',
    },
    alerts: {},
    deliveries: {},
    runs: [],
    schedule: {
      lastPeriodKey: '',
      lastScheduledAt: 0,
      lastAttemptAt: 0,
      lastError: '',
    },
  };
}

function mergeState(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  const config = raw.config && typeof raw.config === 'object' ? raw.config : {};
  const schedule = raw.schedule && typeof raw.schedule === 'object' ? raw.schedule : {};
  return {
    version: Number(raw.version) || NOTIFICATION_VERSION,
    config: {
      ...base.config,
      ...config,
      assignments: config.assignments && typeof config.assignments === 'object' ? config.assignments : {},
      adminMemberIds: Array.isArray(config.adminMemberIds) ? config.adminMemberIds : [],
      customMemberIds: Array.isArray(config.customMemberIds) ? config.customMemberIds : [],
    },
    alerts: raw.alerts && typeof raw.alerts === 'object' ? raw.alerts : {},
    deliveries: raw.deliveries && typeof raw.deliveries === 'object' ? raw.deliveries : {},
    runs: Array.isArray(raw.runs) ? raw.runs.slice(-MAX_RUNS) : [],
    schedule: { ...base.schedule, ...schedule },
  };
}

function createNotificationStore({ dataDir, now = () => new Date() }) {
  const filePath = path.join(dataDir, 'notifications.json');
  const auditPath = path.join(dataDir, 'notifications-audit.jsonl');

  function load() {
    try {
      return mergeState(JSON.parse(fs.readFileSync(filePath, 'utf8')));
    } catch (error) {
      if (error && error.code === 'ENOENT') return defaultState();
      throw new Error(`无法读取通知数据 ${filePath}：${error.message}`);
    }
  }

  function writeAtomic(next) {
    fs.mkdirSync(dataDir, { recursive: true });
    const temporaryPath = `${filePath}.tmp`;
    const descriptor = fs.openSync(temporaryPath, 'w');
    try {
      fs.writeFileSync(descriptor, JSON.stringify(next), 'utf8');
      fs.fsyncSync(descriptor);
    } finally {
      fs.closeSync(descriptor);
    }
    fs.renameSync(temporaryPath, filePath);
  }

  function save(next) {
    const state = mergeState(next);
    state.runs = state.runs.slice(-MAX_RUNS);
    for (const alert of Object.values(state.alerts)) {
      if (Array.isArray(alert.history) && alert.history.length > MAX_ALERT_HISTORY) {
        alert.history = alert.history.slice(-MAX_ALERT_HISTORY);
      }
    }
    writeAtomic(state);
    return state;
  }

  function appendAudit(entry) {
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      const line = JSON.stringify({ at: now().toISOString(), ...entry });
      fs.appendFileSync(auditPath, `${line}\n`, 'utf8');
    } catch {
      // 审计写入失败不阻断通知主流程。
    }
  }

  return { filePath, auditPath, load, save, appendAudit, defaultState };
}

module.exports = { createNotificationStore, defaultState, NOTIFICATION_VERSION };
