'use strict';

const DEPARTMENT_TREE = Object.freeze([
  { name: 'QC', children: ['NPI IPQC', 'MP IPQC', 'OQC'] },
  { name: 'Rel Lab', children: ['二期实验室', '三期实验室', '实验室'] },
  { name: 'Metrology Lab', children: ['二期量测室', '三期量测室', '量测室'] },
  { name: 'QPM', children: [] },
  { name: 'AIM', children: [] },
  { name: 'SQE', children: [] },
  { name: 'PQE', children: [] },
  { name: 'IQC', children: [] },
  { name: '品质办公室', children: [] },
]);

const DEPARTMENT_ORDER = Object.freeze(
  DEPARTMENT_TREE.flatMap((node) => [node.name, ...node.children]),
);
const PARENT_BY_SCOPE = Object.freeze(
  Object.fromEntries(
    DEPARTMENT_TREE.flatMap((node) =>
      node.children.map((child) => [child, node.name]),
    ),
  ),
);
const MGMT_SUB_DEPARTMENTS = Object.freeze([
  'MP IPQC', 'NPI IPQC', '量测室', '实验室', 'QPM', 'AIM', 'SQE', 'PQE', '品质办公室', 'OQC', 'IQC',
]);
const MGMT_PARENT_DEPARTMENTS = Object.freeze([
  'QC', 'Rel Lab', 'Metrology Lab', 'QPM', 'AIM', 'SQE', 'PQE', 'IQC', '品质办公室',
]);
const MGMT_TOP_DEPARTMENTS = Object.freeze(['品质部', '品质管理部', ...MGMT_PARENT_DEPARTMENTS]);
const APPROVAL_STATUSES = new Set(['待审核', '待核准', '已核准', '已驳回', '待补充']);

function num(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function monthOf(value) {
  return String(value || '').slice(0, 7);
}

function purchaseRequestSource(record) {
  const raw = String(record && record.requestSource || '').trim();
  if (/^OA/i.test(raw) || raw === 'OA请购') return 'OA请购';
  if (raw.includes('行政')) return '行政请购';
  return '其他';
}

function purchaseApprovalStatus(record) {
  const status = String(record && record.approvalStatus || '');
  return APPROVAL_STATUSES.has(status) ? status : '已核准';
}

function normalizeSubDepartment(value) {
  const raw = String(value == null ? '' : value).trim();
  if (!raw) return '';
  if (/[、,，/]/.test(raw)) return raw;
  const compact = raw.replace(/\s+/g, '');
  if (/量测室|metrologylab/i.test(compact)) return '量测室';
  if (/实验室|rellab/i.test(compact)) return '实验室';
  if (/^MPIPQC$/i.test(compact) || /^IPQC2$/i.test(compact)) return 'MP IPQC';
  if (/^NPIIPQC$/i.test(compact) || /^IPQC3$/i.test(compact)) return 'NPI IPQC';
  if (/^QPM$/i.test(compact)) return 'QPM';
  if (/^AIM$/i.test(compact)) return 'AIM';
  if (/^SQE$/i.test(compact)) return 'SQE';
  if (/^PQE$/i.test(compact)) return 'PQE';
  if (/品质办公室/.test(compact)) return '品质办公室';
  if (/^OQC$/i.test(compact)) return 'OQC';
  if (/^IQC$/i.test(compact)) return 'IQC';
  return raw;
}

function isSubDepartmentValue(value) {
  const raw = String(value == null ? '' : value).trim();
  if (!raw || MGMT_TOP_DEPARTMENTS.includes(raw)) return false;
  if (/[、,，/]/.test(raw)) {
    return raw.split(/[、,，/]/).some((part) => MGMT_SUB_DEPARTMENTS.includes(normalizeSubDepartment(part)));
  }
  const normalized = normalizeSubDepartment(raw);
  return MGMT_SUB_DEPARTMENTS.includes(normalized) || normalized !== raw;
}

function purchaseSubDepartment(purchase) {
  const unit = normalizeSubDepartment(purchase && purchase.oaRequestUnit)
    || normalizeSubDepartment(purchase && purchase.areaStation);
  if (unit) return unit;
  const dept = String(purchase && purchase.dept || '').trim();
  return isSubDepartmentValue(dept) ? normalizeSubDepartment(dept) : '未分配下级部门';
}

function topDepartment(value, fallback = '') {
  const normalized = normalizeSubDepartment(value);
  if (PARENT_BY_SCOPE[normalized]) return PARENT_BY_SCOPE[normalized];
  if (MGMT_PARENT_DEPARTMENTS.includes(normalized)) return normalized;
  const raw = String(value == null ? '' : value).trim();
  if (MGMT_TOP_DEPARTMENTS.includes(raw)) return raw;
  return fallback || (isSubDepartmentValue(raw) ? '品质部' : raw || '未分配部门');
}

function purchaseDepartment(purchase) {
  const raw = String(purchase && (purchase.oaRequestUnit || purchase.areaStation) || '').trim();
  if (raw) {
    const compact = raw.replace(/\s+/g, '');
    if (/量测室|metrologylab/i.test(compact)) {
      if (/二期/.test(compact)) return '二期量测室';
      if (/三期/.test(compact)) return '三期量测室';
      return '量测室';
    }
    if (/实验室|rellab/i.test(compact)) {
      if (/二期/.test(compact)) return '二期实验室';
      if (/三期/.test(compact)) return '三期实验室';
      return '实验室';
    }
  }
  const dept = purchaseSubDepartment(purchase);
  return dept && dept !== '未分配下级部门' ? dept : '未分配部门';
}

function scopeAncestors(scope) {
  const result = [];
  let current = String(scope || '').trim();
  const seen = new Set();
  while (current && !seen.has(current)) {
    result.push(current);
    seen.add(current);
    current = PARENT_BY_SCOPE[current] || '';
  }
  return result;
}

function monthList(startDate, endDate) {
  const start = monthOf(startDate);
  const end = monthOf(endDate);
  if (!/^\d{4}-\d{2}$/.test(start) || !/^\d{4}-\d{2}$/.test(end)) return [];
  const months = [];
  let year = Number(start.slice(0, 4));
  let month = Number(start.slice(5, 7));
  const endYear = Number(end.slice(0, 4));
  const endMonth = Number(end.slice(5, 7));
  while (year < endYear || (year === endYear && month <= endMonth)) {
    months.push(`${year}-${String(month).padStart(2, '0')}`);
    month += 1;
    if (month > 12) { month = 1; year += 1; }
    if (months.length > 36) break;
  }
  return months;
}

function collectionValues(collection) {
  if (!collection) return [];
  return Array.isArray(collection) ? collection : Object.values(collection);
}

function buildAdminGroups(data) {
  const materials = new Map(collectionValues(data.materials).map((item) => [item.id, item]));
  const purchases = collectionValues(data.purchases);
  const purchasesById = new Map(purchases.map((item) => [item.id, item]));
  const arrivals = new Map(collectionValues(data.arrivals).map((item) => [item.id, item]));
  const signoffs = new Map(collectionValues(data.signoffs).map((item) => [item.did, item]));
  const adminPurchases = purchases.filter((purchase) =>
    purchase.mid && materials.has(purchase.mid) && purchaseRequestSource(purchase) === '行政请购'
  );
  const adminIds = new Set(adminPurchases.map((purchase) => purchase.id));
  const groups = new Map();
  const ensure = (materialId, dept) => {
    const material = materials.get(materialId);
    if (!material) return null;
    const normalizedDept = dept || '未分配部门';
    const key = `${materialId}::${normalizedDept}`;
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        materialId,
        materialCode: material.code || '',
        materialName: material.name || '',
        materialSpec: material.spec || '',
        unit: material.unit || '',
        dept: normalizedDept,
        topDept: normalizedDept === '未分配部门' ? '' : topDepartment(normalizedDept, ''),
        purchases: [],
        receipts: [],
        dispatches: [],
      });
    }
    return groups.get(key);
  };

  for (const purchase of adminPurchases) {
    const group = ensure(purchase.mid, purchaseDepartment(purchase));
    if (group) {
      group.purchases.push({
        qty: num(purchase.qty),
        date: String(purchase.date || '').slice(0, 10),
        month: monthOf(purchase.date),
        approved: purchaseApprovalStatus(purchase) === '已核准',
      });
    }
  }
  for (const receipt of collectionValues(data.receipts)) {
    const arrival = arrivals.get(receipt.aid);
    const purchase = arrival ? purchasesById.get(arrival.pid) : null;
    if (!purchase || !adminIds.has(purchase.id)) continue;
    const materialId = receipt.mid || (arrival && arrival.mid) || purchase.mid;
    if (!materialId || !materials.has(materialId)) continue;
    const group = ensure(materialId, purchaseDepartment(purchase));
    if (!group) continue;
    const date = receipt.recvAt || (arrival && arrival.arrDate) || '';
    group.receipts.push({ qty: num(receipt.recvQty), date: String(date).slice(0, 10), month: monthOf(date) });
  }
  for (const dispatch of collectionValues(data.dispatches)) {
    if (dispatch.parentDispatchId) continue;
    const arrival = arrivals.get(dispatch.aid);
    const purchase = arrival ? purchasesById.get(arrival.pid) : null;
    if (!purchase || !adminIds.has(purchase.id)) continue;
    const materialId = dispatch.mid || (arrival && arrival.mid) || purchase.mid;
    if (!materialId || !materials.has(materialId)) continue;
    const group = ensure(materialId, purchaseDepartment(purchase));
    if (!group) continue;
    const signoff = signoffs.get(dispatch.id);
    const signoffAt = signoff ? signoff.sigAt || dispatch.at || '' : '';
    group.dispatches.push({
      qty: num(dispatch.qty),
      date: String(dispatch.at || '').slice(0, 10),
      month: monthOf(dispatch.at),
      signoffDate: signoff ? String(signoffAt).slice(0, 10) : '',
      signoffMonth: signoff ? monthOf(signoffAt) : '',
    });
  }
  return { groups: [...groups.values()], adminPurchases };
}

function warningReasons({ consumption, claim, closing, warnPct, periodLabel = '本月' }) {
  const reasons = [];
  const types = [];
  if (consumption > claim) {
    types.push('consumption');
    reasons.push(`${periodLabel}消耗 ${consumption} 大于领用 ${claim}，差额 ${consumption - claim}`);
  }
  const threshold = 1 + warnPct / 100;
  let excessPct = null;
  if (closing > 0 && (claim === 0 || closing > claim * threshold)) {
    types.push('backlog');
    if (claim === 0) {
      reasons.push(`${periodLabel}无领用，库存结余 ${closing}，积压阈值 ${warnPct}%`);
    } else {
      excessPct = ((closing - claim) / claim) * 100;
      reasons.push(`库存结余 ${closing} > 领用 ${claim} × ${threshold.toFixed(2)}（超出比例 ${excessPct.toFixed(1)}%）`);
    }
  }
  return { types, reasons, excessPct };
}

function calculateStockAlerts(data, options = {}) {
  const warnPct = Math.max(0, Math.min(100, Number(options.warnPct) || 15));
  const startDate = String(options.startDate || '');
  const endDate = String(options.endDate || startDate);
  const months = monthList(startDate, endDate);
  if (!months.length) {
    return { alerts: [], months: [], warnPct, periodStart: startDate, periodEnd: endDate };
  }
  const { groups } = buildAdminGroups(data);
  const alerts = [];
  const threshold = 1 + warnPct / 100;
  for (const group of groups) {
    let running = 0;
    for (const receipt of group.receipts) if (receipt.month && receipt.month < months[0]) running += receipt.qty;
    for (const dispatch of group.dispatches) if (dispatch.month && dispatch.month < months[0]) running -= dispatch.qty;
    for (const month of months) {
      const purchasesInMonth = group.purchases.filter((item) => item.approved && item.month === month);
      const receiptsInMonth = group.receipts.filter((item) => item.month === month);
      const dispatchesInMonth = group.dispatches.filter((item) => item.month === month);
      const claimsInMonth = group.dispatches.filter((item) => item.signoffMonth === month);
      const purchase = purchasesInMonth.reduce((sum, item) => sum + item.qty, 0);
      const receipts = receiptsInMonth.reduce((sum, item) => sum + item.qty, 0);
      const consumption = dispatchesInMonth.reduce((sum, item) => sum + item.qty, 0);
      const claim = claimsInMonth.reduce((sum, item) => sum + item.qty, 0);
      const opening = running;
      const closing = opening + receipts - consumption;
      running = closing;
      const decision = warningReasons({ consumption, claim, closing, warnPct });
      if (!decision.types.length) continue;
      alerts.push({
        key: `${month}|${group.dept}|${group.materialId}`,
        month,
        periodStart: month,
        periodEnd: month,
        dept: group.dept,
        topDept: group.topDept,
        materialId: group.materialId,
        materialCode: group.materialCode,
        materialName: group.materialName,
        materialSpec: group.materialSpec,
        unit: group.unit,
        opening,
        purchase,
        receipts,
        consumption,
        claim,
        closing,
        types: decision.types,
        consumptionWarning: decision.types.includes('consumption'),
        backlogWarning: decision.types.includes('backlog'),
        ratio: claim > 0 ? closing / claim : null,
        excessPct: decision.excessPct,
        reasons: decision.reasons,
      });
    }
  }
  alerts.sort((left, right) =>
    String(left.month).localeCompare(String(right.month))
    || DEPARTMENT_ORDER.indexOf(left.dept) - DEPARTMENT_ORDER.indexOf(right.dept)
    || String(left.materialName).localeCompare(String(right.materialName), 'zh-CN')
  );
  return { alerts, months, warnPct, periodStart: startDate, periodEnd: endDate };
}

function calculatePeriodAlerts(data, options = {}) {
  const warnPct = Math.max(0, Math.min(100, Number(options.warnPct) || 15));
  const periodStart = String(options.periodStart || '');
  const periodEnd = String(options.periodEnd || periodStart);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(periodStart) || !/^\d{4}-\d{2}-\d{2}$/.test(periodEnd)) {
    return { alerts: [], warnPct, periodStart, periodEnd, months: [] };
  }
  const { groups } = buildAdminGroups(data);
  const alerts = [];
  for (const group of groups) {
    let opening = 0;
    for (const receipt of group.receipts) if (receipt.date && receipt.date < periodStart) opening += receipt.qty;
    for (const dispatch of group.dispatches) if (dispatch.date && dispatch.date < periodStart) opening -= dispatch.qty;
    const purchase = group.purchases
      .filter((item) => item.approved && item.date >= periodStart && item.date <= periodEnd)
      .reduce((sum, item) => sum + item.qty, 0);
    const receipts = group.receipts
      .filter((item) => item.date >= periodStart && item.date <= periodEnd)
      .reduce((sum, item) => sum + item.qty, 0);
    const consumption = group.dispatches
      .filter((item) => item.date >= periodStart && item.date <= periodEnd)
      .reduce((sum, item) => sum + item.qty, 0);
    const claim = group.dispatches
      .filter((item) => item.signoffDate && item.signoffDate >= periodStart && item.signoffDate <= periodEnd)
      .reduce((sum, item) => sum + item.qty, 0);
    const closing = opening + receipts - consumption;
    const decision = warningReasons({
      consumption,
      claim,
      closing,
      warnPct,
      periodLabel: '本期',
    });
    if (!decision.types.length) continue;
    alerts.push({
      key: `${periodStart}~${periodEnd}|${group.dept}|${group.materialId}`,
      month: periodEnd.slice(0, 7),
      periodStart,
      periodEnd,
      dept: group.dept,
      topDept: group.topDept,
      materialId: group.materialId,
      materialCode: group.materialCode,
      materialName: group.materialName,
      materialSpec: group.materialSpec,
      unit: group.unit,
      opening,
      purchase,
      receipts,
      consumption,
      claim,
      closing,
      types: decision.types,
      consumptionWarning: decision.types.includes('consumption'),
      backlogWarning: decision.types.includes('backlog'),
      ratio: claim > 0 ? closing / claim : null,
      excessPct: decision.excessPct,
      reasons: decision.reasons,
    });
  }
  alerts.sort((left, right) =>
    DEPARTMENT_ORDER.indexOf(left.dept) - DEPARTMENT_ORDER.indexOf(right.dept)
    || String(left.materialName).localeCompare(String(right.materialName), 'zh-CN')
  );
  return {
    alerts,
    warnPct,
    periodStart,
    periodEnd,
    months: [...new Set([periodStart.slice(0, 7), periodEnd.slice(0, 7)])],
  };
}

module.exports = {
  DEPARTMENT_TREE,
  DEPARTMENT_ORDER,
  PARENT_BY_SCOPE,
  MGMT_PARENT_DEPARTMENTS,
  MGMT_SUB_DEPARTMENTS,
  purchaseRequestSource,
  purchaseApprovalStatus,
  normalizeSubDepartment,
  purchaseDepartment,
  topDepartment,
  scopeAncestors,
  monthList,
  calculateStockAlerts,
  calculatePeriodAlerts,
};
