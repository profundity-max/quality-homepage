/* 物资申领与消耗追溯 V1.2.55 — views.js：视图 / 表单 / 签名板 / 导入导出 UI */
'use strict';
(function () {
  const W = window.WZ;
  const $ = s => document.querySelector(s);
  const SF_WARN_CFG_VERSION = 2;
  let sfSavedWarnPct = 15;
  try {
    const sfCfg = JSON.parse(localStorage.getItem('WZ_STOCK_FLOW_CFG') || 'null');
    if (sfCfg && Number(sfCfg.version) === SF_WARN_CFG_VERSION && Number.isFinite(Number(sfCfg.warnPct))) {
      sfSavedWarnPct = Math.max(0, Math.min(100, Number(sfCfg.warnPct)));
    } else
      localStorage.setItem('WZ_STOCK_FLOW_CFG', JSON.stringify({ version: SF_WARN_CFG_VERSION, warnPct: 15 }));
  } catch (e) { }
  const ML_CFG_VERSION = 1;
  let mlSavedThreshold = 15;
  try {
    const mlCfg = JSON.parse(localStorage.getItem('WZ_MONTH_LEDGER_CFG') || 'null');
    if (mlCfg && Number(mlCfg.version) === ML_CFG_VERSION && Number.isFinite(Number(mlCfg.backlogPct))) {
      mlSavedThreshold = Math.max(0, Math.min(500, Number(mlCfg.backlogPct)));
    } else {
      localStorage.setItem('WZ_MONTH_LEDGER_CFG', JSON.stringify({ version: ML_CFG_VERSION, backlogPct: 15 }));
    }
  } catch (e) { }
  const FILTER = { dash: 'all', dashStart: '', dashEnd: '', dashDims: [], dashDepts: [], dashProject: '', dashStage: '', dashTrendStart: '', dashTrendEnd: '', dashSeriesHidden: [], mgmtStart: '', mgmtEnd: '', mgmtDepts: [], mgmtDetailMode: 'material', invDepts: [], invRegions: [], invPhase: '', sfStart: '', sfEnd: '', sfDepts: [], sfWarnPct: sfSavedWarnPct, sfDrillMonth: '', sfDrillDept: '', sfWarnType: '', sfWarnDept: '', mlStart: '', mlEnd: '', mlMonth: '', mlDept: '', mlMaterial: '', mlThreshold: mlSavedThreshold, ovStart: '', ovEnd: '', ovType: '', ovDepts: [], buy: 'all', buyMat: '', buyUnit: '', buyTemplate: '', qry: 'all', qMat: '', qRegion: '', qDept: '', qStatus: '', qType: 'all' };
  let curTab = 'stockflow';
  function importSheetEntries(sheets) {
    const meta = sheets && sheets.__sheetInfo;
    return Object.entries(sheets || {}).filter(([name]) => !(meta && meta.sheets && meta.sheets[name] && meta.sheets[name].hidden));
  }
  function activeImportSheet(sheets) {
    const entries = importSheetEntries(sheets);
    const active = sheets && sheets.__sheetInfo && sheets.__sheetInfo.activeSheet;
    return (active && entries.find(([name]) => name === active)) || entries[0] || [];
  }

  /* ---------------- 模态 ---------------- */
  function openModal(html, maxWidth = '640px') {
    const mask = $('#modalMask'), box = $('#modalBox');
    box.style.maxWidth = maxWidth;
    box.innerHTML = html;
    mask.classList.add('show');
  }
  function closeModal() { $('#modalMask').classList.remove('show'); $('#modalBox').innerHTML = ''; }
  window.closeModal = closeModal;
  function modalShell(title, body, acts) {
    return `<h3>${title}</h3>${body}<div class="acts">${acts || '<button class="btn" onclick="closeModal()">关闭</button>'}</div>`;
  }

  /* ---------------- 身份 ---------------- */
  function ensureIdentity() {
    if (W.SYNC.authMode === 'qnexus') return;
    if (W.SYNC.booting) return;
    const m = W.me();
    if (m && m.name) return;
    const members = W.list('members');
    const opts = members.map(x => `<option value="${W.esc(x.name)}|${W.esc(x.role)}|${W.esc(x.region || '')}">${W.esc(x.name)}（${W.esc(x.role)}${x.region ? '·' + W.esc(W.REGION_LABEL[x.region] || x.region) : ''}）</option>`).join('');
    openModal(modalShell('👋 设置我的身份', `
      ${opts ? `<div class="frow"><label>从成员名单选择<select id="mePick"><option value="">— 手动填写 —</option>${opts}</select></label></div>` : ''}
      <div class="frow">
        <label>我的姓名<input id="meNameIn" placeholder="如：张三"></label>
        <label>角色<select id="meRoleIn">${W.ROLES.map(r => `<option>${r}</option>`).join('')}</select></label>
        <label>所属区域（区域领用人）<select id="meRegionIn"><option value=""></option>${W.REGIONS.map(r => `<option value="${r}">${W.REGION_LABEL[r]}</option>`).join('')}</select></label>
      </div>
      <p class="muted">身份保存在本机浏览器，用于操作留痕与权限显隐。</p>
    `, `<button class="btn pri" id="meSave">进入系统</button>`));
    const pick = $('#mePick');
    if (pick) pick.onchange = () => {
      const v = pick.value; if (!v) return;
      const [n, r, g] = v.split('|');
      $('#meNameIn').value = n; $('#meRoleIn').value = r; $('#meRegionIn').value = g || '';
    };
    $('#meSave').onclick = () => {
      const n = $('#meNameIn').value.trim();
      if (!n) { W.toast('请填写姓名'); return; }
      W.setMe(n, $('#meRoleIn').value, $('#meRegionIn').value);
      closeModal(); W.toast('欢迎，' + n);
    };
  }
  function showMeModal() {
    const m = W.me();
    if (W.SYNC.authMode === 'qnexus') {
      const unmatched = !m.memberMatched;
      openModal(modalShell('👤 当前登录身份', `
        <div class="frow">
          <label>姓名<input value="${W.esc(m.name || '')}" readonly></label>
          <label>品集账号<input value="${W.esc(m.username || '')}" readonly></label>
          <label>角色<input value="${W.esc(m.role || '')}" readonly></label>
          <label>所属部门<input value="${W.esc(m.dept || '未配置')}" readonly></label>
          <label>所属区域<input value="${W.esc(W.REGION_LABEL[m.region] || m.region || '未配置')}" readonly></label>
          <label>上级<input value="${W.esc(m.supervisorName || '未配置')}" readonly></label>
        </div>
        ${unmatched ? `<div class="note err"><b>未匹配成员名单，请联系管理员</b><br>当前账号可以查看数据，但不能提交、审批或签字。请管理员 ${W.esc(W.systemAdminLabel())} 在成员名单中补充品集账号并配置审批路由。</div>` : ''}
        <p class="muted">该身份由品集登录态自动关联成员名单，不能在应用内修改。部门、角色、区域、上级和审批路由需要调整时，请联系管理员 ${W.esc(W.systemAdminLabel())}。</p>
      `, `<a class="btn" href="/apps">返回品集</a><button class="btn pri" onclick="closeModal()">关闭</button>`));
      return;
    }
    openModal(modalShell('👤 切换身份', `
      <div class="frow">
        <label>姓名<input id="meNameIn" value="${W.esc(m.name || '')}"></label>
        <label>角色<select id="meRoleIn">${W.ROLES.map(r => `<option ${m.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
        <label>所属区域<select id="meRegionIn"><option value=""></option>${W.REGIONS.map(r => `<option value="${r}" ${m.region === r ? 'selected' : ''}>${W.REGION_LABEL[r]}</option>`).join('')}</select></label>
      </div>
    `, `<button class="btn" onclick="closeModal()">取消</button><button class="btn pri" id="meSave2">保存</button>`));
    $('#meSave2').onclick = () => {
      const n = $('#meNameIn').value.trim();
      if (!n) { W.toast('请填写姓名'); return; }
      W.setMe(n, $('#meRoleIn').value, $('#meRegionIn').value);
      closeModal();
    };
  }

  /* ---------------- 页签切换 ---------------- */
  const VISIBLE_TABS = ['stockflow', 'monthledger', 'inventory', 'materials', 'purchases', 'arrivals', 'dispatch', 'query', 'settings'];
  function switchTab(t) {
    const target = VISIBLE_TABS.includes(t) ? t : 'stockflow';
    curTab = target;
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('act', b.dataset.tab === target));
    document.querySelectorAll('.tabpane').forEach(p => p.classList.toggle('act', p.id === 'pane-' + target));
    const main = $('#main');
    if (main) main.classList.add('wide-pane');
    try { history.replaceState(null, '', '#tab=' + target); } catch (e) { }
    W.renderAll();
  }

  /* ================= 仪表盘 ================= */
  const DASH_METRICS = [
    { key: 'purchase', label: '申领笔数', short: '申领', tab: 'purchases', color: '#2563eb', cls: 'blue' },
    { key: 'receipt', label: '到货签收笔数', short: '到货签收', tab: 'arrivals', color: '#0891b2', cls: 'cyan' },
    { key: 'signoff', label: '领用签收笔数', short: '领用签收', tab: 'dispatch', color: '#16a34a', cls: 'green' },
    { key: 'dispatch', label: '下发笔数', short: '下发', tab: 'dispatch', color: '#d97706', cls: 'orange' },
    { key: 'pendingArrival', label: '待到货', short: '待到货', tab: 'arrivals', color: '#dc2626', cls: 'red' },
    { key: 'pendingReceipt', label: '待签收', short: '待签收', tab: 'arrivals', color: '#dc2626', cls: 'red' },
    { key: 'pendingDispatch', label: '待下发', short: '待下发', tab: 'dispatch', color: '#dc2626', cls: 'red' }
  ];
  const DASH_METRIC_MAP = Object.fromEntries(DASH_METRICS.map(item => [item.key, item]));
  const DASH_TAB_LABELS = { purchases: '申领台账', arrivals: '到货 & 签收', dispatch: '分发 & 领用确认' };
  const DASH_TREND_SERIES = [
    { key: 'purchase', label: '申领', color: '#2563eb' },
    { key: 'receipt', label: '到货签收', color: '#0891b2' },
    { key: 'signoff', label: '领用签收', color: '#16a34a' },
    { key: 'dispatch', label: '下发', color: '#d97706' },
    { key: 'backlog', label: '积压合计', color: '#dc2626', dash: true }
  ];
  const DASH_PRIMARY_PHASES = ['二期', '三期'];
  const DASH_DISPATCH_DETAIL_HEADERS = ['下发日期', '期别', '部门', '存货编码', '物料名称', '规格型号', '单位', '下发数量', '上级部门', '分发区域', '领用人', '隶属区域负责人', '项目', '项目阶段', '申请课级单位', '下发人', '电子签字状态', '签字人', '签字时间', '关联申领'];

  function dashMonths(start, end) {
    const list = [];
    let y = Number(String(start).slice(0, 4)), m = Number(String(start).slice(5, 7));
    const endY = Number(String(end).slice(0, 4)), endM = Number(String(end).slice(5, 7));
    if (!y || !m || !endY || !endM) return [];
    while (y < endY || (y === endY && m <= endM)) {
      list.push(`${y}-${String(m).padStart(2, '0')}`);
      m += 1;
      if (m > 12) { m = 1; y += 1; }
      if (list.length > 60) break;
    }
    return list;
  }

  function dashPreviousMonths(end, count) {
    const list = [];
    let y = Number(String(end).slice(0, 4)), m = Number(String(end).slice(5, 7));
    for (let i = 0; i < count; i += 1) {
      list.unshift(`${y}-${String(m).padStart(2, '0')}`);
      m -= 1;
      if (m < 1) { m = 12; y -= 1; }
    }
    return list;
  }

  function dashUnitOf(purchase) {
    return String(purchase && purchase.oaRequestUnit || '').trim() || '未填写课级单位';
  }

  function dispatchRegionLabel(dispatch) {
    const region = String(dispatch && dispatch.region || '').trim();
    return region ? (W.REGION_LABEL[region] || region) : '';
  }
  function dispatchParentLabel(dispatch) {
    const parent = String(dispatch && dispatch.parentDept || '').trim();
    return parent || W.dispatchParentOfRegion(dispatch && dispatch.region) || '';
  }
  function dashRegionOf(dispatch) {
    const region = dispatchRegionLabel(dispatch);
    if (region) return region;
    return dispatchParentLabel(dispatch) || '未填写分发区域';
  }

  function dashDepartmentOf(purchase, dispatch) {
    const purchaseDept = String(purchase && purchase.dept || '').trim();
    const dispatchDept = String(dispatch && dispatch.dept || '').trim();
    return purchaseDept || dispatchDept || '未填写部门';
  }

  function dashPhaseOf(purchase) {
    const location = String(purchase && purchase.location || '').trim();
    const raw = location || String(purchase && purchase.dest || '').trim();
    if (raw.includes('二期')) return '二期';
    if (raw.includes('三期')) return '三期';
    if (raw.includes('一期')) return '一期';
    return location || '未标注期别';
  }

  function dashMaterialOf(purchase, dispatch) {
    const materialId = dispatch && dispatch.mid || purchase && purchase.mid || '';
    return materialId ? W.get('materials', materialId) : null;
  }

  function dashboardRecords() {
    const records = [];
    const purchases = new Map(W.list('purchases').map(item => [item.id, item]));
    const arrivals = new Map(W.list('arrivals').map(item => [item.id, item]));
    const baseRecord = (purchase, extra) => {
      const material = dashMaterialOf(purchase);
      return {
        purchaseId: purchase ? purchase.id : '',
        material: material ? material.name : '（已删物料）',
        materialCode: material ? material.code || '' : '',
        materialSpec: material ? material.spec || '' : '',
        materialUnit: material ? material.unit || '' : '',
        project: String(purchase && purchase.project || '—'),
        projectStage: String(purchase && purchase.projectStage || '—'),
        dept: dashDepartmentOf(purchase),
        phase: dashPhaseOf(purchase),
        ref: purchase ? String(purchase.id).slice(-8) : '—',
        ...extra
      };
    };
    for (const purchase of purchases.values()) {
      const unit = dashUnitOf(purchase);
      const arrived = W.arrivalsOf(purchase.id).reduce((sum, arrival) => sum + W.num(arrival.arrQty), 0);
      records.push(baseRecord(purchase, {
        metric: 'purchase', date: purchase.date, dimension: unit, qty: W.num(purchase.qty), type: '申领', status: W.purchaseApprovalStatus(purchase),
        by: purchase.by || '—', detailId: purchase.id, targetTab: 'purchases'
      }));
      if (W.purchaseApprovalStatus(purchase) === W.APPROVAL_APPROVED && arrived < W.num(purchase.qty)) {
        records.push(baseRecord(purchase, {
          metric: 'pendingArrival', date: purchase.approvedAt || purchase.date, dimension: unit, type: '待到货', status: '已核准待到货',
          by: purchase.approvedBy || purchase.approverName || '—', detailId: purchase.id, targetTab: 'arrivals'
        }));
      }
    }
    for (const arrival of arrivals.values()) {
      const purchase = purchases.get(arrival.pid);
      if (!purchase) continue;
      const unit = dashUnitOf(purchase);
      const receipt = W.receiptOf(arrival.id);
      if (receipt) {
        records.push(baseRecord(purchase, {
          metric: 'receipt', date: receipt.recvAt || arrival.arrDate, dimension: unit, type: '到货签收', status: '已签收',
          by: receipt.recvBy || '—', detailId: receipt.id, targetTab: 'arrivals'
        }));
        const available = Math.max(0, W.num(receipt.recvQty) - W.dispatchedOf(arrival.id));
        if (available > 0) {
          records.push(baseRecord(purchase, {
            metric: 'pendingDispatch', date: receipt.recvAt || arrival.arrDate, dimension: unit, type: '待下发', status: '已签收待下发',
            by: receipt.recvBy || '—', detailId: arrival.id, targetTab: 'dispatch'
          }));
        }
      } else {
        records.push(baseRecord(purchase, {
          metric: 'pendingReceipt', date: arrival.arrDate, dimension: unit, type: '待签收', status: '已到货待签收',
          by: arrival.by || '—', detailId: arrival.id, targetTab: 'arrivals'
        }));
      }
    }
    for (const dispatch of W.list('dispatches').filter(d => !d.parentDispatchId)) {
      const arrival = arrivals.get(dispatch.aid);
      const purchase = arrival ? purchases.get(arrival.pid) : null;
      const base = baseRecord(purchase, {
        dimension: dashRegionOf(dispatch), by: dispatch.byWho || '—', dispatchId: dispatch.id,
        dept: dashDepartmentOf(purchase, dispatch), claimant: dispatch.claimantName || '—', subordinateLeader: dispatch.subordinateLeaderName || dispatch.dept || '—'
      });
      records.push({ ...base, metric: 'dispatch', date: dispatch.at, type: '下发', status: '已下发', detailId: dispatch.id, targetTab: 'dispatch' });
      const signoff = W.signoffOf(dispatch.id);
      if (signoff) {
        records.push({ ...base, metric: 'signoff', date: signoff.sigAt, type: '领用签收', status: '已确认', by: signoff.signer || '—', detailId: signoff.id, targetTab: 'dispatch' });
      }
    }
    return records;
  }

  function dashboardConsumptionDetails() {
    const purchases = new Map(W.list('purchases').map(item => [item.id, item]));
    const arrivals = new Map(W.list('arrivals').map(item => [item.id, item]));
    const signoffs = new Map(W.list('signoffs').map(item => [item.did, item]));
    return W.list('dispatches').filter(dispatch => !dispatch.parentDispatchId).map(dispatch => {
      const arrival = arrivals.get(dispatch.aid) || null;
      const purchase = arrival ? purchases.get(arrival.pid) || null : null;
      const materialId = dispatch.mid || (arrival && arrival.mid) || (purchase && purchase.mid) || '';
      const material = materialId ? W.get('materials', materialId) : null;
      const signoff = signoffs.get(dispatch.id) || null;
      return {
        id: dispatch.id,
        dispatchId: dispatch.id,
        date: dispatch.at || '',
        phase: dashPhaseOf(purchase),
        dept: dashDepartmentOf(purchase, dispatch),
        parentDept: dispatchParentLabel(dispatch),
        regionId: String(dispatch.region || ''),
        dimension: dashRegionOf(dispatch),
        region: dashRegionOf(dispatch),
        materialId: materialId,
        materialCode: material ? material.code || '' : '',
        materialName: material ? material.name : '（已删物料）',
        materialSpec: material ? material.spec || '' : '',
        unit: material ? material.unit || '' : '',
        qty: W.num(dispatch.qty),
        project: String(purchase && purchase.project || '—'),
        projectStage: String(purchase && purchase.projectStage || '—'),
        requestUnit: String(purchase && purchase.oaRequestUnit || '—'),
        claimant: dispatch.claimantName || '—',
        subordinateLeader: dispatch.subordinateLeaderName || dispatch.dept || '—',
        byWho: dispatch.byWho || '—',
        signoffStatus: signoff ? '已电子签字' : '待领用确认',
        signoffBy: signoff ? signoff.signer || '—' : '',
        signoffAt: signoff ? signoff.sigAt || '' : '',
        purchaseId: purchase ? purchase.id : '',
        ref: purchase ? String(purchase.id).slice(-8) : String(dispatch.id).slice(-8)
      };
    });
  }

  function dashboardRecordMatches(filters) {
    const dims = new Set(filters.dimensions || []);
    const depts = new Set(filters.departments || []);
    const start = filters.start || '';
    const end = filters.end || '';
    return record => {
      const month = W.monthOf(record.date);
      if (month < start || month > end) return false;
      if (dims.size && !dims.has(record.dimension)) return false;
      if (depts.size && !depts.has(record.dept)) return false;
      if (filters.project && record.project !== filters.project) return false;
      if (filters.stage && record.projectStage !== filters.stage) return false;
      return true;
    };
  }

  function filterDashboardRecords(records, filters) {
    return records.filter(dashboardRecordMatches(filters));
  }

  function filterDashboardConsumptionDetails(details, filters) {
    return details.filter(dashboardRecordMatches(filters));
  }

  function dashboardOverview(records, consumptionDetails) {
    const purchases = records.filter(record => record.metric === 'purchase');
    return {
      purchaseQty: purchases.reduce((sum, record) => sum + W.num(record.qty), 0),
      purchaseCount: purchases.length,
      consumptionQty: consumptionDetails.reduce((sum, detail) => sum + W.num(detail.qty), 0),
      consumptionCount: consumptionDetails.length
    };
  }

  function summarizeDashboardConsumptionDetails(details) {
    const phases = new Map();
    for (const detail of details) {
      const phaseKey = detail.phase || '未标注期别';
      const deptKey = detail.dept || '未填写部门';
      const materialKey = detail.materialId || detail.materialName;
      if (!phases.has(phaseKey)) phases.set(phaseKey, { phase: phaseKey, qty: 0, count: 0, departments: new Map() });
      const phase = phases.get(phaseKey);
      phase.qty += W.num(detail.qty);
      phase.count += 1;
      if (!phase.departments.has(deptKey)) phase.departments.set(deptKey, { dept: deptKey, qty: 0, count: 0, materials: new Map() });
      const department = phase.departments.get(deptKey);
      department.qty += W.num(detail.qty);
      department.count += 1;
      if (!department.materials.has(materialKey)) {
        department.materials.set(materialKey, {
          key: materialKey,
          materialId: detail.materialId || '',
          materialCode: detail.materialCode || '',
          materialName: detail.materialName || '（已删物料）',
          materialSpec: detail.materialSpec || '',
          unit: detail.unit || '',
          qty: 0,
          count: 0,
          latestDate: '',
          details: []
        });
      }
      const material = department.materials.get(materialKey);
      material.qty += W.num(detail.qty);
      material.count += 1;
      if (String(detail.date || '') > material.latestDate) material.latestDate = String(detail.date || '');
      material.details.push(detail);
    }
    const phaseOrder = phase => {
      const index = DASH_PRIMARY_PHASES.indexOf(phase);
      return index === -1 ? DASH_PRIMARY_PHASES.length : index;
    };
    const groupList = [...phases.values()]
      .sort((a, b) => phaseOrder(a.phase) - phaseOrder(b.phase) || a.phase.localeCompare(b.phase, 'zh-CN'))
      .map(phase => ({
        phase: phase.phase,
        qty: phase.qty,
        count: phase.count,
        departments: [...phase.departments.values()]
          .sort((a, b) => a.dept.localeCompare(b.dept, 'zh-CN'))
          .map(department => ({
            dept: department.dept,
            qty: department.qty,
            count: department.count,
            materials: [...department.materials.values()]
              .sort((a, b) => b.qty - a.qty || a.materialName.localeCompare(b.materialName, 'zh-CN'))
              .map(material => ({ ...material, details: material.details.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))) }))
          }))
      }));
    return {
      totalQty: details.reduce((sum, detail) => sum + W.num(detail.qty), 0),
      totalCount: details.length,
      phases: groupList
    };
  }

  function dashboardDispatchRow(detail) {
    const region = detail.regionId ? (W.REGION_LABEL[detail.regionId] || detail.regionId) : '';
    return [
      detail.date || '', detail.phase || '', detail.dept || '', detail.materialCode || '', detail.materialName || '',
      detail.materialSpec || '', detail.unit || '', W.num(detail.qty), detail.parentDept || '', region, detail.claimant || '',
      detail.subordinateLeader || '', detail.project || '', detail.projectStage || '', detail.requestUnit || '',
      detail.byWho || '', detail.signoffStatus || '', detail.signoffBy || '', detail.signoffAt || '',
      detail.ref ? '#' + detail.ref : ''
    ];
  }

  function summarizeDashboardRecords(records) {
    const totals = Object.fromEntries(DASH_METRICS.map(metric => [metric.key, 0]));
    const byDimension = new Map();
    for (const record of records) {
      totals[record.metric] += 1;
      if (!byDimension.has(record.dimension)) {
        byDimension.set(record.dimension, Object.fromEntries(DASH_METRICS.map(metric => [metric.key, 0])));
      }
      byDimension.get(record.dimension)[record.metric] += 1;
    }
    return { totals, byDimension };
  }

  function dashboardTrend(records, filters, start, end) {
    const months = dashMonths(start, end);
    return months.map(month => {
      const monthly = summarizeDashboardRecords(filterDashboardRecords(records, { ...filters, start: month, end: month }));
      monthly.totals.backlog = monthly.totals.pendingArrival + monthly.totals.pendingReceipt + monthly.totals.pendingDispatch;
      return { month, ...monthly.totals };
    });
  }

  function dashboardTrendChart(points, hiddenKeys = []) {
    const hidden = new Set(hiddenKeys);
    const series = DASH_TREND_SERIES;
    const width = Math.max(760, points.length * 90), height = 330, left = 54, right = 24, top = 24, bottom = 54;
    const plotW = width - left - right, plotH = height - top - bottom;
    const maxValue = Math.max(1, ...points.flatMap(point => series.map(item => W.num(point[item.key]))));
    const xAt = index => points.length <= 1 ? left + plotW / 2 : left + index * plotW / (points.length - 1);
    const yAt = value => top + plotH - (W.num(value) / maxValue) * plotH;
    const tickValues = maxValue <= 5
      ? Array.from({ length: maxValue + 1 }, (_, index) => maxValue - index)
      : Array.from({ length: 5 }, (_, index) => maxValue - Math.ceil(maxValue / 4) * index).filter(value => value >= 0);
    const ticks = [...new Set(tickValues)].map(value => ({ value, y: top + plotH - (value / maxValue) * plotH }));
    const grid = ticks.map(tick => `<line x1="${left}" y1="${tick.y}" x2="${width - right}" y2="${tick.y}" stroke="#e5e7eb"/><text x="${left - 10}" y="${tick.y + 4}" text-anchor="end" class="trend-axis-label">${tick.value}</text>`).join('');
    const xLabels = points.map((point, index) => `<text x="${xAt(index)}" y="${height - 18}" text-anchor="middle" class="trend-axis-label">${W.esc(point.month.slice(5))}月</text>`).join('');
    const paths = series.map(item => {
      const pointsText = points.map((point, index) => `${xAt(index)},${yAt(point[item.key])}`).join(' ');
      const circles = points.map((point, index) => `<circle class="trend-point-hit" data-trend-series-point="${item.key}" data-trend-month="${W.esc(point.month)}" data-trend-label="${W.esc(item.label)}" data-trend-value="${W.num(point[item.key])}" cx="${xAt(index)}" cy="${yAt(point[item.key])}" r="6" fill="${item.color}"><title>${W.esc(item.label)} ${W.esc(point.month)}：${W.num(point[item.key])} 笔</title></circle>`).join('');
      return `<g data-trend-series="${item.key}" class="${hidden.has(item.key) ? 'trend-series-hidden' : ''}"><polyline points="${pointsText}" fill="none" stroke="${item.color}" stroke-width="2.7" ${item.dash ? 'stroke-dasharray="7 6"' : ''}/>${circles}</g>`;
    }).join('');
    const legend = series.map(item => `<button type="button" class="trend-legend-item ${hidden.has(item.key) ? 'inactive' : ''}" data-trend-toggle="${item.key}" aria-pressed="${hidden.has(item.key) ? 'false' : 'true'}"><i style="background:${item.color}"></i>${item.label}</button>`).join('');
    return `<div class="trend-legend">${legend}</div><div class="trend-scroll trend-chart-shell"><svg class="trend-svg" viewBox="0 0 ${width} ${height}" style="width:100%;min-width:${Math.max(760, points.length * 78)}px">${grid}${xLabels}${paths}</svg><div class="trend-tooltip" id="trendTooltip" role="status"></div></div>`;
  }

  function dashboardMetricCell(metric, value, dimension) {
    return `<button class="dash-number ${value ? '' : 'zero'}" data-dash-metric="${metric}" data-dash-dimension="${W.esc(dimension)}">${value}</button>`;
  }

  function openDashboardDrill(metric, dimension, records) {
    const metricMeta = metric === 'all' ? null : DASH_METRIC_MAP[metric];
    const filtered = records
      .filter(record => (metric === 'all' || record.metric === metric) && (!dimension || record.dimension === dimension))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const titleParts = [dimension || '全部区域', metricMeta ? metricMeta.label : '全部环节'];
    const rows = filtered.map(record => `<tr><td>${W.esc(record.date || '—')}</td><td>${W.esc(record.type)}</td><td>${W.esc(record.material)}</td><td>${W.esc(record.dimension)}</td><td>${W.esc(record.project)}</td><td>${W.esc(record.projectStage)}</td><td>${W.esc(record.by || '—')}</td><td>${W.esc(record.status || '—')}</td><td>#${W.esc(record.ref || '—')}</td></tr>`).join('');
    const tabs = [...new Set(filtered.map(record => record.targetTab).filter(Boolean))];
    const actions = `<button class="btn" onclick="closeModal()">返回看板</button>${tabs.map(tab => `<button class="btn pri" data-dash-goto="${tab}">前往${DASH_TAB_LABELS[tab] || '明细页'}</button>`).join('')}`;
    openModal(modalShell(`🔎 ${titleParts.join(' · ')}（${filtered.length} 笔）`, `
      <p class="muted">当前明细按统计口径展示，不包含数量与金额；关闭后返回原看板筛选状态。</p>
      <div class="twrap" style="max-height:520px"><table><thead><tr><th>日期</th><th>环节</th><th>物料</th><th>区域 / 课级单位</th><th>项目</th><th>项目阶段</th><th>经办人</th><th>状态</th><th>关联单据</th></tr></thead><tbody>${rows || '<tr><td colspan="9" class="empty">当前条件下没有匹配单据</td></tr>'}</tbody></table></div>
    `, actions), '1200px');
    document.querySelectorAll('#modalBox [data-dash-goto]').forEach(button => {
      button.onclick = () => { const tab = button.dataset.dashGoto; closeModal(); switchTab(tab); };
    });
  }

  function dashboardPhasePanel(phase, group) {
    const source = group || { phase, qty: 0, count: 0, departments: [] };
    const departments = (source.departments || []).map(department => {
      const rows = (department.materials || []).map(material => `
        <tr class="dash-material-row" data-dash-material-phase="${W.esc(phase)}" data-dash-material-dept="${W.esc(department.dept)}" data-dash-material-key="${W.esc(material.key)}">
          <td><b>${W.esc(material.materialName)}</b>${material.materialCode ? `<br><span class="muted">${W.esc(material.materialCode)}</span>` : ''}</td>
          <td>${W.esc(material.materialSpec || '—')}</td>
          <td>${W.esc(material.unit || '—')}</td>
          <td class="num-cell">${material.count}</td>
          <td class="num-cell"><b>${W.fmtQty(material.qty)}</b></td>
          <td>${W.esc(material.latestDate || '—')}</td>
          <td><button type="button" class="btn sm" data-dash-material-open>查看明细</button></td>
        </tr>`).join('');
      return `<div class="dash-dept-block" data-dash-dept-block="${W.esc(department.dept)}">
        <div class="dash-dept-head"><b>${W.esc(department.dept)}</b><span>${department.materials.length} 种物料 · ${department.count} 笔 · 数量 ${W.fmtQty(department.qty)}</span></div>
        <div class="twrap dash-phase-table-wrap"><table class="dash-detail-table"><thead><tr><th>物料</th><th>规格型号</th><th>单位</th><th>下发笔数</th><th>下发数量</th><th>最近下发</th><th>操作</th></tr></thead><tbody>${rows || '<tr><td colspan="7" class="empty">该部门暂无物料明细</td></tr>'}</tbody></table></div>
      </div>`;
    }).join('');
    return `<section class="dash-phase-panel" data-dash-phase="${W.esc(phase)}">
      <div class="dash-phase-head"><div><h4>${W.esc(phase)}下发明细</h4><span class="muted">按申请部门分组 · 点击物料查看逐笔详情</span></div><div class="dash-phase-total"><b>${W.fmtQty(source.qty)}</b><span>${source.count} 笔下发</span></div></div>
      ${departments || `<p class="empty">当前筛选条件下暂无${W.esc(phase)}下发明细</p>`}
    </section>`;
  }

  function openDashboardPurchaseDetail(records, title) {
    const filtered = records
      .filter(record => record.metric === 'purchase')
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const totalQty = filtered.reduce((sum, record) => sum + W.num(record.qty), 0);
    const rows = filtered.map(record => `<tr>
      <td>${W.esc(record.date || '—')}</td>
      <td><b>${W.esc(record.material)}</b>${record.materialCode ? `<br><span class="muted">${W.esc(record.materialCode)}</span>` : ''}</td>
      <td>${W.esc(record.materialSpec || '—')}</td>
      <td class="num-cell"><b>${W.fmtQty(record.qty)}</b></td>
      <td>${W.esc(record.materialUnit || '—')}</td>
      <td>${W.esc(record.dept || '—')}</td>
      <td>${W.esc(record.phase || '—')}</td>
      <td>${W.esc(record.dimension || '—')}</td>
      <td>${W.esc(record.project || '—')}</td>
      <td>${W.esc(record.projectStage || '—')}</td>
      <td>${W.esc(record.by || '—')}</td>
      <td>${W.esc(record.status || '—')}</td>
    </tr>`).join('');
    openModal(modalShell(`🔎 ${W.esc(title)}（${filtered.length} 笔 · 数量 ${W.fmtQty(totalQty)}）`, `
      <p class="muted">按申领日期归入所选月份，数量为申领数量合计；当前明细跟随看板月份、部门、区域/课级单位、项目和项目阶段筛选。</p>
      <div class="twrap" style="max-height:520px"><table><thead><tr><th>申领日期</th><th>物料</th><th>规格型号</th><th>申领数量</th><th>单位</th><th>申请部门</th><th>期别</th><th>课级单位</th><th>项目</th><th>项目阶段</th><th>申请人</th><th>状态</th></tr></thead><tbody>${rows || '<tr><td colspan="12" class="empty">当前条件下没有申领明细</td></tr>'}</tbody></table></div>
    `, `<button class="btn" onclick="closeModal()">返回看板</button><button class="btn pri" onclick="closeModal();goTab('purchases')">前往申领台账</button>`), '1400px');
  }

  function openDashboardConsumptionDetail(details, options) {
    const opts = options || {};
    const sorted = (details || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const totalQty = sorted.reduce((sum, detail) => sum + W.num(detail.qty), 0);
    const title = opts.title || '下发明细';
    const rows = sorted.map(detail => `<tr>
      <td>${W.esc(detail.date || '—')}</td>
      <td>${W.esc(detail.phase || '—')}</td>
      <td>${W.esc(detail.dept || '—')}</td>
      <td><b>${W.esc(detail.materialName)}</b>${detail.materialSpec ? `<br><span class="muted">${W.esc(detail.materialSpec)}</span>` : ''}</td>
      <td class="num-cell"><b>${W.fmtQty(detail.qty)}</b></td>
      <td>${W.esc(detail.unit || '—')}</td>
      <td>${W.esc(detail.region || '—')}</td>
      <td>${W.esc(detail.claimant || '—')}</td>
      <td>${W.esc(detail.subordinateLeader || '—')}</td>
      <td>${W.esc(detail.project || '—')} / ${W.esc(detail.projectStage || '—')}</td>
      <td>${W.esc(detail.requestUnit || '—')}</td>
      <td>${W.esc(detail.byWho || '—')}</td>
      <td><span class="tag ${detail.signoffStatus === '已电子签字' ? 'green' : 'yellow'}">${W.esc(detail.signoffStatus || '—')}</span>${detail.signoffAt ? `<br><span class="muted">${W.esc(detail.signoffAt)}</span>` : ''}</td>
      <td>${detail.ref ? '#' + W.esc(detail.ref) : '—'}</td>
    </tr>`).join('');
    openModal(modalShell(`🔎 ${W.esc(title)}（${sorted.length} 笔 · 数量 ${W.fmtQty(totalQty)}）`, `
      <p class="muted">按分发日期归入所选月份，数量为下发数量合计；明细跟随看板当前筛选条件。</p>
      <div class="twrap" style="max-height:540px"><table><thead><tr><th>下发日期</th><th>期别</th><th>部门</th><th>物料 / 规格</th><th>下发数量</th><th>单位</th><th>分发区域</th><th>领用人</th><th>隶属区域负责人</th><th>项目 / 阶段</th><th>申请课级单位</th><th>下发人</th><th>电子签字</th><th>关联申领</th></tr></thead><tbody>${rows || '<tr><td colspan="14" class="empty">当前条件下没有下发明细</td></tr>'}</tbody></table></div>
    `, `<button class="btn" onclick="closeModal()">返回看板</button><button class="btn" id="dashDetailExport">导出本明细</button><button class="btn pri" onclick="closeModal();goTab('dispatch')">前往分发页</button>`), '1460px');
    const exportButton = document.querySelector('#dashDetailExport');
    if (exportButton) exportButton.onclick = async () => {
      try {
        const sheetRows = [DASH_DISPATCH_DETAIL_HEADERS, ...sorted.map(dashboardDispatchRow)];
        const bytes = await W.xlsxBuild([{ name: '下发明细', rows: sheetRows }]);
        const safeName = String(opts.filePrefix || title).replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, '_').slice(0, 80);
        W.downloadBlob(bytes, `${safeName}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        W.toast('下发明细已导出');
      } catch (error) { W.toast('导出失败：' + error.message); }
    };
  }

  function renderDashboard() {
    const pane = $('#pane-dashboard');
    if (!FILTER.dashStart) FILTER.dashStart = W.thisMonth();
    if (!FILTER.dashEnd) FILTER.dashEnd = FILTER.dashStart;
    if (FILTER.dashEnd < FILTER.dashStart) FILTER.dashEnd = FILTER.dashStart;
    const currentMonth = W.thisMonth();
    if (!FILTER.dashTrendStart || !FILTER.dashTrendEnd) {
      const defaultTrendMonths = dashPreviousMonths(currentMonth, 6);
      FILTER.dashTrendStart = defaultTrendMonths[0];
      FILTER.dashTrendEnd = currentMonth;
    }
    if (FILTER.dashTrendEnd < FILTER.dashTrendStart) FILTER.dashTrendEnd = FILTER.dashTrendStart;
    const allRecords = dashboardRecords();
    const allConsumption = dashboardConsumptionDetails();
    const allPurchases = W.list('purchases');
    const units = [...new Set(allPurchases.map(dashUnitOf))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
    const regions = W.REGIONS.map(region => W.REGION_LABEL[region] || region);
    const departments = [...new Set([
      ...W.DEPTS,
      ...allPurchases.map(purchase => dashDepartmentOf(purchase)),
      ...allConsumption.map(detail => detail.dept)
    ].map(value => String(value || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
    const projects = [...new Set(allPurchases.map(item => String(item.project || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
    const stages = [...new Set(allPurchases.map(item => String(item.projectStage || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
    const filters = {
      start: FILTER.dashStart,
      end: FILTER.dashEnd,
      dimensions: FILTER.dashDims,
      departments: FILTER.dashDepts,
      project: FILTER.dashProject,
      stage: FILTER.dashStage
    };
    const filteredRecords = filterDashboardRecords(allRecords, filters);
    const filteredConsumption = filterDashboardConsumptionDetails(allConsumption, filters);
    const overview = dashboardOverview(filteredRecords, filteredConsumption);
    const consumptionSummary = summarizeDashboardConsumptionDetails(filteredConsumption);
    const { totals, byDimension } = summarizeDashboardRecords(filteredRecords);
    const trend = dashboardTrend(allRecords, { dimensions: filters.dimensions, departments: filters.departments, project: filters.project, stage: filters.stage }, FILTER.dashTrendStart, FILTER.dashTrendEnd);
    const last3 = dashPreviousMonths(currentMonth, 3);
    const last6 = dashPreviousMonths(currentMonth, 6);
    const yearStart = `${currentMonth.slice(0, 4)}-01`;
    const quickActive = kind => kind === '3'
      ? FILTER.dashTrendStart === last3[0] && FILTER.dashTrendEnd === currentMonth
      : kind === '6'
        ? FILTER.dashTrendStart === last6[0] && FILTER.dashTrendEnd === currentMonth
        : FILTER.dashTrendStart === yearStart && FILTER.dashTrendEnd === currentMonth;
    const dimensionOptions = [
      `<optgroup label="课级单位">${units.map(unit => `<option value="${W.esc(unit)}" ${FILTER.dashDims.includes(unit) ? 'selected' : ''}>${W.esc(unit)}</option>`).join('')}</optgroup>`,
      `<optgroup label="分发区域">${regions.map(region => `<option value="${W.esc(region)}" ${FILTER.dashDims.includes(region) ? 'selected' : ''}>${W.esc(region)}</option>`).join('')}</optgroup>`
    ].join('');
    const departmentOptions = departments.map(department => `<option value="${W.esc(department)}" ${FILTER.dashDepts.includes(department) ? 'selected' : ''}>${W.esc(department)}</option>`).join('');
    const phaseMap = new Map(consumptionSummary.phases.map(group => [group.phase, group]));
    const primaryPhasePanels = DASH_PRIMARY_PHASES.map(phase => dashboardPhasePanel(phase, phaseMap.get(phase))).join('');
    const extraPhasePanels = consumptionSummary.phases
      .filter(group => !DASH_PRIMARY_PHASES.includes(group.phase))
      .map(group => dashboardPhasePanel(group.phase, group))
      .join('');
    const periodSingle = filters.start === filters.end;
    const periodCurrent = periodSingle && filters.start === currentMonth;
    const overviewTitle = periodCurrent ? '本月大盘汇总' : periodSingle ? `${filters.start} 大盘汇总` : '所选期间大盘汇总';
    const purchaseLabel = periodCurrent ? '本月请购总数' : '期间请购总数';
    const consumptionLabel = periodCurrent ? '本月消耗总数' : '期间消耗总数';
    const periodRangeText = periodSingle ? filters.start : `${filters.start} 至 ${filters.end}`;
    const tableDimensions = [...new Set([...regions, ...byDimension.keys(), ...units])];
    const regionRows = tableDimensions.map(dimension => {
      const row = byDimension.get(dimension) || Object.fromEntries(DASH_METRICS.map(metric => [metric.key, 0]));
      return `<tr class="dash-region-row" data-dash-row="${W.esc(dimension)}"><td><b>${W.esc(dimension)}</b></td>${DASH_METRICS.map(metric => `<td>${dashboardMetricCell(metric.key, row[metric.key], dimension)}</td>`).join('')}</tr>`;
    }).join('');
    const totalRow = `<tr class="dash-total-row"><td><b>合计</b></td>${DASH_METRICS.map(metric => `<td>${dashboardMetricCell(metric.key, totals[metric.key], '')}</td>`).join('')}</tr>`;
    const cards = DASH_METRICS.map(metric => `<button class="dash-kpi ${metric.cls}" data-dash-metric="${metric.key}"><span class="l">${metric.label}</span><span class="v">${totals[metric.key]}</span><span class="s">点击查看具体单据</span></button>`).join('');
    pane.innerHTML = `
      ${W.SYNC.authMode === 'qnexus' && !W.isMemberMatched() ? `<div class="card"><div class="note err"><b>未匹配成员名单，请联系管理员</b><br>当前品集账号可以查看统计，但不能提交申领、审批或领用签字。请联系管理员 ${W.esc(W.systemAdminLabel())} 补建成员档案并配置审批路由。</div></div>` : ''}
      <div class="card dash-board">
        <h3>📊 申领消耗统计看板 <span class="sp"><button class="btn sm" id="dashExport">导出 Excel</button></span></h3>
        <div class="dash-filter-grid">
          <label>开始月份<input type="month" id="dashStart" value="${W.esc(filters.start)}"></label>
          <label>结束月份<input type="month" id="dashEnd" value="${W.esc(filters.end)}"></label>
          <label>项目<select id="dashProject"><option value="">全部项目</option>${projects.map(project => `<option value="${W.esc(project)}" ${filters.project === project ? 'selected' : ''}>${W.esc(project)}</option>`).join('')}</select></label>
          <label>项目阶段<select id="dashStage"><option value="">全部阶段</option>${stages.map(stage => `<option value="${W.esc(stage)}" ${filters.stage === stage ? 'selected' : ''}>${W.esc(stage)}</option>`).join('')}</select></label>
          <label class="dash-multi-filter">区域 / 课级单位<select id="dashDims" multiple size="4">${dimensionOptions}</select></label>
          <label class="dash-multi-filter">部门（可多选）<select id="dashDepts" multiple size="4">${departmentOptions}</select></label>
          <div class="dash-filter-actions"><button class="btn pri sm" id="dashApply">应用筛选</button><button class="btn sm" id="dashAllDims">全部区域</button><button class="btn sm" id="dashAllDepts">全部部门</button><button class="btn sm" id="dashCurrent">本月</button></div>
        </div>
        <p class="muted">部门筛选即时生效；区域筛选中，申领/到货按课级单位归类，下发/领用按分发区域归类；按住 Ctrl / Cmd 可多选。大盘汇总按数量合计，下方运营环节与趋势按笔数统计，不统计金额。</p>
      </div>
      <div class="card dash-overview">
        <h3>📈 ${overviewTitle} <span class="sp muted">统计区间 ${W.esc(periodRangeText)} · 按数量合计</span></h3>
        <div class="dash-overview-grid">
          <button type="button" class="dash-overview-card blue" data-overview-metric="purchase"><span class="l">${purchaseLabel}</span><span class="v">${W.fmtQty(overview.purchaseQty)}</span><span class="s">${overview.purchaseCount} 笔申领 · 点击查看申领明细</span></button>
          <button type="button" class="dash-overview-card orange" data-overview-metric="consumption"><span class="l">${consumptionLabel}</span><span class="v">${W.fmtQty(overview.consumptionQty)}</span><span class="s">${overview.consumptionCount} 笔下发 · 点击查看下发明细</span></button>
        </div>
        <p class="muted">请购按申领日期归入所选月份；消耗按分发日期归入所选月份；两项均跟随当前部门及其他筛选条件联动。</p>
      </div>
      <div class="card dash-detail-section">
        <h3>📦 二期 / 三期下发明细 <span class="sp muted">按申请部门分组；点击物料或「查看明细」展开逐笔下发明细</span></h3>
        <div class="dash-phase-grid">${primaryPhasePanels}</div>
        ${extraPhasePanels ? `<div class="dash-phase-extra"><h4>其他期别</h4>${extraPhasePanels}</div>` : ''}
      </div>
      <div class="dash-kpis">${cards}</div>
      <div class="card"><h3>📍 按区域汇总（运营环节 · 按笔数） <span class="sp muted">点击整行或任一数字下钻，明细可返回看板</span></h3>
        <div class="twrap" style="max-height:520px"><table class="dash-region-table"><thead><tr><th>区域 / 课级单位</th>${DASH_METRICS.map(metric => `<th>${metric.label}</th>`).join('')}</tr></thead><tbody>${regionRows}${totalRow}</tbody></table></div>
      </div>
      <div class="card trend-card"><h3>📈 月度趋势 <span class="sp muted">${trend.length ? `${trend[0].month} 至 ${trend[trend.length - 1].month}` : '暂无月份'}</span></h3>
        ${dashboardTrendChart(trend, FILTER.dashSeriesHidden)}
        <div class="trend-filter-bar">
          <label>开始月份<input type="month" id="trendStart" value="${W.esc(FILTER.dashTrendStart)}"></label>
          <label>结束月份<input type="month" id="trendEnd" value="${W.esc(FILTER.dashTrendEnd)}"></label>
          <button class="btn pri sm" id="trendApply">应用月份</button>
          <span class="trend-quick-label">快捷范围</span>
          <button class="btn sm trend-quick ${quickActive('3') ? 'active' : ''}" data-trend-quick="3">近3个月</button>
          <button class="btn sm trend-quick ${quickActive('6') ? 'active' : ''}" data-trend-quick="6">近6个月</button>
          <button class="btn sm trend-quick ${quickActive('year') ? 'active' : ''}" data-trend-quick="year">本年</button>
        </div>
      </div>`;
    $('#dashApply').onclick = () => {
      let start = $('#dashStart').value || W.thisMonth(), end = $('#dashEnd').value || start;
      if (end < start) [start, end] = [end, start];
      FILTER.dashStart = start; FILTER.dashEnd = end;
      FILTER.dashDims = [...$('#dashDims').selectedOptions].map(option => option.value);
      FILTER.dashDepts = [...$('#dashDepts').selectedOptions].map(option => option.value);
      FILTER.dashProject = $('#dashProject').value;
      FILTER.dashStage = $('#dashStage').value;
      W.renderAll();
    };
    $('#dashDepts').onchange = () => {
      FILTER.dashDepts = [...$('#dashDepts').selectedOptions].map(option => option.value);
      W.renderAll();
    };
    $('#dashAllDims').onclick = () => { FILTER.dashDims = []; W.renderAll(); };
    $('#dashAllDepts').onclick = () => { FILTER.dashDepts = []; W.renderAll(); };
    $('#dashCurrent').onclick = () => { FILTER.dashStart = W.thisMonth(); FILTER.dashEnd = W.thisMonth(); W.renderAll(); };
    $('#trendApply').onclick = () => {
      let start = $('#trendStart').value || currentMonth, end = $('#trendEnd').value || start;
      if (end < start) [start, end] = [end, start];
      FILTER.dashTrendStart = start; FILTER.dashTrendEnd = end;
      W.renderAll();
    };
    pane.querySelectorAll('[data-trend-quick]').forEach(button => button.onclick = () => {
      const kind = button.dataset.trendQuick;
      const months = kind === 'year' ? dashMonths(yearStart, currentMonth) : dashPreviousMonths(currentMonth, kind === '3' ? 3 : 6);
      FILTER.dashTrendStart = months[0];
      FILTER.dashTrendEnd = months[months.length - 1];
      W.renderAll();
    });
    $('#dashExport').onclick = exportMonth;
    pane.querySelectorAll('[data-trend-toggle]').forEach(button => button.onclick = () => {
      const key = button.dataset.trendToggle;
      const hidden = new Set(FILTER.dashSeriesHidden);
      if (hidden.has(key)) hidden.delete(key); else hidden.add(key);
      FILTER.dashSeriesHidden = [...hidden];
      const group = pane.querySelector(`[data-trend-series="${key}"]`);
      if (group) group.classList.toggle('trend-series-hidden', hidden.has(key));
      button.classList.toggle('inactive', hidden.has(key));
      button.setAttribute('aria-pressed', hidden.has(key) ? 'false' : 'true');
    });
    bindTrendTooltip(pane);
    pane.querySelectorAll('[data-overview-metric]').forEach(button => button.onclick = () => {
      if (button.dataset.overviewMetric === 'purchase') {
        openDashboardPurchaseDetail(filteredRecords, `${overviewTitle} · 请购明细`);
      } else {
        openDashboardConsumptionDetail(filteredConsumption, { title: `${overviewTitle} · 全部下发明细`, filePrefix: `${overviewTitle}_全部下发明细` });
      }
    });
    pane.querySelectorAll('.dash-material-row').forEach(row => {
      const openDetail = () => {
        const phase = row.dataset.dashMaterialPhase || '';
        const dept = row.dataset.dashMaterialDept || '';
        const key = row.dataset.dashMaterialKey || '';
        const matching = filteredConsumption.filter(detail => detail.phase === phase && detail.dept === dept && (detail.materialId || detail.materialName) === key);
        const materialName = matching[0] ? matching[0].materialName : '物料';
        openDashboardConsumptionDetail(matching, {
          title: `${phase} · ${dept} · ${materialName} 下发明细`,
          filePrefix: `${phase}_${dept}_${materialName}_下发明细`
        });
      };
      row.onclick = openDetail;
    });
    pane.querySelectorAll('.dash-kpi[data-dash-metric]').forEach(button => button.onclick = () => openDashboardDrill(button.dataset.dashMetric, '', filteredRecords));
    pane.querySelectorAll('.dash-number[data-dash-metric]').forEach(button => button.onclick = event => {
      event.stopPropagation();
      openDashboardDrill(button.dataset.dashMetric, button.dataset.dashDimension, filteredRecords);
    });
    pane.querySelectorAll('.dash-region-row[data-dash-row]').forEach(row => row.onclick = () => openDashboardDrill('all', row.dataset.dashRow, filteredRecords));
  }

  function bindTrendTooltip(root) {
    const shell = root.querySelector('.trend-chart-shell');
    const tooltip = root.querySelector('#trendTooltip');
    if (!shell || !tooltip) return;
    root.querySelectorAll('.trend-point-hit').forEach(point => {
      const show = event => {
        tooltip.textContent = `${point.dataset.trendMonth} · ${point.dataset.trendLabel}：${point.dataset.trendValue} 笔`;
        const rect = shell.getBoundingClientRect();
        const left = Math.max(8, Math.min(rect.width - 210, event.clientX - rect.left + 12));
        const top = Math.max(8, Math.min(rect.height - 54, event.clientY - rect.top + 12));
        tooltip.style.left = `${left}px`;
        tooltip.style.top = `${top}px`;
        tooltip.classList.add('show');
      };
      point.addEventListener('mouseenter', show);
      point.addEventListener('mousemove', show);
      point.addEventListener('mouseleave', () => tooltip.classList.remove('show'));
    });
  }

  function sourceDetailRecords(source, metric, month) {
    const purchases = W.list('purchases').filter(purchase => W.purchaseRequestSource(purchase) === source);
    const purchaseById = new Map(purchases.map(purchase => [purchase.id, purchase]));
    const records = [];
    if (metric === 'purchase' || metric === 'pendingReview' || metric === 'pendingApproval') {
      for (const purchase of purchases) {
        if (!W.inMonth(purchase.date, month)) continue;
        const status = W.purchaseApprovalStatus(purchase);
        if (metric === 'pendingReview' && status !== W.APPROVAL_PENDING) continue;
        if (metric === 'pendingApproval' && status !== W.APPROVAL_WAITING) continue;
        const material = W.get('materials', purchase.mid);
        records.push({
          date: purchase.date, type: '申领', material: material ? material.name : '（已删物料）',
          qty: purchase.qty, ref: purchase.id, status: W.purchaseStatus(purchase), by: purchase.by,
        });
      }
    }
    if (metric === 'arrival') {
      for (const arrival of W.list('arrivals')) {
        const purchase = arrival.pid ? purchaseById.get(arrival.pid) : null;
        if (!purchase || !W.inMonth(arrival.arrDate, month)) continue;
        const material = W.get('materials', arrival.mid);
        records.push({
          date: arrival.arrDate, type: '到货', material: material ? material.name : '（已删物料）',
          qty: arrival.arrQty, ref: purchase.id, status: '已到货', by: arrival.by,
        });
      }
    }
    if (metric === 'receipt') {
      for (const receipt of W.list('receipts')) {
        if (!W.inMonth(receipt.recvAt, month)) continue;
        const arrival = W.get('arrivals', receipt.aid);
        const purchase = arrival && arrival.pid ? purchaseById.get(arrival.pid) : null;
        if (!purchase) continue;
        const material = W.get('materials', arrival.mid);
        records.push({
          date: receipt.recvAt, type: '实收', material: material ? material.name : '（已删物料）',
          qty: receipt.recvQty, ref: purchase.id, status: '已签收', by: receipt.recvBy,
        });
      }
    }
    return records;
  }
  function openSourceDetail(source, metric) {
    const month = FILTER.dash === 'all' ? W.thisMonth() : FILTER.dash;
    const labels = { purchase: '本月申领', arrival: '本月到货', receipt: '文员实收', pendingReview: '待审核', pendingApproval: '待核准' };
    const records = sourceDetailRecords(source, metric, month);
    const rows = records.sort((a, b) => String(b.date).localeCompare(String(a.date))).map(record =>
      `<tr><td>${W.esc(record.date)}</td><td>${W.esc(record.type)}</td><td>${W.esc(record.material)}</td><td>${W.fmtQty(record.qty)}</td><td>${W.esc(record.status)}</td><td>${W.esc(record.by || '—')}</td><td>${W.esc(record.ref)}</td></tr>`
    ).join('') || `<tr><td colspan="7" class="empty">${W.esc(month)} 暂无${source}${labels[metric] || ''}记录</td></tr>`;
    openModal(modalShell(`${source} · ${labels[metric] || '明细'}（${W.esc(month)}）`, `
      <p class="muted">分类来自申领单来源；到货按到货日期、实收按签收日期归入同一申领来源。</p>
      <div class="twrap" style="max-height:460px"><table><thead><tr><th>日期</th><th>类型</th><th>物料</th><th>数量</th><th>状态</th><th>经手人</th><th>关联申领</th></tr></thead><tbody>${rows}</tbody></table></div>
    `, `<button class="btn" onclick="closeModal()">关闭</button><button class="btn pri" onclick="closeModal();goTab('purchases')">去申领台账</button>`));
  }
  function renderPendingTable() {
    const p = W.pendingDocs();
    const rows = [];
    p['待审核'].filter(W.canReviewPurchase).forEach(r => { const mt = W.get('materials', r.mid); rows.push(`<tr><td><span class="tag yellow">待审核</span></td><td>${W.esc(mt ? mt.name : '?')}</td><td>申领 ${W.fmtQty(r.qty)}</td><td>${W.esc(r.date || '')}</td><td>${W.esc(r.by || '')}</td><td><button class="btn sm" onclick="goTab('purchases')">去审核</button></td></tr>`); });
    p['待核准'].filter(W.canApprovePurchase).forEach(r => { const mt = W.get('materials', r.mid); rows.push(`<tr><td><span class="tag blue">待核准</span></td><td>${W.esc(mt ? mt.name : '?')}</td><td>申领 ${W.fmtQty(r.qty)}</td><td>${W.esc(r.date || '')}</td><td>${W.esc(r.reviewedBy || r.by || '')}</td><td><button class="btn sm" onclick="goTab('purchases')">去核准</button></td></tr>`); });
    p['待到货'].forEach(r => { const mt = W.get('materials', r.mid); rows.push(`<tr><td><span class="tag blue">待到货</span></td><td>${W.esc(mt ? mt.name : '?')}</td><td>申领 ${W.fmtQty(r.qty)}</td><td>${W.esc(r.date || '')}</td><td>${W.esc(r.by || '')}</td><td><button class="btn sm pri" onclick="goArrival('${r.id}')">登记到货</button></td></tr>`); });
    p['待签收'].forEach(r => { const mt = W.get('materials', r.mid); rows.push(`<tr><td><span class="tag yellow">待签收</span></td><td>${W.esc(mt ? mt.name : '?')}</td><td>到货 ${W.fmtQty(r.arrQty)}</td><td>${W.esc(r.arrDate || '')}</td><td>${W.esc(r.by || '')}</td><td><button class="btn sm" onclick="goTab('arrivals')">去处理</button></td></tr>`); });
    p['待领用确认'].forEach(r => { const mt = W.get('materials', r.mid); rows.push(`<tr><td><span class="tag red">待领用确认</span></td><td>${W.esc(mt ? mt.name : '?')}</td><td>分发 ${W.fmtQty(r.qty)} → ${W.esc(dashRegionOf(r))}</td><td>${W.esc(r.at || '')}</td><td>${W.esc(r.byWho || '')}</td><td><button class="btn sm" onclick="goTab('dispatch')">去电子签字</button></td></tr>`); });
    return rows.length ? `<div class="twrap"><table><thead><tr><th>状态</th><th>物料</th><th>数量</th><th>日期</th><th>操作人</th><th></th></tr></thead><tbody>${rows.join('')}</tbody></table></div>` : '<p class="empty">🎉 没有待办单据</p>';
  }
  window.goTab = switchTab;
  window.goArrival = id => { switchTab('arrivals'); arrivalForm(null, id); };

  async function exportMonth() {
    const start = FILTER.dashStart || W.thisMonth();
    const end = FILTER.dashEnd || start;
    const filters = {
      start, end,
      dimensions: FILTER.dashDims,
      departments: FILTER.dashDepts,
      project: FILTER.dashProject,
      stage: FILTER.dashStage
    };
    const allRecords = dashboardRecords();
    const records = filterDashboardRecords(allRecords, filters);
    const allConsumption = dashboardConsumptionDetails();
    const consumption = filterDashboardConsumptionDetails(allConsumption, filters);
    const overview = dashboardOverview(records, consumption);
    const consumptionSummary = summarizeDashboardConsumptionDetails(consumption);
    const { totals, byDimension } = summarizeDashboardRecords(records);
    const trendStart = FILTER.dashTrendStart || start;
    const trendEnd = FILTER.dashTrendEnd || end;
    const trend = dashboardTrend(allRecords, { dimensions: FILTER.dashDims, departments: FILTER.dashDepts, project: FILTER.dashProject, stage: FILTER.dashStage }, trendStart, trendEnd);
    const metricHeaders = DASH_METRICS.map(metric => metric.label);
    const materialSummaryRows = [
      ['期别', '部门', '存货编码', '物料名称', '规格型号', '单位', '下发笔数', '下发数量', '最近下发'],
      ...consumptionSummary.phases.flatMap(phase => phase.departments.flatMap(department => department.materials.map(material => [
        phase.phase, department.dept, material.materialCode || '', material.materialName || '', material.materialSpec || '',
        material.unit || '', material.count, material.qty, material.latestDate || ''
      ])))
    ];
    const summaryRows = [
      ['物资申领与消耗追溯 V1.2.55 · 申领消耗统计看板'],
      ['开始月份', start], ['结束月份', end],
      ['部门', FILTER.dashDepts.length ? FILTER.dashDepts.join('、') : '全部'],
      ['区域 / 课级单位', FILTER.dashDims.length ? FILTER.dashDims.join('、') : '全部'],
      ['项目', FILTER.dashProject || '全部'], ['项目阶段', FILTER.dashStage || '全部'],
      [],
      ['大盘汇总（数量合计）'], ['指标', '数量', '笔数'],
      ['请购总数', overview.purchaseQty, overview.purchaseCount],
      ['消耗总数', overview.consumptionQty, overview.consumptionCount],
      [],
      ['物资下发汇总（期别 / 部门 / 物料）'], ...materialSummaryRows,
      [],
      ['运营环节汇总（按笔数）'], ['汇总指标', '笔数'], ...DASH_METRICS.map(metric => [metric.label, totals[metric.key]]),
      [],
      ['区域汇总'], ['区域 / 课级单位', ...metricHeaders],
      ...[...new Set([...byDimension.keys()])].sort((a, b) => a.localeCompare(b, 'zh-CN')).map(dimension => {
        const row = byDimension.get(dimension);
        return [dimension, ...DASH_METRICS.map(metric => row[metric.key])];
      }),
      ['合计', ...DASH_METRICS.map(metric => totals[metric.key])],
      [], ['月度趋势', `${trendStart} 至 ${trendEnd}`], ['月份', ...metricHeaders, '积压合计'],
      ...trend.map(point => [point.month, ...DASH_METRICS.map(metric => point[metric.key]), point.backlog])
    ];
    const detailRows = [
      ['日期', '环节', '物料', '区域 / 课级单位', '项目', '项目阶段', '经办人', '状态', '关联单据'],
      ...records.sort((a, b) => String(b.date).localeCompare(String(a.date))).map(record => [
        record.date, record.type, record.material, record.dimension, record.project, record.projectStage,
        record.by || '', record.status || '', record.ref || ''
      ])
    ];
    const dispatchRows = [
      DASH_DISPATCH_DETAIL_HEADERS,
      ...consumption.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).map(dashboardDispatchRow)
    ];
    try {
      const bytes = await W.xlsxBuild([
        { name: '统计汇总', rows: summaryRows },
        { name: '物资下发汇总', rows: materialSummaryRows },
        { name: '下发明细', rows: dispatchRows },
        { name: '单据明细', rows: detailRows }
      ]);
      W.downloadBlob(bytes, `申领消耗统计_${start}_${end}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      W.logOp('导出', 'dashboard', '', `导出 ${start} 至 ${end} 申领消耗统计看板 Excel（部门：${FILTER.dashDepts.length ? FILTER.dashDepts.join('、') : '全部'}；下发 ${consumption.length} 笔）`); W.saveState();
      W.toast('统计看板已导出');
    } catch (e) { W.toast('导出失败：' + e.message); }
  }

  /* ================= 管理看板 ================= */
  const MGMT_DETAIL_MODES = [
    { key: 'material', label: '单物料下发明细' },
    { key: 'phase2', label: '二期下发明细' },
    { key: 'phase3', label: '三期下发明细' }
  ];
  const MGMT_BAR_SERIES = [
    { key: 'purchaseQty', label: '请购量', color: '#2563eb' },
    { key: 'consumptionQty', label: '消耗量', color: '#d97706' }
  ];
  const MGMT_TREND_SERIES = [
    { key: 'purchaseQty', label: '请购量', color: '#2563eb' },
    { key: 'consumptionQty', label: '消耗量', color: '#d97706' },
    { key: 'phase2Qty', label: '二期下发', color: '#0ea5e9' },
    { key: 'phase3Qty', label: '三期下发', color: '#10b981' }
  ];
  const MGMT_PARENT_DEPARTMENTS = ['QC', 'Rel Lab', 'Metrology Lab', 'QPM', 'AIM', 'SQE', 'PQE', 'IQC', '品质办公室'];
  const MGMT_TOP_DEPARTMENTS = ['品质部', '品质管理部', ...MGMT_PARENT_DEPARTMENTS];
  const MGMT_SUB_DEPARTMENTS = ['MP IPQC', 'NPI IPQC', '量测室', '实验室', 'QPM', 'AIM', 'SQE', 'PQE', '品质办公室', 'OQC', 'IQC'];
  const MGMT_SUB_DEPARTMENT_PARENTS = Object.freeze(Object.fromEntries(
    MGMT_SUB_DEPARTMENTS.map(subDept => [subDept, W.dispatchParentOfRegion(subDept)])
  ));

  function mgmtNormalizeSubDepartment(value) {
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

  function mgmtIsSubDepartmentValue(value) {
    const raw = String(value == null ? '' : value).trim();
    if (!raw || MGMT_TOP_DEPARTMENTS.includes(raw)) return false;
    if (/[、,，/]/.test(raw)) {
      return raw.split(/[、,，/]/).some(part => MGMT_SUB_DEPARTMENTS.includes(mgmtNormalizeSubDepartment(part)));
    }
    const normalized = mgmtNormalizeSubDepartment(raw);
    return MGMT_SUB_DEPARTMENTS.includes(normalized) || normalized !== raw;
  }

  function mgmtTopDeptValue(value) {
    const raw = String(value == null ? '' : value).trim();
    if (!raw) return '未填写部门';
    if (MGMT_TOP_DEPARTMENTS.includes(raw)) return raw;
    const normalized = mgmtNormalizeSubDepartment(raw);
    if (MGMT_SUB_DEPARTMENT_PARENTS[normalized]) return MGMT_SUB_DEPARTMENT_PARENTS[normalized];
    if (MGMT_PARENT_DEPARTMENTS.includes(normalized)) return normalized;
    return mgmtIsSubDepartmentValue(raw) ? '品质部' : raw;
  }

  function mgmtParentToSubDept(parentDept) {
    if (parentDept === 'Rel Lab') return '实验室';
    if (parentDept === 'Metrology Lab') return '量测室';
    return parentDept;
  }

  function mgmtResolvedTopDept(subDept, fallbackDept) {
    const normalized = mgmtNormalizeSubDepartment(subDept);
    if (MGMT_SUB_DEPARTMENT_PARENTS[normalized]) return MGMT_SUB_DEPARTMENT_PARENTS[normalized];
    if (MGMT_PARENT_DEPARTMENTS.includes(normalized)) return normalized;
    return mgmtTopDeptValue(fallbackDept);
  }

  function mgmtPurchaseSubDept(purchase) {
    const unit = mgmtNormalizeSubDepartment(purchase && purchase.oaRequestUnit)
      || mgmtNormalizeSubDepartment(purchase && purchase.areaStation);
    if (unit) return unit;
    const dept = String(purchase && purchase.dept || '').trim();
    return mgmtIsSubDepartmentValue(dept) ? mgmtNormalizeSubDepartment(dept) : '未分配下级部门';
  }

  function mgmtConsumptionSubDept(detail) {
    const regionId = String(detail && detail.regionId != null ? detail.regionId : '').trim();
    if (regionId) return mgmtNormalizeSubDepartment(regionId);
    const parentDept = String(detail && detail.parentDept || '').trim();
    if (parentDept) return mgmtParentToSubDept(parentDept);
    const rawRegion = String(detail && detail.region || '').trim();
    if (rawRegion) {
      if (MGMT_PARENT_DEPARTMENTS.includes(rawRegion)) return mgmtParentToSubDept(rawRegion);
      return mgmtNormalizeSubDepartment(rawRegion);
    }
    const requestUnit = mgmtNormalizeSubDepartment(detail && detail.requestUnit);
    if (requestUnit && requestUnit !== '—') return requestUnit;
    const dept = String(detail && detail.dept || '').trim();
    return mgmtIsSubDepartmentValue(dept) ? mgmtNormalizeSubDepartment(dept) : '未分配下级部门';
  }

  function mgmtQtyOf(item) {
    return W.num(item && item.mgmtQty != null ? item.mgmtQty : item && item.qty);
  }

  function mgmtSelectionKeys(keys) {
    return [...new Set((keys || []).map(key => {
      const value = String(key == null ? '' : key).trim();
      if (!value) return '';
      return value.includes(':') ? value : `dept:${value}`;
    }).filter(Boolean))];
  }

  function mgmtSelectedValues(selectedKeys, kind) {
    return selectedKeys.filter(key => key.startsWith(kind + ':')).map(key => key.slice(kind.length + 1));
  }

  function mgmtSelectionMatches(item, selectedKeys) {
    if (!selectedKeys.length) return true;
    const dept = item.mgmtDept != null ? item.mgmtDept : item.dept;
    const subDept = item.mgmtSubDept != null ? item.mgmtSubDept : '';
    return selectedKeys.some(key => {
      const index = key.indexOf(':');
      const kind = key.slice(0, index);
      const value = key.slice(index + 1);
      return kind === 'dept' ? dept === value : kind === 'sub' ? subDept === value : false;
    });
  }

  function mgmtDepartmentNames(purchases, consumption) {
    const names = new Set(MGMT_TOP_DEPARTMENTS);
    purchases.forEach(purchase => names.add(mgmtResolvedTopDept(mgmtPurchaseSubDept(purchase), purchase.dept || dashDepartmentOf(purchase))));
    consumption.forEach(detail => names.add(mgmtResolvedTopDept(mgmtConsumptionSubDept(detail), detail.dept)));
    return [...names].map(value => String(value || '').trim()).filter(Boolean).sort((a, b) => a.localeCompare(b, 'zh-CN'));
  }

  function mgmtSubDepartmentNames(purchases, consumption) {
    const names = new Set(MGMT_SUB_DEPARTMENTS);
    const add = value => { const normalized = mgmtNormalizeSubDepartment(value); if (normalized) names.add(normalized); };
    purchases.forEach(purchase => add(purchase.mgmtSubDept || mgmtPurchaseSubDept(purchase)));
    consumption.forEach(detail => add(detail.mgmtSubDept || mgmtConsumptionSubDept(detail)));
    const preferred = MGMT_SUB_DEPARTMENTS;
    return [...names].sort((a, b) => {
      const ai = preferred.indexOf(a), bi = preferred.indexOf(b);
      if (ai !== -1 || bi !== -1) return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
      return a.localeCompare(b, 'zh-CN');
    });
  }

  function mgmtFilteredPurchases(purchases, filters) {
    const selected = mgmtSelectionKeys(filters.departments);
    return purchases.map(purchase => {
      const mgmtSubDept = mgmtPurchaseSubDept(purchase);
      return {
        ...purchase,
        mgmtDept: mgmtResolvedTopDept(mgmtSubDept, purchase.dept || dashDepartmentOf(purchase)),
        mgmtSubDept,
        mgmtQty: W.num(purchase.qty)
      };
    }).filter(item => {
      const month = W.monthOf(item.date);
      if (month < filters.start || month > filters.end) return false;
      return mgmtSelectionMatches(item, selected);
    });
  }

  function mgmtFilteredConsumption(consumption, filters) {
    const selected = mgmtSelectionKeys(filters.departments);
    return consumption.map(detail => {
      const mgmtSubDept = mgmtConsumptionSubDept(detail);
      return {
        ...detail,
        mgmtDept: mgmtResolvedTopDept(mgmtSubDept, detail.dept),
        mgmtSubDept,
        mgmtQty: W.num(detail.qty)
      };
    }).filter(item => {
      const month = W.monthOf(item.date);
      if (month < filters.start || month > filters.end) return false;
      return mgmtSelectionMatches(item, selected);
    });
  }

  function mgmtOverview(purchases, consumption) {
    const overview = {
      purchaseQty: 0, purchaseCount: purchases.length,
      consumptionQty: 0, consumptionCount: consumption.length,
      phase2Qty: 0, phase2Count: 0, phase3Qty: 0, phase3Count: 0, otherQty: 0
    };
    purchases.forEach(purchase => { overview.purchaseQty += mgmtQtyOf(purchase); });
    consumption.forEach(detail => {
      const qty = mgmtQtyOf(detail);
      overview.consumptionQty += qty;
      if (detail.phase === '二期') { overview.phase2Qty += qty; overview.phase2Count += 1; }
      else if (detail.phase === '三期') { overview.phase3Qty += qty; overview.phase3Count += 1; }
      else overview.otherQty += qty;
    });
    return overview;
  }

  function mgmtDepartmentRows(purchases, consumption, dimension, selectedKeys) {
    const key = dimension === 'mgmtSubDept' ? 'mgmtSubDept' : 'mgmtDept';
    const selected = mgmtSelectionKeys(selectedKeys);
    const selectedValues = mgmtSelectedValues(selected, dimension === 'mgmtSubDept' ? 'sub' : 'dept');
    const rows = new Map();
    const empty = label => ({ label, purchaseQty: 0, purchaseCount: 0, consumptionQty: 0, consumptionCount: 0, phase2Qty: 0, phase3Qty: 0, otherQty: 0 });
    const ensure = label => {
      if (!rows.has(label)) rows.set(label, empty(label));
      return rows.get(label);
    };
    purchases.forEach(item => {
      const row = ensure(item[key] || '未分配下级部门');
      row.purchaseQty += mgmtQtyOf(item);
      row.purchaseCount += 1;
    });
    consumption.forEach(item => {
      const row = ensure(item[key] || '未分配下级部门');
      const qty = mgmtQtyOf(item);
      row.consumptionQty += qty;
      row.consumptionCount += 1;
      if (item.phase === '二期') row.phase2Qty += qty;
      else if (item.phase === '三期') row.phase3Qty += qty;
      else row.otherQty += qty;
    });
    let list = selectedValues.length
      ? selectedValues.map(label => rows.get(label) || empty(label))
      : [...rows.values()].filter(row => row.purchaseQty > 0 || row.consumptionQty > 0);
    return list.sort((a, b) => (b.purchaseQty + b.consumptionQty) - (a.purchaseQty + a.consumptionQty) || a.label.localeCompare(b.label, 'zh-CN'));
  }

  function mgmtMaterialRows(consumption) {
    const rows = new Map();
    consumption.forEach(detail => {
      const key = detail.materialId || detail.materialName;
      if (!rows.has(key)) {
        rows.set(key, {
          key,
          materialName: detail.materialName || '（已删物料）',
          materialCode: detail.materialCode || '',
          materialSpec: detail.materialSpec || '',
          unit: detail.unit || '',
          qty: 0, phase2Qty: 0, phase3Qty: 0, count: 0, latestDate: ''
        });
      }
      const row = rows.get(key);
      const qty = mgmtQtyOf(detail);
      row.qty += qty;
      if (detail.phase === '二期') row.phase2Qty += qty;
      else if (detail.phase === '三期') row.phase3Qty += qty;
      row.count += 1;
      if (String(detail.date || '') > row.latestDate) row.latestDate = String(detail.date || '');
    });
    return [...rows.values()].sort((a, b) => b.qty - a.qty || a.materialName.localeCompare(b.materialName, 'zh-CN'));
  }

  function mgmtTrendPoints(purchases, consumption, start, end) {
    const months = dashMonths(start, end);
    const purchaseByMonth = new Map();
    const consumptionByMonth = new Map();
    purchases.forEach(purchase => {
      const month = W.monthOf(purchase.date);
      purchaseByMonth.set(month, (purchaseByMonth.get(month) || 0) + mgmtQtyOf(purchase));
    });
    consumption.forEach(detail => {
      const month = W.monthOf(detail.date);
      if (!consumptionByMonth.has(month)) consumptionByMonth.set(month, { qty: 0, phase2Qty: 0, phase3Qty: 0 });
      const row = consumptionByMonth.get(month);
      const qty = mgmtQtyOf(detail);
      row.qty += qty;
      if (detail.phase === '二期') row.phase2Qty += qty;
      else if (detail.phase === '三期') row.phase3Qty += qty;
    });
    return months.map(month => {
      const c = consumptionByMonth.get(month) || { qty: 0, phase2Qty: 0, phase3Qty: 0 };
      return {
        month,
        purchaseQty: purchaseByMonth.get(month) || 0,
        consumptionQty: c.qty,
        phase2Qty: c.phase2Qty,
        phase3Qty: c.phase3Qty
      };
    });
  }

  function mgmtAxisScale(max) {
    if (!Number.isFinite(max) || max <= 0) return { max: 1, ticks: [0, 1] };
    if (max <= 4) {
      const top = Math.ceil(max);
      return { max: top, ticks: Array.from({ length: top + 1 }, (_, index) => index) };
    }
    const targetTicks = 4;
    const rawStep = max / targetTicks;
    const magnitude = 10 ** Math.floor(Math.log10(rawStep));
    const residual = rawStep / magnitude;
    const niceResidual = residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 5 ? 5 : 10;
    const step = niceResidual * magnitude;
    const top = step * targetTicks;
    return { max: top, ticks: Array.from({ length: targetTicks + 1 }, (_, index) => index * step) };
  }

  function mgmtCompact(value) {
    const number = W.num(value);
    if (number >= 100000000) return (number / 100000000).toFixed(1).replace(/\.0$/, '') + '亿';
    if (number >= 10000) return (number / 10000).toFixed(1).replace(/\.0$/, '') + '万';
    if (number >= 1000) return (number / 1000).toFixed(1).replace(/\.0$/, '') + '千';
    return W.fmtQty(number);
  }

  function mgmtLegend(items, shape) {
    const cls = shape === 'line' ? 'mgmt-legend-line' : 'mgmt-legend-dot';
    return `<div class="mgmt-chart-legend">${items.map(item => `<span><i class="${cls}" style="background:${item.color}"></i>${W.esc(item.label)}</span>`).join('')}</div>`;
  }

  function mgmtChartEmpty(text) {
    return `<div class="mgmt-chart-empty">${W.esc(text)}</div>`;
  }

  function mgmtGroupedBarChart(rows) {
    const data = rows.filter(row => row.purchaseQty > 0 || row.consumptionQty > 0);
    if (!data.length) return mgmtChartEmpty('所选时间与部门条件下暂无请购或消耗数据');
    const width = Math.max(720, data.length * 180 + 100), height = 320, left = 62, right = 24, top = 30, bottom = 48;
    const plotW = width - left - right, plotH = height - top - bottom;
    const scale = mgmtAxisScale(Math.max(1, ...data.flatMap(row => [row.purchaseQty, row.consumptionQty])));
    const yAt = value => top + plotH - (W.num(value) / scale.max) * plotH;
    const grid = scale.ticks.map(value => `<line x1="${left}" y1="${yAt(value)}" x2="${width - right}" y2="${yAt(value)}" stroke="${value === 0 ? '#cbd5e1' : '#e5e7eb'}"/><text x="${left - 10}" y="${yAt(value) + 4}" text-anchor="end" class="mgmt-axis-label">${W.esc(mgmtCompact(value))}</text>`).join('');
    const groupW = plotW / data.length;
    const barW = Math.min(54, Math.max(16, groupW * 0.22));
    const gap = 8;
    const bars = data.map((row, index) => {
      const centerX = left + groupW * (index + 0.5);
      const xStart = centerX - (barW * 2 + gap) / 2;
      const rects = MGMT_BAR_SERIES.map((item, seriesIndex) => {
        const value = W.num(row[item.key]);
        const x = xStart + seriesIndex * (barW + gap);
        const y = yAt(value);
        const barHeight = Math.max(0, yAt(0) - y);
        const count = item.key === 'purchaseQty' ? row.purchaseCount : row.consumptionCount;
        const tip = `${row.label} · ${item.label}：${W.fmtQty(value)}（${count} 笔）`;
        return `<rect class="mgmt-bar" data-mgmt-series="${item.key}" data-mgmt-chart-dept="${W.esc(row.label)}" data-mgmt-value="${value}" x="${x}" y="${y}" width="${barW}" height="${barHeight}" rx="3" fill="${item.color}" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></rect>${value > 0 ? `<text class="mgmt-bar-label" x="${x + barW / 2}" y="${Math.max(15, y - 6)}" text-anchor="middle">${W.esc(mgmtCompact(value))}</text>` : ''}`;
      }).join('');
      return `${rects}<text class="mgmt-axis-label" x="${centerX}" y="${height - 18}" text-anchor="middle">${W.esc(row.label)}</text>`;
    }).join('');
    return `<div class="mgmt-chart-shell">${mgmtLegend(MGMT_BAR_SERIES, 'dot')}<div class="mgmt-chart-scroll"><svg class="mgmt-chart-svg" data-mgmt-chart="department" viewBox="0 0 ${width} ${height}" style="min-width:${width}px" role="img" aria-label="按部门展示请购量与消耗量对比">${grid}${bars}</svg></div><div class="mgmt-chart-tooltip"></div></div>`;
  }

  function mgmtStackedBarChart(rows) {
    const data = rows.filter(row => row.phase2Qty > 0 || row.phase3Qty > 0 || row.otherQty > 0);
    if (!data.length) return mgmtChartEmpty('所选时间与部门条件下暂无下发明细');
    const hasOther = data.some(row => row.otherQty > 0);
    const parts = [
      { key: 'phase2Qty', label: '二期下发', color: '#0ea5e9' },
      { key: 'phase3Qty', label: '三期下发', color: '#10b981' }
    ];
    if (hasOther) parts.push({ key: 'otherQty', label: '其他期别', color: '#94a3b8' });
    const width = Math.max(720, data.length * 180 + 100), height = 320, left = 62, right = 24, top = 30, bottom = 48;
    const plotW = width - left - right, plotH = height - top - bottom;
    const totals = data.map(row => row.phase2Qty + row.phase3Qty + row.otherQty);
    const scale = mgmtAxisScale(Math.max(1, ...totals));
    const yAt = value => top + plotH - (W.num(value) / scale.max) * plotH;
    const grid = scale.ticks.map(value => `<line x1="${left}" y1="${yAt(value)}" x2="${width - right}" y2="${yAt(value)}" stroke="${value === 0 ? '#cbd5e1' : '#e5e7eb'}"/><text x="${left - 10}" y="${yAt(value) + 4}" text-anchor="end" class="mgmt-axis-label">${W.esc(mgmtCompact(value))}</text>`).join('');
    const groupW = plotW / data.length;
    const barW = Math.min(64, Math.max(22, groupW * 0.42));
    const bars = data.map((row, index) => {
      const centerX = left + groupW * (index + 0.5);
      const x = centerX - barW / 2;
      let base = 0;
      const segments = parts.map(part => {
        const value = W.num(row[part.key]);
        if (value <= 0) return '';
        const y0 = yAt(base), y1 = yAt(base + value);
        base += value;
        const tip = `${row.label} · ${part.label}：${W.fmtQty(value)}`;
        return `<rect class="mgmt-bar" data-mgmt-series="${part.key}" data-mgmt-chart-dept="${W.esc(row.label)}" data-mgmt-value="${value}" x="${x}" y="${y1}" width="${barW}" height="${Math.max(1, y0 - y1)}" rx="2" fill="${part.color}" stroke="#fff" stroke-width="1" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></rect>`;
      }).join('');
      const total = base;
      return `${segments}${total > 0 ? `<text class="mgmt-bar-label" x="${centerX}" y="${Math.max(15, yAt(total) - 6)}" text-anchor="middle">${W.esc(mgmtCompact(total))}</text>` : ''}<text class="mgmt-axis-label" x="${centerX}" y="${height - 18}" text-anchor="middle">${W.esc(row.label)}</text>`;
    }).join('');
    return `<div class="mgmt-chart-shell">${mgmtLegend(parts, 'dot')}<div class="mgmt-chart-scroll"><svg class="mgmt-chart-svg" data-mgmt-chart="phase-stack" viewBox="0 0 ${width} ${height}" style="min-width:${width}px" role="img" aria-label="按部门展示二期和三期下发量构成">${grid}${bars}</svg></div><div class="mgmt-chart-tooltip"></div></div>`;
  }

  function mgmtTrendChart(points) {
    const hasData = points.some(point => point.purchaseQty > 0 || point.consumptionQty > 0 || point.phase2Qty > 0 || point.phase3Qty > 0);
    if (!hasData) return mgmtChartEmpty('所选时间与部门条件下暂无月度趋势数据');
    const width = Math.max(1400, points.length * 100 + 120), height = 320, left = 62, right = 24, top = 30, bottom = 46;
    const plotW = width - left - right, plotH = height - top - bottom;
    const scale = mgmtAxisScale(Math.max(1, ...points.flatMap(point => MGMT_TREND_SERIES.map(series => point[series.key]))));
    const xAt = index => points.length <= 1 ? left + plotW / 2 : left + index * plotW / (points.length - 1);
    const yAt = value => top + plotH - (W.num(value) / scale.max) * plotH;
    const grid = scale.ticks.map(value => `<line x1="${left}" y1="${yAt(value)}" x2="${width - right}" y2="${yAt(value)}" stroke="${value === 0 ? '#cbd5e1' : '#e5e7eb'}"/><text x="${left - 10}" y="${yAt(value) + 4}" text-anchor="end" class="mgmt-axis-label">${W.esc(mgmtCompact(value))}</text>`).join('');
    const sameYear = new Set(points.map(point => point.month.slice(0, 4))).size === 1;
    const xLabels = points.map((point, index) => {
      const label = sameYear ? `${Number(point.month.slice(5))}月` : point.month.slice(2);
      return `<text x="${xAt(index)}" y="${height - 18}" text-anchor="middle" class="mgmt-axis-label">${W.esc(label)}</text>`;
    }).join('');
    const lines = MGMT_TREND_SERIES.map(series => {
      const pointsText = points.map((point, index) => `${xAt(index)},${yAt(point[series.key])}`).join(' ');
      const dots = points.map((point, index) => {
        const tip = `${point.month} · ${series.label}：${W.fmtQty(point[series.key])}`;
        return `<circle class="mgmt-trend-point" cx="${xAt(index)}" cy="${yAt(point[series.key])}" r="4" fill="${series.color}" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></circle>`;
      }).join('');
      return `<g data-mgmt-series="${series.key}"><polyline points="${pointsText}" fill="none" stroke="${series.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>${dots}</g>`;
    }).join('');
    return `<div class="mgmt-chart-shell">${mgmtLegend(MGMT_TREND_SERIES, 'line')}<div class="mgmt-chart-scroll"><svg class="mgmt-chart-svg" data-mgmt-chart="trend" viewBox="0 0 ${width} ${height}" style="min-width:${width}px" role="img" aria-label="月度请购量、消耗量及二期和三期下发趋势">${grid}${xLabels}${lines}</svg></div><div class="mgmt-chart-tooltip"></div></div>`;
  }

  function mgmtMaterialDetailTable(rows) {
    if (!rows.length) return '<p class="empty">所选时间与部门条件下暂无下发明细</p>';
    const body = rows.map(row => `<tr data-mgmt-material-row="${W.esc(row.key)}">
      <td><b>${W.esc(row.materialName)}</b>${row.materialCode ? `<br><span class="muted">${W.esc(row.materialCode)}</span>` : ''}</td>
      <td>${W.esc(row.materialSpec || '—')}</td>
      <td>${W.esc(row.unit || '—')}</td>
      <td class="num-cell">${W.fmtQty(row.phase2Qty)}</td>
      <td class="num-cell">${W.fmtQty(row.phase3Qty)}</td>
      <td class="num-cell"><b>${W.fmtQty(row.qty)}</b></td>
      <td class="num-cell">${row.count}</td>
      <td>${W.esc(row.latestDate || '—')}</td>
    </tr>`).join('');
    return `<div class="twrap mgmt-detail-table-wrap"><table class="mgmt-detail-table"><thead><tr><th>物料</th><th>规格型号</th><th>单位</th><th>二期数量</th><th>三期数量</th><th>下发总量</th><th>下发笔数</th><th>最近下发</th></tr></thead><tbody>${body}</tbody></table></div>`;
  }

  function mgmtDispatchDetailTable(details) {
    if (!details.length) return '<p class="empty">所选时间与部门条件下暂无该期下发明细</p>';
    const body = details.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).map(detail => `<tr data-mgmt-dispatch-row="${W.esc(detail.id)}">
      <td>${W.esc(detail.date || '—')}</td>
      <td>${W.esc(detail.dept || '—')}</td>
      <td>${W.esc(detail.mgmtSubDept || mgmtConsumptionSubDept(detail))}</td>
      <td><b>${W.esc(detail.materialName)}</b>${detail.materialCode ? `<br><span class="muted">${W.esc(detail.materialCode)}</span>` : ''}</td>
      <td>${W.esc(detail.materialSpec || '—')}</td>
      <td class="num-cell"><b>${W.fmtQty(detail.qty)}</b></td>
      <td>${W.esc(detail.unit || '—')}</td>
      <td>${W.esc(detail.region || '—')}</td>
      <td>${W.esc(detail.claimant || '—')}</td>
      <td>${detail.signoffStatus === '已电子签字' ? '<span class="tag green">已电子签字</span>' : '<span class="tag yellow">待领用确认</span>'}</td>
    </tr>`).join('');
    return `<div class="twrap mgmt-detail-table-wrap"><table class="mgmt-detail-table"><thead><tr><th>下发日期</th><th>一级部门</th><th>下级部门</th><th>物料</th><th>规格型号</th><th>下发数量</th><th>单位</th><th>分发区域</th><th>领用人</th><th>电子签字</th></tr></thead><tbody>${body}</tbody></table></div>`;
  }

  function bindManagementChartTips(root) {
    root.querySelectorAll('.mgmt-chart-shell').forEach(shell => {
      const tooltip = shell.querySelector('.mgmt-chart-tooltip');
      if (!tooltip) return;
      const show = event => {
        const node = event.currentTarget;
        tooltip.textContent = node.dataset.mgmtTip || '';
        const rect = shell.getBoundingClientRect();
        const left = Math.max(8, Math.min(Math.max(8, rect.width - 230), event.clientX - rect.left + 12));
        const top = Math.max(8, Math.min(Math.max(8, rect.height - 52), event.clientY - rect.top + 12));
        tooltip.style.left = `${left}px`;
        tooltip.style.top = `${top}px`;
        tooltip.classList.add('show');
      };
      shell.querySelectorAll('[data-mgmt-tip]').forEach(node => {
        node.addEventListener('mouseenter', show);
        node.addEventListener('mousemove', show);
        node.addEventListener('mouseleave', () => tooltip.classList.remove('show'));
      });
    });
  }

  function renderManagementDashboard() {
    const pane = $('#pane-management');
    if (!FILTER.mgmtStart) FILTER.mgmtStart = W.thisMonth();
    if (!FILTER.mgmtEnd) FILTER.mgmtEnd = FILTER.mgmtStart;
    if (FILTER.mgmtEnd < FILTER.mgmtStart) FILTER.mgmtEnd = FILTER.mgmtStart;
    FILTER.mgmtDepts = mgmtSelectionKeys(FILTER.mgmtDepts);
    const currentMonth = W.thisMonth();
    const allPurchases = W.list('purchases');
    const allConsumption = dashboardConsumptionDetails();
    const departments = mgmtDepartmentNames(allPurchases, allConsumption);
    const subDepartments = mgmtSubDepartmentNames(allPurchases, allConsumption);
    const filters = { start: FILTER.mgmtStart, end: FILTER.mgmtEnd, departments: FILTER.mgmtDepts };
    const purchases = mgmtFilteredPurchases(allPurchases, filters);
    const consumption = mgmtFilteredConsumption(allConsumption, filters);
    const overview = mgmtOverview(purchases, consumption);
    const hasSubSelection = FILTER.mgmtDepts.some(key => key.startsWith('sub:'));
    const chartDimension = hasSubSelection ? 'mgmtSubDept' : 'mgmtDept';
    const chartScopeLabel = hasSubSelection ? '下级部门' : '部门';
    const departmentRows = mgmtDepartmentRows(purchases, consumption, chartDimension, FILTER.mgmtDepts);
    const trendPoints = mgmtTrendPoints(purchases, consumption, filters.start, filters.end);
    const materialRows = mgmtMaterialRows(consumption);
    const phase2Details = consumption.filter(detail => detail.phase === '二期');
    const phase3Details = consumption.filter(detail => detail.phase === '三期');
    const singleMonth = filters.start === filters.end;
    const currentPeriod = singleMonth && filters.start === currentMonth;
    const periodPrefix = currentPeriod ? '本月' : singleMonth ? `${Number(filters.start.slice(5))}月` : '所选期间';
    const periodRange = singleMonth ? filters.start : `${filters.start} 至 ${filters.end}`;
    const activeMode = MGMT_DETAIL_MODES.some(item => item.key === FILTER.mgmtDetailMode) ? FILTER.mgmtDetailMode : 'material';
    FILTER.mgmtDetailMode = activeMode;
    const selectedDepartments = new Set(FILTER.mgmtDepts);
    const topDeptChips = [
      `<button type="button" class="mgmt-dept-chip ${selectedDepartments.size ? '' : 'active'}" data-mgmt-dept="" aria-pressed="${selectedDepartments.size ? 'false' : 'true'}">全部</button>`,
      ...departments.map(dept => {
        const key = `dept:${dept}`;
        return `<button type="button" class="mgmt-dept-chip ${selectedDepartments.has(key) ? 'active' : ''}" data-mgmt-dept="${W.esc(key)}" aria-pressed="${selectedDepartments.has(key) ? 'true' : 'false'}">${W.esc(dept)}</button>`;
      })
    ].join('');
    const subDeptChips = subDepartments.map(dept => {
      const key = `sub:${dept}`;
      const parent = MGMT_SUB_DEPARTMENT_PARENTS[dept] || '';
      return `<button type="button" class="mgmt-dept-chip ${selectedDepartments.has(key) ? 'active' : ''}" data-mgmt-dept="${W.esc(key)}" aria-pressed="${selectedDepartments.has(key) ? 'true' : 'false'}"${parent ? ` title="上级部门：${W.esc(parent)}"` : ''}>${W.esc(dept)}</button>`;
    }).join('');
    const tabs = MGMT_DETAIL_MODES.map(mode => `<button type="button" class="mgmt-detail-tab ${activeMode === mode.key ? 'active' : ''}" data-mgmt-detail="${mode.key}" role="tab" aria-selected="${activeMode === mode.key ? 'true' : 'false'}">${W.esc(mode.label)}</button>`).join('');
    let detailSummary = '';
    let detailHtml = '';
    if (activeMode === 'material') {
      detailSummary = `${materialRows.length} 种物料 · ${overview.consumptionCount} 笔下发 · 数量 ${W.fmtQty(overview.consumptionQty)}`;
      detailHtml = mgmtMaterialDetailTable(materialRows);
    } else if (activeMode === 'phase2') {
      detailSummary = `${overview.phase2Count} 笔下发 · 数量 ${W.fmtQty(overview.phase2Qty)}`;
      detailHtml = mgmtDispatchDetailTable(phase2Details);
    } else {
      detailSummary = `${overview.phase3Count} 笔下发 · 数量 ${W.fmtQty(overview.phase3Qty)}`;
      detailHtml = mgmtDispatchDetailTable(phase3Details);
    }
    pane.innerHTML = `
      <div class="card mgmt-filter-card">
        <div class="mgmt-filter-head">
          <div><h3>管理看板</h3><span class="muted">大盘看总量 · 图表看对比与构成 · 明细按下钻补充</span></div>
          <span class="mgmt-period-badge">统计区间 ${W.esc(periodRange)} · 数量口径</span>
        </div>
        <div class="mgmt-filter-bar">
          <label>开始月份<input type="month" id="mgmtStart" value="${W.esc(filters.start)}"></label>
          <label>结束月份<input type="month" id="mgmtEnd" value="${W.esc(filters.end)}"></label>
          <div class="mgmt-dept-group">
            <span class="mgmt-filter-label">部门（可多选）</span>
            <div class="mgmt-dept-groups">
              <div class="mgmt-dept-row"><span class="mgmt-group-label">一级部门</span><div class="mgmt-dept-chips">${topDeptChips}</div></div>
              <div class="mgmt-dept-row"><span class="mgmt-group-label">下级部门</span><div class="mgmt-dept-chips">${subDeptChips}</div></div>
            </div>
          </div>
          <button type="button" class="btn sm" id="mgmtReset">重置本月</button>
        </div>
      </div>
      <div class="mgmt-kpi-grid">
        <div class="mgmt-kpi blue" data-mgmt-kpi="purchase"><span class="l">${W.esc(periodPrefix)}请购数量</span><span class="v">${W.fmtQty(overview.purchaseQty)}</span><span class="s">${overview.purchaseCount} 笔申领</span></div>
        <div class="mgmt-kpi orange" data-mgmt-kpi="consumption"><span class="l">${W.esc(periodPrefix)}消耗总数</span><span class="v">${W.fmtQty(overview.consumptionQty)}</span><span class="s">${overview.consumptionCount} 笔下发</span></div>
        <div class="mgmt-kpi cyan" data-mgmt-kpi="phase2"><span class="l">二期下发总量</span><span class="v">${W.fmtQty(overview.phase2Qty)}</span><span class="s">${overview.phase2Count} 笔</span></div>
        <div class="mgmt-kpi green" data-mgmt-kpi="phase3"><span class="l">三期下发总数</span><span class="v">${W.fmtQty(overview.phase3Qty)}</span><span class="s">${overview.phase3Count} 笔</span></div>
      </div>
      <div class="mgmt-chart-grid">
        <div class="card mgmt-chart-card"><h3>按${W.esc(chartScopeLabel)}：请购量与消耗量对比</h3>${mgmtGroupedBarChart(departmentRows)}</div>
        <div class="card mgmt-chart-card"><h3>按${W.esc(chartScopeLabel)}：二期 / 三期下发构成</h3>${mgmtStackedBarChart(departmentRows)}</div>
      </div>
      <div class="card mgmt-chart-card mgmt-trend-card"><h3>月度趋势</h3>${mgmtTrendChart(trendPoints)}</div>
      <div class="card mgmt-detail-card">
        <div class="mgmt-detail-head">
          <div><h3>下发明细</h3><span class="muted">${W.esc(detailSummary)}</span></div>
          <div class="mgmt-detail-tabs" role="tablist" aria-label="下发明细切换">${tabs}</div>
        </div>
        <div class="mgmt-detail-body">${detailHtml}</div>
      </div>`;
    const applyTimeFilter = () => {
      let start = $('#mgmtStart').value || W.thisMonth();
      let end = $('#mgmtEnd').value || start;
      if (end < start) [start, end] = [end, start];
      FILTER.mgmtStart = start;
      FILTER.mgmtEnd = end;
      W.renderAll();
    };
    $('#mgmtStart').onchange = applyTimeFilter;
    $('#mgmtEnd').onchange = applyTimeFilter;
    $('#mgmtReset').onclick = () => {
      FILTER.mgmtStart = W.thisMonth();
      FILTER.mgmtEnd = W.thisMonth();
      FILTER.mgmtDepts = [];
      W.renderAll();
    };
    pane.querySelectorAll('[data-mgmt-dept]').forEach(button => button.onclick = () => {
      const dept = button.dataset.mgmtDept || '';
      if (!dept) FILTER.mgmtDepts = [];
      else {
        const next = new Set(FILTER.mgmtDepts);
        if (next.has(dept)) next.delete(dept); else next.add(dept);
        FILTER.mgmtDepts = [...next].sort((a, b) => a.localeCompare(b, 'zh-CN'));
      }
      W.renderAll();
    });
    pane.querySelectorAll('[data-mgmt-detail]').forEach(button => button.onclick = () => {
      FILTER.mgmtDetailMode = button.dataset.mgmtDetail;
      W.renderAll();
    });
    bindManagementChartTips(pane);
  }

  /* ================= 库存仪表盘 ================= */
  const INV_DEPT_ORDER = ['QC', 'Rel Lab', 'Metrology Lab', 'QPM', 'AIM', 'SQE', 'PQE', 'IQC', '品质办公室', '品质部', '品质管理部', '未填写部门'];
  const INV_REGION_ORDER = ['MP IPQC', 'NPI IPQC', 'OQC', '量测室', '实验室', 'QPM', 'AIM', 'SQE', 'PQE', 'IQC', '品质办公室', 'QC', '未分配区域'];
  const INV_PHASES = [
    { key: 'phase2Qty', label: '二期', color: '#0ea5e9' },
    { key: 'phase3Qty', label: '三期', color: '#10b981' },
    { key: 'otherQty', label: '其他期别', color: '#94a3b8' }
  ];
  const INV_DETAIL_HEADERS = ['签收日期', '申领日期', '签收单号', '申领单号', '物料编码', '物料名称', '规格型号', '单位', '物品分类', '部门', '区域', '期别', '项目', '项目阶段', '实收数量', '初始下发数量', '待下发数量', '现有库存数量', '签收人', '安全库存'];
  const INV_MODAL_HEADERS = ['签收日期', '物料编码', '物料名称', '规格型号', '单位', '部门', '区域', '期别', '实收数量', '初始下发', '待下发数量', '现有库存', '签收人'];

  function invShortName(value, maxLength) {
    const text = String(value == null ? '' : value);
    const limit = maxLength || 16;
    return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
  }

  function invNormalizePhase(purchase) {
    const phase = purchase ? dashPhaseOf(purchase) : '';
    return phase === '二期' || phase === '三期' ? phase : '其他期别';
  }

  function invAllRows() {
    const purchases = new Map(W.list('purchases').map(purchase => [purchase.id, purchase]));
    const arrivals = new Map(W.list('arrivals').map(arrival => [arrival.id, arrival]));
    return W.list('receipts').map(receipt => {
      const arrival = arrivals.get(receipt.aid) || null;
      const purchase = arrival && arrival.pid ? purchases.get(arrival.pid) || null : null;
      const materialId = receipt.mid || (arrival && arrival.mid) || (purchase && purchase.mid) || '';
      const material = materialId ? W.get('materials', materialId) : null;
      if (!material) return null;
      const rawSubDept = purchase ? mgmtPurchaseSubDept(purchase) : '';
      const region = rawSubDept && rawSubDept !== '未分配下级部门' ? rawSubDept : '未分配区域';
      const department = purchase
        ? mgmtResolvedTopDept(rawSubDept || region, purchase.dept || '未填写部门')
        : '未填写部门';
      const receivedQty = W.num(receipt.recvQty);
      const dispatchedQty = arrival ? W.dispatchedOf(arrival.id) : 0;
      const stockQty = Math.max(0, receivedQty - dispatchedQty);
      return {
        id: receipt.id,
        receiptId: receipt.id,
        arrivalId: receipt.aid || '',
        purchaseId: purchase ? purchase.id : '',
        materialId: materialId,
        materialCode: material.code || '',
        materialName: material.name,
        materialSpec: material.spec || '',
        unit: material.unit || '',
        category: material.category || '',
        safe: W.num(material.safe),
        department,
        region,
        phase: invNormalizePhase(purchase),
        receivedQty,
        dispatchedQty,
        pendingQty: stockQty,
        stockQty,
        recvBy: receipt.recvBy || '',
        recvAt: receipt.recvAt || (arrival && arrival.arrDate) || '',
        purchaseDate: purchase ? purchase.date || '' : '',
        project: purchase ? purchase.project || '' : '',
        projectStage: purchase ? purchase.projectStage || '' : '',
        requestUnit: purchase ? purchase.oaRequestUnit || '' : ''
      };
    }).filter(row => row && row.receivedQty > 0);
  }

  function invFilters() {
    return {
      depts: Array.isArray(FILTER.invDepts) ? FILTER.invDepts.slice() : [],
      regions: Array.isArray(FILTER.invRegions) ? FILTER.invRegions.slice() : [],
      phase: FILTER.invPhase || ''
    };
  }

  function invFilterRows(rows, filters) {
    const depts = new Set((filters && filters.depts) || []);
    const regions = new Set((filters && filters.regions) || []);
    const phase = filters && filters.phase ? filters.phase : '';
    return rows.filter(row => {
      if (depts.size && !depts.has(row.department)) return false;
      if (regions.size && !regions.has(row.region)) return false;
      if (phase && row.phase !== phase) return false;
      return true;
    });
  }

  function invOrderedNames(names, order) {
    const present = new Set(names);
    const ordered = order.filter(name => present.has(name));
    const extras = names.filter(name => !order.includes(name)).sort((a, b) => a.localeCompare(b, 'zh-CN'));
    return ordered.concat(extras);
  }

  function invSnapshot(rows) {
    const pendingRows = rows.filter(row => row.pendingQty > 0);
    const stockRows = rows.filter(row => row.stockQty > 0);
    const materialMap = new Map();
    const departmentMap = new Map();
    const regionMap = new Map();
    const phaseMap = new Map(INV_PHASES.map(item => [item.label, { label: item.label, color: item.color, pendingBatches: 0, pendingQty: 0, stockQty: 0 }]));

    rows.forEach(row => {
      const materialKey = row.materialId || row.materialName;
      if (!materialMap.has(materialKey)) {
        materialMap.set(materialKey, {
          key: materialKey, materialId: row.materialId, materialCode: row.materialCode, materialName: row.materialName,
          materialSpec: row.materialSpec, unit: row.unit, category: row.category, safe: row.safe,
          receivedQty: 0, dispatchedQty: 0, pendingQty: 0, stockQty: 0, pendingBatches: 0, latestRecvAt: ''
        });
      }
      const material = materialMap.get(materialKey);
      material.receivedQty += row.receivedQty;
      material.dispatchedQty += row.dispatchedQty;
      material.pendingQty += row.pendingQty;
      material.stockQty += row.stockQty;
      if (row.pendingQty > 0) material.pendingBatches += 1;
      if (String(row.recvAt || '') > material.latestRecvAt) material.latestRecvAt = String(row.recvAt || '');

      if (!departmentMap.has(row.department)) {
        departmentMap.set(row.department, {
          label: row.department, pendingBatches: 0, pendingQty: 0, stockQty: 0, receivedQty: 0, dispatchedQty: 0,
          phase2Qty: 0, phase3Qty: 0, otherQty: 0, materialKeys: new Set()
        });
      }
      const department = departmentMap.get(row.department);
      department.pendingQty += row.pendingQty;
      department.stockQty += row.stockQty;
      department.receivedQty += row.receivedQty;
      department.dispatchedQty += row.dispatchedQty;
      if (row.pendingQty > 0) department.pendingBatches += 1;
      if (row.stockQty > 0) department.materialKeys.add(materialKey);
      if (row.phase === '二期') department.phase2Qty += row.stockQty;
      else if (row.phase === '三期') department.phase3Qty += row.stockQty;
      else department.otherQty += row.stockQty;

      if (!regionMap.has(row.region)) {
        regionMap.set(row.region, {
          label: row.region, pendingBatches: 0, pendingQty: 0, stockQty: 0, receivedQty: 0, dispatchedQty: 0, materialKeys: new Set()
        });
      }
      const region = regionMap.get(row.region);
      region.pendingQty += row.pendingQty;
      region.stockQty += row.stockQty;
      region.receivedQty += row.receivedQty;
      region.dispatchedQty += row.dispatchedQty;
      if (row.pendingQty > 0) region.pendingBatches += 1;
      if (row.stockQty > 0) region.materialKeys.add(materialKey);

      const phase = phaseMap.get(row.phase) || phaseMap.get('其他期别');
      phase.pendingQty += row.pendingQty;
      phase.stockQty += row.stockQty;
      if (row.pendingQty > 0) phase.pendingBatches += 1;
    });

    const materials = [...materialMap.values()]
      .filter(item => item.stockQty > 0)
      .sort((a, b) => b.stockQty - a.stockQty || a.materialName.localeCompare(b.materialName, 'zh-CN'));
    const departments = [...departmentMap.values()]
      .map(item => ({ ...item, materialCount: item.materialKeys.size }))
      .filter(item => item.stockQty > 0 || item.pendingQty > 0)
      .sort((a, b) => b.stockQty - a.stockQty || a.label.localeCompare(b.label, 'zh-CN'));
    const regions = [...regionMap.values()]
      .map(item => ({ ...item, materialCount: item.materialKeys.size }))
      .filter(item => item.stockQty > 0 || item.pendingQty > 0)
      .sort((a, b) => b.pendingQty - a.pendingQty || a.label.localeCompare(b.label, 'zh-CN'));
    return {
      rows,
      pendingRows,
      stockRows,
      materials,
      departments,
      regions,
      phases: [...phaseMap.values()],
      kpi: {
        pendingBatches: pendingRows.length,
        pendingQty: pendingRows.reduce((sum, row) => sum + row.pendingQty, 0),
        stockQty: stockRows.reduce((sum, row) => sum + row.stockQty, 0),
        materialCount: materials.length
      }
    };
  }

  function invRegionBarChart(regions) {
    const data = regions.filter(row => row.pendingQty > 0).sort((a, b) => b.pendingQty - a.pendingQty || a.label.localeCompare(b.label, 'zh-CN'));
    if (!data.length) return mgmtChartEmpty('当前筛选条件下暂无待下发数据');
    const width = Math.max(780, data.length * 120 + 100), height = 330, left = 64, right = 24, top = 30, bottom = 52;
    const plotW = width - left - right, plotH = height - top - bottom;
    const scale = mgmtAxisScale(Math.max(1, ...data.map(row => row.pendingQty)));
    const yAt = value => top + plotH - (W.num(value) / scale.max) * plotH;
    const grid = scale.ticks.map(value => `<line x1="${left}" y1="${yAt(value)}" x2="${width - right}" y2="${yAt(value)}" stroke="${value === 0 ? '#cbd5e1' : '#e5e7eb'}"/><text x="${left - 10}" y="${yAt(value) + 4}" text-anchor="end" class="mgmt-axis-label">${W.esc(mgmtCompact(value))}</text>`).join('');
    const groupW = plotW / data.length;
    const barW = Math.min(50, Math.max(16, groupW * 0.48));
    const bars = data.map((row, index) => {
      const centerX = left + groupW * (index + 0.5), x = centerX - barW / 2, y = yAt(row.pendingQty), barHeight = Math.max(0, yAt(0) - y);
      const tip = `${row.label} · 待下发数量：${W.fmtQty(row.pendingQty)}（${row.pendingBatches} 笔待下发）`;
      return `<rect class="mgmt-bar ov-clickable" data-inv-chart="region" data-inv-click="region" data-inv-region="${W.esc(row.label)}" data-inv-value="${row.pendingQty}" x="${x}" y="${y}" width="${barW}" height="${barHeight}" rx="4" fill="#2563eb" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></rect>${row.pendingQty > 0 ? `<text class="mgmt-bar-label" x="${centerX}" y="${Math.max(15, y - 6)}" text-anchor="middle">${W.esc(mgmtCompact(row.pendingQty))}</text>` : ''}<text class="mgmt-axis-label" x="${centerX}" y="${height - 18}" text-anchor="middle">${W.esc(invShortName(row.label, 12))}</text>`;
    }).join('');
    return `<div class="mgmt-chart-shell"><div class="mgmt-chart-scroll"><svg class="mgmt-chart-svg" data-inv-chart="region" viewBox="0 0 ${width} ${height}" style="min-width:${width}px" role="img" aria-label="按区域展示待下发数量">${grid}${bars}</svg></div><div class="mgmt-chart-tooltip"></div></div>`;
  }

  function invMaterialBarChart(materials) {
    const all = materials.filter(item => item.stockQty > 0).sort((a, b) => b.stockQty - a.stockQty || a.materialName.localeCompare(b.materialName, 'zh-CN'));
    if (!all.length) return mgmtChartEmpty('当前筛选条件下暂无库存物料');
    const data = all.slice(0, 12);
    const width = 1100, left = 240, right = 90, top = 28, bottom = 42;
    const height = Math.max(350, data.length * 36 + top + bottom);
    const plotW = width - left - right, plotH = height - top - bottom;
    const scale = mgmtAxisScale(Math.max(1, ...data.map(item => item.stockQty)));
    const grid = scale.ticks.map(value => {
      const x = left + plotW * (value / scale.max);
      return `<line x1="${x}" y1="${top}" x2="${x}" y2="${height - bottom}" stroke="${value === 0 ? '#cbd5e1' : '#e5e7eb'}"/><text x="${x}" y="${height - bottom + 18}" text-anchor="middle" class="mgmt-axis-label">${W.esc(mgmtCompact(value))}</text>`;
    }).join('');
    const rowH = plotH / data.length;
    const barH = Math.min(26, Math.max(18, rowH - 8));
    const bars = data.map((item, index) => {
      const y = top + index * rowH + (rowH - barH) / 2;
      const barWidth = Math.max(2, (item.stockQty / scale.max) * plotW);
      const tip = `${item.materialName} · 现有库存：${W.fmtQty(item.stockQty)}（${item.pendingBatches} 笔签收，实收 ${W.fmtQty(item.receivedQty)}，初始下发 ${W.fmtQty(item.dispatchedQty)}）`;
      return `<text class="mgmt-axis-label" x="${left - 10}" y="${y + barH / 2 + 4}" text-anchor="end">${W.esc(invShortName(item.materialName, 18))}</text>
        <rect x="${left}" y="${y}" width="${plotW}" height="${barH}" rx="6" fill="#f1f5f9"/>
        <rect class="mgmt-bar ov-clickable" data-inv-chart="material" data-inv-click="material" data-inv-material="${W.esc(item.materialId || '')}" data-inv-label="${W.esc(item.materialName)}" data-inv-value="${item.stockQty}" x="${left}" y="${y}" width="${barWidth}" height="${barH}" rx="6" fill="#16a34a" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></rect>
        <text class="mgmt-bar-label" x="${Math.min(left + barWidth + 8, width - 6)}" y="${y + barH / 2 + 4}" text-anchor="start">${W.esc(mgmtCompact(item.stockQty))}</text>`;
    }).join('');
    return `<div class="mgmt-chart-shell"><div class="mgmt-chart-scroll"><svg class="mgmt-chart-svg" data-inv-chart="material" viewBox="0 0 ${width} ${height}" style="min-width:${width}px;height:${height}px" role="img" aria-label="按物料展示现有库存数量">${grid}${bars}</svg></div><div class="mgmt-chart-tooltip"></div></div>`;
  }

  function invPhaseStackedChart(departments) {
    const data = departments.filter(row => row.stockQty > 0 && (row.phase2Qty + row.phase3Qty + row.otherQty) > 0)
      .sort((a, b) => b.stockQty - a.stockQty || a.label.localeCompare(b.label, 'zh-CN'));
    if (!data.length) return mgmtChartEmpty('当前筛选条件下暂无库存构成数据');
    const width = Math.max(780, data.length * 130 + 100), height = 330, left = 64, right = 24, top = 30, bottom = 50;
    const plotW = width - left - right, plotH = height - top - bottom;
    const totals = data.map(row => row.phase2Qty + row.phase3Qty + row.otherQty);
    const scale = mgmtAxisScale(Math.max(1, ...totals));
    const yAt = value => top + plotH - (W.num(value) / scale.max) * plotH;
    const grid = scale.ticks.map(value => `<line x1="${left}" y1="${yAt(value)}" x2="${width - right}" y2="${yAt(value)}" stroke="${value === 0 ? '#cbd5e1' : '#e5e7eb'}"/><text x="${left - 10}" y="${yAt(value) + 4}" text-anchor="end" class="mgmt-axis-label">${W.esc(mgmtCompact(value))}</text>`).join('');
    const groupW = plotW / data.length;
    const barW = Math.min(64, Math.max(22, groupW * 0.42));
    const bars = data.map((row, index) => {
      const centerX = left + groupW * (index + 0.5), x = centerX - barW / 2;
      let base = 0;
      const segments = INV_PHASES.map(part => {
        const value = W.num(row[part.key]);
        if (value <= 0) return '';
        const y0 = yAt(base), y1 = yAt(base + value);
        base += value;
        const tip = `${row.label} · ${part.label}库存：${W.fmtQty(value)}`;
        return `<rect class="mgmt-bar ov-clickable" data-inv-chart="phase" data-inv-click="phase" data-inv-dept="${W.esc(row.label)}" data-inv-phase="${W.esc(part.label)}" data-inv-value="${value}" x="${x}" y="${y1}" width="${barW}" height="${Math.max(1, y0 - y1)}" rx="2" fill="${part.color}" stroke="#fff" stroke-width="1" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></rect>`;
      }).join('');
      const total = base;
      return `${segments}${total > 0 ? `<text class="mgmt-bar-label" x="${centerX}" y="${Math.max(15, yAt(total) - 6)}" text-anchor="middle">${W.esc(mgmtCompact(total))}</text>` : ''}<text class="mgmt-axis-label" x="${centerX}" y="${height - 18}" text-anchor="middle">${W.esc(invShortName(row.label, 12))}</text>`;
    }).join('');
    return `<div class="mgmt-chart-shell">${mgmtLegend(INV_PHASES, 'dot')}<div class="mgmt-chart-scroll"><svg class="mgmt-chart-svg" data-inv-chart="phase" viewBox="0 0 ${width} ${height}" style="min-width:${width}px" role="img" aria-label="按部门展示二期三期现有库存构成">${grid}${bars}</svg></div><div class="mgmt-chart-tooltip"></div></div>`;
  }

  function invDetailArray(row) {
    return [
      row.recvAt, row.purchaseDate, row.receiptId, row.purchaseId, row.materialCode, row.materialName,
      row.materialSpec, row.unit, row.category, row.department, row.region, row.phase, row.project, row.projectStage,
      row.receivedQty, row.dispatchedQty, row.pendingQty, row.stockQty, row.recvBy, row.safe
    ];
  }

  function invDetailSheetRows(rows) {
    return [INV_DETAIL_HEADERS, ...rows.map(invDetailArray)];
  }

  function invModalRows(rows) {
    return rows.map((row, index) => `<tr data-inv-detail-row="${W.esc(row.id || index)}">
      <td>${W.esc(row.recvAt || '—')}</td>
      <td>${W.esc(row.materialCode || '—')}</td>
      <td><b>${W.esc(row.materialName || '—')}</b></td>
      <td>${W.esc(row.materialSpec || '—')}</td>
      <td>${W.esc(row.unit || '—')}</td>
      <td>${W.esc(row.department || '—')}</td>
      <td>${W.esc(row.region || '—')}</td>
      <td>${W.esc(row.phase || '—')}</td>
      <td class="num-cell">${W.fmtQty(row.receivedQty)}</td>
      <td class="num-cell">${W.fmtQty(row.dispatchedQty)}</td>
      <td class="num-cell"><b>${W.fmtQty(row.pendingQty)}</b></td>
      <td class="num-cell"><b>${W.fmtQty(row.stockQty)}</b></td>
      <td>${W.esc(row.recvBy || '—')}</td>
    </tr>`).join('');
  }

  function invSafeFilename(value) {
    return String(value || '库存明细').replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, '_').slice(0, 80);
  }

  function openInventoryDetail(title, rows, filePrefix) {
    const snapshot = invSnapshot(rows);
    const body = invModalRows(rows) || `<tr><td colspan="13" class="empty">当前筛选条件下暂无明细</td></tr>`;
    openModal(modalShell(`📦 ${W.esc(title)}`, `
      <p class="muted">按签收批次展示实收、初始下发、待下发与现有库存明细；多级流转的下级分发不重复扣减库存。</p>
      <div class="ov-summary-grid">
        <div class="ov-summary-tile"><span class="l">明细笔数</span><span class="v">${rows.length}</span><span class="s">签收批次</span></div>
        <div class="ov-summary-tile"><span class="l">待下发批次</span><span class="v">${snapshot.kpi.pendingBatches}</span><span class="s">已签收待下发</span></div>
        <div class="ov-summary-tile"><span class="l">待下发数量</span><span class="v">${W.fmtQty(snapshot.kpi.pendingQty)}</span><span class="s">当前待下发</span></div>
        <div class="ov-summary-tile"><span class="l">现有库存总量</span><span class="v">${W.fmtQty(snapshot.kpi.stockQty)}</span><span class="s">实收－初始下发</span></div>
      </div>
      <div class="twrap" style="max-height:520px"><table><thead><tr>${INV_MODAL_HEADERS.map(label => `<th>${label}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>
    `, `<button class="btn" onclick="closeModal()">返回看板</button><button class="btn pri" id="invDetailExport" ${rows.length ? '' : 'disabled'}>导出明细</button>`), '1380px');
    const exportButton = $('#invDetailExport');
    if (exportButton) exportButton.onclick = async () => {
      if (!rows.length) return;
      try {
        const bytes = await W.xlsxBuild([{ name: '库存明细', rows: invDetailSheetRows(rows) }]);
        W.downloadBlob(bytes, `${invSafeFilename(filePrefix)}_${W.today()}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        W.logOp('导出', 'inventory', '', `导出库存明细：${title}（${rows.length} 条）`); W.saveState();
        W.toast('库存明细已导出');
      } catch (error) { W.toast('导出失败：' + error.message); }
    };
  }

  async function exportInventoryDashboard(snapshot, filters) {
    const summaryRows = [
      ['库存仪表盘'],
      ['导出日期', W.today()],
      ['部门', filters.depts.length ? filters.depts.join('、') : '全部部门'],
      ['区域', filters.regions.length ? filters.regions.join('、') : '全部区域'],
      ['期别', filters.phase || '全部期别'],
      [],
      ['指标', '数值'],
      ['待下发批次', snapshot.kpi.pendingBatches],
      ['待下发数量', snapshot.kpi.pendingQty],
      ['现有库存总量', snapshot.kpi.stockQty],
      ['库存物料数', snapshot.kpi.materialCount]
    ];
    const departmentRows = [
      ['部门', '待下发批次', '待下发数量', '现有库存总量', '库存物料数', '实收数量', '初始下发数量'],
      ...snapshot.departments.map(row => [row.label, row.pendingBatches, row.pendingQty, row.stockQty, row.materialCount, row.receivedQty, row.dispatchedQty])
    ];
    const regionRows = [
      ['区域', '待下发批次', '待下发数量', '现有库存总量', '库存物料数', '实收数量', '初始下发数量'],
      ...snapshot.regions.map(row => [row.label, row.pendingBatches, row.pendingQty, row.stockQty, row.materialCount, row.receivedQty, row.dispatchedQty])
    ];
    const materialRows = [
      ['物料编码', '物料名称', '规格型号', '单位', '物品分类', '安全库存', '实收数量', '初始下发数量', '待下发数量', '现有库存数量', '待下发批次', '最近签收日期'],
      ...snapshot.materials.map(row => [row.materialCode, row.materialName, row.materialSpec, row.unit, row.category, row.safe, row.receivedQty, row.dispatchedQty, row.pendingQty, row.stockQty, row.pendingBatches, row.latestRecvAt])
    ];
    try {
      const bytes = await W.xlsxBuild([
        { name: '库存汇总', rows: summaryRows },
        { name: '部门汇总', rows: departmentRows },
        { name: '区域汇总', rows: regionRows },
        { name: '物料库存', rows: materialRows },
        { name: '库存明细', rows: invDetailSheetRows(snapshot.stockRows) },
        { name: '待下发明细', rows: invDetailSheetRows(snapshot.pendingRows) }
      ]);
      W.downloadBlob(bytes, `库存仪表盘_${W.today()}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      W.logOp('导出', 'inventory', '', `导出库存仪表盘 Excel（部门：${filters.depts.join('、') || '全部'}；区域：${filters.regions.join('、') || '全部'}；期别：${filters.phase || '全部'}）`); W.saveState();
      W.toast('库存仪表盘明细已导出');
    } catch (error) { W.toast('导出失败：' + error.message); }
  }

  function renderInventoryDashboard() {
    const pane = $('#pane-inventory');
    if (!pane) return;
    const allRows = invAllRows();
    const deptNames = invOrderedNames([...new Set(allRows.map(row => row.department))], INV_DEPT_ORDER);
    const regionNames = invOrderedNames([...new Set(allRows.map(row => row.region))], INV_REGION_ORDER);
    const filters = invFilters();
    const rows = invFilterRows(allRows, filters);
    const snapshot = invSnapshot(rows);
    const deptOptions = deptNames.map(name => `<option value="${W.esc(name)}" ${filters.depts.includes(name) ? 'selected' : ''}>${W.esc(name)}</option>`).join('');
    const regionOptions = regionNames.map(name => `<option value="${W.esc(name)}" ${filters.regions.includes(name) ? 'selected' : ''}>${W.esc(name)}</option>`).join('');
    const phaseOptions = ['', '二期', '三期', '其他期别'].map(value => `<option value="${W.esc(value)}" ${filters.phase === value ? 'selected' : ''}>${value ? W.esc(value) : '全部期别'}</option>`).join('');
    const regionChart = invRegionBarChart(snapshot.regions);
    const materialChart = invMaterialBarChart(snapshot.materials);
    const phaseChart = invPhaseStackedChart(snapshot.departments);
    const materialNote = snapshot.materials.length > 12 ? `显示库存前 12 种（共 ${snapshot.materials.length} 种）· ` : '';
    pane.innerHTML = `
      <div class="card mgmt-filter-card">
        <div class="mgmt-filter-head">
          <div><h3>库存仪表盘</h3><span class="muted">待下发与现有库存实时快照 · 按部门、区域、期别联动</span></div>
          <div class="ov-head-actions"><span class="mgmt-period-badge">截至 ${W.esc(W.today())} · 实收累计－初始下发</span><button type="button" class="btn sm" id="invExport">导出明细</button></div>
        </div>
        <div class="mgmt-filter-bar inv-filter-bar">
          <label>部门（可多选）<select id="invDepts" multiple size="4">${deptOptions}</select></label>
          <label>区域（可多选）<select id="invRegions" multiple size="4">${regionOptions}</select></label>
          <label>期别<select id="invPhase">${phaseOptions}</select></label>
          <button type="button" class="btn sm" id="invReset">重置筛选</button>
        </div>
        <p class="muted">待下发按已签收但尚未完成初始下发的批次统计；现有库存按实收累计减初始下发累计计算；多级流转的下级分发不重复扣减库存。已删除物料不计入当前库存快照，历史单据仍保留。按住 Ctrl / Cmd 可多选部门和区域。</p>
      </div>
      <div class="mgmt-kpi-grid inv-kpi-grid">
        <button type="button" class="mgmt-kpi blue inv-kpi" data-inv-kpi="pendingBatches"><span class="l">待下发批次</span><span class="v">${snapshot.kpi.pendingBatches}</span><span class="s">已签收待下发 · ${W.fmtQty(snapshot.kpi.pendingQty)} 件</span></button>
        <button type="button" class="mgmt-kpi orange inv-kpi" data-inv-kpi="pendingQty"><span class="l">待下发数量</span><span class="v">${W.fmtQty(snapshot.kpi.pendingQty)}</span><span class="s">${snapshot.kpi.pendingBatches} 笔签收待下发</span></button>
        <button type="button" class="mgmt-kpi cyan inv-kpi" data-inv-kpi="stockQty"><span class="l">现有库存总量</span><span class="v">${W.fmtQty(snapshot.kpi.stockQty)}</span><span class="s">实收累计－初始下发累计</span></button>
        <button type="button" class="mgmt-kpi green inv-kpi" data-inv-kpi="materialCount"><span class="l">现有库存物料</span><span class="v">${snapshot.kpi.materialCount}</span><span class="s">库存数量大于 0 的物料种数</span></button>
      </div>
      <div class="inv-chart-grid">
        <div class="card mgmt-chart-card"><h3>待下发数量（按区域） <span class="sp muted">点击柱体查看该区域明细</span></h3>${regionChart}</div>
        <div class="card mgmt-chart-card"><h3>现有库存数量（按物料） <span class="sp muted">${materialNote}点击柱体查看物料明细</span></h3>${materialChart}</div>
      </div>
      <div class="card mgmt-chart-card inv-phase-card"><h3>各部门现有库存构成（二期 / 三期） <span class="sp muted">点击柱段查看部门与期别明细</span></h3>${phaseChart}</div>`;
    const applyFilters = () => {
      FILTER.invDepts = [...$('#invDepts').selectedOptions].map(option => option.value);
      FILTER.invRegions = [...$('#invRegions').selectedOptions].map(option => option.value);
      FILTER.invPhase = $('#invPhase').value;
      W.renderAll();
    };
    $('#invDepts').onchange = applyFilters;
    $('#invRegions').onchange = applyFilters;
    $('#invPhase').onchange = applyFilters;
    $('#invReset').onclick = () => {
      FILTER.invDepts = [];
      FILTER.invRegions = [];
      FILTER.invPhase = '';
      W.renderAll();
    };
    $('#invExport').onclick = () => exportInventoryDashboard(snapshot, filters);
    pane.querySelectorAll('[data-inv-kpi]').forEach(button => button.onclick = () => {
      const key = button.dataset.invKpi;
      if (key === 'pendingBatches' || key === 'pendingQty') {
        openInventoryDetail('待下发明细', snapshot.pendingRows, '待下发明细');
      } else {
        openInventoryDetail('现有库存明细', snapshot.stockRows, '现有库存明细');
      }
    });
    pane.querySelectorAll('[data-inv-click="region"]').forEach(node => node.onclick = () => {
      const region = node.dataset.invRegion || '';
      openInventoryDetail(`${region} · 待下发明细`, snapshot.pendingRows.filter(row => row.region === region), `${region}_待下发明细`);
    });
    pane.querySelectorAll('[data-inv-click="material"]').forEach(node => node.onclick = () => {
      const materialId = node.dataset.invMaterial || '';
      const materialName = node.dataset.invLabel || '';
      openInventoryDetail(`${materialName} · 现有库存明细`, snapshot.stockRows.filter(row => materialId ? row.materialId === materialId : row.materialName === materialName), `${materialName}_库存明细`);
    });
    pane.querySelectorAll('[data-inv-click="phase"]').forEach(node => node.onclick = () => {
      const department = node.dataset.invDept || '';
      const phase = node.dataset.invPhase || '';
      openInventoryDetail(`${department} · ${phase} · 库存明细`, snapshot.stockRows.filter(row => row.department === department && row.phase === phase), `${department}_${phase}_库存明细`);
    });
    bindManagementChartTips(pane);
  }

  /* ================= 申购库存仪表盘（当前仅行政用品） ================= */
  const SF_WARN_KEY = 'WZ_STOCK_FLOW_CFG';
  const SF_COLORS = {
    opening: '#16a34a',
    purchase: '#2563eb',
    consumption: '#f59e0b',
    closing: '#0ea5e9',
    claim: '#10b981',
    danger: '#dc2626',
    backlog: '#f59e0b'
  };
  const SF_DEPARTMENT_TREE = [
    { name: 'QC', children: ['NPI IPQC', 'MP IPQC', 'OQC'] },
    { name: 'Rel Lab', children: ['二期实验室', '三期实验室', '实验室'] },
    { name: 'Metrology Lab', children: ['二期量测室', '三期量测室', '量测室'] },
    { name: 'QPM', children: [] },
    { name: 'AIM', children: [] },
    { name: 'SQE', children: [] },
    { name: 'PQE', children: [] },
    { name: 'IQC', children: [] },
    { name: '品质办公室', children: [] }
  ];
  const SF_DEPARTMENT_ORDER = SF_DEPARTMENT_TREE.flatMap(node => [node.name, ...node.children]);
  const SF_DEPT_SERIES = [
    { key: 'purchase', label: '请购量', color: SF_COLORS.purchase },
    { key: 'closing', label: '结余', color: SF_COLORS.opening },
    { key: 'consumption', label: '消耗量', color: SF_COLORS.consumption }
  ];

  function sfWarnPct() {
    const value = Number(FILTER.sfWarnPct);
    return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 15;
  }

  function sfIsAdminPurchase(purchase) {
    return W.purchaseRequestSource(purchase) === '行政请购';
  }

  function sfPurchaseDept(purchase) {
    const raw = String((purchase && (purchase.oaRequestUnit || purchase.areaStation)) || '').trim();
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
    const dept = mgmtPurchaseSubDept(purchase);
    return dept && dept !== '未分配下级部门' ? dept : '未分配部门';
  }

  function sfOrderedDepartments(names) {
    const present = new Set(names);
    const ordered = SF_DEPARTMENT_ORDER.filter(name => present.has(name));
    const extras = [...present].filter(name => !SF_DEPARTMENT_ORDER.includes(name)).sort((a, b) => a.localeCompare(b, 'zh-CN'));
    return ordered.concat(extras);
  }

  function sfIntQty(value) {
    return Math.round(W.num(value)).toLocaleString('en-US');
  }

  function sfExpandDeptSelection(selected) {
    const set = new Set(Array.isArray(selected) ? selected : [...selected]);
    for (const node of SF_DEPARTMENT_TREE) {
      if (!set.has(node.name)) continue;
      for (const child of node.children) set.add(child);
    }
    return [...set];
  }

  function sfDeptSummaryLabel(selected, all) {
    const names = [...new Set(Array.isArray(selected) ? selected : [...selected])];
    if (!names.length || names.length === all.length) return '全部部门';
    for (const node of SF_DEPARTMENT_TREE) {
      if (!node.children.length) continue;
      const group = [node.name, ...node.children];
      if (names.length === group.length && group.every(name => names.includes(name))) return node.name;
    }
    return names.length <= 2 ? names.join('、') : `已选 ${names.length} 个部门`;
  }

  function sfDeptTreeOptionsHtml(allDepts, selectedDepts) {
    const present = new Set(allDepts);
    const rendered = new Set();
    const groups = SF_DEPARTMENT_TREE.map(node => {
      rendered.add(node.name);
      const children = node.children.filter(child => present.has(child));
      children.forEach(child => rendered.add(child));
      const parentChecked = selectedDepts.has(node.name) || (children.length > 0 && children.every(child => selectedDepts.has(child)));
      const parentInput = `<input type="checkbox" data-sf-dept-option${children.length ? ` data-sf-dept-parent="${W.esc(node.name)}"` : ''} value="${W.esc(node.name)}" ${parentChecked ? 'checked' : ''}>`;
      if (!children.length) {
        return `<label class="ov-multi-option sf-dept-tree-leaf">${parentInput}<span>${W.esc(node.name)}</span></label>`;
      }
      return `<div class="sf-dept-tree-group" data-sf-dept-group="${W.esc(node.name)}">
        <label class="ov-multi-option sf-dept-tree-parent">${parentInput}<span>${W.esc(node.name)}</span></label>
        <div class="sf-dept-tree-children">${children.map(child => `<label class="ov-multi-option sf-dept-tree-child"><input type="checkbox" data-sf-dept-option data-sf-dept-child="${W.esc(child)}" value="${W.esc(child)}" ${selectedDepts.has(child) ? 'checked' : ''}><span>${W.esc(child)}</span></label>`).join('')}</div>
      </div>`;
    }).join('');
    const extras = allDepts.filter(name => !rendered.has(name)).map(name => `<label class="ov-multi-option sf-dept-tree-leaf"><input type="checkbox" data-sf-dept-option value="${W.esc(name)}" ${selectedDepts.has(name) ? 'checked' : ''}><span>${W.esc(name)}</span></label>`).join('');
    return `<div class="sf-dept-tree">${groups}${extras}</div>`;
  }

  function sfBuildBase() {
    const materials = new Map(W.list('materials').map(material => [material.id, material]));
    const purchases = W.list('purchases');
    const purchasesById = new Map(purchases.map(purchase => [purchase.id, purchase]));
    const arrivals = new Map(W.list('arrivals').map(arrival => [arrival.id, arrival]));
    const adminPurchases = purchases.filter(purchase => purchase.mid && materials.has(purchase.mid) && sfIsAdminPurchase(purchase));
    const adminIds = new Set(adminPurchases.map(purchase => purchase.id));
    const groups = new Map();
    const ensure = (materialId, dept) => {
      const material = materials.get(materialId);
      if (!material) return null;
      const normalizedDept = dept || '未分配部门';
      const topDept = normalizedDept === '未分配部门' ? '' : mgmtResolvedTopDept(normalizedDept, '');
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
          topDept,
          purchases: [],
          receipts: [],
          dispatches: []
        });
      }
      return groups.get(key);
    };
    for (const purchase of adminPurchases) {
      const group = ensure(purchase.mid, sfPurchaseDept(purchase));
      if (!group) continue;
      group.purchases.push({
        id: purchase.id,
        date: purchase.date || '',
        month: W.monthOf(purchase.date),
        qty: W.num(purchase.qty),
        approved: W.purchaseApprovalStatus(purchase) === W.APPROVAL_APPROVED,
        by: purchase.by || ''
      });
    }
    for (const receipt of W.list('receipts')) {
      const arrival = arrivals.get(receipt.aid);
      const purchase = arrival ? purchasesById.get(arrival.pid) : null;
      if (!purchase || !adminIds.has(purchase.id)) continue;
      const materialId = receipt.mid || (arrival && arrival.mid) || purchase.mid;
      if (!materialId || !materials.has(materialId)) continue;
      const group = ensure(materialId, sfPurchaseDept(purchase));
      if (!group) continue;
      const date = receipt.recvAt || (arrival && arrival.arrDate) || '';
      group.receipts.push({
        id: receipt.id,
        aid: receipt.aid,
        date,
        month: W.monthOf(date),
        qty: W.num(receipt.recvQty),
        by: receipt.recvBy || ''
      });
    }
    for (const dispatch of W.list('dispatches')) {
      if (dispatch.parentDispatchId) continue;
      const arrival = arrivals.get(dispatch.aid);
      const purchase = arrival ? purchasesById.get(arrival.pid) : null;
      if (!purchase || !adminIds.has(purchase.id)) continue;
      const materialId = dispatch.mid || (arrival && arrival.mid) || purchase.mid;
      if (!materialId || !materials.has(materialId)) continue;
      const group = ensure(materialId, sfPurchaseDept(purchase));
      if (!group) continue;
      const signoff = W.signoffOf(dispatch.id);
      const signoffAt = signoff ? signoff.sigAt || dispatch.at || '' : '';
      group.dispatches.push({
        id: dispatch.id,
        date: dispatch.at || '',
        month: W.monthOf(dispatch.at),
        qty: W.num(dispatch.qty),
        claimant: dispatch.claimantName || '',
        claimantId: dispatch.claimantId || '',
        by: dispatch.byWho || '',
        signoffAt,
        signoffMonth: signoff ? W.monthOf(signoffAt) : '',
        signoffBy: signoff ? signoff.signer || '' : ''
      });
    }
    return { groups: [...groups.values()], adminPurchases };
  }

  function sfNewBucket(month, dept) {
    return {
      month,
      dept: dept || '',
      opening: 0,
      purchase: 0,
      receipts: 0,
      consumption: 0,
      claim: 0,
      closing: 0,
      purchaseCount: 0,
      receiptCount: 0,
      consumptionCount: 0,
      claimCount: 0,
      consumptionWarningCount: 0,
      backlogWarningCount: 0
    };
  }

  function sfAddToBucket(bucket, row, consumptionWarning, backlogWarning) {
    bucket.opening += row.opening;
    bucket.purchase += row.purchase;
    bucket.receipts += row.receipts;
    bucket.consumption += row.consumption;
    bucket.claim += row.claim;
    bucket.closing += row.closing;
    bucket.purchaseCount += row.purchaseCount;
    bucket.receiptCount += row.receiptCount;
    bucket.consumptionCount += row.consumptionCount;
    bucket.claimCount += row.claimCount;
    bucket.consumptionWarningCount += Number(consumptionWarning);
    bucket.backlogWarningCount += Number(backlogWarning);
  }

  function sfComputeFlow(base, filters, warnPct) {
    const selected = new Set(Array.isArray(filters.depts) ? filters.depts : []);
    const groups = base.groups.filter(group => !selected.size || selected.has(group.dept) || (group.topDept && selected.has(group.topDept)));
    const months = dashMonths(filters.start, filters.end);
    const monthMap = new Map(months.map(month => [month, sfNewBucket(month, '')]));
    const deptMonthMap = new Map();
    const materialRows = [];
    const warnings = [];
    const ensureDeptMonth = (month, dept) => {
      const key = `${month}::${dept}`;
      if (!deptMonthMap.has(key)) deptMonthMap.set(key, sfNewBucket(month, dept));
      return deptMonthMap.get(key);
    };
    for (const group of groups) {
      let running = 0;
      for (const receipt of group.receipts) if (receipt.month && receipt.month < filters.start) running += W.num(receipt.qty);
      for (const dispatch of group.dispatches) if (dispatch.month && dispatch.month < filters.start) running -= W.num(dispatch.qty);
      for (const month of months) {
        const purchaseRecords = group.purchases.filter(purchase => purchase.approved && purchase.month === month);
        const receiptRecords = group.receipts.filter(receipt => receipt.month === month);
        const dispatchRecords = group.dispatches.filter(dispatch => dispatch.month === month);
        const claimRecords = group.dispatches.filter(dispatch => dispatch.signoffMonth === month);
        const purchase = purchaseRecords.reduce((sum, item) => sum + W.num(item.qty), 0);
        const receipts = receiptRecords.reduce((sum, item) => sum + W.num(item.qty), 0);
        const consumption = dispatchRecords.reduce((sum, item) => sum + W.num(item.qty), 0);
        const claim = claimRecords.reduce((sum, item) => sum + W.num(item.qty), 0);
        const opening = running;
        const closing = opening + receipts - consumption;
        running = closing;
        const consumptionWarning = consumption > claim;
        const backlogWarning = closing > 0 && (claim === 0 || closing > claim * (1 + warnPct / 100));
        const reasons = [];
        if (consumptionWarning) {
          reasons.push({
            kind: 'consumption',
            month,
            reason: `当月消耗 ${W.fmtQty(consumption)} 大于领用 ${W.fmtQty(claim)}，差额 ${W.fmtQty(consumption - claim)}（初始下发数量大于已电子签字领用数量）`
          });
        }
        let excessPct = null;
        if (backlogWarning) {
          if (claim === 0) {
            reasons.push({
              kind: 'backlog',
              month,
              reason: `本月无领用，库存结余 ${W.fmtQty(closing)}，积压阈值 ${warnPct}%`
            });
          } else {
            excessPct = ((closing - claim) / claim) * 100;
            reasons.push({
              kind: 'backlog',
              month,
              reason: `库存结余 ${W.fmtQty(closing)} > 领用 ${W.fmtQty(claim)} × ${(1 + warnPct / 100).toFixed(2)}（超出比例 ${excessPct.toFixed(1)}%）`
            });
          }
        }
        const row = {
          key: group.key,
          materialId: group.materialId,
          materialCode: group.materialCode,
          materialName: group.materialName,
          materialSpec: group.materialSpec,
          unit: group.unit,
          dept: group.dept,
          month,
          opening,
          purchase,
          receipts,
          consumption,
          claim,
          closing,
          purchaseCount: purchaseRecords.length,
          receiptCount: receiptRecords.length,
          consumptionCount: dispatchRecords.length,
          claimCount: claimRecords.length,
          consumptionWarning,
          backlogWarning,
          reasons,
          purchaseRecords,
          receiptRecords,
          dispatchRecords,
          claimRecords
        };
        materialRows.push(row);
        sfAddToBucket(monthMap.get(month), row, consumptionWarning, backlogWarning);
        sfAddToBucket(ensureDeptMonth(month, group.dept), row, consumptionWarning, backlogWarning);
        if (consumptionWarning) {
          warnings.push({
            month,
            dept: group.dept,
            materialId: group.materialId,
            materialCode: group.materialCode,
            materialName: group.materialName,
            kind: 'consumption',
            reason: reasons.find(item => item.kind === 'consumption').reason,
            consumption,
            claim,
            closing,
            excessPct: null
          });
        }
        if (backlogWarning) {
          warnings.push({
            month,
            dept: group.dept,
            materialId: group.materialId,
            materialCode: group.materialCode,
            materialName: group.materialName,
            kind: 'backlog',
            reason: reasons.find(item => item.kind === 'backlog').reason,
            consumption,
            claim,
            closing,
            excessPct
          });
        }
      }
    }
    const monthlyRows = months.map(month => monthMap.get(month));
    const deptRowsByMonth = new Map();
    for (const month of months) {
      const rows = [...deptMonthMap.values()].filter(row => row.month === month);
      const order = new Map(SF_DEPARTMENT_ORDER.map((name, index) => [name, index]));
      rows.sort((a, b) => {
        const ai = order.has(a.dept) ? order.get(a.dept) : 999;
        const bi = order.has(b.dept) ? order.get(b.dept) : 999;
        return ai - bi || b.closing - a.closing || a.dept.localeCompare(b.dept, 'zh-CN');
      });
      deptRowsByMonth.set(month, rows);
    }
    return { months, filters: { start: filters.start, end: filters.end, depts: [...selected] }, warnPct, materialRows, monthlyRows, deptRowsByMonth, warnings, groups };
  }

  function sfPeriodSummary(flow, start, end) {
    const points = flow.monthlyRows.filter(row => row.month >= start && row.month <= end);
    if (!points.length) {
      return { opening: 0, purchase: 0, receipts: 0, consumption: 0, claim: 0, closing: 0, purchaseCount: 0, receiptCount: 0, consumptionCount: 0, claimCount: 0, consumptionWarningCount: 0, backlogWarningCount: 0 };
    }
    const sum = key => points.reduce((total, row) => total + W.num(row[key]), 0);
    return {
      opening: points[0].opening,
      purchase: sum('purchase'),
      receipts: sum('receipts'),
      consumption: sum('consumption'),
      claim: sum('claim'),
      closing: points[points.length - 1].closing,
      purchaseCount: sum('purchaseCount'),
      receiptCount: sum('receiptCount'),
      consumptionCount: sum('consumptionCount'),
      claimCount: sum('claimCount'),
      consumptionWarningCount: sum('consumptionWarningCount'),
      backlogWarningCount: sum('backlogWarningCount')
    };
  }

  function sfRangeMaterialRows(flow, start, end, dept) {
    const filtered = flow.materialRows.filter(row => row.month >= start && row.month <= end && (!dept || row.dept === dept));
    const grouped = new Map();
    for (const row of filtered) {
      if (!grouped.has(row.key)) grouped.set(row.key, []);
      grouped.get(row.key).push(row);
    }
    const rows = [];
    for (const list of grouped.values()) {
      list.sort((a, b) => a.month.localeCompare(b.month));
      const first = list[0];
      const last = list[list.length - 1];
      const sum = key => list.reduce((total, row) => total + W.num(row[key]), 0);
      const openingValue = first.opening;
      const closingValue = last.closing;
      const purchaseValue = sum('purchase');
      const receiptValue = sum('receipts');
      const consumptionValue = sum('consumption');
      const claimValue = sum('claim');
      const purchaseCountValue = sum('purchaseCount');
      const receiptCountValue = sum('receiptCount');
      const consumptionCountValue = sum('consumptionCount');
      const claimCountValue = sum('claimCount');
      if (!openingValue && !closingValue && !purchaseValue && !receiptValue && !consumptionValue && !claimValue && !purchaseCountValue && !receiptCountValue && !consumptionCountValue && !claimCountValue) continue;
      const reasons = list.flatMap(row => row.reasons);
      rows.push({
        key: first.key,
        materialId: first.materialId,
        materialCode: first.materialCode,
        materialName: first.materialName,
        materialSpec: first.materialSpec,
        unit: first.unit,
        dept: first.dept,
        opening: openingValue,
        purchase: purchaseValue,
        receipts: receiptValue,
        consumption: consumptionValue,
        claim: claimValue,
        closing: closingValue,
        purchaseCount: purchaseCountValue,
        receiptCount: receiptCountValue,
        consumptionCount: consumptionCountValue,
        claimCount: claimCountValue,
        consumptionWarning: reasons.some(reason => reason.kind === 'consumption'),
        backlogWarning: reasons.some(reason => reason.kind === 'backlog'),
        consumptionWarningCount: reasons.filter(reason => reason.kind === 'consumption').length,
        backlogWarningCount: reasons.filter(reason => reason.kind === 'backlog').length,
        reasons,
        months: list.map(row => row.month),
        purchaseRecords: list.flatMap(row => row.purchaseRecords),
        receiptRecords: list.flatMap(row => row.receiptRecords),
        dispatchRecords: list.flatMap(row => row.dispatchRecords),
        claimRecords: list.flatMap(row => row.claimRecords)
      });
    }
    return rows.sort((a, b) => {
      const score = row => Number(row.consumptionWarning) * 2 + Number(row.backlogWarning);
      return score(b) - score(a) || b.closing - a.closing || a.materialName.localeCompare(b.materialName, 'zh-CN');
    });
  }

  function sfDepartmentRows(flow, start, end) {
    const materials = sfRangeMaterialRows(flow, start, end, '');
    const deptMap = new Map();
    for (const row of materials) {
      if (!deptMap.has(row.dept)) deptMap.set(row.dept, { dept: row.dept, opening: 0, purchase: 0, receipts: 0, consumption: 0, claim: 0, closing: 0, purchaseCount: 0, receiptCount: 0, consumptionCount: 0, claimCount: 0, consumptionWarningCount: 0, backlogWarningCount: 0 });
      const bucket = deptMap.get(row.dept);
      bucket.opening += row.opening;
      bucket.purchase += row.purchase;
      bucket.receipts += row.receipts;
      bucket.consumption += row.consumption;
      bucket.claim += row.claim;
      bucket.closing += row.closing;
      bucket.purchaseCount += row.purchaseCount;
      bucket.receiptCount += row.receiptCount;
      bucket.consumptionCount += row.consumptionCount;
      bucket.claimCount += row.claimCount;
    }
    for (const row of deptMap.values()) {
      row.consumptionWarningCount = flow.warnings.filter(item => item.month >= start && item.month <= end && item.dept === row.dept && item.kind === 'consumption').length;
      row.backlogWarningCount = flow.warnings.filter(item => item.month >= start && item.month <= end && item.dept === row.dept && item.kind === 'backlog').length;
    }
    const order = new Map(SF_DEPARTMENT_ORDER.map((name, index) => [name, index]));
    return [...deptMap.values()].sort((a, b) => {
      const ai = order.has(a.dept) ? order.get(a.dept) : 999;
      const bi = order.has(b.dept) ? order.get(b.dept) : 999;
      return ai - bi || b.closing - a.closing || a.dept.localeCompare(b.dept, 'zh-CN');
    });
  }

  function sfPeriodLabels(start, end) {
    const single = start === end;
    return {
      opening: single ? '上月结余' : '期初结余',
      purchase: single ? '本月请购' : '区间请购',
      receipts: single ? '本月实收' : '区间实收',
      consumption: single ? '当月消耗' : '区间消耗',
      claim: single ? '领用' : '区间领用',
      closing: single ? '本月结余' : '期末结余'
    };
  }

  function sfPeriodText(start, end) {
    return start === end ? start : `${start} 至 ${end}`;
  }

  function sfWarningTip(consumptionCount, backlogCount) {
    const parts = [];
    if (consumptionCount) parts.push(`消耗异常 ${consumptionCount} 条`);
    if (backlogCount) parts.push(`积压预警 ${backlogCount} 条`);
    return parts.length ? `${parts.join('，')}，点击查看预警区` : '';
  }

  function sfWarningTypeLabel(kind) {
    return kind === 'consumption' ? '消耗异常' : kind === 'backlog' ? '库存积压' : '全部预警';
  }

  function sfWarningRatioValue(item) {
    const claim = W.num(item && item.claim);
    const closing = W.num(item && item.closing);
    return claim > 0 ? closing / claim : null;
  }

  function sfWarningRatioText(item) {
    const ratio = sfWarningRatioValue(item);
    if (ratio != null) return ratio.toFixed(2);
    return W.num(item && item.claim) === 0 && W.num(item && item.closing) > 0 ? '无领用' : '—';
  }

  function sfWarningExcessText(item) {
    if (item && item.excessPct != null && Number.isFinite(Number(item.excessPct))) return `${Number(item.excessPct).toFixed(1)}%`;
    return W.num(item && item.claim) === 0 && W.num(item && item.closing) > 0 ? '无领用' : '—';
  }

  function sfFilterWarningRows(rows, options = {}) {
    const source = Array.isArray(rows) ? rows : [];
    const { start = '', end = '', kind = '', month = '', dept = '', materialId = '' } = options;
    return source.filter(item =>
      (!start || item.month >= start) &&
      (!end || item.month <= end) &&
      (!kind || item.kind === kind) &&
      (!month || item.month === month) &&
      (!dept || item.dept === dept) &&
      (!materialId || item.materialId === materialId)
    );
  }

  function sfWarningScopeText(options = {}) {
    return `${sfWarningTypeLabel(options.kind || '')} · ${options.dept || '全部部门'}`;
  }

  function sfWarningDots(centerX, consumptionCount, label) {
    if (!consumptionCount) return '';
    const tip = `${label ? `${label} · ` : ''}消耗异常 ${consumptionCount} 条，点击查看预警区`;
    return `<g class="sf-clickable" data-sf-warning-jump="1" data-sf-warn-kind="consumption" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title><circle class="sf-warning-dot" data-sf-warn-kind="consumption" cx="${centerX}" cy="31" r="4" fill="${SF_COLORS.danger}"/></g>`;
  }

  function sfMonthChart(rows, selectedMonth, warnings) {
    if (!rows.length || rows.every(row => !row.opening && !row.purchase && !row.receipts && !row.consumption && !row.claim && !row.closing)) {
      return mgmtChartEmpty('暂无数据');
    }
    const width = Math.max(1000, rows.length * 150 + 130), height = 380, left = 72, right = 24, top = 58, bottom = 54;
    const plotW = width - left - right, plotH = height - top - bottom;
    const scale = mgmtAxisScale(Math.max(1, ...rows.flatMap(row => [Math.max(0, row.opening) + Math.max(0, row.purchase), Math.max(0, row.consumption)])));
    const yAt = value => top + plotH - (Math.max(0, W.num(value)) / scale.max) * plotH;
    const grid = scale.ticks.map(value => `<line x1="${left}" y1="${yAt(value)}" x2="${width - right}" y2="${yAt(value)}" stroke="${value === 0 ? '#cbd5e1' : '#e5e7eb'}"/><text x="${left - 10}" y="${yAt(value) + 4}" text-anchor="end" class="mgmt-axis-label">${W.esc(mgmtCompact(value))}</text>`).join('');
    const sameYear = new Set(rows.map(row => row.month.slice(0, 4))).size === 1;
    const groupW = plotW / rows.length;
    const barW = Math.min(36, Math.max(18, groupW * 0.2));
    const gap = 10;
    const pairW = barW * 2 + gap;
    const bars = rows.map((row, index) => {
      const centerX = left + groupW * (index + 0.5);
      const xStart = centerX - pairW / 2;
      const opening = Math.max(0, W.num(row.opening));
      const purchase = Math.max(0, W.num(row.purchase));
      const consumption = Math.max(0, W.num(row.consumption));
      const purchaseY = yAt(purchase), purchaseH = Math.max(0, yAt(0) - purchaseY);
      const openingY = yAt(purchase + opening), openingH = Math.max(0, purchaseY - openingY);
      const consumptionY = yAt(consumption), consumptionH = Math.max(0, yAt(0) - consumptionY);
      const warningText = sfWarningTip(row.consumptionWarningCount, row.backlogWarningCount);
      const tip = `${row.month} · 上月结余 ${W.fmtQty(row.opening)} · 本月请购 ${W.fmtQty(row.purchase)} · 本月实收 ${W.fmtQty(row.receipts)} · 当月消耗 ${W.fmtQty(row.consumption)} · 领用 ${W.fmtQty(row.claim)} · 本月结余 ${W.fmtQty(row.closing)}${warningText ? ' · ' + warningText : ''}`;
      const totalLabel = opening + purchase > 0 ? `<text class="mgmt-bar-label" x="${xStart + barW / 2}" y="${Math.max(17, openingY - 7)}" text-anchor="middle">${W.esc(mgmtCompact(opening + purchase))}</text>` : '';
      const consumptionLabel = consumption > 0 ? `<text class="mgmt-bar-label" x="${xStart + barW + gap + barW / 2}" y="${Math.max(17, consumptionY - 7)}" text-anchor="middle">${W.esc(mgmtCompact(consumption))}</text>` : '';
      const openingLabel = openingH >= 20 && opening > 0 ? `<text class="mgmt-bar-label" x="${xStart + barW / 2}" y="${openingY + openingH / 2 + 4}" text-anchor="middle" style="fill:#fff">${W.esc(mgmtCompact(opening))}</text>` : '';
      const purchaseLabel = purchaseH >= 20 && purchase > 0 ? `<text class="mgmt-bar-label" x="${xStart + barW / 2}" y="${purchaseY + purchaseH / 2 + 4}" text-anchor="middle" style="fill:#fff">${W.esc(mgmtCompact(purchase))}</text>` : '';
      const warningDots = sfWarningDots(centerX, row.consumptionWarningCount, row.month);
      return `<g class="sf-month-group sf-clickable ${selectedMonth === row.month ? 'sf-selected' : ''}" data-sf-month-click="${W.esc(row.month)}" data-sf-month="${W.esc(row.month)}" data-sf-opening="${row.opening}" data-sf-purchase="${row.purchase}" data-sf-receipts="${row.receipts}" data-sf-consumption="${row.consumption}" data-sf-claim="${row.claim}" data-sf-closing="${row.closing}" data-sf-cons-warn="${row.consumptionWarningCount}" data-sf-backlog-warn="${row.backlogWarningCount}">
        ${warningDots}
        <rect class="mgmt-bar sf-stack-opening" data-sf-series="opening" x="${xStart}" y="${openingY}" width="${barW}" height="${openingH}" rx="3" fill="${SF_COLORS.opening}" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></rect>
        <rect class="mgmt-bar sf-stack-purchase" data-sf-series="purchase" x="${xStart}" y="${purchaseY}" width="${barW}" height="${purchaseH}" rx="3" fill="${SF_COLORS.purchase}" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></rect>
        <rect class="mgmt-bar sf-bar-consumption" data-sf-series="consumption" x="${xStart + barW + gap}" y="${consumptionY}" width="${barW}" height="${consumptionH}" rx="3" fill="${SF_COLORS.consumption}" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></rect>
        ${totalLabel}${consumptionLabel}${openingLabel}${purchaseLabel}
        <text class="mgmt-axis-label sf-clickable" x="${centerX}" y="${height - 18}" text-anchor="middle">${W.esc(sameYear ? `${Number(row.month.slice(5))}月` : row.month.slice(2))}</text>
      </g>`;
    }).join('');
    return `<div class="mgmt-chart-shell"><div class="mgmt-chart-scroll"><svg class="mgmt-chart-svg" data-sf-chart="month" viewBox="0 0 ${width} ${height}" style="min-width:${width}px;height:${height}px" role="img" aria-label="行政用品月度库存流转：本月请购在下、上月结余在上的堆叠柱，当月消耗相邻柱">${grid}${bars}</svg></div><div class="mgmt-chart-tooltip"></div></div>`;
  }

  function sfStackedCategoryChart(rows, options = {}) {
    const kind = options.kind || 'dept';
    const isMaterial = kind === 'material';
    const selectedKey = options.selectedKey || '';
    const emptyText = options.emptyText || '所选条件下暂无数据';
    if (!rows.length) return mgmtChartEmpty(emptyText);
    const width = Math.max(isMaterial ? 900 : 1000, rows.length * (isMaterial ? 155 : 165) + 130), height = 380, left = 72, right = 24, top = 58, bottom = isMaterial ? 68 : 54;
    const plotW = width - left - right, plotH = height - top - bottom;
    const scale = mgmtAxisScale(Math.max(1, ...rows.flatMap(row => [Math.max(0, row.purchase) + Math.max(0, row.closing), Math.max(0, row.consumption)])));
    const yAt = value => top + plotH - (Math.max(0, W.num(value)) / scale.max) * plotH;
    const grid = scale.ticks.map(value => `<line x1="${left}" y1="${yAt(value)}" x2="${width - right}" y2="${yAt(value)}" stroke="${value === 0 ? '#cbd5e1' : '#e5e7eb'}"/><text x="${left - 10}" y="${yAt(value) + 4}" text-anchor="end" class="mgmt-axis-label">${W.esc(mgmtCompact(value))}</text>`).join('');
    const groupW = plotW / rows.length;
    const barW = Math.min(34, Math.max(16, groupW * 0.22));
    const gap = 10;
    const pairW = barW * 2 + gap;
    const bars = rows.map((row, index) => {
      const centerX = left + groupW * (index + 0.5);
      const xStart = centerX - pairW / 2;
      const label = isMaterial ? `${row.materialName}${row.materialCode ? ' · ' + row.materialCode : ''}` : row.dept;
      const key = isMaterial ? row.key : row.dept;
      const purchase = Math.max(0, W.num(row.purchase));
      const closing = Math.max(0, W.num(row.closing));
      const consumption = Math.max(0, W.num(row.consumption));
      const purchaseY = yAt(purchase), purchaseH = Math.max(0, yAt(0) - purchaseY);
      const closingY = yAt(purchase + closing), closingH = Math.max(0, purchaseY - closingY);
      const consumptionY = yAt(consumption), consumptionH = Math.max(0, yAt(0) - consumptionY);
      const warningText = sfWarningTip(row.consumptionWarningCount, row.backlogWarningCount);
      const tip = isMaterial
        ? `${label} · 上月结余 ${sfIntQty(row.opening)} · 本月请购 ${sfIntQty(row.purchase)} · 当月消耗 ${sfIntQty(row.consumption)} · 本月结余 ${sfIntQty(row.closing)}${warningText ? ' · ' + warningText : ''}`
        : `${label} · 期初结余 ${W.fmtQty(row.opening)} · 请购量 ${W.fmtQty(row.purchase)} · 实收 ${W.fmtQty(row.receipts)} · 消耗量 ${W.fmtQty(row.consumption)} · 领用 ${W.fmtQty(row.claim)} · 期末结余 ${W.fmtQty(row.closing)}${warningText ? ' · ' + warningText : ''}`;
      const total = purchase + closing;
      const stackLabel = !isMaterial && total > 0 ? `<text class="mgmt-bar-label" x="${xStart + barW / 2}" y="${Math.max(17, closingY - 7)}" text-anchor="middle">${W.esc(mgmtCompact(total))}</text>` : '';
      const segmentStyle = color => `fill:${color};stroke:#ffffff;stroke-width:1.2px;paint-order:stroke;stroke-linejoin:round`;
      const purchaseLabel = purchase > 0 && purchaseH >= (isMaterial ? 18 : 20)
        ? `<text class="mgmt-bar-label${isMaterial ? ' sf-material-purchase-label' : ''}" x="${xStart + barW / 2}" y="${purchaseY + purchaseH / 2 + 4}" text-anchor="middle" style="${isMaterial ? segmentStyle(SF_COLORS.purchase) : 'fill:#fff'}">${W.esc(isMaterial ? sfIntQty(purchase) : mgmtCompact(purchase))}</text>`
        : '';
      const closingLabel = closing > 0 && closingH >= (isMaterial ? 18 : 20)
        ? `<text class="mgmt-bar-label${isMaterial ? ' sf-material-closing-label' : ''}" x="${xStart + barW / 2}" y="${closingY + closingH / 2 + 4}" text-anchor="middle" style="${isMaterial ? segmentStyle(SF_COLORS.opening) : 'fill:#fff'}">${W.esc(isMaterial ? sfIntQty(closing) : mgmtCompact(closing))}</text>`
        : '';
      const consumptionLabel = consumption > 0 && (!isMaterial || consumptionH >= 12)
        ? `<text class="mgmt-bar-label${isMaterial ? ' sf-material-consumption-label' : ''}" x="${xStart + barW + gap + barW / 2}" y="${Math.max(17, consumptionY - 7)}" text-anchor="middle"${isMaterial ? ` style="fill:${SF_COLORS.consumption}"` : ''}>${W.esc(isMaterial ? sfIntQty(consumption) : mgmtCompact(consumption))}</text>`
        : '';
      const warningDots = sfWarningDots(centerX, row.consumptionWarningCount, label);
      const clickAttr = isMaterial ? `data-sf-material-click="${W.esc(row.key)}"` : `data-sf-dept-click="${W.esc(row.dept)}"`;
      const groupClass = isMaterial ? 'sf-material-group' : 'sf-dept-group';
      const chartLabel = invShortName(label, isMaterial ? 24 : 12);
      return `<g class="${groupClass} sf-clickable ${selectedKey === key ? 'sf-selected' : ''}" ${clickAttr} data-sf-key="${W.esc(key)}" data-sf-opening="${row.opening}" data-sf-purchase="${row.purchase}" data-sf-receipts="${row.receipts}" data-sf-consumption="${row.consumption}" data-sf-claim="${row.claim}" data-sf-closing="${row.closing}" data-sf-cons-warn="${row.consumptionWarningCount}" data-sf-backlog-warn="${row.backlogWarningCount}">
        ${warningDots}
        <rect class="mgmt-bar sf-stack-purchase" data-sf-series="purchase" x="${xStart}" y="${purchaseY}" width="${barW}" height="${purchaseH}" rx="3" fill="${SF_COLORS.purchase}" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></rect>
        <rect class="mgmt-bar sf-stack-closing" data-sf-series="closing" x="${xStart}" y="${closingY}" width="${barW}" height="${closingH}" rx="3" fill="${SF_COLORS.opening}" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></rect>
        <rect class="mgmt-bar sf-bar-consumption" data-sf-series="consumption" x="${xStart + barW + gap}" y="${consumptionY}" width="${barW}" height="${consumptionH}" rx="3" fill="${SF_COLORS.consumption}" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></rect>
        ${stackLabel}${purchaseLabel}${closingLabel}${consumptionLabel}
        <text class="mgmt-axis-label sf-clickable" x="${centerX}" y="${height - (isMaterial ? 22 : 18)}" text-anchor="middle"><title>${W.esc(label)}</title>${W.esc(chartLabel)}</text>
      </g>`;
    }).join('');
    return `<div class="mgmt-chart-shell"><div class="mgmt-chart-scroll"><svg class="mgmt-chart-svg" data-sf-chart="${kind}" viewBox="0 0 ${width} ${height}" style="min-width:${width}px;height:${height}px" role="img" aria-label="${isMaterial ? '行政用品部门物料请购、结余与消耗堆叠柱' : '行政用品部门请购、结余与消耗堆叠柱'}">${grid}${bars}</svg></div><div class="mgmt-chart-tooltip"></div></div>`;
  }

  function sfDeptChart(rows, selectedDept) {
    return sfStackedCategoryChart(rows, { kind: 'dept', selectedKey: selectedDept, emptyText: '暂无数据' });
  }

  function sfMaterialChart(rows, selectedKey) {
    return sfStackedCategoryChart(rows, { kind: 'material', selectedKey, emptyText: '暂无数据' });
  }

  function sfWarningDistributionRows(flow, start, end, dept) {
    const source = flow.warnings.filter(item => item.month >= start && item.month <= end && (!dept || item.dept === dept));
    const grouped = new Map();
    for (const item of source) {
      const key = dept ? item.materialId : item.dept;
      const label = dept ? `${item.materialName} · ${item.materialId || '未填写 ID'}` : item.dept;
      if (!grouped.has(key)) {
        grouped.set(key, {
          key: key || label,
          label,
          dept: item.dept,
          materialId: dept ? item.materialId : '',
          materialCode: dept ? item.materialCode : '',
          materialName: dept ? item.materialName : '',
          consumptionCount: 0,
          backlogCount: 0,
          backlogQty: 0,
          maxRatio: null,
          maxExcessPct: null,
          noClaim: false
        });
      }
      const row = grouped.get(key);
      if (item.kind === 'consumption') {
        row.consumptionCount += 1;
      } else {
        row.backlogCount += 1;
        row.backlogQty += W.num(item.closing);
        if (W.num(item.claim) > 0) {
          const ratio = W.num(item.closing) / W.num(item.claim);
          row.maxRatio = row.maxRatio == null ? ratio : Math.max(row.maxRatio, ratio);
          if (item.excessPct != null) row.maxExcessPct = row.maxExcessPct == null ? item.excessPct : Math.max(row.maxExcessPct, item.excessPct);
        } else {
          row.noClaim = true;
        }
      }
    }
    return [...grouped.values()].sort((a, b) => (b.consumptionCount + b.backlogCount) - (a.consumptionCount + a.backlogCount) || a.label.localeCompare(b.label, 'zh-CN'));
  }

  function sfWarningDistributionChart(flow, start, end, dept, warnPct) {
    const rows = sfWarningDistributionRows(flow, start, end, dept);
    if (!rows.length) return mgmtChartEmpty('暂无数据');
    const maxCount = Math.max(1, ...rows.flatMap(row => [row.consumptionCount, row.backlogCount]));
    const scale = maxCount <= 5 ? { max: maxCount, ticks: Array.from({ length: maxCount + 1 }, (_, index) => index) } : mgmtAxisScale(maxCount);
    const width = Math.max(900, rows.length * 150 + 130), height = 360, left = 64, right = 24, top = 42, bottom = 58;
    const plotW = width - left - right, plotH = height - top - bottom;
    const yAt = value => top + plotH - (Math.max(0, W.num(value)) / scale.max) * plotH;
    const grid = scale.ticks.map(value => `<line x1="${left}" y1="${yAt(value)}" x2="${width - right}" y2="${yAt(value)}" stroke="${value === 0 ? '#cbd5e1' : '#e5e7eb'}"/><text x="${left - 10}" y="${yAt(value) + 4}" text-anchor="end" class="mgmt-axis-label">${W.esc(String(value))}</text>`).join('');
    const groupW = plotW / rows.length;
    const barW = Math.min(30, Math.max(14, groupW * 0.2));
    const gap = 8;
    const pairW = barW * 2 + gap;
    const bars = rows.map((row, index) => {
      const centerX = left + groupW * (index + 0.5);
      const xStart = centerX - pairW / 2;
      const consumptionY = yAt(row.consumptionCount), consumptionH = Math.max(0, yAt(0) - consumptionY);
      const backlogY = yAt(row.backlogCount), backlogH = Math.max(0, yAt(0) - backlogY);
      const ratioText = row.maxRatio != null ? row.maxRatio.toFixed(2) : row.noClaim ? '无领用' : '—';
      const excessText = row.maxExcessPct != null ? `${row.maxExcessPct.toFixed(1)}%` : row.noClaim ? '无领用' : '—';
      const tip = `${row.label}${dept && row.materialCode ? ` · 存货编码 ${row.materialCode}` : ''} · 消耗异常 ${row.consumptionCount} 条 · 积压预警 ${row.backlogCount} 条 · 积压数量 ${W.fmtQty(row.backlogQty)} · 库存/领用比 ${ratioText} · 超出比例 ${excessText} · 阈值 ${warnPct}%`;
      const drill = dept
        ? `data-sf-warn-drill="material" data-sf-warn-dept="${W.esc(dept)}" data-sf-warn-material="${W.esc(row.materialId)}" data-sf-warn-label="${W.esc(row.label)}"`
        : `data-sf-warn-drill="dept" data-sf-warn-dept="${W.esc(row.dept)}"`;
      const redLabel = row.consumptionCount > 0 ? `<text class="mgmt-bar-label" x="${xStart + barW / 2}" y="${Math.max(17, consumptionY - 6)}" text-anchor="middle">${row.consumptionCount}</text>` : '';
      const yellowLabel = row.backlogCount > 0 ? `<text class="mgmt-bar-label" x="${xStart + barW + gap + barW / 2}" y="${Math.max(17, backlogY - 6)}" text-anchor="middle">${row.backlogCount}</text>` : '';
      return `<g class="sf-warning-group sf-clickable" ${drill} data-sf-warn-key="${W.esc(row.key)}" data-sf-warn-count="${row.consumptionCount + row.backlogCount}" data-mgmt-tip="${W.esc(tip)}">
        <rect class="mgmt-bar sf-warning-cons-bar" data-sf-warn-series="consumption" x="${xStart}" y="${consumptionY}" width="${barW}" height="${consumptionH}" rx="3" fill="${SF_COLORS.danger}" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></rect>
        <rect class="mgmt-bar sf-warning-backlog-bar" data-sf-warn-series="backlog" x="${xStart + barW + gap}" y="${backlogY}" width="${barW}" height="${backlogH}" rx="3" fill="${SF_COLORS.backlog}" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></rect>
        ${redLabel}${yellowLabel}
        <text class="mgmt-axis-label sf-clickable" x="${centerX}" y="${height - 20}" text-anchor="middle">${W.esc(invShortName(row.label, dept ? 18 : 14))}</text>
      </g>`;
    }).join('');
    return `<div class="mgmt-chart-shell"><div class="mgmt-chart-scroll"><svg class="mgmt-chart-svg" data-sf-chart="warning-distribution" viewBox="0 0 ${width} ${height}" style="min-width:${width}px;height:${height}px" role="img" aria-label="预警分布柱状图：红色消耗异常与黄色库存积压">${grid}${bars}<text x="${left}" y="20" class="mgmt-axis-label">预警条数</text></svg></div><div class="mgmt-chart-tooltip"></div></div>`;
  }

  function sfWarningTrendChart(flow, start, end, warnPct) {
    const points = flow.monthlyRows.filter(row => row.month >= start && row.month <= end).map((row, index) => {
      const ratio = W.num(row.claim) > 0 ? W.num(row.closing) / W.num(row.claim) : null;
      const noClaim = W.num(row.claim) === 0 && W.num(row.closing) > 0;
      const threshold = 1 + warnPct / 100;
      return { ...row, index, ratio, noClaim, risk: ratio != null ? ratio > threshold : noClaim };
    });
    if (!points.length || points.every(row => row.ratio == null && !row.noClaim)) return mgmtChartEmpty('暂无数据');
    const threshold = 1 + warnPct / 100;
    const finite = points.filter(row => row.ratio != null);
    const scale = mgmtAxisScale(Math.max(threshold * 1.25, ...finite.map(row => row.ratio), 0.5));
    const width = Math.max(820, points.length * 100 + 140), height = 350, left = 64, right = 24, top = 42, bottom = 50;
    const plotW = width - left - right, plotH = height - top - bottom;
    const yAt = value => top + plotH - (Math.max(0, W.num(value)) / scale.max) * plotH;
    const xAt = index => points.length <= 1 ? left + plotW / 2 : left + index * plotW / (points.length - 1);
    const grid = scale.ticks.map(value => `<line x1="${left}" y1="${yAt(value)}" x2="${width - right}" y2="${yAt(value)}" stroke="${value === 0 ? '#cbd5e1' : '#e5e7eb'}"/><text x="${left - 10}" y="${yAt(value) + 4}" text-anchor="end" class="mgmt-axis-label">${W.esc(Number(value.toFixed(2)))}</text>`).join('');
    const thresholdY = yAt(threshold);
    const thresholdLine = `<line class="sf-threshold-line" x1="${left}" y1="${thresholdY}" x2="${width - right}" y2="${thresholdY}" stroke="#f59e0b" stroke-width="1.8" stroke-dasharray="6 4"/><text x="${width - right}" y="${Math.max(14, thresholdY - 7)}" text-anchor="end" class="mgmt-axis-label" style="fill:#b45309;font-weight:700">阈值 ${threshold.toFixed(2)}（${W.esc(W.fmtQty(warnPct))}%）</text>`;
    const segments = [];
    for (let index = 1; index < finite.length; index += 1) {
      const a = finite[index - 1], b = finite[index];
      if (b.index !== a.index + 1) continue;
      segments.push(`<line x1="${xAt(a.index)}" y1="${yAt(a.ratio)}" x2="${xAt(b.index)}" y2="${yAt(b.ratio)}" stroke="${a.risk || b.risk ? '#f59e0b' : '#2563eb'}" stroke-width="2.5" stroke-linecap="round"/>`);
    }
    const sameYear = new Set(points.map(row => row.month.slice(0, 4))).size === 1;
    const marks = points.map(row => {
      const x = xAt(row.index);
      const tip = `${row.month} · 库存/领用比 ${row.ratio != null ? row.ratio.toFixed(2) : '无领用'} · 库存结余 ${W.fmtQty(row.closing)} · 领用 ${W.fmtQty(row.claim)} · 积压预警 ${row.backlogWarningCount} 条 · 消耗异常 ${row.consumptionWarningCount} 条`;
      if (row.ratio != null) {
        const y = yAt(row.ratio);
        return `<circle class="sf-trend-point" data-sf-month="${W.esc(row.month)}" data-sf-ratio="${row.ratio.toFixed(2)}" data-sf-risk="${row.risk ? '1' : '0'}" cx="${x}" cy="${y}" r="5" fill="${row.risk ? '#f59e0b' : '#2563eb'}" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></circle>`;
      }
      if (row.noClaim) {
        const y = top + 12;
        return `<path class="sf-trend-noclaim" data-sf-month="${W.esc(row.month)}" data-sf-noclaim="1" d="M ${x} ${y - 6} L ${x + 6} ${y} L ${x} ${y + 6} L ${x - 6} ${y} Z" fill="#f59e0b" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></path><text x="${x}" y="${y + 20}" text-anchor="middle" class="mgmt-axis-label" style="fill:#b45309">无领用</text>`;
      }
      return '';
    }).join('');
    const xLabels = points.map(row => `<text x="${xAt(row.index)}" y="${height - 16}" text-anchor="middle" class="mgmt-axis-label">${W.esc(sameYear ? `${Number(row.month.slice(5))}月` : row.month.slice(2))}</text>`).join('');
    return `<div class="mgmt-chart-shell"><div class="mgmt-chart-scroll"><svg class="mgmt-chart-svg" data-sf-chart="warning-trend" data-sf-threshold="${threshold.toFixed(2)}" viewBox="0 0 ${width} ${height}" style="min-width:${width}px;height:${height}px" role="img" aria-label="库存积压趋势：库存领用比与阈值参考线">${grid}${thresholdLine}${segments.join('')}${marks}${xLabels}</svg></div><div class="mgmt-chart-tooltip"></div></div>`;
  }

  function openStockFlowMonthModal(flow, filters, start, end) {
    const labels = sfPeriodLabels(start, end);
    const rows = flow.monthlyRows.filter(row => row.month >= start && row.month <= end);
    const body = rows.map(row => `<tr>
      <td><b>${W.esc(row.month)}</b></td>
      <td class="num-cell">${W.fmtQty(row.opening)}</td>
      <td class="num-cell">${W.fmtQty(row.purchase)}</td>
      <td class="num-cell">${W.fmtQty(row.receipts)}</td>
      <td class="num-cell">${W.fmtQty(row.consumption)}</td>
      <td class="num-cell">${W.fmtQty(row.claim)}</td>
      <td class="num-cell"><b>${W.fmtQty(row.closing)}</b></td>
      <td>${row.consumptionWarningCount ? `<span class="tag red">消耗 ${row.consumptionWarningCount}</span>` : '<span class="tag green">0</span>'} ${row.backlogWarningCount ? `<span class="tag yellow">积压 ${row.backlogWarningCount}</span>` : '<span class="tag green">0</span>'}</td>
    </tr>`).join('');
    openModal(modalShell(`📅 月度汇总明细 · ${W.esc(sfPeriodText(start, end))}`, `
      <p class="muted">仅统计行政用品；${W.esc(labels.opening)}为 ${W.esc(dashPreviousMonths(start, 2)[0])} 月末结余。</p>
      <div class="twrap" style="max-height:520px"><table><thead><tr><th>月份</th><th>${W.esc(labels.opening)}</th><th>${W.esc(labels.purchase)}</th><th>${W.esc(labels.receipts)}</th><th>${W.esc(labels.consumption)}</th><th>${W.esc(labels.claim)}</th><th>${W.esc(labels.closing)}</th><th>预警</th></tr></thead><tbody>${body || '<tr><td colspan="8" class="empty">暂无月度汇总数据</td></tr>'}</tbody></table></div>
    `, `<button class="btn" onclick="closeModal()">关闭</button><button class="btn pri" id="sfMonthExport">导出明细</button>`), '1280px');
    $('#sfMonthExport').onclick = () => exportStockFlow('month', flow, filters, start, end);
  }

  function openStockFlowDeptModal(rows, start, end) {
    const labels = sfPeriodLabels(start, end);
    const body = rows.map(row => `<tr>
      <td><b>${W.esc(row.dept)}</b></td>
      <td class="num-cell">${W.fmtQty(row.opening)}</td>
      <td class="num-cell">${W.fmtQty(row.purchase)}</td>
      <td class="num-cell">${W.fmtQty(row.receipts)}</td>
      <td class="num-cell">${W.fmtQty(row.consumption)}</td>
      <td class="num-cell">${W.fmtQty(row.claim)}</td>
      <td class="num-cell"><b>${W.fmtQty(row.closing)}</b></td>
      <td>${row.consumptionWarningCount ? `<span class="tag red">消耗 ${row.consumptionWarningCount}</span>` : ''} ${row.backlogWarningCount ? `<span class="tag yellow">积压 ${row.backlogWarningCount}</span>` : ''}</td>
    </tr>`).join('');
    openModal(modalShell(`🏢 部门汇总明细 · ${W.esc(sfPeriodText(start, end))}`, `
      <p class="muted">仅统计行政用品；点击部门柱可继续查看该部门物料明细。</p>
      <div class="twrap" style="max-height:520px"><table><thead><tr><th>部门</th><th>${W.esc(labels.opening)}</th><th>${W.esc(labels.purchase)}</th><th>${W.esc(labels.receipts)}</th><th>${W.esc(labels.consumption)}</th><th>${W.esc(labels.claim)}</th><th>${W.esc(labels.closing)}</th><th>预警</th></tr></thead><tbody>${body || '<tr><td colspan="8" class="empty">暂无部门汇总数据</td></tr>'}</tbody></table></div>
    `, '<button class="btn pri" onclick="closeModal()">关闭</button>'), '1280px');
  }

  function sfWarningRecordRows(row) {
    if (!row) return '<tr><td colspan="5" class="empty">当前周期暂无流转记录</td></tr>';
    const records = [];
    (row.purchaseRecords || []).forEach(item => records.push({ date: item.date, type: '请购', ref: item.id, qty: item.qty, note: '已核准' }));
    (row.receiptRecords || []).forEach(item => records.push({ date: item.date, type: '实收', ref: item.id, qty: item.qty, note: item.by ? `签收人 ${item.by}` : '' }));
    (row.dispatchRecords || []).forEach(item => records.push({ date: item.date, type: '初始下发', ref: item.id, qty: item.qty, note: item.claimant ? `领用人 ${item.claimant}` : '' }));
    const seenClaims = new Set();
    (row.claimRecords || []).forEach(item => {
      const key = `${item.id}::${item.signoffMonth}`;
      if (seenClaims.has(key)) return;
      seenClaims.add(key);
      records.push({ date: item.signoffAt || item.date, type: '领用签字', ref: item.id, qty: item.qty, note: `签字人 ${item.signoffBy || item.claimant || '—'}` });
    });
    records.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    const html = records.map(item => `<tr><td>${W.esc(item.date || '—')}</td><td>${W.esc(item.type)}</td><td>${W.esc(item.ref || '—')}</td><td class="num-cell">${W.fmtQty(item.qty)}</td><td>${W.esc(item.note || '—')}</td></tr>`).join('');
    return html || '<tr><td colspan="5" class="empty">当前周期暂无流转记录</td></tr>';
  }

  function openStockFlowWarnings(flow, filters, options = {}) {
    const { start = filters.start || '', end = filters.end || '', kind = '', month = '', dept = '', materialId = '' } = options;
    const list = sfFilterWarningRows(flow.warnings, { start, end, kind, month, dept, materialId });
    const title = kind === 'consumption' ? '消耗异常预警明细' : kind === 'backlog' ? '库存积压预警明细' : '预警明细';
    const scopeParts = [];
    if (month) scopeParts.push(month);
    else if (start || end) scopeParts.push(sfPeriodText(start || filters.start, end || filters.end));
    if (dept) scopeParts.push(dept);
    if (materialId) scopeParts.push(`物品 ID ${materialId}`);
    const scopeText = scopeParts.join(' · ') || '全部范围';
    const body = list.map((item, index) => `<tr class="sf-clickable" data-sf-warning-modal-row="${index}">
      <td>${item.kind === 'consumption' ? '<span class="tag red">消耗异常</span>' : '<span class="tag yellow">库存积压</span>'}</td>
      <td>${W.esc(item.month)}</td>
      <td>${W.esc(item.dept)}</td>
      <td class="sf-warning-id">${W.esc(item.materialId || '—')}</td>
      <td><b>${W.esc(item.materialName)}</b>${item.materialCode ? `<br><span class="muted">${W.esc(item.materialCode)}</span>` : ''}</td>
      <td class="num-cell">${W.fmtQty(item.closing)}</td>
      <td class="num-cell">${W.fmtQty(item.claim)}</td>
      <td class="num-cell">${W.esc(sfWarningRatioText(item))}</td>
      <td class="num-cell">${W.esc(sfWarningExcessText(item))}</td>
      <td class="sf-warning-reason">${W.esc(item.reason)}</td>
    </tr>`).join('');
    openModal(modalShell(`⚠ ${W.esc(title)} · ${W.esc(scopeText)}`, `
      <p class="muted">预警规则：消耗异常为「当月消耗 > 领用」；库存积压为「库存结余 > 领用 × ${(1 + sfWarnPct() / 100).toFixed(2)}」，本月无领用且有库存也计入积压。阈值：${sfWarnPct()}%。</p>
      <div class="twrap" style="max-height:540px"><table><thead><tr><th>预警类型</th><th>月份</th><th>部门</th><th>物品 ID</th><th>物料名称</th><th class="num-cell">库存</th><th class="num-cell">领用</th><th class="num-cell">库存/领用比</th><th class="num-cell">超出比例</th><th>触发规则</th></tr></thead><tbody>${body || '<tr><td colspan="10" class="empty">当前条件下暂无预警</td></tr>'}</tbody></table></div>
    `, `<button class="btn" onclick="closeModal()">关闭</button><button class="btn pri" id="sfWarningExport">导出预警明细</button>`), '1560px');
    $('#sfWarningExport').onclick = () => exportStockFlow('warnings', flow, { ...filters, warnType: kind, warnDept: dept, warnMaterialId: materialId }, start || filters.start, end || filters.end);
    $('#modalBox').querySelectorAll('[data-sf-warning-modal-row]').forEach(tr => {
      tr.onclick = () => {
        const item = list[Number(tr.dataset.sfWarningModalRow)];
        if (item) openStockFlowWarningDetail(item, flow, filters);
      };
    });
  }

  function openStockFlowWarningDetail(item, flow, filters) {
    const monthRow = flow.materialRows.find(row => row.month === item.month && row.dept === item.dept && row.materialId === item.materialId) || null;
    const threshold = 1 + sfWarnPct() / 100;
    const ratio = sfWarningRatioText(item);
    const excess = sfWarningExcessText(item);
    let basis = '';
    if (item.kind === 'consumption') {
      const diff = W.num(item.consumption) - W.num(item.claim);
      basis = `当月消耗 ${W.fmtQty(item.consumption)} > 领用 ${W.fmtQty(item.claim)}，差额 ${W.fmtQty(diff)}；满足消耗异常规则「当月消耗 > 领用」，判定为消耗异常。`;
    } else if (W.num(item.claim) === 0) {
      basis = `本月无领用，库存结余 ${W.fmtQty(item.closing)} > 0；按库存积压规则计入预警（阈值 ${sfWarnPct()}%）。`;
    } else {
      const thresholdQty = W.num(item.claim) * threshold;
      const excessValue = item.excessPct != null ? Number(item.excessPct) : ((W.num(item.closing) - W.num(item.claim)) / W.num(item.claim)) * 100;
      basis = `库存结余 ${W.fmtQty(item.closing)} > 领用 ${W.fmtQty(item.claim)} × ${threshold.toFixed(2)}（${W.fmtQty(thresholdQty)}）；超出比例 = (${W.fmtQty(item.closing)} - ${W.fmtQty(item.claim)}) ÷ ${W.fmtQty(item.claim)} = ${excessValue.toFixed(1)}% > ${sfWarnPct()}%，判定为库存积压。`;
    }
    const typeTag = item.kind === 'consumption' ? '<span class="tag red">消耗异常</span>' : '<span class="tag yellow">库存积压</span>';
    openModal(modalShell(`🔎 ${W.esc(item.materialName)} · 预警追溯`, `
      <p class="muted">${W.esc(item.month)} · ${W.esc(item.dept)} · 物品 ID ${W.esc(item.materialId || '—')}${item.materialCode ? ` · 存货编码 ${W.esc(item.materialCode)}` : ''} · ${typeTag}</p>
      <div class="sf-detail-grid sf-warning-detail-grid">
        <div class="sf-detail-tile"><span class="l">库存</span><span class="v">${W.fmtQty(item.closing)}</span></div>
        <div class="sf-detail-tile"><span class="l">领用</span><span class="v">${W.fmtQty(item.claim)}</span></div>
        <div class="sf-detail-tile"><span class="l">消耗</span><span class="v">${W.fmtQty(item.consumption)}</span></div>
        <div class="sf-detail-tile"><span class="l">库存/领用比</span><span class="v">${W.esc(ratio)}</span></div>
        <div class="sf-detail-tile"><span class="l">超出比例</span><span class="v">${W.esc(excess)}</span></div>
        <div class="sf-detail-tile"><span class="l">预警类型</span><span class="v" style="font-size:16px">${typeTag}</span></div>
      </div>
      <div class="sf-warning-item ${item.kind === 'backlog' ? 'yellow' : ''}"><b>触发规则</b>：${W.esc(item.reason)}</div>
      <div class="note info sf-warning-basis"><b>判断依据</b>：${W.esc(basis)}</div>
      <p class="muted" style="margin:12px 0 6px">原始流转记录（按当前实物流水口径，供核对）：</p>
      <div class="twrap" style="max-height:320px"><table><thead><tr><th>日期</th><th>类型</th><th>单据</th><th>数量</th><th>说明</th></tr></thead><tbody>${sfWarningRecordRows(monthRow)}</tbody></table></div>
    `, '<button class="btn pri" onclick="closeModal()">关闭</button>'), '1180px');
  }

  function openStockFlowMaterialDetail(row, start, end) {
    const labels = sfPeriodLabels(start, end);
    const reasonHtml = row.reasons.length
      ? row.reasons.map(reason => `<div class="sf-warning-item ${reason.kind === 'backlog' ? 'yellow' : ''}"><b>${reason.kind === 'consumption' ? '消耗异常' : '库存积压'}${reason.month ? ` · ${W.esc(reason.month)}` : ''}</b>：${W.esc(reason.reason)}</div>`).join('')
      : '<div class="note info">当前周期未触发预警</div>';
    const recordRows = sfWarningRecordRows(row);
    openModal(modalShell(`🔎 ${W.esc(row.materialName)} · 库存明细`, `
      <p class="muted">${W.esc(row.dept)} · ${W.esc(sfPeriodText(start, end))} · 存货编码 ${W.esc(row.materialCode || '—')}${row.materialSpec ? ` · 规格 ${W.esc(row.materialSpec)}` : ''}</p>
      <div class="sf-detail-grid">
        <div class="sf-detail-tile"><span class="l">${W.esc(labels.opening)}</span><span class="v">${W.fmtQty(row.opening)}</span></div>
        <div class="sf-detail-tile"><span class="l">${W.esc(labels.purchase)}</span><span class="v">${W.fmtQty(row.purchase)}</span></div>
        <div class="sf-detail-tile"><span class="l">${W.esc(labels.receipts)}</span><span class="v">${W.fmtQty(row.receipts)}</span></div>
        <div class="sf-detail-tile"><span class="l">${W.esc(labels.consumption)}</span><span class="v">${W.fmtQty(row.consumption)}</span></div>
        <div class="sf-detail-tile"><span class="l">${W.esc(labels.claim)}</span><span class="v">${W.fmtQty(row.claim)}</span></div>
        <div class="sf-detail-tile"><span class="l">${W.esc(labels.closing)}</span><span class="v">${W.fmtQty(row.closing)}</span></div>
      </div>
      <div class="sf-warning-panel">${reasonHtml}</div>
      <div class="twrap" style="max-height:320px"><table><thead><tr><th>日期</th><th>类型</th><th>单据</th><th>数量</th><th>说明</th></tr></thead><tbody>${recordRows}</tbody></table></div>
    `, '<button class="btn pri" onclick="closeModal()">关闭</button>'), '1120px');
  }

  async function exportStockFlow(scope, flow, filters, start, end) {
    const labels = sfPeriodLabels(start, end);
    const summary = sfPeriodSummary(flow, start, end);
    const periodPoints = flow.monthlyRows.filter(row => row.month >= start && row.month <= end);
    const deptRows = sfDepartmentRows(flow, start, end);
    const materialRows = sfRangeMaterialRows(flow, start, end, '');
    const warningRows = sfFilterWarningRows(flow.warnings, { start, end, kind: filters.warnType || '', dept: filters.warnDept || '', materialId: filters.warnMaterialId || '' });
    const overviewRows = [
      ['总仪表盘（行政用品）'],
      ['统计期间', sfPeriodText(start, end)],
      ['部门', filters.depts && filters.depts.length ? filters.depts.join('、') : '全部部门'],
      ['积压阈值', `${sfWarnPct()}%`],
      ['预警筛选', sfWarningScopeText({ kind: filters.warnType || '', dept: filters.warnDept || '' })],
      ['指标', '数量', '笔数'],
      [labels.opening, summary.opening, ''],
      [labels.purchase, summary.purchase, summary.purchaseCount],
      [labels.receipts, summary.receipts, summary.receiptCount],
      [labels.consumption, summary.consumption, summary.consumptionCount],
      [labels.claim, summary.claim, summary.claimCount],
      [labels.closing, summary.closing, ''],
      ['消耗异常预警', summary.consumptionWarningCount, ''],
      ['库存积压预警', summary.backlogWarningCount, '']
    ];
    const monthRows = [
      ['月份', labels.opening, labels.purchase, labels.receipts, labels.consumption, labels.claim, labels.closing, '请购笔数', '消耗笔数', '消耗异常', '积压预警'],
      ...periodPoints.map(row => [row.month, row.opening, row.purchase, row.receipts, row.consumption, row.claim, row.closing, row.purchaseCount, row.consumptionCount, row.consumptionWarningCount, row.backlogWarningCount])
    ];
    const deptSheetRows = [
      ['期间', '部门', labels.opening, labels.purchase, labels.receipts, labels.consumption, labels.claim, labels.closing, '请购笔数', '消耗笔数', '消耗异常', '积压预警'],
      ...deptRows.map(row => [sfPeriodText(start, end), row.dept, row.opening, row.purchase, row.receipts, row.consumption, row.claim, row.closing, row.purchaseCount, row.consumptionCount, row.consumptionWarningCount, row.backlogWarningCount])
    ];
    const materialSheetRows = [
      ['期间', '部门', '存货编码', '物料名称', '规格型号', '单位', labels.opening, labels.purchase, labels.receipts, labels.consumption, labels.claim, labels.closing, '消耗异常', '积压预警', '预警原因'],
      ...materialRows.map(row => [sfPeriodText(start, end), row.dept, row.materialCode, row.materialName, row.materialSpec, row.unit, row.opening, row.purchase, row.receipts, row.consumption, row.claim, row.closing, row.consumptionWarning ? '是' : '否', row.backlogWarning ? '是' : '否', row.reasons.map(reason => reason.reason).join('；')])
    ];
    const warningSheetRows = [
      ['预警类型', '月份', '部门', '物品 ID', '物料名称', '库存', '领用', '库存/领用比', '超出比例', '触发规则'],
      ...warningRows.map(row => [
        row.kind === 'consumption' ? '消耗异常' : '库存积压',
        row.month,
        row.dept,
        row.materialId || '',
        row.materialName,
        row.closing,
        row.claim,
        sfWarningRatioValue(row) == null ? (W.num(row.claim) === 0 && W.num(row.closing) > 0 ? '无领用' : '') : Number(sfWarningRatioValue(row).toFixed(2)),
        row.excessPct == null ? (W.num(row.claim) === 0 && W.num(row.closing) > 0 ? '无领用' : '') : Number(row.excessPct.toFixed(1)),
        row.reason
      ])
    ];
    const allSheets = [
      { name: '概览', rows: overviewRows },
      { name: '月度汇总', rows: monthRows },
      { name: '部门汇总', rows: deptSheetRows },
      { name: '物料明细', rows: materialSheetRows },
      { name: '预警明细', rows: warningSheetRows }
    ];
    const scopeNames = { all: '全部', month: '月度', dept: '部门', material: '物料', warnings: '预警' };
    const names = scope === 'all' ? allSheets : scope === 'month' ? [allSheets[0], allSheets[1], allSheets[4]] : scope === 'dept' ? [allSheets[0], allSheets[2], allSheets[4]] : scope === 'material' ? [allSheets[0], allSheets[3], allSheets[4]] : [allSheets[0], allSheets[4]];
    try {
      const bytes = await W.xlsxBuild(names);
      W.downloadBlob(bytes, `总仪表盘_${scopeNames[scope] || '全部'}_${start}_${end}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      W.logOp('导出', 'stockflow', '', `导出行政用品总仪表盘（${scopeNames[scope] || '全部'}，${sfPeriodText(start, end)}，部门：${filters.depts && filters.depts.length ? filters.depts.join('、') : '全部'}）`);
      W.saveState();
      W.toast('总仪表盘明细已导出');
    } catch (error) { W.toast('导出失败：' + error.message); }
  }

  function renderStockFlowDashboard() {
    const pane = $('#pane-stockflow');
    if (!pane) return;
    if (!FILTER.sfStart) FILTER.sfStart = W.thisMonth();
    if (!FILTER.sfEnd) FILTER.sfEnd = FILTER.sfStart;
    if (FILTER.sfEnd < FILTER.sfStart) FILTER.sfEnd = FILTER.sfStart;
    FILTER.sfWarnPct = sfWarnPct();
    const base = sfBuildBase();
    const configuredRegions = Array.isArray(W.REGIONS) ? W.REGIONS.map(id => W.REGION_LABEL[id] || id) : [];
    const allDepts = sfOrderedDepartments([...new Set([...SF_DEPARTMENT_ORDER, ...configuredRegions, ...base.groups.map(group => group.dept)])]);
    const savedDepts = Array.isArray(FILTER.sfDepts) ? FILTER.sfDepts : [];
    const expandedDepts = sfExpandDeptSelection(savedDepts.map(value => String(value || '').trim()).filter(Boolean));
    FILTER.sfDepts = [...new Set(expandedDepts.filter(value => allDepts.includes(value)))];
    if (FILTER.sfDepts.length === allDepts.length) FILTER.sfDepts = [];
    const filters = { start: FILTER.sfStart, end: FILTER.sfEnd, depts: FILTER.sfDepts.slice() };
    const flow = sfComputeFlow(base, filters, FILTER.sfWarnPct);
    if (FILTER.sfDrillMonth && !flow.months.includes(FILTER.sfDrillMonth)) FILTER.sfDrillMonth = '';
    const effectiveStart = FILTER.sfDrillMonth || filters.start;
    const effectiveEnd = FILTER.sfDrillMonth || filters.end;
    const summary = sfPeriodSummary(flow, effectiveStart, effectiveEnd);
    const deptRows = sfDepartmentRows(flow, effectiveStart, effectiveEnd);
    if (FILTER.sfDrillDept && !deptRows.some(row => row.dept === FILTER.sfDrillDept)) FILTER.sfDrillDept = '';
    const materialRows = FILTER.sfDrillDept ? sfRangeMaterialRows(flow, effectiveStart, effectiveEnd, FILTER.sfDrillDept) : [];
    const labels = sfPeriodLabels(effectiveStart, effectiveEnd);
    const currentMonth = W.thisMonth();
    const previousMonth = dashPreviousMonths(effectiveStart, 2)[0];
    const rangeText = sfPeriodText(effectiveStart, effectiveEnd);
    const quickRange = kind => ovQuickRange(kind, currentMonth);
    const activeQuick = kind => { const [start, end] = quickRange(kind); return filters.start === start && filters.end === end; };
    const quickButtons = [['month', '本月'], ['3', '近3个月'], ['6', '近6个月'], ['year', '本年']].map(([kind, label]) => `<button type="button" class="btn sm ov-range-btn ${activeQuick(kind) ? 'active' : ''}" data-sf-range="${kind}">${label}</button>`).join('');
    const selectedDepts = new Set(FILTER.sfDepts);
    const deptOptions = sfDeptTreeOptionsHtml(allDepts, selectedDepts);
    const deptSummary = sfDeptSummaryLabel([...selectedDepts], allDepts);
    const monthChart = sfMonthChart(flow.monthlyRows, FILTER.sfDrillMonth, flow.warnings);
    const deptChart = sfDeptChart(deptRows, FILTER.sfDrillDept);
    const monthLegend = mgmtLegend([{ label: '上月结余', color: SF_COLORS.opening }, { label: '本月请购', color: SF_COLORS.purchase }, { label: '当月消耗', color: SF_COLORS.consumption }], 'dot');
    const deptLegend = mgmtLegend(SF_DEPT_SERIES, 'dot');
    const materialLegend = mgmtLegend(SF_DEPT_SERIES, 'dot');
    const materialChart = FILTER.sfDrillDept ? sfMaterialChart(materialRows, '') : '';
    const materialCard = FILTER.sfDrillDept
      ? materialChart
      : '<div class="mgmt-chart-empty">暂无数据</div>';
    FILTER.sfWarnType = ['', 'consumption', 'backlog'].includes(FILTER.sfWarnType) ? FILTER.sfWarnType : '';
    const warningType = FILTER.sfWarnType;
    const rangeWarnings = sfFilterWarningRows(flow.warnings, { start: filters.start, end: filters.end });
    const warningDepts = sfOrderedDepartments([...new Set(rangeWarnings.map(item => item.dept))]);
    const warnDept = warningDepts.includes(FILTER.sfWarnDept) ? FILTER.sfWarnDept : '';
    FILTER.sfWarnDept = warnDept;
    const warningRows = sfFilterWarningRows(rangeWarnings, { kind: warningType, dept: warnDept });
    const warningThreshold = 1 + sfWarnPct() / 100;
    const warningChart = sfWarningDistributionChart(flow, filters.start, filters.end, warnDept, sfWarnPct());
    const warningTrend = sfWarningTrendChart(flow, filters.start, filters.end, sfWarnPct());
    const warningLegend = mgmtLegend([{ label: '消耗异常', color: SF_COLORS.danger }, { label: '库存积压', color: SF_COLORS.backlog }], 'dot');
    const warningTypeOptions = [['', '全部预警'], ['consumption', '消耗异常'], ['backlog', '库存积压']].map(([value, label]) => `<option value="${value}" ${warningType === value ? 'selected' : ''}>${label}</option>`).join('');
    const warningDeptOptions = `<option value="">全部部门</option>${warningDepts.map(dept => `<option value="${W.esc(dept)}" ${warnDept === dept ? 'selected' : ''}>${W.esc(dept)}</option>`).join('')}`;
    const warningBody = warningRows.map((item, index) => `<tr class="sf-clickable sf-warning-row" data-sf-warning-row="${index}">
      <td>${item.kind === 'consumption' ? '<span class="tag red">消耗异常</span>' : '<span class="tag yellow">库存积压</span>'}</td>
      <td>${W.esc(item.month)}</td>
      <td>${W.esc(item.dept)}</td>
      <td class="sf-warning-id">${W.esc(item.materialId || '—')}</td>
      <td><b>${W.esc(item.materialName)}</b>${item.materialCode ? `<br><span class="muted">${W.esc(item.materialCode)}</span>` : ''}</td>
      <td class="num-cell">${W.fmtQty(item.closing)}</td>
      <td class="num-cell">${W.fmtQty(item.claim)}</td>
      <td class="num-cell">${W.esc(sfWarningRatioText(item))}</td>
      <td class="num-cell">${W.esc(sfWarningExcessText(item))}</td>
      <td class="sf-warning-reason">${W.esc(item.reason)}</td>
    </tr>`).join('');
    pane.innerHTML = `
      <div class="card mgmt-filter-card sf-filter-card">
        <div class="mgmt-filter-head">
          <div><h3>总仪表盘</h3></div>
          <div class="ov-head-actions"><button type="button" class="btn sm" id="sfExportAll">导出全部明细</button></div>
        </div>
        <div class="mgmt-filter-bar">
          <label>开始月份<input type="month" id="sfStart" value="${W.esc(filters.start)}"></label>
          <label>结束月份<input type="month" id="sfEnd" value="${W.esc(filters.end)}"></label>
          <div class="ov-quick-ranges"><span class="mgmt-filter-label">快捷时间</span>${quickButtons}</div>
          <label class="sf-threshold-wrap">积压阈值(%)<input id="sfWarnPct" type="number" min="0" max="100" step="1" value="${sfWarnPct()}"></label>
        </div>
        <div class="mgmt-dept-group ov-dept-filter sf-dept-filter" style="margin-top:10px">
          <span class="mgmt-filter-label">部门（可多选）</span>
          <details class="ov-multi-select sf-dept-picker" id="sfDeptPicker">
            <summary aria-label="选择部门"><span class="ov-multi-value" id="sfDeptSummary">${W.esc(deptSummary)}</span><span class="ov-multi-arrow">▾</span></summary>
            <div class="ov-multi-popover">
              <div class="ov-multi-actions"><button type="button" class="btn sm" id="sfDeptAll">全选</button><button type="button" class="btn sm" id="sfDeptClear">清空</button></div>
              ${deptOptions}
              <div class="ov-multi-footer"><button type="button" class="btn sm" id="sfDeptCancel">取消</button><button type="button" class="btn pri sm" id="sfDeptApply">应用</button></div>
            </div>
          </details>
        </div>
      </div>
      <div class="sf-kpi-grid">
        <button type="button" class="mgmt-kpi green sf-kpi" data-sf-kpi="opening" title="上月结余 ${W.fmtQty(summary.opening)}；截至 ${W.esc(previousMonth)} 月末"><span class="l">上月结余</span><span class="v">${W.esc(mgmtCompact(summary.opening))}</span></button>
        <button type="button" class="mgmt-kpi blue sf-kpi" data-sf-kpi="purchase" title="本月请购 ${W.fmtQty(summary.purchase)}；${summary.purchaseCount} 笔已核准申领"><span class="l">${W.esc(labels.purchase)}</span><span class="v">${W.esc(mgmtCompact(summary.purchase))}</span></button>
        <button type="button" class="mgmt-kpi orange sf-kpi" data-sf-kpi="consumption" title="当月消耗 ${W.fmtQty(summary.consumption)}；${summary.consumptionCount} 笔初始下发"><span class="l">${W.esc(labels.consumption)}</span><span class="v">${W.esc(mgmtCompact(summary.consumption))}</span></button>
        <button type="button" class="mgmt-kpi red sf-kpi" data-sf-kpi="consumptionWarn" title="消耗异常 ${summary.consumptionWarningCount} 条；规则：当月消耗 &gt; 领用"><span class="l">消耗异常</span><span class="v">${summary.consumptionWarningCount}</span></button>
        <button type="button" class="mgmt-kpi yellow sf-kpi" data-sf-kpi="backlogWarn" title="库存积压预警 ${summary.backlogWarningCount} 条；规则：库存结余 &gt; 领用 × ${(1 + sfWarnPct() / 100).toFixed(2)}，无领用且有库存也计入"><span class="l">库存积压预警</span><span class="v">${summary.backlogWarningCount}</span></button>
      </div>
      <div class="sf-stage-bar">
        <div class="sf-stage-crumbs">
          <span class="sf-stage-tag">L1 月度汇总</span>
          ${(FILTER.sfDrillMonth || FILTER.sfDrillDept) ? `<span>→</span><span class="sf-stage-tag l2">L2 ${W.esc(FILTER.sfDrillMonth || rangeText)} 部门汇总</span>` : ''}
          ${FILTER.sfDrillDept ? `<span>→</span><span class="sf-stage-tag l3">L3 ${W.esc(FILTER.sfDrillDept)} 物料明细</span>` : ''}
        </div>
        <div class="sf-stage-actions">
          ${FILTER.sfDrillMonth ? '<button type="button" class="btn sm" data-sf-back="month">返回区间汇总</button>' : ''}
          ${FILTER.sfDrillDept ? '<button type="button" class="btn sm" data-sf-back="dept">返回部门汇总</button>' : ''}
        </div>
      </div>
      <div class="card mgmt-chart-card sf-stage-card" id="sf-stage-month">
        <div class="sf-stage-head">
          <div><h3><span class="sf-stage-tag">L1</span> 月度汇总</h3>${monthLegend}</div>
          <div class="sf-stage-actions"><button type="button" class="btn sm" data-sf-view="month">查看明细</button><button type="button" class="btn sm" data-sf-export="month">导出明细</button></div>
        </div>
        ${monthChart}
      </div>
      <div class="card mgmt-chart-card sf-stage-card" id="sf-stage-dept">
        <div class="sf-stage-head">
          <div><h3><span class="sf-stage-tag l2">L2</span> 部门汇总</h3>${deptLegend}</div>
          <div class="sf-stage-actions"><button type="button" class="btn sm" data-sf-view="dept">查看明细</button><button type="button" class="btn sm" data-sf-export="dept">导出明细</button></div>
        </div>
        ${deptChart}
      </div>
      <div class="card sf-stage-card" id="sf-stage-material">
        <div class="sf-stage-head">
          <div><h3><span class="sf-stage-tag l3">L3</span> 物料明细</h3>${FILTER.sfDrillDept ? materialLegend : ''}</div>
          ${FILTER.sfDrillDept ? '<div class="sf-stage-actions"><button type="button" class="btn sm" data-sf-export="material">导出明细</button></div>' : ''}
        </div>
        ${materialCard}
      </div>
      <section class="card sf-warning-section" id="sf-warning-section" aria-label="独立预警图表区">
        <div class="sf-stage-head sf-warning-head">
          <div><h3><span class="sf-stage-tag warn">预警图表区</span></h3></div>
          <div class="sf-stage-actions"><button type="button" class="btn sm" data-sf-warnings-view>查看预警明细</button><button type="button" class="btn sm" data-sf-warnings-export>导出预警明细</button></div>
        </div>
        <div class="sf-warning-filter-bar">
          <label>预警类型<select id="sfWarnType">${warningTypeOptions}</select></label>
          <label>部门<select id="sfWarnDept">${warningDeptOptions}</select></label>
          <button type="button" class="btn sm" id="sfWarnFilterReset">重置预警筛选</button>
        </div>
        <div class="mgmt-chart-grid sf-warning-chart-grid">
          <div class="sf-warning-chart-card">
            <div class="sf-stage-head">
              <div>
                <h3><span class="sf-stage-tag warn">预警 A</span> 积压预警分布柱状图</h3>
                ${warningLegend}
              </div>
              ${warnDept ? '<div class="sf-stage-actions"><button type="button" class="btn sm" data-sf-warn-back>返回部门分布</button></div>' : ''}
            </div>
            ${warningChart}
          </div>
          <div class="sf-warning-chart-card">
            <div class="sf-stage-head">
              <div>
                <h3><span class="sf-stage-tag warn">预警 B</span> 库存积压趋势图</h3>
                <div class="mgmt-chart-legend"><span><i class="mgmt-legend-line" style="background:#2563eb"></i>库存/领用比</span><span><i class="mgmt-legend-line" style="background:#f59e0b"></i>阈值参考线 ${warningThreshold.toFixed(2)}（${W.fmtQty(sfWarnPct())}%）</span></div>
              </div>
            </div>
            ${warningTrend}
          </div>
        </div>
        <div class="sf-warning-table-card" id="sf-warning-detail">
          <div class="sf-stage-head">
            <div><h3>预警明细</h3></div>
            <div class="sf-warning-count">共 ${warningRows.length} 条</div>
          </div>
          <div class="twrap sf-warning-table-wrap">
            <table class="sf-warning-table">
              <thead><tr><th>预警类型</th><th>月份</th><th>部门</th><th>物品 ID</th><th>物料名称</th><th class="num-cell">库存</th><th class="num-cell">领用</th><th class="num-cell">库存/领用比</th><th class="num-cell">超出比例</th><th>触发规则</th></tr></thead>
              <tbody>${warningBody || '<tr><td colspan="10" class="empty">暂无数据</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      </section>`;
    const scrollToWarningSection = () => requestAnimationFrame(() => { const el = $('#sf-warning-section'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    const applyFilters = () => {
      let start = $('#sfStart').value || W.thisMonth();
      let end = $('#sfEnd').value || start;
      if (end < start) [start, end] = [end, start];
      FILTER.sfStart = start;
      FILTER.sfEnd = end;
      FILTER.sfDrillMonth = '';
      FILTER.sfDrillDept = '';
      FILTER.sfWarnDept = '';
      W.renderAll();
    };
    $('#sfStart').onchange = applyFilters;
    $('#sfEnd').onchange = applyFilters;
    $('#sfWarnPct').onchange = () => {
      const raw = Number($('#sfWarnPct').value);
      FILTER.sfWarnPct = Number.isFinite(raw) ? Math.max(0, Math.min(100, raw)) : 15;
      try { localStorage.setItem(SF_WARN_KEY, JSON.stringify({ version: SF_WARN_CFG_VERSION, warnPct: FILTER.sfWarnPct })); } catch (e) { }
      W.renderAll();
    };
    pane.querySelectorAll('[data-sf-range]').forEach(button => button.onclick = () => {
      const [start, end] = quickRange(button.dataset.sfRange);
      FILTER.sfStart = start;
      FILTER.sfEnd = end;
      FILTER.sfDrillMonth = '';
      FILTER.sfDrillDept = '';
      FILTER.sfWarnDept = '';
      W.renderAll();
    });
    const deptChecks = [...pane.querySelectorAll('[data-sf-dept-option]')];
    const deptTreeGroups = [...pane.querySelectorAll('.sf-dept-tree-group')];
    const checkedDeptNames = () => deptChecks.filter(input => input.checked).map(input => input.value);
    const refreshDeptSummary = () => {
      const names = checkedDeptNames();
      $('#sfDeptSummary').textContent = sfDeptSummaryLabel(names, allDepts);
    };
    const syncDeptTreeGroup = group => {
      const parent = group.querySelector('[data-sf-dept-parent]');
      const children = [...group.querySelectorAll('[data-sf-dept-child]')];
      const checked = children.filter(child => child.checked).length;
      parent.checked = checked === children.length;
      parent.indeterminate = checked > 0 && checked < children.length;
    };
    deptTreeGroups.forEach(group => {
      const parent = group.querySelector('[data-sf-dept-parent]');
      const children = [...group.querySelectorAll('[data-sf-dept-child]')];
      parent.onchange = () => {
        children.forEach(child => { child.checked = parent.checked; });
        parent.indeterminate = false;
        refreshDeptSummary();
      };
      children.forEach(child => child.onchange = () => {
        syncDeptTreeGroup(group);
        refreshDeptSummary();
      });
      syncDeptTreeGroup(group);
    });
    deptChecks.filter(input => !input.dataset.sfDeptParent && !input.dataset.sfDeptChild).forEach(input => input.onchange = refreshDeptSummary);
    $('#sfDeptAll').onclick = () => {
      deptChecks.forEach(input => { input.checked = true; });
      deptTreeGroups.forEach(group => { const parent = group.querySelector('[data-sf-dept-parent]'); if (parent) parent.indeterminate = false; });
      refreshDeptSummary();
    };
    $('#sfDeptClear').onclick = () => {
      deptChecks.forEach(input => { input.checked = false; });
      deptTreeGroups.forEach(group => { const parent = group.querySelector('[data-sf-dept-parent]'); if (parent) parent.indeterminate = false; });
      refreshDeptSummary();
    };
    $('#sfDeptCancel').onclick = () => { $('#sfDeptPicker').open = false; };
    $('#sfDeptApply').onclick = () => {
      const names = checkedDeptNames();
      FILTER.sfDepts = names.length === allDepts.length ? [] : names;
      if (FILTER.sfDrillDept && !FILTER.sfDepts.includes(FILTER.sfDrillDept)) FILTER.sfDrillDept = '';
      FILTER.sfWarnDept = '';
      W.renderAll();
    };
    pane.querySelectorAll('[data-sf-back]').forEach(button => button.onclick = () => {
      if (button.dataset.sfBack === 'dept') {
        FILTER.sfDrillDept = '';
        W.renderAll();
        requestAnimationFrame(() => { const el = $('#sf-stage-dept'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
      } else {
        FILTER.sfDrillMonth = '';
        FILTER.sfDrillDept = '';
        W.renderAll();
        requestAnimationFrame(() => { const el = $('#sf-stage-month'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
      }
    });
    pane.querySelectorAll('[data-sf-month-click]').forEach(node => node.onclick = event => {
      if (event.target.closest('[data-sf-warning-jump]')) return;
      FILTER.sfDrillMonth = node.dataset.sfMonthClick;
      FILTER.sfDrillDept = '';
      W.renderAll();
      requestAnimationFrame(() => { const el = $('#sf-stage-dept'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    });
    pane.querySelectorAll('[data-sf-dept-click]').forEach(node => node.onclick = event => {
      if (event.target.closest('[data-sf-warning-jump]')) return;
      FILTER.sfDrillDept = node.dataset.sfDeptClick;
      W.renderAll();
      requestAnimationFrame(() => { const el = $('#sf-stage-material'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    });
    pane.querySelectorAll('[data-sf-warning-jump]').forEach(node => node.onclick = event => {
      event.stopPropagation();
      const dot = event.target.closest('[data-sf-warn-kind]');
      let dept = '';
      const deptNode = event.target.closest('[data-sf-dept-click]');
      if (deptNode) dept = deptNode.dataset.sfDeptClick || '';
      const materialNode = event.target.closest('[data-sf-material-click]');
      if (materialNode) {
        const material = materialRows.find(item => item.key === materialNode.dataset.sfMaterialClick);
        dept = material ? material.dept : '';
      }
      FILTER.sfWarnType = dot ? dot.dataset.sfWarnKind || '' : '';
      FILTER.sfWarnDept = dept;
      W.renderAll();
      scrollToWarningSection();
    });
    $('#sfWarnType').onchange = () => {
      FILTER.sfWarnType = $('#sfWarnType').value || '';
      W.renderAll();
      scrollToWarningSection();
    };
    $('#sfWarnDept').onchange = () => {
      FILTER.sfWarnDept = $('#sfWarnDept').value || '';
      W.renderAll();
      scrollToWarningSection();
    };
    $('#sfWarnFilterReset').onclick = () => {
      FILTER.sfWarnType = '';
      FILTER.sfWarnDept = '';
      W.renderAll();
      scrollToWarningSection();
    };
    pane.querySelectorAll('[data-sf-warn-back]').forEach(button => button.onclick = () => {
      FILTER.sfWarnDept = '';
      W.renderAll();
      scrollToWarningSection();
    });
    pane.querySelectorAll('[data-sf-warn-drill]').forEach(node => node.onclick = event => {
      event.stopPropagation();
      if (node.dataset.sfWarnDrill === 'dept') {
        FILTER.sfWarnDept = node.dataset.sfWarnDept || '';
        FILTER.sfWarnType = '';
        W.renderAll();
        scrollToWarningSection();
        return;
      }
      const seriesNode = event.target.closest('[data-sf-warn-series]');
      const kind = seriesNode ? seriesNode.dataset.sfWarnSeries || '' : (FILTER.sfWarnType || '');
      openStockFlowWarnings(flow, filters, {
        start: filters.start,
        end: filters.end,
        dept: node.dataset.sfWarnDept || '',
        materialId: node.dataset.sfWarnMaterial || '',
        kind
      });
    });
    pane.querySelectorAll('[data-sf-warning-row]').forEach(node => node.onclick = () => {
      const item = warningRows[Number(node.dataset.sfWarningRow)];
      if (item) openStockFlowWarningDetail(item, flow, filters);
    });
    pane.querySelectorAll('[data-sf-warnings-view]').forEach(button => button.onclick = () => {
      openStockFlowWarnings(flow, filters, {
        start: filters.start,
        end: filters.end,
        kind: warningType,
        dept: warnDept
      });
    });
    pane.querySelectorAll('[data-sf-warnings-export]').forEach(button => button.onclick = () => {
      exportStockFlow('warnings', flow, { ...filters, warnType: warningType, warnDept: warnDept }, filters.start, filters.end);
    });
    pane.querySelectorAll('[data-sf-view]').forEach(button => button.onclick = () => {
      if (button.dataset.sfView === 'month') openStockFlowMonthModal(flow, filters, effectiveStart, effectiveEnd);
      else openStockFlowDeptModal(deptRows, effectiveStart, effectiveEnd);
    });
    pane.querySelectorAll('[data-sf-export]').forEach(button => button.onclick = () => exportStockFlow(button.dataset.sfExport, flow, filters, effectiveStart, effectiveEnd));
    $('#sfExportAll').onclick = () => exportStockFlow('all', flow, filters, filters.start, filters.end);
    pane.querySelectorAll('[data-sf-kpi]').forEach(button => button.onclick = () => {
      const key = button.dataset.sfKpi;
      if (key === 'consumptionWarn' || key === 'backlogWarn') {
        openStockFlowWarnings(flow, filters, { start: effectiveStart, end: effectiveEnd, kind: key === 'consumptionWarn' ? 'consumption' : 'backlog' });
      } else {
        openStockFlowMonthModal(flow, filters, effectiveStart, effectiveEnd);
      }
    });
    pane.querySelectorAll('[data-sf-material-click]').forEach(node => node.onclick = event => {
      if (event.target.closest('[data-sf-warning-jump]')) return;
      const item = materialRows.find(material => material.key === node.dataset.sfMaterialClick);
      if (item) openStockFlowMaterialDetail(item, effectiveStart, effectiveEnd);
    });
    bindManagementChartTips(pane);
  }

  /* ================= 月度库存结转看板（原仪表盘保持不动） ================= */
  const ML_COLORS = {
    opening: '#16a34a',
    inbound: '#2563eb',
    consumption: '#f59e0b',
    closing: '#0ea5e9',
    claim: '#0891b2',
    danger: '#dc2626',
    backlog: '#f59e0b',
    line: '#64748b'
  };
  const ML_DEPT_ORDER = SF_DEPARTMENT_ORDER.concat(['品质部', '品质管理部']);

  function mlThresholdPct(value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0, Math.min(500, number)) : 15;
  }

  function mlSaveThreshold(value) {
    const threshold = mlThresholdPct(value);
    try {
      localStorage.setItem('WZ_MONTH_LEDGER_CFG', JSON.stringify({ version: 1, backlogPct: threshold }));
    } catch (e) { }
    return threshold;
  }

  function mlParsedNumber(value) {
    const raw = String(value == null ? '' : value).replace(/,/g, '').trim();
    if (!raw || ['/', '—', '-', 'N/A', 'NA', '无'].includes(raw.toUpperCase())) return null;
    const number = Number(raw);
    return Number.isFinite(number) ? number : null;
  }

  function mlPurchaseDept(purchase) {
    const dept = sfPurchaseDept(purchase);
    return dept && dept !== '未分配部门' ? dept : '品质办公室';
  }

  function mlDispatchDept(dispatch, purchase) {
    if (purchase) return mlPurchaseDept(purchase);
    const region = String(dispatch && dispatch.region || '').trim();
    if (region) return W.REGION_LABEL[region] || region;
    const parent = String(dispatch && dispatch.parentDept || '').trim();
    return parent || '品质办公室';
  }

  function mlMaterialKey(materialId, dept) {
    return `${String(materialId || '__missing__')}::${String(dept || '品质办公室')}`;
  }

  function mlOrderedDepartments(names) {
    const present = new Set(names);
    const ordered = ML_DEPT_ORDER.filter(name => present.has(name));
    const extras = [...present]
      .filter(name => !ML_DEPT_ORDER.includes(name))
      .sort((a, b) => a.localeCompare(b, 'zh-CN'));
    return ordered.concat(extras);
  }

  function mlMonthLabel(month, withYear) {
    const text = String(month || '');
    if (!text) return '—';
    return withYear ? text : `${Number(text.slice(5, 7))}月`;
  }

  function mlFormatTimestamp(timestamp) {
    const value = Number(timestamp) > 0 ? Number(timestamp) : Date.now();
    const date = new Date(value);
    const pad = number => String(number).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function mlNewBucket(month) {
    return {
      month,
      active: false,
      opening: 0,
      inbound: 0,
      purchase: 0,
      consumption: 0,
      claim: 0,
      closing: 0,
      receiptCount: 0,
      dispatchCount: 0,
      purchaseCount: 0,
      consumptionEntryCount: 0,
      consumptionCandidateCount: 0,
      consumptionMissingCandidateCount: 0,
      consumptionPending: false,
      consumptionPartial: false,
      consumptionStatus: 'none',
      consumptionWarning: false,
      backlogWarning: false,
      consumptionWarningCount: 0,
      backlogWarningCount: 0,
      departments: [],
      materials: [],
      warningRows: []
    };
  }

  function mlEmptyMonth(month, opening) {
    const row = mlNewBucket(month);
    row.opening = W.num(opening);
    row.closing = row.opening;
    return row;
  }

  function mlBuildLedger(options) {
    const opts = options || {};
    const thresholdPct = mlThresholdPct(opts.thresholdPct != null ? opts.thresholdPct : FILTER.mlThreshold);
    const thresholdRatio = 1 + thresholdPct / 100;
    const materials = new Map(W.list('materials').map(material => [material.id, material]));
    const purchases = W.list('purchases');
    const purchasesById = new Map(purchases.map(purchase => [purchase.id, purchase]));
    const arrivals = new Map(W.list('arrivals').map(arrival => [arrival.id, arrival]));
    const allReceipts = W.list('receipts').map(receipt => {
      const arrival = arrivals.get(receipt.aid) || null;
      const purchase = arrival && arrival.pid ? purchasesById.get(arrival.pid) || null : null;
      const materialId = receipt.mid || (arrival && arrival.mid) || (purchase && purchase.mid) || '';
      const date = receipt.recvAt || (arrival && arrival.arrDate) || '';
      const month = W.monthOf(date);
      return {
        id: receipt.id,
        date,
        month,
        qty: W.num(receipt.recvQty),
        materialId,
        dept: purchase ? mlPurchaseDept(purchase) : '品质办公室',
        recvBy: receipt.recvBy || '',
        purchaseId: purchase ? purchase.id : '',
        ref: purchase ? purchase.id : (arrival ? arrival.id : receipt.id)
      };
    }).filter(row => row.month);
    const allDispatches = W.list('dispatches')
      .filter(dispatch => !dispatch.parentDispatchId)
      .map(dispatch => {
        const arrival = arrivals.get(dispatch.aid) || null;
        const purchase = arrival && arrival.pid ? purchasesById.get(arrival.pid) || null : null;
        const materialId = dispatch.mid || (arrival && arrival.mid) || (purchase && purchase.mid) || '';
        const date = dispatch.at || '';
        return {
          id: dispatch.id,
          date,
          month: W.monthOf(date),
          qty: W.num(dispatch.qty),
          materialId,
          dept: mlDispatchDept(dispatch, purchase),
          region: W.REGION_LABEL[dispatch.region] || dispatch.region || '',
          parentDept: dispatch.parentDept || '',
          claimant: dispatch.claimantName || '',
          byWho: dispatch.byWho || '',
          purchaseId: purchase ? purchase.id : '',
          ref: dispatch.id
        };
      })
      .filter(row => row.month);
    const adminPurchases = purchases.filter(purchase =>
      purchase.importTemplateType === 'admin' || W.purchaseRequestSource(purchase) === '行政请购'
    );
    const receiptMonths = [...new Set(allReceipts.map(row => row.month))].sort();
    const dispatchMonths = [...new Set(allDispatches.map(row => row.month))].sort();
    const consumptionMonths = [...new Set(adminPurchases
      .filter(purchase => mlParsedNumber(purchase.monthlyConsumption) !== null)
      .map(purchase => W.monthOf(purchase.date))
      .filter(Boolean))]
      .sort();
    const movementMonths = [...new Set([...receiptMonths, ...dispatchMonths, ...consumptionMonths])].sort();
    const startMonth = receiptMonths[0] || movementMonths[0] || W.thisMonth();
    const receiptRows = allReceipts.filter(row => row.month >= startMonth);
    const dispatchRows = allDispatches.filter(row => row.month >= startMonth);
    const adminRowsByMonth = new Map();
    const consumptionByMonthKey = new Map();
    for (const purchase of adminPurchases) {
      const month = W.monthOf(purchase.date);
      if (!month || month < startMonth) continue;
      const dept = mlPurchaseDept(purchase);
      const key = mlMaterialKey(purchase.mid, dept);
      const numeric = mlParsedNumber(purchase.monthlyConsumption);
      const candidate = {
        id: purchase.id,
        purchaseId: purchase.id,
        date: purchase.date || '',
        month,
        qty: numeric,
        raw: String(purchase.monthlyConsumption == null ? '' : purchase.monthlyConsumption).trim(),
        materialId: purchase.mid || '',
        dept,
        key,
        ts: Number(purchase.ts) || 0
      };
      if (!adminRowsByMonth.has(month)) adminRowsByMonth.set(month, []);
      adminRowsByMonth.get(month).push(candidate);
      if (numeric === null) continue;
      if (!consumptionByMonthKey.has(month)) consumptionByMonthKey.set(month, new Map());
      const bucket = consumptionByMonthKey.get(month);
      const previous = bucket.get(key);
      if (!previous || candidate.ts >= previous.ts) bucket.set(key, candidate);
    }
    const flowMonths = new Set([
      ...receiptRows.map(row => row.month),
      ...dispatchRows.map(row => row.month),
      ...consumptionByMonthKey.keys()
    ]);
    const maxMonth = [...flowMonths].filter(Boolean).sort().pop() || '';
    const allMonths = maxMonth ? dashMonths(startMonth, maxMonth) : [];
    const metaByKey = new Map();
    const registerKey = (materialId, dept) => {
      const normalizedDept = String(dept || '品质办公室').trim() || '品质办公室';
      const key = mlMaterialKey(materialId, normalizedDept);
      if (!metaByKey.has(key)) {
        const material = materialId ? materials.get(materialId) : null;
        metaByKey.set(key, {
          key,
          materialId: materialId || '',
          materialCode: material ? material.code || '' : '',
          materialName: material ? material.name || '（已删物料）' : '（已删物料）',
          materialSpec: material ? material.spec || '' : '',
          unit: material ? material.unit || '' : '',
          dept: normalizedDept
        });
      }
      return key;
    };
    for (const row of receiptRows) registerKey(row.materialId, row.dept);
    for (const row of dispatchRows) registerKey(row.materialId, row.dept);
    for (const bucket of consumptionByMonthKey.values()) {
      for (const entry of bucket.values()) registerKey(entry.materialId, entry.dept);
    }
    const addNested = (map, month, key, value) => {
      if (!map.has(month)) map.set(month, new Map());
      const monthMap = map.get(month);
      if (!monthMap.has(key)) monthMap.set(key, []);
      monthMap.get(key).push(value);
    };
    const receiptByMonthKey = new Map();
    for (const row of receiptRows) addNested(receiptByMonthKey, row.month, mlMaterialKey(row.materialId, row.dept), row);
    const dispatchByMonthKey = new Map();
    for (const row of dispatchRows) addNested(dispatchByMonthKey, row.month, mlMaterialKey(row.materialId, row.dept), row);
    const purchaseByMonth = new Map();
    for (const purchase of purchases) {
      const month = W.monthOf(purchase.date);
      if (!month || month < startMonth || !allMonths.includes(month)) continue;
      if (!purchaseByMonth.has(month)) purchaseByMonth.set(month, []);
      purchaseByMonth.get(month).push(purchase);
    }
    const runningByKey = new Map();
    const runningKnownByKey = new Map();
    const monthMap = new Map();
    for (const month of allMonths) {
      const rows = [];
      const monthReceipts = receiptByMonthKey.get(month) || new Map();
      const monthDispatches = dispatchByMonthKey.get(month) || new Map();
      const monthConsumptions = consumptionByMonthKey.get(month) || new Map();
      const monthCandidates = adminRowsByMonth.get(month) || [];
      const candidateByKey = new Map();
      for (const candidate of monthCandidates) {
        if (!candidateByKey.has(candidate.key)) candidateByKey.set(candidate.key, []);
        candidateByKey.get(candidate.key).push(candidate);
      }
      for (const [key, meta] of metaByKey) {
        const receiptRecords = monthReceipts.get(key) || [];
        const dispatchRecords = monthDispatches.get(key) || [];
        const consumptionEntry = monthConsumptions.get(key) || null;
        const inbound = receiptRecords.reduce((sum, item) => sum + W.num(item.qty), 0);
        const claim = dispatchRecords.reduce((sum, item) => sum + W.num(item.qty), 0);
        const consumption = consumptionEntry ? W.num(consumptionEntry.qty) : 0;
        const opening = W.num(runningByKey.get(key));
        const closing = opening + inbound - consumption;
        const hasFlow = inbound !== 0 || claim !== 0 || consumption !== 0 || opening !== 0 || closing !== 0;
        if (!hasFlow) continue;
        const consumptionRecorded = Boolean(consumptionEntry);
        const consumptionKnown = consumptionRecorded || Boolean(runningKnownByKey.get(key));
        const rowHasMovement = inbound !== 0 || claim !== 0 || receiptRecords.length > 0 || dispatchRecords.length > 0 || consumptionRecorded;
        const consumptionPending = !consumptionRecorded && rowHasMovement;
        const consumptionWarning = !consumptionPending && consumption > claim && consumption > 0;
        const backlogWarning = consumptionKnown && !consumptionPending && closing > 0 && (claim === 0 || closing > claim * thresholdRatio);
        const ratio = claim > 0 ? closing / claim : null;
        const excessPct = claim > 0 ? (ratio - 1) * 100 : null;
        const row = {
          ...meta,
          month,
          opening,
          inbound,
          consumption,
          claim,
          closing,
          consumptionRecorded,
          consumptionKnown,
          consumptionPending,
          ratio,
          excessPct,
          consumptionWarning,
          backlogWarning,
          receipts: receiptRecords,
          dispatches: dispatchRecords,
          consumptionEntries: consumptionEntry ? [consumptionEntry] : [],
          consumptionCandidates: candidateByKey.get(key) || [],
          refs: [...new Set(dispatchRecords.map(item => item.id).filter(Boolean))],
          purchaseRefs: [...new Set(receiptRecords.map(item => item.purchaseId || item.ref).filter(Boolean))],
          reasons: []
        };
        if (consumptionWarning) {
          row.reasons.push({
            kind: 'consumption',
            text: `本月消耗 ${W.fmtQty(consumption)} > 本月领用 ${W.fmtQty(claim)}，超出 ${W.fmtQty(consumption - claim)}`
          });
        }
        if (backlogWarning) {
          row.reasons.push({
            kind: 'backlog',
            text: claim === 0
              ? `本月无领用，库存结余 ${W.fmtQty(closing)}`
              : `库存结余 ${W.fmtQty(closing)} / 领用 ${W.fmtQty(claim)} = ${ratio.toFixed(2)} > ${thresholdRatio.toFixed(2)}`
          });
        }
        rows.push(row);
        runningByKey.set(key, closing);
        runningKnownByKey.set(key, consumptionKnown);
      }
      rows.sort((a, b) => {
        const score = row => Number(row.consumptionWarning) * 2 + Number(row.backlogWarning);
        return score(b) - score(a) || b.closing - a.closing || a.materialName.localeCompare(b.materialName, 'zh-CN');
      });
      const bucket = mlNewBucket(month);
      const point = bucket;
      point.active = flowMonths.has(month);
      point.opening = rows.reduce((sum, row) => sum + W.num(row.opening), 0);
      point.inbound = rows.reduce((sum, row) => sum + W.num(row.inbound), 0);
      point.consumption = rows.reduce((sum, row) => sum + W.num(row.consumption), 0);
      point.claim = rows.reduce((sum, row) => sum + W.num(row.claim), 0);
      point.closing = rows.reduce((sum, row) => sum + W.num(row.closing), 0);
      point.materials = rows;
      point.receiptCount = receiptRows.filter(row => row.month === point.month).length;
      point.dispatchCount = dispatchRows.filter(row => row.month === point.month).length;
      point.purchaseCount = (purchaseByMonth.get(point.month) || []).length;
      point.purchase = (purchaseByMonth.get(point.month) || []).reduce((sum, item) => sum + W.num(item.qty), 0);
      point.consumptionEntryCount = monthConsumptions.size;
      point.consumptionCandidateCount = monthCandidates.length;
      point.consumptionMissingCandidateCount = monthCandidates.filter(item => item.qty === null).length;
      point.consumptionPending = point.active && point.consumptionEntryCount === 0;
      point.consumptionPartial = !point.consumptionPending && point.consumptionMissingCandidateCount > 0;
      point.consumptionStatus = point.consumptionPending ? 'pending' : point.consumptionPartial ? 'partial' : point.consumptionEntryCount > 0 ? 'recorded' : 'none';
      const monthConsumptionKnown = rows.some(row => row.consumptionKnown);
      point.consumptionWarning = !point.consumptionPending && point.consumption > point.claim && point.consumption > 0;
      point.backlogWarning = !point.consumptionPending && monthConsumptionKnown && point.closing > 0 && (point.claim === 0 || point.closing > point.claim * thresholdRatio);
      point.consumptionWarningCount = rows.filter(row => row.consumptionWarning).length;
      point.backlogWarningCount = rows.filter(row => row.backlogWarning).length;
      point.warningRows = rows.filter(row => row.consumptionWarning || row.backlogWarning);
      const deptMap = new Map();
      for (const row of rows) {
        if (!deptMap.has(row.dept)) {
          deptMap.set(row.dept, {
            dept: row.dept,
            opening: 0,
            inbound: 0,
            consumption: 0,
            claim: 0,
            closing: 0,
            consumptionEntryCount: 0,
            pendingMaterialCount: 0,
            consumptionConfirmCount: 0,
            consumptionPending: false,
            consumptionPartial: false,
            consumptionWarning: false,
            backlogWarning: false,
            consumptionWarningCount: 0,
            backlogWarningCount: 0,
            ratio: null,
            excessPct: null,
            materialCount: 0
          });
        }
        const dept = deptMap.get(row.dept);
        dept.opening += W.num(row.opening);
        dept.inbound += W.num(row.inbound);
        dept.consumption += W.num(row.consumption);
        dept.claim += W.num(row.claim);
        dept.closing += W.num(row.closing);
        dept.materialCount += 1;
        if (row.consumptionRecorded) dept.consumptionConfirmCount += 1;
        if (row.consumptionPending) dept.pendingMaterialCount += 1;
        if (row.consumptionWarning) dept.consumptionWarningCount += 1;
        if (row.backlogWarning) dept.backlogWarningCount += 1;
      }
      for (const dept of deptMap.values()) {
        dept.consumptionPending = dept.consumptionConfirmCount === 0 && dept.pendingMaterialCount > 0;
        dept.consumptionPartial = dept.pendingMaterialCount > 0 && dept.consumptionConfirmCount > 0;
        dept.consumptionWarning = !dept.consumptionPending && dept.consumption > dept.claim && dept.consumption > 0;
        dept.backlogWarning = !dept.consumptionPending && dept.closing > 0 && (dept.claim === 0 || dept.closing > dept.claim * thresholdRatio);
        dept.ratio = dept.claim > 0 ? dept.closing / dept.claim : null;
        dept.excessPct = dept.claim > 0 ? (dept.ratio - 1) * 100 : null;
      }
      point.departments = [...deptMap.values()].sort((a, b) => {
        const ai = ML_DEPT_ORDER.indexOf(a.dept);
        const bi = ML_DEPT_ORDER.indexOf(b.dept);
        return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi) || b.closing - a.closing || a.dept.localeCompare(b.dept, 'zh-CN');
      });
      monthMap.set(month, point);
    }
    const activeMonths = [...flowMonths].filter(month => allMonths.includes(month)).sort();
    const state = W.state$ || W.state || {};
    const updatedAt = Number(state.updatedAt) || Number(W.SYNC && W.SYNC.lastSyncAt) || Date.now();
    return {
      startMonth,
      endMonth: maxMonth,
      allMonths,
      activeMonths,
      byMonth: monthMap,
      thresholdPct,
      thresholdRatio,
      dataVersion: Number(state.ver) || 0,
      updatedAt,
      updatedText: mlFormatTimestamp(updatedAt)
    };
  }

  function calcMonth(month, ledgerOrOptions) {
    const target = String(month || '').slice(0, 7);
    const source = ledgerOrOptions && ledgerOrOptions.byMonth
      ? ledgerOrOptions
      : mlBuildLedger(ledgerOrOptions && typeof ledgerOrOptions === 'object' ? ledgerOrOptions : {});
    if (source.byMonth.has(target)) return source.byMonth.get(target);
    const priorMonths = [...source.byMonth.keys()].filter(month => month < target).sort();
    const prior = priorMonths.length ? source.byMonth.get(priorMonths[priorMonths.length - 1]) : null;
    return mlEmptyMonth(target, prior ? prior.closing : 0);
  }

  function mlRangeSummary(months, ledger) {
    const points = (months || []).map(month => calcMonth(month, ledger));
    if (!points.length) {
      return {
        opening: 0, inbound: 0, consumption: 0, claim: 0, closing: 0, purchase: 0,
        consumptionPending: false, consumptionPartial: false,
        consumptionPendingMonths: [], consumptionPartialMonths: [], consumptionPendingDataMonths: [],
        consumptionWarningCount: 0, backlogWarningCount: 0, warningCount: 0
      };
    }
    const sum = key => points.reduce((total, point) => total + W.num(point[key]), 0);
    const pendingMonths = points.filter(point => point.consumptionPending).map(point => point.month);
    const partialMonths = points.filter(point => point.consumptionPartial).map(point => point.month);
    const pendingDataMonths = [...new Set([...pendingMonths, ...partialMonths])];
    const consumptionWarningCount = points.reduce((total, point) => total + W.num(point.consumptionWarningCount), 0);
    const backlogWarningCount = points.reduce((total, point) => total + W.num(point.backlogWarningCount), 0);
    return {
      opening: points[0].opening,
      inbound: sum('inbound'),
      consumption: sum('consumption'),
      claim: sum('claim'),
      closing: points[points.length - 1].closing,
      purchase: sum('purchase'),
      consumptionPending: pendingMonths.length === points.length,
      consumptionPartial: !(pendingMonths.length > 0 && pendingMonths.length === points.length) && (pendingMonths.length > 0 || partialMonths.length > 0),
      consumptionPendingMonths: pendingMonths,
      consumptionPartialMonths: partialMonths,
      consumptionPendingDataMonths: pendingDataMonths,
      consumptionWarningCount,
      backlogWarningCount,
      warningCount: consumptionWarningCount + backlogWarningCount
    };
  }

  function mlConsumptionSummaryText(summary) {
    if (summary.consumptionPending) return '待补录';
    return `已补录 ${summary.consumptionPendingMonths.length ? `（${summary.consumptionPendingMonths.length} 个月待补录）` : ''}`;
  }

  function mlWarningRowsForMonths(points) {
    const rows = [];
    for (const point of points || []) {
      for (const row of point.warningRows || []) {
        if (row.consumptionWarning) {
          rows.push({
            kind: 'consumption',
            month: point.month,
            dept: row.dept,
            materialId: row.materialId,
            materialCode: row.materialCode,
            materialName: row.materialName,
            materialSpec: row.materialSpec,
            closing: row.closing,
            claim: row.claim,
            consumption: row.consumption,
            ratio: row.ratio,
            excessPct: row.excessPct,
            rule: `本月消耗 ${W.fmtQty(row.consumption)} > 本月领用 ${W.fmtQty(row.claim)}`,
            row
          });
        }
        if (row.backlogWarning) {
          rows.push({
            kind: 'backlog',
            month: point.month,
            dept: row.dept,
            materialId: row.materialId,
            materialCode: row.materialCode,
            materialName: row.materialName,
            materialSpec: row.materialSpec,
            closing: row.closing,
            claim: row.claim,
            consumption: row.consumption,
            ratio: row.ratio,
            excessPct: row.excessPct,
            rule: row.claim === 0
              ? `本月无领用，库存结余 ${W.fmtQty(row.closing)}`
              : `库存/领用比 ${row.ratio.toFixed(2)} > ${(1 + mlThresholdPct(FILTER.mlThreshold) / 100).toFixed(2)}`,
            row
          });
        }
      }
    }
    return rows;
  }

  function mlWaterfallChart(points, selectedMonth, ledger) {
    if (!points.length) return mgmtChartEmpty('暂无数据');
    const width = Math.max(1120, points.length * 270 + 140);
    const height = 430;
    const left = 78;
    const right = 30;
    const top = 76;
    const bottom = 62;
    const plotW = width - left - right;
    const plotH = height - top - bottom;
    const values = points.flatMap(point => [0, point.opening, point.opening + point.inbound, point.closing]);
    const rawMin = Math.min(0, ...values);
    const rawMax = Math.max(1, ...values);
    const spanScale = mgmtAxisScale(rawMax - rawMin);
    const minValue = rawMin;
    const maxValue = rawMin + spanScale.max;
    const yAt = value => top + plotH - ((W.num(value) - minValue) / (maxValue - minValue)) * plotH;
    const zeroY = yAt(0);
    const ticks = spanScale.ticks.map(value => minValue + value);
    const grid = ticks.map(value => `<line x1="${left}" y1="${yAt(value)}" x2="${width - right}" y2="${yAt(value)}" stroke="${value === 0 ? '#cbd5e1' : '#e5e7eb'}"/><text x="${left - 10}" y="${yAt(value) + 4}" text-anchor="end" class="mgmt-axis-label">${W.esc(mgmtCompact(value))}</text>`).join('');
    const groupW = plotW / points.length;
    const barW = Math.min(42, Math.max(18, groupW * 0.10));
    const gap = 10;
    const totalW = barW * 4 + gap * 3;
    const sameYear = new Set(points.map(point => point.month.slice(0, 4))).size === 1;
    const defs = `<defs><marker id="ml-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b"/></marker></defs>`;
    const groups = points.map((point, index) => {
      const centerX = left + groupW * (index + 0.5);
      const x0 = centerX - totalW / 2;
      const xOpening = x0;
      const xInbound = x0 + barW + gap;
      const xConsumption = xInbound + barW + gap;
      const xClosing = xConsumption + barW + gap;
      const opening = W.num(point.opening);
      const inbound = W.num(point.inbound);
      const consumption = W.num(point.consumption);
      const closing = W.num(point.closing);
      const afterInbound = opening + inbound;
      const pending = point.consumptionPending;
      const yOpening = yAt(opening);
      const yAfterInbound = yAt(afterInbound);
      const yClosing = yAt(closing);
      const rectBetween = (x, start, end) => {
        const yStart = yAt(start);
        const yEnd = yAt(end);
        return { x, y: Math.min(yStart, yEnd), h: Math.abs(yEnd - yStart) };
      };
      const openRect = rectBetween(xOpening, 0, opening);
      const inboundRect = rectBetween(xInbound, opening, afterInbound);
      const consumptionRect = rectBetween(xConsumption, afterInbound, closing);
      const closeRect = rectBetween(xClosing, 0, closing);
      const tip = `${point.month} · 期初结余 ${W.fmtQty(opening)} · 本月入库 ${W.fmtQty(inbound)} · 本月消耗 ${pending ? '待补录' : W.fmtQty(consumption)} · 本月领用 ${W.fmtQty(point.claim)} · 期末结余 ${W.fmtQty(closing)} · 结余校验 ${W.fmtQty(opening)} + ${W.fmtQty(inbound)} − ${pending ? '待补录' : W.fmtQty(consumption)} = ${W.fmtQty(closing)}`;
      const openingLabel = `<text class="mgmt-bar-label ml-bar-value" x="${xOpening + barW / 2}" y="${Math.max(18, openRect.y - 6)}" text-anchor="middle">${W.esc(mgmtCompact(opening))}</text>`;
      const inboundLabel = inbound !== 0
        ? `<text class="mgmt-bar-label ml-bar-value" x="${xInbound + barW / 2}" y="${Math.max(18, inboundRect.y - 6)}" text-anchor="middle">${W.esc(mgmtCompact(inbound))}</text>`
        : '';
      const consumptionLabel = pending
        ? `<text class="ml-pending-label" x="${xConsumption + barW / 2}" y="${Math.max(24, zeroY - 10)}" text-anchor="middle">待补录</text>`
        : consumption > 0
          ? `<text class="mgmt-bar-label ml-bar-value" x="${xConsumption + barW / 2}" y="${Math.max(18, consumptionRect.y - 6)}" text-anchor="middle">${W.esc(mgmtCompact(consumption))}</text>`
          : '';
      const closingLabel = `<text class="mgmt-bar-label ml-bar-value" x="${xClosing + barW / 2}" y="${Math.max(18, closeRect.y - 6)}" text-anchor="middle">${W.esc(mgmtCompact(closing))}</text>`;
      const connector = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="5 4"/>`;
      const links = [
        connector(xOpening + barW, yAt(opening), xInbound, yAt(opening)),
        connector(xInbound + barW, yAt(afterInbound), xConsumption, yAt(afterInbound)),
        connector(xConsumption + barW, yAt(closing), xClosing, yAt(closing))
      ].join('');
      const markers = [];
      if (point.consumptionWarningCount > 0) {
        markers.push(`<g class="ml-warn-dot" data-ml-warn-month="${W.esc(point.month)}" data-ml-warn-kind="consumption" data-ml-warn-count="${point.consumptionWarningCount}" data-mgmt-tip="${W.esc(`${point.month} · 超领预警 ${point.consumptionWarningCount} 条，点击查看`)}"><title>${W.esc(`${point.month} · 超领预警 ${point.consumptionWarningCount} 条，点击查看`)}</title><circle cx="${centerX - 14}" cy="37" r="11" fill="${ML_COLORS.danger}"/><text x="${centerX - 14}" y="41" text-anchor="middle" class="ml-warn-dot-text">${point.consumptionWarningCount}</text></g>`);
      }
      if (point.backlogWarningCount > 0) {
        markers.push(`<g class="ml-warn-dot" data-ml-warn-month="${W.esc(point.month)}" data-ml-warn-kind="backlog" data-ml-warn-count="${point.backlogWarningCount}" data-mgmt-tip="${W.esc(`${point.month} · 积压预警 ${point.backlogWarningCount} 条，点击查看`)}"><title>${W.esc(`${point.month} · 积压预警 ${point.backlogWarningCount} 条，点击查看`)}</title><circle cx="${centerX + 14}" cy="37" r="11" fill="${ML_COLORS.backlog}"/><text x="${centerX + 14}" y="41" text-anchor="middle" class="ml-warn-dot-text">${point.backlogWarningCount}</text></g>`);
      }
      const accountingBadge = point.month === ledger.startMonth
        ? `<g class="ml-start-badge"><rect x="${centerX - 27}" y="8" width="54" height="20" rx="10" fill="#eff6ff" stroke="#bfdbfe"/><text x="${centerX}" y="22" text-anchor="middle">建账月</text></g>`
        : '';
      return `<g class="ml-month-group ${selectedMonth === point.month ? 'selected' : ''}" data-ml-month-click="${W.esc(point.month)}" data-ml-month="${W.esc(point.month)}" data-ml-opening="${opening}" data-ml-inbound="${inbound}" data-ml-consumption="${consumption}" data-ml-claim="${W.num(point.claim)}" data-ml-closing="${closing}" data-ml-consumption-pending="${pending ? '1' : '0'}" data-ml-cons-warn="${point.consumptionWarningCount}" data-ml-backlog-warn="${point.backlogWarningCount}" data-ml-warning-count="${point.consumptionWarningCount + point.backlogWarningCount}">
        ${accountingBadge}${markers.join('')}
        <rect class="ml-month-hit" x="${left + groupW * index + 4}" y="${top}" width="${groupW - 8}" height="${plotH}" fill="transparent"/>
        ${links}
        ${openRect.h > 0 ? `<rect class="mgmt-bar ml-bar ml-bar-opening" data-ml-bar="opening" x="${xOpening}" y="${openRect.y}" width="${barW}" height="${openRect.h}" rx="4" fill="${ML_COLORS.opening}" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></rect>` : ''}
        ${inboundRect.h > 0 ? `<rect class="mgmt-bar ml-bar ml-bar-inbound" data-ml-bar="inbound" x="${xInbound}" y="${inboundRect.y}" width="${barW}" height="${inboundRect.h}" rx="4" fill="${ML_COLORS.inbound}" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></rect>` : ''}
        ${!pending && consumptionRect.h > 0 ? `<rect class="mgmt-bar ml-bar ml-bar-consumption" data-ml-bar="consumption" x="${xConsumption}" y="${consumptionRect.y}" width="${barW}" height="${consumptionRect.h}" rx="4" fill="${ML_COLORS.consumption}" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></rect>` : ''}
        ${closeRect.h > 0 ? `<rect class="mgmt-bar ml-bar ml-bar-closing" data-ml-bar="closing" x="${xClosing}" y="${closeRect.y}" width="${barW}" height="${closeRect.h}" rx="4" fill="${ML_COLORS.closing}" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></rect>` : ''}
        ${openingLabel}${inboundLabel}${consumptionLabel}${closingLabel}
        <text class="mgmt-axis-label ml-month-label" x="${centerX}" y="${height - 26}" text-anchor="middle">${W.esc(mlMonthLabel(point.month, !sameYear))}</text>
      </g>`;
    }).join('');
    const arrows = points.slice(0, -1).map((point, index) => {
      const next = points[index + 1];
      const currentCenter = left + groupW * (index + 0.5);
      const nextCenter = left + groupW * (index + 1.5);
      const x1 = currentCenter - totalW / 2 + barW * 3 + gap * 3 + barW;
      const x2 = nextCenter - totalW / 2;
      const y = yAt(point.closing);
      return `<line class="ml-carry-arrow" x1="${x1}" y1="${y}" x2="${x2}" y2="${yAt(next.opening)}" stroke="#64748b" stroke-width="1.4" stroke-dasharray="7 5" marker-end="url(#ml-arrow)"/>`;
    }).join('');
    const legend = mgmtLegend([
      { label: '期初结余', color: ML_COLORS.opening },
      { label: '本月入库', color: ML_COLORS.inbound },
      { label: '本月消耗', color: ML_COLORS.consumption },
      { label: '期末结余', color: ML_COLORS.closing },
      { label: '超领预警', color: ML_COLORS.danger },
      { label: '积压预警', color: ML_COLORS.backlog }
    ], 'dot');
    return `<div class="mgmt-chart-shell ml-chart-shell">${legend}<div class="mgmt-chart-scroll"><svg class="mgmt-chart-svg ml-waterfall-svg" data-ml-chart="waterfall" viewBox="0 0 ${width} ${height}" style="min-width:${width}px;height:${height}px" role="img" aria-label="月度库存结转瀑布图">${defs}${grid}${arrows}${groups}</svg></div><div class="mgmt-chart-tooltip"></div></div>`;
  }

  function mlDepartmentChart(monthData, selectedDept, ledger) {
    const rows = monthData ? monthData.departments.filter(row =>
      row.opening !== 0 || row.inbound !== 0 || row.consumption !== 0 || row.claim !== 0 || row.closing !== 0
    ) : [];
    if (!rows.length) return mgmtChartEmpty('暂无数据');
    const width = Math.max(860, rows.length * 156 + 120);
    const height = 350;
    const left = 66;
    const right = 28;
    const top = 58;
    const bottom = 58;
    const plotW = width - left - right;
    const plotH = height - top - bottom;
    const scale = mgmtAxisScale(Math.max(1, ...rows.flatMap(row => [row.claim, row.consumption, row.closing])));
    const yAt = value => top + plotH - (W.num(value) / scale.max) * plotH;
    const grid = scale.ticks.map(value => `<line x1="${left}" y1="${yAt(value)}" x2="${width - right}" y2="${yAt(value)}" stroke="${value === 0 ? '#cbd5e1' : '#e5e7eb'}"/><text x="${left - 10}" y="${yAt(value) + 4}" text-anchor="end" class="mgmt-axis-label">${W.esc(mgmtCompact(value))}</text>`).join('');
    const groupW = plotW / rows.length;
    const barW = Math.min(40, Math.max(15, groupW * 0.20));
    const gap = 8;
    const totalW = barW * 2 + gap;
    const bars = rows.map((row, index) => {
      const centerX = left + groupW * (index + 0.5);
      const x0 = centerX - totalW / 2;
      const xClaim = x0;
      const xConsumption = x0 + barW + gap;
      const claimY = yAt(row.claim);
      const claimH = Math.max(0, yAt(0) - claimY);
      const consumptionY = yAt(row.consumption);
      const consumptionH = Math.max(0, yAt(0) - consumptionY);
      const pending = row.consumptionPending;
      const tip = `${monthData.month} · ${row.dept} · 期初结余 ${W.fmtQty(row.opening)} · 入库 ${W.fmtQty(row.inbound)} · 领用 ${W.fmtQty(row.claim)} · 消耗 ${pending ? '待补录' : W.fmtQty(row.consumption)} · 结余 ${W.fmtQty(row.closing)}`;
      const markers = [];
      if (row.consumptionWarningCount > 0) {
        markers.push(`<g class="ml-warn-dot" data-ml-warn-month="${W.esc(monthData.month)}" data-ml-warn-dept="${W.esc(row.dept)}" data-ml-warn-kind="consumption" data-mgmt-tip="${W.esc(`${row.dept} · 超领预警 ${row.consumptionWarningCount} 条`)}"><title>${W.esc(`${row.dept} · 超领预警 ${row.consumptionWarningCount} 条`)}</title><circle cx="${centerX - 13}" cy="30" r="10" fill="${ML_COLORS.danger}"/><text x="${centerX - 13}" y="34" text-anchor="middle" class="ml-warn-dot-text">${row.consumptionWarningCount}</text></g>`);
      }
      if (row.backlogWarningCount > 0) {
        markers.push(`<g class="ml-warn-dot" data-ml-warn-month="${W.esc(monthData.month)}" data-ml-warn-dept="${W.esc(row.dept)}" data-ml-warn-kind="backlog" data-mgmt-tip="${W.esc(`${row.dept} · 积压预警 ${row.backlogWarningCount} 条`)}"><title>${W.esc(`${row.dept} · 积压预警 ${row.backlogWarningCount} 条`)}</title><circle cx="${centerX + 13}" cy="30" r="10" fill="${ML_COLORS.backlog}"/><text x="${centerX + 13}" y="34" text-anchor="middle" class="ml-warn-dot-text">${row.backlogWarningCount}</text></g>`);
      }
      return `<g class="ml-dept-group ${selectedDept === row.dept ? 'selected' : ''}" data-ml-dept-click="${W.esc(row.dept)}" data-ml-dept="${W.esc(row.dept)}" data-ml-dept-opening="${row.opening}" data-ml-dept-inbound="${row.inbound}" data-ml-dept-claim="${row.claim}" data-ml-dept-consumption="${row.consumption}" data-ml-dept-closing="${row.closing}" data-ml-dept-cons-warn="${row.consumptionWarningCount}" data-ml-dept-backlog-warn="${row.backlogWarningCount}">
        <rect class="ml-dept-hit" x="${left + groupW * index + 3}" y="${top}" width="${groupW - 6}" height="${plotH}" fill="transparent"/>
        ${markers.join('')}
        <rect class="mgmt-bar ml-dept-claim" x="${xClaim}" y="${claimY}" width="${barW}" height="${claimH}" rx="4" fill="${ML_COLORS.claim}" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></rect>
        ${!pending ? `<rect class="mgmt-bar ml-dept-consumption" x="${xConsumption}" y="${consumptionY}" width="${barW}" height="${consumptionH}" rx="4" fill="${ML_COLORS.consumption}" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></rect>` : ''}
        ${row.claim > 0 ? `<text class="mgmt-bar-label ml-bar-value" x="${xClaim + barW / 2}" y="${Math.max(16, claimY - 6)}" text-anchor="middle">${W.esc(mgmtCompact(row.claim))}</text>` : ''}
        ${pending ? `<text class="ml-pending-label" x="${xConsumption + barW / 2}" y="${Math.max(24, yAt(0) - 9)}" text-anchor="middle">待补录</text>` : row.consumption > 0 ? `<text class="mgmt-bar-label ml-bar-value" x="${xConsumption + barW / 2}" y="${Math.max(16, consumptionY - 6)}" text-anchor="middle">${W.esc(mgmtCompact(row.consumption))}</text>` : ''}
        <text class="mgmt-axis-label ml-dept-label" x="${centerX}" y="${height - 22}" text-anchor="middle"><title>${W.esc(row.dept)}</title>${W.esc(invShortName(row.dept, 11))}</text>
      </g>`;
    }).join('');
    const legend = mgmtLegend([
      { label: '本月领用', color: ML_COLORS.claim },
      { label: '本月消耗', color: ML_COLORS.consumption },
      { label: '超领预警', color: ML_COLORS.danger },
      { label: '积压预警', color: ML_COLORS.backlog }
    ], 'dot');
    return `<div class="mgmt-chart-shell ml-chart-shell">${legend}<div class="mgmt-chart-scroll"><svg class="mgmt-chart-svg ml-dept-svg" data-ml-chart="department" viewBox="0 0 ${width} ${height}" style="min-width:${width}px;height:${height}px" role="img" aria-label="${W.esc(monthData.month)} 部门领用与消耗对比">${grid}${bars}</svg></div><div class="mgmt-chart-tooltip"></div></div>`;
  }

  function mlTurnoverChart(points, ledger) {
    if (!points.length) return mgmtChartEmpty('暂无数据');
    const mapped = points.map(point => {
      const ratio = point.claim > 0 ? point.closing / point.claim : null;
      const noClaim = point.claim === 0 && point.closing > 0;
      const risk = point.backlogWarning || point.consumptionWarning;
      return { ...point, ratio, noClaim, risk };
    });
    const ratios = mapped.map(row => row.ratio).filter(value => value != null);
    if (!ratios.length && !mapped.some(row => row.noClaim)) return mgmtChartEmpty('暂无数据');
    const threshold = ledger.thresholdRatio;
    const scale = mgmtAxisScale(Math.max(threshold * 1.25, ...ratios, 0.5));
    const width = Math.max(820, mapped.length * 112 + 140);
    const height = 320;
    const left = 62;
    const right = 28;
    const top = 34;
    const bottom = 52;
    const plotW = width - left - right;
    const plotH = height - top - bottom;
    const yAt = value => top + plotH - (Math.max(0, W.num(value)) / scale.max) * plotH;
    const xAt = index => mapped.length <= 1 ? left + plotW / 2 : left + index * plotW / (mapped.length - 1);
    const grid = scale.ticks.map(value => `<line x1="${left}" y1="${yAt(value)}" x2="${width - right}" y2="${yAt(value)}" stroke="${value === 0 ? '#cbd5e1' : '#e5e7eb'}"/><text x="${left - 10}" y="${yAt(value) + 4}" text-anchor="end" class="mgmt-axis-label">${W.esc(Number(value.toFixed(2)))}</text>`).join('');
    const thresholdY = yAt(threshold);
    const thresholdLine = `<line class="ml-threshold-line" x1="${left}" y1="${thresholdY}" x2="${width - right}" y2="${thresholdY}" stroke="${ML_COLORS.consumption}" stroke-width="1.8" stroke-dasharray="6 4"/><text x="${width - right}" y="${Math.max(14, thresholdY - 7)}" text-anchor="end" class="mgmt-axis-label" style="fill:#b45309;font-weight:700">${threshold.toFixed(2)}</text>`;
    const lineSegments = [];
    for (let index = 1; index < mapped.length; index += 1) {
      const previous = mapped[index - 1];
      const current = mapped[index];
      if (previous.ratio == null || current.ratio == null) continue;
      lineSegments.push(`<line x1="${xAt(index - 1)}" y1="${yAt(previous.ratio)}" x2="${xAt(index)}" y2="${yAt(current.ratio)}" stroke="${previous.risk || current.risk ? ML_COLORS.consumption : ML_COLORS.inbound}" stroke-width="2.5" stroke-linecap="round"/>`);
    }
    const dots = mapped.map((row, index) => {
      const x = xAt(index);
      const tip = `${row.month} · 库存/领用比 ${row.ratio == null ? (row.noClaim ? '无领用' : '—') : row.ratio.toFixed(2)} · 期末结余 ${W.fmtQty(row.closing)} · 本月领用 ${W.fmtQty(row.claim)} · 消耗 ${row.consumptionPending ? '待补录' : W.fmtQty(row.consumption)} · 超领预警 ${row.consumptionWarningCount} 条 · 积压预警 ${row.backlogWarningCount} 条`;
      if (row.ratio != null) {
        const fill = row.consumptionWarningCount > 0 ? ML_COLORS.danger : row.backlogWarningCount > 0 ? ML_COLORS.backlog : ML_COLORS.inbound;
        return `<g class="ml-turnover-point" data-ml-turnover-month="${W.esc(row.month)}" data-ml-ratio="${row.ratio.toFixed(2)}" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title><circle cx="${x}" cy="${yAt(row.ratio)}" r="6" fill="${fill}"/></g>`;
      }
      if (row.noClaim) {
        const y = Math.max(top + 12, yAt(threshold * 1.18));
        return `<g class="ml-turnover-point" data-ml-turnover-month="${W.esc(row.month)}" data-ml-noclaim="1" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title><path d="M ${x} ${y - 7} L ${x + 7} ${y} L ${x} ${y + 7} L ${x - 7} ${y} Z" fill="${ML_COLORS.backlog}"/><text x="${x}" y="${y + 21}" text-anchor="middle" class="mgmt-axis-label" style="fill:#b45309">无领用</text></g>`;
      }
      return '';
    }).join('');
    const sameYear = new Set(mapped.map(row => row.month.slice(0, 4))).size === 1;
    const xLabels = mapped.map((row, index) => `<text x="${xAt(index)}" y="${height - 16}" text-anchor="middle" class="mgmt-axis-label">${W.esc(mlMonthLabel(row.month, !sameYear))}</text>`).join('');
    const legend = mgmtLegend([
      { label: '库存/领用比', color: ML_COLORS.inbound },
      { label: `阈值 ${threshold.toFixed(2)}`, color: ML_COLORS.consumption },
      { label: '超领', color: ML_COLORS.danger },
      { label: '积压', color: ML_COLORS.backlog }
    ], 'dot');
    return `<div class="mgmt-chart-shell ml-chart-shell">${legend}<div class="mgmt-chart-scroll"><svg class="mgmt-chart-svg ml-turnover-svg" data-ml-chart="turnover" viewBox="0 0 ${width} ${height}" style="min-width:${width}px;height:${height}px" role="img" aria-label="库存周转与预警趋势">${grid}${thresholdLine}${lineSegments.join('')}${dots}${xLabels}</svg></div><div class="mgmt-chart-tooltip"></div></div>`;
  }

  function mlFlag(kind, active, count) {
    const label = kind === 'consumption' ? '超领' : '积压';
    const cls = active ? (kind === 'consumption' ? 'red' : 'yellow') : 'gray';
    return `<span class="tag ${cls} ml-flag">${label} ${Number(active ? (count == null ? 1 : count) : 0)}</span>`;
  }

  function mlMaterialDetailRow(row) {
    const receiptRows = row.receipts.map(item => `<tr><td>${W.esc(item.date || '—')}</td><td class="num-cell">${W.fmtQty(item.qty)}</td><td><code>${W.esc(item.id)}</code></td><td>${W.esc(item.purchaseId || item.ref || '—')}</td><td>${W.esc(item.recvBy || '—')}</td></tr>`).join('');
    const dispatchRows = row.dispatches.map(item => `<tr><td>${W.esc(item.date || '—')}</td><td class="num-cell">${W.fmtQty(item.qty)}</td><td><code>${W.esc(item.id)}</code></td><td>${W.esc(item.region || '—')}</td><td>${W.esc(item.claimant || '—')}</td></tr>`).join('');
    const consumptionRows = row.consumptionEntries.map(item => `<tr><td>${W.esc(item.date || '—')}</td><td class="num-cell">${W.fmtQty(item.qty)}</td><td>${W.esc(item.raw || '—')}</td><td>${W.esc(item.purchaseId || '—')}</td></tr>`).join('');
    const sections = [
      `<div class="ml-trace-block"><h4>入库记录</h4>${receiptRows ? `<div class="twrap"><table class="ml-trace-table"><thead><tr><th>签收日期</th><th>入库数量</th><th>签收单号</th><th>关联申领</th><th>签收人</th></tr></thead><tbody>${receiptRows}</tbody></table></div>` : '<div class="muted">本月无入库记录</div>'}</div>`,
      `<div class="ml-trace-block"><h4>领用记录</h4>${dispatchRows ? `<div class="twrap"><table class="ml-trace-table"><thead><tr><th>下发日期</th><th>领用数量</th><th>发货号/领料单号</th><th>分发区域</th><th>领用人</th></tr></thead><tbody>${dispatchRows}</tbody></table></div>` : '<div class="muted">本月无领用记录</div>'}</div>`,
      `<div class="ml-trace-block"><h4>消耗补录</h4>${consumptionRows ? `<div class="twrap"><table class="ml-trace-table"><thead><tr><th>申领日期</th><th>补录消耗</th><th>原始值</th><th>来源申领</th></tr></thead><tbody>${consumptionRows}</tbody></table></div>` : `<div class="tag ${row.consumptionPending ? 'yellow' : 'gray'}">${row.consumptionPending ? '待补录' : '无消耗记录'}</div>`}</div>`
    ].join('');
    return `<tr class="ml-material-detail-row"><td colspan="10"><div class="ml-trace-grid">${sections}</div></td></tr>`;
  }

  function mlMaterialTable(rows, selectedKey, month, dept) {
    if (!rows.length) return mgmtChartEmpty('暂无数据');
    const sorted = rows.slice().sort((a, b) => {
      const score = row => Number(row.consumptionWarning) * 2 + Number(row.backlogWarning);
      return score(b) - score(a) || b.closing - a.closing || a.materialName.localeCompare(b.materialName, 'zh-CN');
    }).map(row => {
      const selected = selectedKey === row.key;
      const refs = row.refs.length
        ? row.refs.slice(0, 2).map(id => `<span class="ml-doc-chip" title="${W.esc(id)}">#${W.esc(String(id).slice(-8))}</span>`).join('') + (row.refs.length > 2 ? `<span class="ml-doc-more">+${row.refs.length - 2}</span>` : '')
        : '<span class="muted">—</span>';
      const main = `<tr class="ml-material-row ${selected ? 'selected' : ''}" data-ml-material-row="${W.esc(row.key)}" data-ml-material-opening="${row.opening}" data-ml-material-inbound="${row.inbound}" data-ml-material-claim="${row.claim}" data-ml-material-consumption="${row.consumption}" data-ml-material-closing="${row.closing}" data-ml-material-pending="${row.consumptionPending ? '1' : '0'}" tabindex="0" aria-selected="${selected ? 'true' : 'false'}">
        <td><b>${W.esc(row.materialName)}</b>${row.materialSpec ? `<br><span class="muted">${W.esc(row.materialSpec)}</span>` : ''}</td>
        <td>${W.esc(row.materialCode || '—')}</td>
        <td class="num-cell">${W.fmtQty(row.opening)}</td>
        <td class="num-cell">${W.fmtQty(row.inbound)}</td>
        <td class="num-cell">${W.fmtQty(row.claim)}</td>
        <td class="num-cell">${row.consumptionPending ? '<span class="tag yellow">待补录</span>' : W.fmtQty(row.consumption)}</td>
        <td class="num-cell"><b>${W.fmtQty(row.closing)}</b></td>
        <td class="ml-flag-cell">${mlFlag('consumption', row.consumptionWarning, 1)}${mlFlag('backlog', row.backlogWarning, 1)}</td>
        <td>${refs}</td>
        <td><button type="button" class="btn sm" data-ml-material-toggle="${W.esc(row.key)}">${selected ? '收起' : '展开'}</button></td>
      </tr>`;
      return selected ? main + mlMaterialDetailRow(row) : main;
    }).join('');
    return `<div class="twrap ml-material-wrap"><table class="ml-material-table"><thead><tr><th>物料</th><th>存货编码</th><th class="num-cell">期初</th><th class="num-cell">入库</th><th class="num-cell">领用</th><th class="num-cell">消耗</th><th class="num-cell">结余</th><th>预警状态</th><th>发货号/领料单号</th><th>操作</th></tr></thead><tbody>${sorted}</tbody></table></div>`;
  }

  function mlOpenInfoModal(ledger) {
    openModal(modalShell('统计口径说明', `
      <div class="ml-info-grid">
        <div><b>建账起点</b><span>首个文员实收签收月份；该月期初结余固定为 0。</span></div>
        <div><b>本月入库</b><span>按签收日期归月，取文员实收数量（验收合格入库），来源于到货签收记录。</span></div>
        <div><b>本月消耗</b><span>读取行政模板“月消耗量”补录值，按申领日期归月；未补录显示“待补录”，不回退为发料领用数量。</span></div>
        <div><b>本月领用</b><span>按下发日期归月的顶层分发数量，仅用于部门与物料下钻，不重复计入库存结转守恒。</span></div>
        <div><b>结余公式</b><span>期末结余 = 期初结余 + 本月入库 − 本月消耗；下月期初自动等于上月期末。</span></div>
        <div><b>预警规则</b><span>超领：本月消耗 &gt; 本月领用；积压：库存/领用比 &gt; ${ledger.thresholdRatio.toFixed(2)}（阈值 ${ledger.thresholdPct}%），或结余 &gt; 0 且本月无领用。消耗待补录月份不触发误报。</span></div>
        <div><b>数据更新</b><span>${W.esc(ledger.updatedText)} · 批次 #${ledger.dataVersion}</span></div>
        <div><b>时间轴</b><span>仅渲染建账月以来有库存流水的月份；10/11 月无流水时不会生成 0 高度柱。</span></div>
      </div>
    `, '<button class="btn pri" onclick="closeModal()">关闭</button>'), '760px');
  }

  function mlOpenWarnings(points, options) {
    const opts = options || {};
    const allRows = mlWarningRowsForMonths(points);
    const rows = allRows.filter(row =>
      (!opts.month || row.month === opts.month) &&
      (!opts.dept || row.dept === opts.dept) &&
      (!opts.kind || row.kind === opts.kind)
    );
    const scope = [
      opts.month ? `月份 ${opts.month}` : '',
      opts.dept ? `部门 ${opts.dept}` : '',
      opts.kind ? (opts.kind === 'consumption' ? '超领预警' : '积压预警') : ''
    ].filter(Boolean).join(' · ') || '全部预警';
    const body = rows.map((row, index) => `<tr class="ml-warning-row" data-ml-warning-row="${index}">
      <td><span class="tag ${row.kind === 'consumption' ? 'red' : 'yellow'}">${row.kind === 'consumption' ? '超领' : '积压'}</span></td>
      <td>${W.esc(row.month)}</td>
      <td>${W.esc(row.dept)}</td>
      <td>${W.esc(row.materialCode || '—')}</td>
      <td><b>${W.esc(row.materialName)}</b>${row.materialSpec ? `<br><span class="muted">${W.esc(row.materialSpec)}</span>` : ''}</td>
      <td class="num-cell">${W.fmtQty(row.closing)}</td>
      <td class="num-cell">${W.fmtQty(row.claim)}</td>
      <td class="num-cell">${W.fmtQty(row.consumption)}</td>
      <td class="num-cell">${row.ratio == null ? '无领用' : row.ratio.toFixed(2)}</td>
      <td class="num-cell">${row.excessPct == null ? '—' : `${row.excessPct.toFixed(1)}%`}</td>
      <td class="ml-warning-rule">${W.esc(row.rule)}</td>
    </tr>`).join('');
    openModal(modalShell(`预警明细 · ${W.esc(scope)}`, `
      <div class="ml-warning-modal-summary"><span>共 ${rows.length} 条</span><span class="tag red">超领 ${rows.filter(row => row.kind === 'consumption').length}</span><span class="tag yellow">积压 ${rows.filter(row => row.kind === 'backlog').length}</span></div>
      <div class="twrap" style="max-height:520px"><table class="ml-warning-table"><thead><tr><th>类型</th><th>月份</th><th>部门</th><th>存货编码</th><th>物料</th><th class="num-cell">库存</th><th class="num-cell">领用</th><th class="num-cell">消耗</th><th class="num-cell">库存/领用比</th><th class="num-cell">超出比例</th><th>触发规则</th></tr></thead><tbody>${body || '<tr><td colspan="11" class="empty">暂无数据</td></tr>'}</tbody></table></div>
    `, `<button class="btn" onclick="closeModal()">关闭</button><button class="btn pri" id="mlWarningModalExport" ${rows.length ? '' : 'disabled'}>导出预警明细</button>`), '1460px');
    const exportButton = $('#mlWarningModalExport');
    if (exportButton) exportButton.onclick = () => mlExportRows('warning', rows, { month: opts.month || '', dept: opts.dept || '' });
    document.querySelectorAll('#modalBox [data-ml-warning-row]').forEach(node => {
      node.onclick = () => {
        const item = rows[Number(node.dataset.mlWarningRow)];
        if (item) mlOpenWarningTrace(item);
      };
    });
  }

  function mlOpenWarningTrace(item) {
    const ratioText = item.ratio == null ? '无领用' : item.ratio.toFixed(2);
    const excessText = item.excessPct == null ? '—' : `${item.excessPct.toFixed(1)}%`;
    openModal(modalShell(`预警依据 · ${W.esc(item.materialName)}`, `
      <div class="ml-info-grid">
        <div><b>预警类型</b><span>${item.kind === 'consumption' ? '超领预警' : '库存积压预警'}</span></div>
        <div><b>月份 / 部门</b><span>${W.esc(item.month)} · ${W.esc(item.dept)}</span></div>
        <div><b>物料</b><span>${W.esc(item.materialCode || '—')} · ${W.esc(item.materialName)}</span></div>
        <div><b>库存结余</b><span>${W.fmtQty(item.closing)}</span></div>
        <div><b>本月领用</b><span>${W.fmtQty(item.claim)}</span></div>
        <div><b>本月消耗</b><span>${item.row && item.row.consumptionPending ? '待补录' : W.fmtQty(item.consumption)}</span></div>
        <div><b>库存/领用比</b><span>${W.esc(ratioText)}</span></div>
        <div><b>超出比例</b><span>${W.esc(excessText)}</span></div>
        <div><b>触发依据</b><span>${W.esc(item.rule)}</span></div>
      </div>
    `, '<button class="btn pri" onclick="closeModal()">关闭</button>'), '680px');
  }

  function mlExportRows(scope, warningRows, options) {
    const opts = options || {};
    const summaryRows = [
      ['物资申领与消耗追溯 · 库存结转预警'],
      ['本月', opts.month || '全部'],
      ['部门', opts.dept || '全部'],
      ['预警类型', opts.kind ? (opts.kind === 'consumption' ? '超领预警' : '积压预警') : '全部'],
      [],
      ['预警类型', '月份', '部门', '存货编码', '物料名称', '库存', '领用', '消耗', '库存/领用比', '超出比例', '触发规则'],
      ...warningRows.map(row => [row.kind === 'consumption' ? '超领预警' : '积压预警', row.month, row.dept, row.materialCode || '', row.materialName, row.closing, row.claim, row.consumption, row.ratio == null ? '无领用' : Number(row.ratio.toFixed(2)), row.excessPct == null ? '' : Number(row.excessPct.toFixed(1)), row.rule])
    ];
    W.xlsxBuild([{ name: '预警明细', rows: summaryRows }]).then(bytes => {
      W.downloadBlob(bytes, `库存结转_预警明细_${opts.month || '全部'}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      W.logOp('导出', 'monthledger', '', `导出库存结转预警明细（${opts.month || '全部月份'}）`);
      W.saveState();
      W.toast('预警明细已导出');
    }).catch(error => W.toast('导出失败：' + error.message));
  }

  async function mlExportDashboard(scope, ledger, months, options) {
    const opts = options || {};
    const points = (months || []).map(month => calcMonth(month, ledger));
    const summary = mlRangeSummary(months, ledger);
    const allWarnings = mlWarningRowsForMonths(points).filter(row =>
      (!opts.month || row.month === opts.month) &&
      (!opts.dept || row.dept === opts.dept) &&
      (!opts.kind || row.kind === opts.kind)
    );
    const start = months && months.length ? months[0] : '';
    const end = months && months.length ? months[months.length - 1] : '';
    const overviewRows = [
      ['物资申领与消耗追溯 · 月度库存结转看板'],
      ['统计期间', start, end],
      ['建账月份', ledger.startMonth],
      ['积压阈值', `${ledger.thresholdPct}%`],
      ['数据更新', ledger.updatedText],
      ['数据批次', ledger.dataVersion],
      [],
      ['指标', '数量'],
      ['期初结余', summary.opening],
      ['本期入库', summary.inbound],
      ['本期领用', summary.claim],
      ['本期消耗', summary.consumptionPending ? '待补录' : summary.consumption],
      ['期末结余', summary.closing],
      ['超领预警', summary.consumptionWarningCount],
      ['积压预警', summary.backlogWarningCount]
    ];
    const monthRows = [
      ['月份', '期初结余', '本月入库', '本月消耗', '消耗状态', '本月领用', '期末结余', '超领预警', '积压预警', '消耗补录条目', '消耗候选条目'],
      ...points.map(row => [
        row.month, row.opening, row.inbound,
        row.consumptionPending ? '待补录' : row.consumption,
        row.consumptionStatus === 'pending' ? '待补录' : row.consumptionStatus === 'partial' ? '部分待补录' : row.consumptionStatus === 'recorded' ? '已补录' : '无数据',
        row.claim, row.closing, row.consumptionWarningCount, row.backlogWarningCount, row.consumptionEntryCount, row.consumptionCandidateCount
      ])
    ];
    const deptRows = [['月份', '部门', '期初结余', '入库', '领用', '消耗', '结余', '超领预警', '积压预警']];
    for (const point of points) {
      if (opts.month && point.month !== opts.month) continue;
      for (const dept of point.departments) {
        if (opts.dept && dept.dept !== opts.dept) continue;
        deptRows.push([point.month, dept.dept, dept.opening, dept.inbound, dept.claim, dept.consumptionPending ? '待补录' : dept.consumption, dept.closing, dept.consumptionWarningCount, dept.backlogWarningCount]);
      }
    }
    const materialRows = [['月份', '部门', '存货编码', '物料名称', '规格型号', '期初', '入库', '领用', '消耗', '消耗状态', '结余', '超领', '积压', '发货号/领料单号']];
    for (const point of points) {
      if (opts.month && point.month !== opts.month) continue;
      for (const material of point.materials) {
        if (opts.dept && material.dept !== opts.dept) continue;
        materialRows.push([
          point.month, material.dept, material.materialCode, material.materialName, material.materialSpec,
          material.opening, material.inbound, material.claim,
          material.consumptionPending ? '待补录' : material.consumption,
          material.consumptionPending ? '待补录' : material.consumptionRecorded ? '已补录' : '无记录',
          material.closing,
          material.consumptionWarning ? 1 : 0,
          material.backlogWarning ? 1 : 0,
          material.refs.join('；')
        ]);
      }
    }
    const warningRows = [
      ['预警类型', '月份', '部门', '存货编码', '物料名称', '规格型号', '库存', '领用', '消耗', '库存/领用比', '超出比例', '触发规则'],
      ...allWarnings.map(row => [
        row.kind === 'consumption' ? '超领预警' : '积压预警',
        row.month, row.dept, row.materialCode || '', row.materialName, row.materialSpec || '',
        row.closing, row.claim, row.consumption,
        row.ratio == null ? '无领用' : Number(row.ratio.toFixed(2)),
        row.excessPct == null ? '' : Number(row.excessPct.toFixed(1)),
        row.rule
      ])
    ];
    const infoRows = [
      ['统计口径说明'],
      ['建账起点', '首个文员实收签收月份；该月期初结余固定为 0。'],
      ['本月入库', '按签收日期归月，取文员实收数量（验收合格入库）。'],
      ['本月消耗', '读取行政模板“月消耗量”补录值，按申领日期归月；未补录显示待补录，不回退为发料领用数量。'],
      ['本月领用', '按下发日期归月的顶层分发数量，仅用于部门与物料下钻，不重复计入库存结转守恒。'],
      ['结余公式', '期末结余 = 期初结余 + 本月入库 − 本月消耗；下月期初 = 上月期末。'],
      ['预警规则', `超领：本月消耗 > 本月领用；积压：库存/领用比 > ${ledger.thresholdRatio.toFixed(2)}（阈值 ${ledger.thresholdPct}%），或结余 > 0 且本月无领用。`],
      ['数据更新', ledger.updatedText],
      ['数据批次', ledger.dataVersion]
    ];
    const sheets = [
      { name: '概览', rows: overviewRows },
      { name: '月度库存结转', rows: monthRows },
      { name: '部门对比', rows: deptRows },
      { name: '物料明细', rows: materialRows },
      { name: '预警明细', rows: warningRows },
      { name: '统计口径', rows: infoRows }
    ];
    const scopeNames = { all: '全部', month: '月度', dept: '部门', material: '物料', warning: '预警' };
    const names = scope === 'all'
      ? sheets
      : scope === 'month'
        ? [sheets[0], sheets[1], sheets[4], sheets[5]]
        : scope === 'dept'
          ? [sheets[0], sheets[2], sheets[4], sheets[5]]
          : scope === 'material'
            ? [sheets[0], sheets[3], sheets[4], sheets[5]]
            : [sheets[0], sheets[4], sheets[5]];
    try {
      const bytes = await W.xlsxBuild(names);
      W.downloadBlob(bytes, `申领库存结转_${scopeNames[scope] || '全部'}_${start}_${end}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      W.logOp('导出', 'monthledger', '', `导出月度库存结转看板（${scopeNames[scope] || '全部'}，${start} 至 ${end}，部门：${opts.dept || '全部'}）`);
      W.saveState();
      W.toast('库存结转看板已导出');
    } catch (error) { W.toast('导出失败：' + error.message); }
  }

  function renderMonthLedgerDashboard() {
    const pane = $('#pane-monthledger');
    if (!pane) return;
    FILTER.mlThreshold = mlThresholdPct(FILTER.mlThreshold);
    const ledger = mlBuildLedger({ thresholdPct: FILTER.mlThreshold });
    const activeMonths = ledger.activeMonths;
    if (!FILTER.mlStart || !activeMonths.includes(FILTER.mlStart)) FILTER.mlStart = activeMonths[0] || ledger.startMonth;
    if (!FILTER.mlEnd || !activeMonths.includes(FILTER.mlEnd)) FILTER.mlEnd = activeMonths[activeMonths.length - 1] || FILTER.mlStart;
    if (FILTER.mlEnd < FILTER.mlStart) [FILTER.mlStart, FILTER.mlEnd] = [FILTER.mlEnd, FILTER.mlStart];
    const visibleMonths = activeMonths.filter(month => month >= FILTER.mlStart && month <= FILTER.mlEnd);
    const points = visibleMonths.map(month => calcMonth(month, ledger));
    if (FILTER.mlMonth && !visibleMonths.includes(FILTER.mlMonth)) FILTER.mlMonth = '';
    const selectedMonth = FILTER.mlMonth || '';
    const selectedMonthData = selectedMonth ? calcMonth(selectedMonth, ledger) : null;
    if (FILTER.mlDept && (!selectedMonthData || !selectedMonthData.departments.some(dept => dept.dept === FILTER.mlDept))) {
      FILTER.mlDept = '';
    }
    const selectedDept = FILTER.mlDept || '';
    const materialRows = selectedMonthData && selectedDept
      ? selectedMonthData.materials.filter(row => row.dept === selectedDept)
      : [];
    if (FILTER.mlMaterial && !materialRows.some(row => row.key === FILTER.mlMaterial)) FILTER.mlMaterial = '';
    const selectedMaterial = FILTER.mlMaterial || '';
    const summary = mlRangeSummary(visibleMonths, ledger);
    const warningRows = mlWarningRowsForMonths(points);
    const rangeText = visibleMonths.length
      ? visibleMonths[0] === visibleMonths[visibleMonths.length - 1]
        ? visibleMonths[0]
        : `${visibleMonths[0]} 至 ${visibleMonths[visibleMonths.length - 1]}`
      : '无库存流水';
    const currentMonth = W.thisMonth();
    const quickRange = kind => {
      if (!activeMonths.length) return ['', ''];
      if (kind === 'all') return [activeMonths[0], activeMonths[activeMonths.length - 1]];
      if (kind === 'current') {
        const value = activeMonths.includes(currentMonth) ? currentMonth : activeMonths[activeMonths.length - 1];
        return [value, value];
      }
      const end = activeMonths[activeMonths.length - 1];
      const startCandidates = dashPreviousMonths(end, 6).filter(month => activeMonths.includes(month));
      return [startCandidates[0] || activeMonths[0], end];
    };
    const quickButtons = [['all', '全部月份'], ['6', '近6个月'], ['current', '本月']].map(([kind, label]) =>
      `<button type="button" class="btn sm ml-range-btn" data-ml-range="${kind}">${label}</button>`
    ).join('');
    const waterfall = mlWaterfallChart(points, selectedMonth, ledger);
    const deptChart = selectedMonthData ? mlDepartmentChart(selectedMonthData, selectedDept, ledger) : '';
    const materialTable = selectedDept ? mlMaterialTable(materialRows, selectedMaterial, selectedMonth, selectedDept) : '';
    const turnoverChart = mlTurnoverChart(points, ledger);
    const consumptionValue = summary.consumptionPending ? '待补录' : W.fmtQty(summary.consumption);
    const consumptionSub = summary.consumptionPending
      ? `${summary.consumptionPendingMonths.length} 个月待补录`
      : summary.consumptionPartial
        ? `含 ${summary.consumptionPendingDataMonths.length} 个待补录月份`
        : '按行政模板月消耗量补录';
    const toHandle = summary.warningCount + summary.consumptionPendingMonths.length;
    const infoTitle = `建账月 ${ledger.startMonth}；期初结余=0；期末结余=期初+入库−消耗；本月领用不重复计入结转；库存/领用积压阈值 ${ledger.thresholdRatio.toFixed(2)}（${ledger.thresholdPct}%）；数据更新 ${ledger.updatedText}，批次 #${ledger.dataVersion}`;
    const kpis = `
      <div class="ml-kpi-grid">
        <div class="ml-kpi green" data-ml-kpi="opening"><span class="l">期初结余</span><span class="v">${W.fmtQty(summary.opening)}</span><span class="s">${W.esc(visibleMonths[0] || '无数据')}${visibleMonths[0] === ledger.startMonth ? ' · 建账月' : ''}</span></div>
        <div class="ml-kpi blue" data-ml-kpi="inbound"><span class="l">本期入库</span><span class="v">${W.fmtQty(summary.inbound)}</span><span class="s">文员实收</span></div>
        <div class="ml-kpi cyan" data-ml-kpi="claim"><span class="l">本期领用</span><span class="v">${W.fmtQty(summary.claim)}</span><span class="s">顶层下发</span></div>
        <div class="ml-kpi orange" data-ml-kpi="consumption"><span class="l">本期消耗</span><span class="v">${consumptionValue}</span><span class="s">${consumptionSub}</span></div>
        <div class="ml-kpi purple" data-ml-kpi="closing"><span class="l">期末结余</span><span class="v">${W.fmtQty(summary.closing)}</span><span class="s">${W.esc(visibleMonths[visibleMonths.length - 1] || '无数据')}</span></div>
      </div>`;
    const insight = `
      <div class="card ml-insight">
        <div class="ml-insight-head"><h3>管理结论</h3><span class="muted">数据更新 ${W.esc(ledger.updatedText)} · 批次 #${ledger.dataVersion}</span></div>
        <div class="ml-insight-body">
          <span>本期入库 <b>${W.fmtQty(summary.inbound)}</b></span>
          <span>本期消耗 <b>${summary.consumptionPending ? '待补录' : W.fmtQty(summary.consumption)}</b></span>
          <span>期末结余 <b>${W.fmtQty(summary.closing)}</b></span>
        </div>
        <div class="ml-insight-tags">
          <span class="tag ${summary.consumptionWarningCount ? 'red' : 'gray'}">超领 ${summary.consumptionWarningCount}</span>
          <span class="tag ${summary.backlogWarningCount ? 'yellow' : 'gray'}">呆滞 ${summary.backlogWarningCount}</span>
          <span class="tag ${toHandle ? 'blue' : 'gray'}">需处理 ${toHandle}</span>
        </div>
      </div>`;
    pane.innerHTML = `
      <div class="card ml-filter-card">
        <div class="ml-head">
          <div class="ml-head-title"><h3>物资申领与消耗追溯看板</h3><span class="ml-period-badge">${W.esc(rangeText)}</span></div>
          <div class="ml-head-actions">
            <button type="button" class="btn sm" id="mlInfo" title="${W.esc(infoTitle)}">统计口径</button>
            <button type="button" class="btn pri sm" id="mlExportAll" ${visibleMonths.length ? '' : 'disabled'}>导出看板</button>
          </div>
        </div>
        <div class="ml-filter-row">
          <label>开始月份<input type="month" id="mlStart" value="${W.esc(FILTER.mlStart)}" data-ml-start></label>
          <label>结束月份<input type="month" id="mlEnd" value="${W.esc(FILTER.mlEnd)}" data-ml-end></label>
          <label>积压阈值（%）<input type="number" id="mlThreshold" min="0" max="500" step="1" value="${W.esc(FILTER.mlThreshold)}" data-ml-threshold></label>
          <div class="ml-range-buttons">${quickButtons}</div>
          <div class="ml-updated">数据更新：${W.esc(ledger.updatedText)} · 批次 #${ledger.dataVersion}</div>
        </div>
      </div>
      ${kpis}
      ${insight}
      <div class="card ml-chart-card" id="ml-stage-month">
        <div class="ml-card-head"><h3>月度库存结转</h3><div class="ml-card-actions"><button type="button" class="btn sm" data-ml-export="month" ${visibleMonths.length ? '' : 'disabled'}>导出月度</button></div></div>
        ${waterfall}
      </div>
      ${selectedMonth ? `<div class="card ml-chart-card" id="ml-stage-dept">
        <div class="ml-card-head"><div><h3>${W.esc(selectedMonth)} 部门领用与消耗对比</h3></div><div class="ml-card-actions"><button type="button" class="btn sm" data-ml-back-month>返回月度</button><button type="button" class="btn sm" data-ml-export="dept" ${selectedMonthData ? '' : 'disabled'}>导出部门</button></div></div>
        ${deptChart}
      </div>` : ''}
      ${selectedDept ? `<div class="card ml-detail-card" id="ml-stage-material">
        <div class="ml-card-head"><div><h3>${W.esc(selectedMonth)} · ${W.esc(selectedDept)} 物料明细</h3></div><div class="ml-card-actions"><button type="button" class="btn sm" data-ml-back-dept>返回部门</button><button type="button" class="btn sm" data-ml-export="material" ${materialRows.length ? '' : 'disabled'}>导出物料</button></div></div>
        ${materialTable}
      </div>` : ''}
      <div class="card ml-chart-card" id="ml-warning-section">
        <div class="ml-card-head">
          <div class="ml-warning-title"><h3>库存周转与预警</h3><span class="tag red">超领 ${summary.consumptionWarningCount}</span><span class="tag yellow">积压 ${summary.backlogWarningCount}</span></div>
          <div class="ml-card-actions"><button type="button" class="btn sm" id="mlWarningsBtn" ${warningRows.length ? '' : 'disabled'}>查看预警明细</button><button type="button" class="btn sm" data-ml-export="warning" ${warningRows.length ? '' : 'disabled'}>导出预警</button></div>
        </div>
        ${turnoverChart}
      </div>`;
    const applyRange = () => {
      let start = $('#mlStart').value || activeMonths[0] || ledger.startMonth;
      let end = $('#mlEnd').value || start;
      if (end < start) [start, end] = [end, start];
      FILTER.mlStart = start;
      FILTER.mlEnd = end;
      FILTER.mlMonth = '';
      FILTER.mlDept = '';
      FILTER.mlMaterial = '';
      W.renderAll();
    };
    $('#mlStart').onchange = applyRange;
    $('#mlEnd').onchange = applyRange;
    $('#mlThreshold').onchange = () => {
      FILTER.mlThreshold = mlSaveThreshold($('#mlThreshold').value);
      W.renderAll();
    };
    pane.querySelectorAll('[data-ml-range]').forEach(button => {
      button.onclick = () => {
        const [start, end] = quickRange(button.dataset.mlRange);
        if (!start || !end) return;
        FILTER.mlStart = start;
        FILTER.mlEnd = end;
        FILTER.mlMonth = '';
        FILTER.mlDept = '';
        FILTER.mlMaterial = '';
        W.renderAll();
      };
    });
    $('#mlInfo').onclick = () => mlOpenInfoModal(ledger);
    $('#mlExportAll').onclick = () => mlExportDashboard('all', ledger, visibleMonths, {});
    pane.querySelectorAll('[data-ml-export]').forEach(button => {
      button.onclick = () => {
        const scope = button.dataset.mlExport;
        const options = scope === 'material' ? { month: selectedMonth, dept: selectedDept } : {};
        mlExportDashboard(scope, ledger, visibleMonths, options);
      };
    });
    pane.querySelectorAll('[data-ml-back-month]').forEach(button => button.onclick = () => {
      FILTER.mlMonth = '';
      FILTER.mlDept = '';
      FILTER.mlMaterial = '';
      W.renderAll();
      requestAnimationFrame(() => { const element = $('#ml-stage-month'); if (element) element.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    });
    pane.querySelectorAll('[data-ml-back-dept]').forEach(button => button.onclick = () => {
      FILTER.mlDept = '';
      FILTER.mlMaterial = '';
      W.renderAll();
      requestAnimationFrame(() => { const element = $('#ml-stage-dept'); if (element) element.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    });
    pane.querySelectorAll('[data-ml-month-click]').forEach(node => node.onclick = event => {
      if (event.target.closest('.ml-warn-dot')) return;
      FILTER.mlMonth = node.dataset.mlMonthClick;
      FILTER.mlDept = '';
      FILTER.mlMaterial = '';
      W.renderAll();
      requestAnimationFrame(() => { const element = $('#ml-stage-dept'); if (element) element.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    });
    pane.querySelectorAll('[data-ml-dept-click]').forEach(node => node.onclick = event => {
      if (event.target.closest('.ml-warn-dot')) return;
      FILTER.mlDept = node.dataset.mlDeptClick;
      FILTER.mlMaterial = '';
      W.renderAll();
      requestAnimationFrame(() => { const element = $('#ml-stage-material'); if (element) element.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    });
    pane.querySelectorAll('[data-ml-material-row]').forEach(row => {
      const toggle = () => {
        const key = row.dataset.mlMaterialRow;
        FILTER.mlMaterial = FILTER.mlMaterial === key ? '' : key;
        W.renderAll();
        requestAnimationFrame(() => {
          const selected = document.querySelector(`#ml-stage-material [data-ml-material-row="${CSS.escape(key)}"]`);
          if (selected) selected.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
      };
      row.onclick = event => {
        if (event.target.closest('button')) return;
        toggle();
      };
      row.onkeydown = event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(); }
      };
    });
    pane.querySelectorAll('[data-ml-material-toggle]').forEach(button => button.onclick = event => {
      event.stopPropagation();
      const key = button.dataset.mlMaterialToggle;
      FILTER.mlMaterial = FILTER.mlMaterial === key ? '' : key;
      W.renderAll();
    });
    pane.querySelectorAll('.ml-warn-dot').forEach(node => node.onclick = event => {
      event.stopPropagation();
      const month = node.dataset.mlWarnMonth || selectedMonth || '';
      const dept = node.dataset.mlWarnDept || '';
      const kind = node.dataset.mlWarnKind || '';
      mlOpenWarnings(points, { month, dept, kind });
    });
    pane.querySelectorAll('[data-ml-turnover-month]').forEach(node => node.onclick = () => {
      FILTER.mlMonth = node.dataset.mlTurnoverMonth;
      FILTER.mlDept = '';
      FILTER.mlMaterial = '';
      W.renderAll();
      requestAnimationFrame(() => { const element = $('#ml-stage-dept'); if (element) element.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    });
    $('#mlWarningsBtn').onclick = () => mlOpenWarnings(points, {});
    bindManagementChartTips(pane);
  }

  /* ================= 总览仪表盘 ================= */
  const OV_DEPARTMENTS = MGMT_SUB_DEPARTMENTS.slice();
  const OV_PURCHASE_TYPES = [
    { key: 'admin', label: '行政用品', short: '行政', color: '#d97706' },
    { key: 'oa', label: 'OA耗材', short: 'OA', color: '#2563eb' }
  ];
  const OV_COMPARE_SERIES = [
    { key: 'purchaseQty', label: '请购量', color: '#2563eb' },
    { key: 'consumptionQty', label: '消耗量', color: '#d97706' }
  ];
  const OV_PHASES = [
    { key: 'phase2Qty', label: '二期', color: '#0ea5e9' },
    { key: 'phase3Qty', label: '三期', color: '#10b981' },
    { key: 'otherQty', label: '其他期别', color: '#94a3b8' }
  ];
  const OV_DISPATCH_EXPORT_HEADERS = ['下发日期', '用品分类', '期别', '下级部门', ...DASH_DISPATCH_DETAIL_HEADERS.slice(3)];

  function ovTypeOfPurchase(purchase) {
    return /行政/.test(W.purchaseRequestSource(purchase)) ? 'admin' : 'oa';
  }

  function ovTypeLabel(type) {
    const item = OV_PURCHASE_TYPES.find(entry => entry.key === type);
    return item ? item.label : '用品分类';
  }

  function ovAllPurchases() {
    return W.list('purchases').map(purchase => ({
      ...purchase,
      ovType: ovTypeOfPurchase(purchase),
      ovDept: mgmtPurchaseSubDept(purchase),
      ovQty: W.num(purchase.qty),
      ovMonth: W.monthOf(purchase.date)
    }));
  }

  function ovAllDispatches() {
    const purchases = new Map(W.list('purchases').map(purchase => [purchase.id, purchase]));
    return dashboardConsumptionDetails().map(detail => {
      const purchase = detail.purchaseId ? purchases.get(detail.purchaseId) : null;
      const type = purchase ? ovTypeOfPurchase(purchase) : (/行政/.test(String(detail.requestSource || '')) ? 'admin' : 'oa');
      return {
        ...detail,
        ovType: type,
        ovDept: mgmtConsumptionSubDept(detail),
        ovPhase: detail.phase || '未标注期别',
        ovQty: W.num(detail.qty),
        ovMonth: W.monthOf(detail.date),
        ovSignoffMonth: detail.signoffStatus === '已电子签字' ? W.monthOf(detail.signoffAt || detail.date) : ''
      };
    });
  }

  function ovDeptList(value) {
    if (Array.isArray(value)) return [...new Set(value.map(item => String(item == null ? '' : item).trim()).filter(Boolean))];
    const single = String(value == null ? '' : value).trim();
    return single ? [single] : [];
  }

  function ovFilters() {
    let start = FILTER.ovStart || W.thisMonth();
    let end = FILTER.ovEnd || start;
    if (end < start) [start, end] = [end, start];
    return { start, end, type: FILTER.ovType || '', depts: ovDeptList(FILTER.ovDepts) };
  }

  function ovMatches(item, filters, monthKey) {
    const month = item[monthKey || 'ovMonth'];
    if (!month || month < filters.start || month > filters.end) return false;
    if (filters.type && item.ovType !== filters.type) return false;
    const depts = ovDeptList(filters.depts !== undefined ? filters.depts : filters.dept);
    if (depts.length && !depts.includes(item.ovDept)) return false;
    return true;
  }

  function ovSnapshot(filters) {
    const active = { start: filters.start, end: filters.end, type: filters.type || '', depts: ovDeptList(filters.depts !== undefined ? filters.depts : filters.dept) };
    const allPurchases = ovAllPurchases();
    const allDispatches = ovAllDispatches();
    const purchases = allPurchases.filter(item => ovMatches(item, active, 'ovMonth'));
    const dispatches = allDispatches.filter(item => ovMatches(item, active, 'ovMonth'));
    const consumptions = allDispatches.filter(item => item.signoffStatus === '已电子签字' && ovMatches(item, active, 'ovSignoffMonth'));
    return { allPurchases, allDispatches, purchases, dispatches, consumptions };
  }

  function ovSum(items) {
    return items.reduce((sum, item) => sum + W.num(item.ovQty), 0);
  }

  function ovSummary(snapshot) {
    const block = (items, countOf) => {
      const admin = items.filter(item => item.ovType === 'admin');
      const oa = items.filter(item => item.ovType === 'oa');
      return { total: ovSum(items), admin: ovSum(admin), oa: ovSum(oa), count: countOf ? countOf(items.length, admin.length, oa.length) : items.length, adminCount: admin.length, oaCount: oa.length };
    };
    return {
      purchase: block(snapshot.purchases),
      consumption: block(snapshot.consumptions),
      dispatch: block(snapshot.dispatches)
    };
  }

  function ovTypeRows(snapshot, activeType) {
    const types = activeType ? [activeType] : OV_PURCHASE_TYPES.map(item => item.key);
    return types.map(key => {
      const purchases = snapshot.purchases.filter(item => item.ovType === key);
      const consumptions = snapshot.consumptions.filter(item => item.ovType === key);
      return {
        key,
        label: ovTypeLabel(key),
        purchaseQty: ovSum(purchases),
        purchaseCount: purchases.length,
        consumptionQty: ovSum(consumptions),
        consumptionCount: consumptions.length
      };
    });
  }

  function ovAllDepartmentNames(dispatches, purchases) {
    const names = new Set(OV_DEPARTMENTS);
    [...(dispatches || []), ...(purchases || [])].forEach(item => { if (item.ovDept) names.add(item.ovDept); });
    const extras = [...names].filter(name => !OV_DEPARTMENTS.includes(name)).sort((a, b) => a.localeCompare(b, 'zh-CN'));
    return [...OV_DEPARTMENTS, ...extras];
  }

  function ovDepartmentRows(snapshot, options) {
    const opts = options || {};
    const names = [...OV_DEPARTMENTS];
    [...snapshot.purchases, ...snapshot.dispatches, ...snapshot.consumptions].forEach(item => {
      if (item.ovDept && !names.includes(item.ovDept)) names.push(item.ovDept);
    });
    const rows = new Map(names.map(name => [name, {
      label: name, purchaseQty: 0, purchaseCount: 0, consumptionQty: 0, consumptionCount: 0,
      dispatchQty: 0, dispatchCount: 0, phase2Qty: 0, phase3Qty: 0, otherQty: 0
    }]));
    const ensure = name => {
      if (!rows.has(name)) rows.set(name, { label: name, purchaseQty: 0, purchaseCount: 0, consumptionQty: 0, consumptionCount: 0, dispatchQty: 0, dispatchCount: 0, phase2Qty: 0, phase3Qty: 0, otherQty: 0 });
      return rows.get(name);
    };
    snapshot.purchases.forEach(item => { const row = ensure(item.ovDept); row.purchaseQty += item.ovQty; row.purchaseCount += 1; });
    snapshot.consumptions.forEach(item => { const row = ensure(item.ovDept); row.consumptionQty += item.ovQty; row.consumptionCount += 1; });
    snapshot.dispatches.forEach(item => {
      const row = ensure(item.ovDept);
      row.dispatchQty += item.ovQty;
      row.dispatchCount += 1;
      if (item.ovPhase === '二期') row.phase2Qty += item.ovQty;
      else if (item.ovPhase === '三期') row.phase3Qty += item.ovQty;
      else row.otherQty += item.ovQty;
    });
    const selectedNames = ovDeptList(opts.departments !== undefined ? opts.departments : opts.department);
    if (selectedNames.length) return selectedNames.map(name => rows.get(name) || { label: name, purchaseQty: 0, purchaseCount: 0, consumptionQty: 0, consumptionCount: 0, dispatchQty: 0, dispatchCount: 0, phase2Qty: 0, phase3Qty: 0, otherQty: 0 });
    let list = [...rows.values()];
    if (opts.onlyNonZero) list = list.filter(row => row.purchaseQty > 0 || row.consumptionQty > 0 || row.dispatchQty > 0);
    if (opts.withDispatchOnly) list = list.filter(row => OV_DEPARTMENTS.includes(row.label) || row.dispatchQty > 0);
    return list;
  }

  function ovPhaseTotals(dispatches) {
    const result = { phase2Qty: 0, phase3Qty: 0, otherQty: 0, totalQty: 0, count: dispatches.length };
    dispatches.forEach(item => {
      result.totalQty += item.ovQty;
      if (item.ovPhase === '二期') result.phase2Qty += item.ovQty;
      else if (item.ovPhase === '三期') result.phase3Qty += item.ovQty;
      else result.otherQty += item.ovQty;
    });
    return result;
  }

  function ovMaterialRows(dispatches) {
    const rows = new Map();
    dispatches.forEach(detail => {
      const key = detail.materialId || detail.materialName;
      if (!rows.has(key)) {
        rows.set(key, {
          key, materialId: detail.materialId || '', materialCode: detail.materialCode || '',
          materialName: detail.materialName || '（已删物料）', materialSpec: detail.materialSpec || '',
          unit: detail.unit || '', phase2Qty: 0, phase3Qty: 0, qty: 0, count: 0, latestDate: '', details: []
        });
      }
      const row = rows.get(key);
      row.qty += detail.ovQty;
      row.count += 1;
      if (detail.ovPhase === '二期') row.phase2Qty += detail.ovQty;
      else if (detail.ovPhase === '三期') row.phase3Qty += detail.ovQty;
      if (String(detail.date || '') > row.latestDate) row.latestDate = String(detail.date || '');
      row.details.push(detail);
    });
    return [...rows.values()].sort((a, b) => b.qty - a.qty || a.materialName.localeCompare(b.materialName, 'zh-CN'));
  }

  function ovTrendPoints(dispatches, start, end) {
    const months = dashMonths(start, end);
    const totals = new Map();
    dispatches.forEach(detail => {
      const month = W.monthOf(detail.date);
      totals.set(month, (totals.get(month) || 0) + detail.ovQty);
    });
    return months.map(month => ({ month, qty: totals.get(month) || 0 }));
  }

  function ovPeriodLabel(filters, currentMonth) {
    if (filters.start === currentMonth && filters.end === currentMonth) return '当月';
    if (filters.start === filters.end) return `${Number(filters.start.slice(5))}月`;
    return '所选期间';
  }

  function ovRangeText(filters) {
    return filters.start === filters.end ? filters.start : `${filters.start} 至 ${filters.end}`;
  }

  function ovQuickRange(kind, currentMonth) {
    if (kind === 'month') return [currentMonth, currentMonth];
    if (kind === 'year') return [`${currentMonth.slice(0, 4)}-01`, currentMonth];
    const months = dashPreviousMonths(currentMonth, kind === '3' ? 3 : 6);
    return [months[0], months[months.length - 1]];
  }

  function ovTypeComparisonChart(rows) {
    if (!rows.length || rows.every(row => !row.purchaseQty && !row.consumptionQty)) return mgmtChartEmpty('所选条件下暂无请购或消耗数据');
    const width = Math.max(760, rows.length * 230 + 100), height = 320, left = 64, right = 24, top = 32, bottom = 46;
    const plotW = width - left - right, plotH = height - top - bottom;
    const scale = mgmtAxisScale(Math.max(1, ...rows.flatMap(row => [row.purchaseQty, row.consumptionQty])));
    const yAt = value => top + plotH - (W.num(value) / scale.max) * plotH;
    const grid = scale.ticks.map(value => `<line x1="${left}" y1="${yAt(value)}" x2="${width - right}" y2="${yAt(value)}" stroke="${value === 0 ? '#cbd5e1' : '#e5e7eb'}"/><text x="${left - 10}" y="${yAt(value) + 4}" text-anchor="end" class="mgmt-axis-label">${W.esc(mgmtCompact(value))}</text>`).join('');
    const groupW = plotW / rows.length;
    const barW = Math.min(56, Math.max(18, groupW * 0.22));
    const gap = 8;
    const bars = rows.map((row, index) => {
      const centerX = left + groupW * (index + 0.5);
      const xStart = centerX - (barW * OV_COMPARE_SERIES.length + gap * (OV_COMPARE_SERIES.length - 1)) / 2;
      const rects = OV_COMPARE_SERIES.map((series, seriesIndex) => {
        const value = W.num(row[series.key]);
        const x = xStart + seriesIndex * (barW + gap), y = yAt(value), barHeight = Math.max(0, yAt(0) - y);
        const count = series.key === 'purchaseQty' ? row.purchaseCount : row.consumptionCount;
        const tip = `${row.label} · ${series.label}：${W.fmtQty(value)}（${count} 笔）`;
        return `<rect class="mgmt-bar ov-clickable" data-ov-click="type" data-ov-type="${W.esc(row.key)}" data-ov-metric="${series.key}" data-ov-value="${value}" x="${x}" y="${y}" width="${barW}" height="${barHeight}" rx="3" fill="${series.color}" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></rect>${value > 0 ? `<text class="mgmt-bar-label" x="${x + barW / 2}" y="${Math.max(15, y - 6)}" text-anchor="middle">${W.esc(mgmtCompact(value))}</text>` : ''}`;
      }).join('');
      return `${rects}<text class="mgmt-axis-label" x="${centerX}" y="${height - 18}" text-anchor="middle">${W.esc(row.label)}</text>`;
    }).join('');
    return `<div class="mgmt-chart-shell">${mgmtLegend(OV_COMPARE_SERIES, 'dot')}<div class="mgmt-chart-scroll"><svg class="mgmt-chart-svg" data-ov-chart="type" viewBox="0 0 ${width} ${height}" style="min-width:${width}px" role="img" aria-label="行政用品与OA耗材请购量和消耗量对比">${grid}${bars}</svg></div><div class="mgmt-chart-tooltip"></div></div>`;
  }

  function ovDepartmentBarChart(rows) {
    if (!rows.length || rows.every(row => !row.dispatchQty)) return mgmtChartEmpty('所选时间、用品分类与部门下暂无下发数据');
    const data = rows.slice().sort((a, b) => b.dispatchQty - a.dispatchQty || OV_DEPARTMENTS.indexOf(a.label) - OV_DEPARTMENTS.indexOf(b.label));
    const width = Math.max(760, data.length * 110 + 100), height = 330, left = 64, right = 24, top = 32, bottom = 50;
    const plotW = width - left - right, plotH = height - top - bottom;
    const scale = mgmtAxisScale(Math.max(1, ...data.map(row => row.dispatchQty)));
    const yAt = value => top + plotH - (W.num(value) / scale.max) * plotH;
    const grid = scale.ticks.map(value => `<line x1="${left}" y1="${yAt(value)}" x2="${width - right}" y2="${yAt(value)}" stroke="${value === 0 ? '#cbd5e1' : '#e5e7eb'}"/><text x="${left - 10}" y="${yAt(value) + 4}" text-anchor="end" class="mgmt-axis-label">${W.esc(mgmtCompact(value))}</text>`).join('');
    const groupW = plotW / data.length;
    const barW = Math.min(48, Math.max(16, groupW * 0.48));
    const bars = data.map((row, index) => {
      const centerX = left + groupW * (index + 0.5), x = centerX - barW / 2, y = yAt(row.dispatchQty), barHeight = Math.max(0, yAt(0) - y);
      const tip = `${row.label} · 下发量：${W.fmtQty(row.dispatchQty)}（${row.dispatchCount} 笔）`;
      return `<rect class="mgmt-bar ov-clickable" data-ov-click="dept" data-ov-dept="${W.esc(row.label)}" data-ov-value="${row.dispatchQty}" x="${x}" y="${y}" width="${barW}" height="${barHeight}" rx="3" fill="#0ea5e9" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></rect>${row.dispatchQty > 0 ? `<text class="mgmt-bar-label" x="${centerX}" y="${Math.max(15, y - 6)}" text-anchor="middle">${W.esc(mgmtCompact(row.dispatchQty))}</text>` : ''}<text class="mgmt-axis-label" x="${centerX}" y="${height - 18}" text-anchor="middle">${W.esc(row.label)}</text>`;
    }).join('');
    return `<div class="mgmt-chart-shell"><div class="mgmt-chart-legend"><span><i class="mgmt-legend-dot" style="background:#0ea5e9"></i>下发数量</span></div><div class="mgmt-chart-scroll"><svg class="mgmt-chart-svg" data-ov-chart="department" viewBox="0 0 ${width} ${height}" style="min-width:${width}px" role="img" aria-label="各部门下发数量">${grid}${bars}</svg></div><div class="mgmt-chart-tooltip"></div></div>`;
  }

  function ovPhaseStackedChart(rows, selectedDept) {
    const totalOf = row => OV_PHASES.reduce((sum, phase) => sum + W.num(row[phase.key]), 0);
    const selected = selectedDept ? (rows.find(row => row.label === selectedDept) || { label: selectedDept, phase2Qty: 0, phase3Qty: 0, otherQty: 0 }) : null;
    const source = selectedDept ? [selected] : rows.filter(row => totalOf(row) > 0).sort((a, b) => totalOf(b) - totalOf(a));
    if (!source.length || !source.some(row => totalOf(row) > 0)) return mgmtChartEmpty(selectedDept ? '所选部门在所选时间与用品分类下暂无下发数据' : '所选条件下暂无二期、三期下发数据');
    const width = selectedDept ? 760 : Math.max(980, source.length * 110 + 100), height = 330, left = 64, right = 24, top = 36, bottom = 50;
    const plotW = width - left - right, plotH = height - top - bottom;
    const scale = mgmtAxisScale(Math.max(1, ...source.map(totalOf)));
    const yAt = value => top + plotH - (W.num(value) / scale.max) * plotH;
    const grid = scale.ticks.map(value => `<line x1="${left}" y1="${yAt(value)}" x2="${width - right}" y2="${yAt(value)}" stroke="${value === 0 ? '#cbd5e1' : '#e5e7eb'}"/><text x="${left - 10}" y="${yAt(value) + 4}" text-anchor="end" class="mgmt-axis-label">${W.esc(mgmtCompact(value))}</text>`).join('');
    const groupW = plotW / source.length;
    const barW = selectedDept ? Math.min(180, plotW * 0.32) : Math.min(58, Math.max(16, groupW * 0.46));
    const bars = source.map((row, index) => {
      const total = totalOf(row), centerX = left + groupW * (index + 0.5), x = centerX - barW / 2;
      let base = 0;
      const segments = OV_PHASES.map(phase => {
        const value = W.num(row[phase.key]);
        if (value <= 0) return '';
        const y0 = yAt(base), y1 = yAt(base + value), segmentHeight = Math.max(1, y0 - y1);
        base += value;
        const pct = total > 0 ? (value / total * 100).toFixed(1) : '0.0';
        const tip = `${row.label} · ${phase.label}：${W.fmtQty(value)}（${pct}%）`;
        return `<rect class="mgmt-bar ov-clickable" data-ov-click="dept" data-ov-dept="${W.esc(row.label)}" data-ov-value="${value}" x="${x}" y="${y1}" width="${barW}" height="${segmentHeight}" rx="2" fill="${phase.color}" stroke="#fff" stroke-width="1" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></rect>${segmentHeight >= 22 ? `<text class="mgmt-bar-label" x="${centerX}" y="${y1 + segmentHeight / 2 + 4}" text-anchor="middle" style="fill:#fff">${W.esc(mgmtCompact(value))}</text>` : ''}`;
      }).join('');
      return `${segments}${total > 0 ? `<text class="mgmt-bar-label" x="${centerX}" y="${Math.max(15, yAt(total) - 6)}" text-anchor="middle">${W.esc(mgmtCompact(total))}</text>` : ''}<text class="mgmt-axis-label" x="${centerX}" y="${height - 18}" text-anchor="middle">${W.esc(row.label)}</text>`;
    }).join('');
    const usedPhases = OV_PHASES.filter(phase => source.some(row => W.num(row[phase.key]) > 0));
    const legend = selectedDept
      ? `<div class="mgmt-chart-legend">${usedPhases.map(phase => { const total = totalOf(source[0]); const value = W.num(source[0][phase.key]); const pct = total > 0 ? (value / total * 100).toFixed(1) : '0.0'; return `<span><i class="mgmt-legend-dot" style="background:${phase.color}"></i>${phase.label} ${W.fmtQty(value)}（${pct}%）</span>`; }).join('')}</div>`
      : mgmtLegend(usedPhases, 'dot');
    return `<div class="mgmt-chart-shell">${legend}<div class="mgmt-chart-scroll"><svg class="mgmt-chart-svg" data-ov-chart="phase" viewBox="0 0 ${width} ${height}" style="min-width:${width}px" role="img" aria-label="部门二期和三期下发量构成">${grid}${bars}</svg></div><div class="mgmt-chart-tooltip"></div></div>`;
  }

  function ovTrendChart(points) {
    if (!points.length || points.every(point => !point.qty)) return mgmtChartEmpty('所选时间范围内暂无下发数据');
    const width = Math.max(1000, points.length * 90 + 120), height = 320, left = 64, right = 24, top = 32, bottom = 46;
    const plotW = width - left - right, plotH = height - top - bottom;
    const scale = mgmtAxisScale(Math.max(1, ...points.map(point => point.qty)));
    const xAt = index => points.length <= 1 ? left + plotW / 2 : left + index * plotW / (points.length - 1);
    const yAt = value => top + plotH - (W.num(value) / scale.max) * plotH;
    const grid = scale.ticks.map(value => `<line x1="${left}" y1="${yAt(value)}" x2="${width - right}" y2="${yAt(value)}" stroke="${value === 0 ? '#cbd5e1' : '#e5e7eb'}"/><text x="${left - 10}" y="${yAt(value) + 4}" text-anchor="end" class="mgmt-axis-label">${W.esc(mgmtCompact(value))}</text>`).join('');
    const sameYear = new Set(points.map(point => point.month.slice(0, 4))).size === 1;
    const xLabels = points.map((point, index) => `<text x="${xAt(index)}" y="${height - 18}" text-anchor="middle" class="mgmt-axis-label">${W.esc(sameYear ? `${Number(point.month.slice(5))}月` : point.month.slice(2))}</text>`).join('');
    const pointsText = points.map((point, index) => `${xAt(index)},${yAt(point.qty)}`).join(' ');
    const dots = points.map((point, index) => {
      const tip = `${point.month} · 下发总量：${W.fmtQty(point.qty)}`;
      return `<circle class="mgmt-trend-point" cx="${xAt(index)}" cy="${yAt(point.qty)}" r="4" fill="#0ea5e9" data-mgmt-tip="${W.esc(tip)}"><title>${W.esc(tip)}</title></circle>`;
    }).join('');
    return `<div class="mgmt-chart-shell"><div class="mgmt-chart-legend"><span><i class="mgmt-legend-line" style="background:#0ea5e9"></i>下发总量</span></div><div class="mgmt-chart-scroll"><svg class="mgmt-chart-svg" data-ov-chart="trend" viewBox="0 0 ${width} ${height}" style="min-width:${width}px" role="img" aria-label="月度下发总量趋势">${grid}${xLabels}<polyline points="${pointsText}" fill="none" stroke="#0ea5e9" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>${dots}</svg></div><div class="mgmt-chart-tooltip"></div></div>`;
  }

  function ovDispatchExportRow(detail) {
    const base = dashboardDispatchRow(detail);
    return [base[0], ovTypeLabel(detail.ovType), base[1], detail.ovDept || '', ...base.slice(3)];
  }

  function ovExportSummaryRows(filters, summary) {
    const depts = ovDeptList(filters.depts !== undefined ? filters.depts : filters.dept);
    return [
      ['物资申领消耗总览仪表盘'],
      ['开始月份', filters.start], ['结束月份', filters.end],
      ['用品分类', filters.type ? ovTypeLabel(filters.type) : '全部用品分类'],
      ['部门', depts.length ? depts.join('、') : '全部部门'],
      [],
      ['指标', '总量', '行政用品', 'OA耗材', '笔数'],
      ['总请购量', summary.purchase.total, summary.purchase.admin, summary.purchase.oa, summary.purchase.count],
      ['总消耗量（已电子签字）', summary.consumption.total, summary.consumption.admin, summary.consumption.oa, summary.consumption.count],
      ['总下发量', summary.dispatch.total, summary.dispatch.admin, summary.dispatch.oa, summary.dispatch.count]
    ];
  }

  function ovSafeFilename(value) {
    return String(value || '总览仪表盘').replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, '_').slice(0, 80);
  }

  async function exportOverviewDashboard() {
    const filters = ovFilters();
    const snapshot = ovSnapshot(filters);
    const summary = ovSummary(snapshot);
    const selectedDepts = ovDeptList(filters.depts);
    const deptRows = ovDepartmentRows(snapshot, selectedDepts.length ? { departments: selectedDepts } : {}).sort((a, b) => b.dispatchQty - a.dispatchQty || b.purchaseQty - a.purchaseQty || a.label.localeCompare(b.label, 'zh-CN'));
    const summaryRows = ovExportSummaryRows(filters, summary);
    const deptExportRows = [
      ['部门', '请购量', '消耗量', '下发量', '二期下发量', '三期下发量', '请购笔数', '下发笔数'],
      ...deptRows.map(row => [row.label, row.purchaseQty, row.consumptionQty, row.dispatchQty, row.phase2Qty, row.phase3Qty, row.purchaseCount, row.dispatchCount])
    ];
    const dispatchRows = [OV_DISPATCH_EXPORT_HEADERS, ...snapshot.dispatches.map(ovDispatchExportRow)];
    try {
      const bytes = await W.xlsxBuild([
        { name: '总览汇总', rows: summaryRows },
        { name: '部门汇总', rows: deptExportRows },
        { name: '下发明细', rows: dispatchRows }
      ]);
      W.downloadBlob(bytes, `总览仪表盘_${filters.start}_${filters.end}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      W.toast('总览仪表盘明细已导出');
    } catch (error) { W.toast('导出失败：' + error.message); }
  }

  function openOverviewTypeDrill(typeKey) {
    const filters = { ...ovFilters(), type: typeKey };
    const snapshot = ovSnapshot(filters);
    const summary = ovSummary(snapshot);
    const rows = ovDepartmentRows(snapshot, { onlyNonZero: true }).sort((a, b) => (b.purchaseQty + b.consumptionQty + b.dispatchQty) - (a.purchaseQty + a.consumptionQty + a.dispatchQty) || a.label.localeCompare(b.label, 'zh-CN'));
    const typeLabel = ovTypeLabel(typeKey);
    const rangeText = ovRangeText(filters);
    const bodyRows = rows.map(row => `<tr class="ov-drill-row" data-ov-drill-dept="${W.esc(row.label)}">
      <td><b>${W.esc(row.label)}</b></td>
      <td class="num-cell">${W.fmtQty(row.purchaseQty)}</td>
      <td class="num-cell">${W.fmtQty(row.consumptionQty)}</td>
      <td class="num-cell">${W.fmtQty(row.dispatchQty)}</td>
      <td class="num-cell">${row.purchaseCount}</td>
      <td class="num-cell">${row.dispatchCount}</td>
      <td><button type="button" class="btn sm" data-ov-drill-dept-btn="${W.esc(row.label)}">查看明细</button></td>
    </tr>`).join('');
    const tiles = `<div class="ov-summary-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
      <div class="ov-summary-tile"><span class="l">请购量</span><span class="v">${W.fmtQty(summary.purchase.total)}</span><span class="s">${summary.purchase.count} 笔</span></div>
      <div class="ov-summary-tile"><span class="l">消耗量（已签字）</span><span class="v">${W.fmtQty(summary.consumption.total)}</span><span class="s">${summary.consumption.count} 笔</span></div>
      <div class="ov-summary-tile"><span class="l">下发量</span><span class="v">${W.fmtQty(summary.dispatch.total)}</span><span class="s">${summary.dispatch.count} 笔</span></div>
    </div>`;
    const exportButton = rows.length ? '<button type="button" class="btn" id="ovTypeExport">导出部门明细</button>' : '';
    openModal(modalShell(`🔎 ${W.esc(typeLabel)} · 部门明细（${W.esc(rangeText)}）`, `
      <p class="muted">点击部门行或“查看明细”继续下钻到该部门二期/三期单项物资下发明细；当前筛选部门：${W.esc(ovDeptList(filters.depts).join('、') || '全部部门')}。</p>
      ${tiles}
      <div class="twrap" style="max-height:500px"><table><thead><tr><th>部门</th><th>请购量</th><th>消耗量</th><th>下发量</th><th>请购笔数</th><th>下发笔数</th><th>操作</th></tr></thead><tbody>${bodyRows || '<tr><td colspan="7" class="empty">所选条件下暂无该用品分类明细</td></tr>'}</tbody></table></div>
    `, `<button class="btn" onclick="closeModal()">返回看板</button>${exportButton}`), '1080px');
    const exportButtonNode = document.querySelector('#ovTypeExport');
    if (exportButtonNode) exportButtonNode.onclick = async () => {
      try {
        const summaryRows = [
          ['部门', '请购量', '消耗量', '下发量', '请购笔数', '下发笔数'],
          ...rows.map(row => [row.label, row.purchaseQty, row.consumptionQty, row.dispatchQty, row.purchaseCount, row.dispatchCount])
        ];
        const dispatchRows = [OV_DISPATCH_EXPORT_HEADERS, ...snapshot.dispatches.map(ovDispatchExportRow)];
        const bytes = await W.xlsxBuild([
          { name: '部门汇总', rows: summaryRows },
          { name: '下发明细', rows: dispatchRows }
        ]);
        W.downloadBlob(bytes, `${ovSafeFilename(typeLabel)}_部门明细_${filters.start}_${filters.end}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        W.toast('部门明细已导出');
      } catch (error) { W.toast('导出失败：' + error.message); }
    };
    document.querySelectorAll('#modalBox [data-ov-drill-dept]').forEach(row => {
      row.onclick = () => openOverviewDepartmentDrill(row.dataset.ovDrillDept, typeKey);
    });
  }

  function openOverviewDepartmentDrill(dept, typeKey) {
    const filters = ovFilters();
    const effectiveType = typeKey !== undefined && typeKey !== null ? typeKey : filters.type;
    const snapshot = ovSnapshot({ ...filters, type: effectiveType, depts: [] });
    const filteredDispatches = snapshot.dispatches.filter(item => item.ovDept === dept);
    const phase = ovPhaseTotals(filteredDispatches);
    const rows = ovMaterialRows(filteredDispatches);
    const consumptionQty = ovSum(snapshot.consumptions.filter(item => item.ovDept === dept));
    const typeText = effectiveType ? ovTypeLabel(effectiveType) : '全部用品分类';
    const total = phase.totalQty;
    const pct = value => total > 0 ? (value / total * 100).toFixed(1) : '0.0';
    const rangeText = ovRangeText(filters);
    const materialMap = new Map(rows.map(row => [row.key, row]));
    const bodyRows = rows.map(row => `<tr class="ov-drill-row" data-ov-material-key="${W.esc(row.key)}">
      <td><b>${W.esc(row.materialName)}</b>${row.materialCode ? `<br><span class="muted">${W.esc(row.materialCode)}</span>` : ''}</td>
      <td>${W.esc(row.materialSpec || '—')}</td>
      <td>${W.esc(row.unit || '—')}</td>
      <td class="num-cell">${W.fmtQty(row.phase2Qty)}</td>
      <td class="num-cell">${W.fmtQty(row.phase3Qty)}</td>
      <td class="num-cell"><b>${W.fmtQty(row.qty)}</b></td>
      <td class="num-cell">${row.count}</td>
      <td>${W.esc(row.latestDate || '—')}</td>
      <td><button type="button" class="btn sm" data-ov-material-open>查看明细</button></td>
    </tr>`).join('');
    const tiles = `<div class="ov-summary-grid" style="grid-template-columns:repeat(4,minmax(0,1fr))">
      <div class="ov-summary-tile"><span class="l">二期下发量</span><span class="v">${W.fmtQty(phase.phase2Qty)}</span><span class="s">占比 ${pct(phase.phase2Qty)}%</span></div>
      <div class="ov-summary-tile"><span class="l">三期下发量</span><span class="v">${W.fmtQty(phase.phase3Qty)}</span><span class="s">占比 ${pct(phase.phase3Qty)}%</span></div>
      <div class="ov-summary-tile"><span class="l">下发总量</span><span class="v">${W.fmtQty(phase.totalQty)}</span><span class="s">${phase.count} 笔下发</span></div>
      <div class="ov-summary-tile"><span class="l">消耗量（已签字）</span><span class="v">${W.fmtQty(consumptionQty)}</span><span class="s">当前筛选范围</span></div>
    </div>`;
    openModal(modalShell(`🔎 ${W.esc(dept)} · ${W.esc(typeText)} · 二期/三期下发明细（${W.esc(rangeText)}）`, `
      <p class="muted">按物料汇总当前部门下发数量，点击物料行查看逐笔分发记录与电子签字详情；可导出本部门汇总和逐笔明细。</p>
      ${tiles}
      <div class="twrap" style="max-height:500px"><table><thead><tr><th>物料</th><th>规格型号</th><th>单位</th><th>二期数量</th><th>三期数量</th><th>下发总量</th><th>下发笔数</th><th>最近下发</th><th>操作</th></tr></thead><tbody>${bodyRows || '<tr><td colspan="9" class="empty">所选条件下该部门暂无下发明细</td></tr>'}</tbody></table></div>
    `, `<button class="btn" onclick="closeModal()">返回看板</button><button type="button" class="btn" id="ovDeptExport" ${rows.length ? '' : 'disabled'}>导出本部门明细</button><button class="btn pri" onclick="closeModal();goTab('dispatch')">前往分发页</button>`), '1420px');
    const exportButton = document.querySelector('#ovDeptExport');
    if (exportButton) exportButton.onclick = async () => {
      if (!rows.length) return;
      try {
        const materialRows = [
          ['物料', '规格型号', '单位', '二期数量', '三期数量', '下发总量', '下发笔数', '最近下发'],
          ...rows.map(row => [row.materialName, row.materialSpec || '', row.unit || '', row.phase2Qty, row.phase3Qty, row.qty, row.count, row.latestDate])
        ];
        const dispatchRows = [OV_DISPATCH_EXPORT_HEADERS, ...filteredDispatches.map(ovDispatchExportRow)];
        const bytes = await W.xlsxBuild([
          { name: '物资汇总', rows: materialRows },
          { name: '下发明细', rows: dispatchRows }
        ]);
        W.downloadBlob(bytes, `${ovSafeFilename(dept)}_二期三期下发明细_${filters.start}_${filters.end}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        W.toast('本部门下发明细已导出');
      } catch (error) { W.toast('导出失败：' + error.message); }
    };
    document.querySelectorAll('#modalBox [data-ov-material-key]').forEach(row => {
      row.onclick = () => {
        const material = materialMap.get(row.dataset.ovMaterialKey);
        if (!material) return;
        openDashboardConsumptionDetail(material.details, {
          title: `${dept} · ${material.materialName} 下发明细`,
          filePrefix: `${dept}_${material.materialName}_下发明细`
        });
      };
    });
  }

  function renderOverviewDashboard() {
    const pane = $('#pane-overview');
    if (!pane) return;
    if (!FILTER.ovStart) FILTER.ovStart = W.thisMonth();
    if (!FILTER.ovEnd) FILTER.ovEnd = FILTER.ovStart;
    if (FILTER.ovEnd < FILTER.ovStart) FILTER.ovEnd = FILTER.ovStart;
    FILTER.ovDepts = ovDeptList(FILTER.ovDepts);
    const currentMonth = W.thisMonth();
    const filters = ovFilters();
    const snapshot = ovSnapshot(filters);
    const summary = ovSummary(snapshot);
    const typeRows = ovTypeRows(snapshot, filters.type);
    const allDepartments = ovAllDepartmentNames(snapshot.allDispatches, snapshot.allPurchases);
    const selectedDepts = new Set(filters.depts);
    const selectedDeptNames = allDepartments.filter(name => selectedDepts.has(name));
    const deptRows = ovDepartmentRows(snapshot, selectedDeptNames.length ? { departments: selectedDeptNames } : {})
      .filter(row => selectedDeptNames.length || OV_DEPARTMENTS.includes(row.label) || row.dispatchQty > 0);
    const chartDeptRows = selectedDeptNames.length ? deptRows : deptRows.filter(row => row.dispatchQty > 0);
    const trendPoints = ovTrendPoints(snapshot.dispatches, filters.start, filters.end);
    const periodLabel = ovPeriodLabel(filters, currentMonth);
    const rangeText = ovRangeText(filters);
    const deptSummaryLabel = names => names.length === 0 || names.length === allDepartments.length
      ? '全部部门'
      : names.length <= 2
        ? names.join('、')
        : `已选 ${names.length} 个部门`;
    const typeOptions = `<option value="">全部用品分类</option>${OV_PURCHASE_TYPES.map(type => `<option value="${type.key}" ${filters.type === type.key ? 'selected' : ''}>${type.label}</option>`).join('')}`;
    const deptOptions = allDepartments.map(name => `<label class="ov-multi-option"><input type="checkbox" data-ov-dept-option value="${W.esc(name)}" ${selectedDepts.has(name) ? 'checked' : ''}><span>${W.esc(name)}</span></label>`).join('');
    const activeRange = kind => {
      const [start, end] = ovQuickRange(kind, currentMonth);
      return filters.start === start && filters.end === end;
    };
    const rangeButtons = [
      ['month', '本月'], ['3', '近3个月'], ['6', '近6个月'], ['year', '本年']
    ].map(([kind, label]) => `<button type="button" class="btn sm ov-range-btn ${activeRange(kind) ? 'active' : ''}" data-ov-range="${kind}">${label}</button>`).join('');
    const categoryCards = OV_PURCHASE_TYPES.map(type => {
      const purchaseQty = type.key === 'admin' ? summary.purchase.admin : summary.purchase.oa;
      const purchaseCount = type.key === 'admin' ? summary.purchase.adminCount : summary.purchase.oaCount;
      const dispatchQty = type.key === 'admin' ? summary.dispatch.admin : summary.dispatch.oa;
      const dispatchCount = type.key === 'admin' ? summary.dispatch.adminCount : summary.dispatch.oaCount;
      return `<div class="card ov-category-card ov-category-${type.key}" data-ov-category="${type.key}">
        <div class="ov-category-head">
          <div><h3><i class="ov-dot ${type.key}"></i>${W.esc(type.label)}</h3><span class="muted">请购按申领日期归月 · 下发消耗按分发日期归月</span></div>
          <button type="button" class="btn sm" data-ov-category-drill="${type.key}">查看明细</button>
        </div>
        <div class="ov-category-values">
          <div class="ov-category-metric" data-ov-category-metric="purchase"><span class="l">${W.esc(periodLabel)}请购总数量</span><strong class="v">${W.fmtQty(purchaseQty)}</strong><span class="s">${purchaseCount} 笔申领</span></div>
          <div class="ov-category-metric" data-ov-category-metric="dispatch"><span class="l">${W.esc(periodLabel)}下发消耗总数量</span><strong class="v">${W.fmtQty(dispatchQty)}</strong><span class="s">${dispatchCount} 笔下发</span></div>
        </div>
      </div>`;
    }).join('');
    const typeChart = ovTypeComparisonChart(typeRows);
    const deptChart = ovDepartmentBarChart(chartDeptRows);
    const phaseChart = ovPhaseStackedChart(deptRows, selectedDeptNames.length === 1 ? selectedDeptNames[0] : '');
    const trendChart = ovTrendChart(trendPoints);
    const deptChartHint = selectedDeptNames.length
      ? `已选 ${selectedDeptNames.length} 个部门 · 点击部门查看二期/三期明细`
      : '仅显示有下发数据的部门 · 点击查看二期/三期明细';
    const phaseTitle = selectedDeptNames.length === 1
      ? `${W.esc(selectedDeptNames[0])}：二期 / 三期下发构成`
      : selectedDeptNames.length > 1
        ? `${selectedDeptNames.length} 个部门：二期 / 三期下发构成`
        : '各部门二期 / 三期下发构成';
    const phaseHint = selectedDeptNames.length === 1 ? '显示占比与数量' : selectedDeptNames.length > 1 ? '按所选部门对比占比与数量' : '点击部门查看占比与数量';
    pane.innerHTML = `
      <div class="card mgmt-filter-card ov-filter-card">
        <div class="mgmt-filter-head">
          <div><h3>总览仪表盘</h3><span class="muted">按用品分类、部门和月份查看申领、消耗与下发流转</span></div>
          <div class="ov-head-actions"><span class="mgmt-period-badge">统计区间 ${W.esc(rangeText)} · 数量口径</span><button type="button" class="btn sm" id="ovExport">导出明细</button></div>
        </div>
        <div class="mgmt-filter-bar">
          <label>开始月份<input type="month" id="ovStart" value="${W.esc(filters.start)}"></label>
          <label>结束月份<input type="month" id="ovEnd" value="${W.esc(filters.end)}"></label>
          <label>用品分类<select id="ovType">${typeOptions}</select></label>
          <div class="mgmt-dept-group ov-dept-filter">
            <span class="mgmt-filter-label">部门（可多选）</span>
            <details class="ov-multi-select" id="ovDeptPicker">
              <summary aria-label="选择部门"><span class="ov-multi-value" id="ovDeptSummary">${W.esc(deptSummaryLabel(selectedDeptNames))}</span><span class="ov-multi-arrow">▾</span></summary>
              <div class="ov-multi-popover">
                <p class="ov-multi-hint">勾选多个部门后点击「应用」；不勾选表示全部部门。</p>
                <div class="ov-multi-actions"><button type="button" class="btn sm" id="ovDeptAll">全选</button><button type="button" class="btn sm" id="ovDeptClear">清空</button></div>
                <div class="ov-multi-options">${deptOptions}</div>
                <div class="ov-multi-footer"><button type="button" class="btn sm" id="ovDeptCancel">取消</button><button type="button" class="btn pri sm" id="ovDeptApply">应用</button></div>
              </div>
            </details>
          </div>
          <div class="ov-quick-ranges"><span class="mgmt-filter-label">快捷时间</span>${rangeButtons}</div>
        </div>
      </div>
      <div class="ov-category-grid">${categoryCards}</div>
      <div class="ov-chart-grid">
        <div class="card mgmt-chart-card"><h3>行政用品 vs OA耗材：请购量与消耗量对比 <span class="sp muted">点击柱体查看部门明细</span></h3>${typeChart}</div>
        <div class="card mgmt-chart-card"><h3>各部门下发数量 <span class="sp muted">${W.esc(deptChartHint)}</span></h3>${deptChart}</div>
      </div>
      <div class="card mgmt-chart-card ov-phase-card"><h3>${phaseTitle} <span class="sp muted">${phaseHint}</span></h3>${phaseChart}</div>
      <div class="card mgmt-chart-card mgmt-trend-card"><h3>月度下发趋势 <span class="sp muted">${W.esc(rangeText)}</span></h3>${trendChart}</div>`;
    const applyFilters = () => {
      let start = $('#ovStart').value || W.thisMonth();
      let end = $('#ovEnd').value || start;
      if (end < start) [start, end] = [end, start];
      FILTER.ovStart = start;
      FILTER.ovEnd = end;
      FILTER.ovType = $('#ovType').value;
      W.renderAll();
    };
    $('#ovStart').onchange = applyFilters;
    $('#ovEnd').onchange = applyFilters;
    $('#ovType').onchange = applyFilters;
    const deptChecks = [...pane.querySelectorAll('[data-ov-dept-option]')];
    const checkedDeptNames = () => deptChecks.filter(input => input.checked).map(input => input.value);
    const refreshDeptSummary = () => {
      const names = checkedDeptNames();
      $('#ovDeptSummary').textContent = names.length === allDepartments.length ? '全部部门' : deptSummaryLabel(names);
    };
    deptChecks.forEach(input => input.onchange = refreshDeptSummary);
    $('#ovDeptAll').onclick = () => {
      deptChecks.forEach(input => { input.checked = true; });
      refreshDeptSummary();
    };
    $('#ovDeptClear').onclick = () => {
      deptChecks.forEach(input => { input.checked = false; });
      refreshDeptSummary();
    };
    $('#ovDeptCancel').onclick = () => { $('#ovDeptPicker').open = false; };
    $('#ovDeptApply').onclick = () => {
      const names = checkedDeptNames();
      FILTER.ovDepts = names;
      W.renderAll();
    };
    pane.querySelectorAll('[data-ov-range]').forEach(button => button.onclick = () => {
      const [start, end] = ovQuickRange(button.dataset.ovRange, W.thisMonth());
      FILTER.ovStart = start;
      FILTER.ovEnd = end;
      W.renderAll();
    });
    $('#ovExport').onclick = exportOverviewDashboard;
    pane.querySelectorAll('[data-ov-click="type"]').forEach(node => node.onclick = () => openOverviewTypeDrill(node.dataset.ovType));
    pane.querySelectorAll('[data-ov-category-drill]').forEach(button => button.onclick = () => openOverviewTypeDrill(button.dataset.ovCategoryDrill));
    pane.querySelectorAll('[data-ov-click="dept"]').forEach(node => node.onclick = () => openOverviewDepartmentDrill(node.dataset.ovDept, null));
    bindManagementChartTips(pane);
  }

  /* ================= 物料档案 ================= */
  function renderMaterials() {
    const pane = $('#pane-materials');
    const editable = W.canManageMaterials();
    const canImport = W.canImportMaterials();
    const all = W.list('materials').sort((a, b) => String(a.name).localeCompare(String(b.name)));
    /* 修复（2026-11-17）：档案页头部显示数据条数与来源（本地缓存/云端版本），
       保存后数据有没有进档案页一眼可查，避免「存了但看不到」无法定位。 */
    const srcNote = W.SYNC.mode === 'server'
      ? '数据来源：云端共享（服务端版本 v' + (W.SYNC.ver || 1) + (W.SYNC.lastSyncAt ? '，最近同步 ' + new Date(W.SYNC.lastSyncAt).toLocaleTimeString() : '，尚未成功拉取') + '）'
      : '数据来源：本机（本地模式，未连共享）';
    const rows = all.map(mt => {
      const st = W.stockOf(mt.id), dl = W.daysLeftOf(mt.id), al = W.alertLevel(mt.id);
      const cls = al.level === 'red' ? 'bad' : al.level === 'yellow' ? 'warn' : '';
      return `<tr><td>${W.esc(mt.code || '—')}</td><td><b>${W.esc(mt.name)}</b></td><td>${W.esc(mt.spec)}</td><td>${W.esc(mt.unit)}</td><td>${W.esc(mt.category || '—')}</td><td>${W.fmtQty(mt.safe)}</td><td>${W.fmtQty(st.recvTotal)}</td><td>${W.fmtQty(st.usedTotal)}</td><td class="${cls}"><b>${W.fmtQty(st.remain)}</b></td><td>${dl.days == null ? '—' : dl.days + ' 天'}</td><td>${W.esc(mt.note)}</td>
        ${editable ? `<td><button class="btn sm" data-edit="${mt.id}">编辑</button> <button class="btn sm danger" data-del="${mt.id}">删除</button></td>` : ''}</tr>`;
    }).join('') || `<tr><td colspan="11" class="empty">暂无物料档案${editable ? '，点击「新增物料」开始' : ''}</td></tr>`;
    pane.innerHTML = `<div class="card"><h3>🧾 物料基础档案 <span class="muted">共 ${all.length} 条 · ${srcNote}</span>
      <span class="sp">${editable ? '<button class="btn pri sm" id="btnAddMaterial">＋ 新增物料</button>' : '<span class="muted">手改/删除仅管理员</span>'}<button class="btn sm" id="btnOaExport">⬇ 导出 OA 模板</button>${canImport ? '<button class="btn sm" id="btnOaImport">⬆ 导入 OA 模板</button>' : ''}</span></h3>
      ${(!editable && W.SYNC.mode === 'server' && String(W.cloudCfg.adminKey || '').trim()) ? '<p class="muted" style="color:#b45309;margin:-4px 0 8px">你已填管理员口令但服务端未认可 → 档案只读。请核对口令大小写与前后空格后重新「保存并连接」（默认口令 wuzhi-admin-2026，服务端可改）。</p>' : ''}
      <div class="twrap"><table><thead><tr><th>存货编码</th><th>物料名称</th><th>规格型号</th><th>单位</th><th>物品分类</th><th>安全库存</th><th>实收累计</th><th>已领用</th><th>剩余库存</th><th>预估可用</th><th>备注</th>${editable ? '<th>操作</th>' : ''}</tr></thead><tbody>${rows}</tbody></table></div><input type="file" id="oaImpFile" accept=".xlsx" style="display:none"></div>`;
    const add = $('#btnAddMaterial');
    if (add) add.onclick = () => materialForm(null);
    const bx = $('#btnOaExport'); if (bx) bx.onclick = oaExport;
    const bi = $('#btnOaImport'); if (bi) bi.onclick = () => $('#oaImpFile').click();
    const fi = $('#oaImpFile'); if (fi) fi.onchange = e => { const f = e.target.files && e.target.files[0]; if (f) oaImport(f); e.target.value = ''; };
    pane.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => materialForm(b.dataset.edit));
    pane.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      const mt = W.get('materials', b.dataset.del);
      if (confirm(`确认删除物料「${mt.name}」？其申领/到货/分发记录将保留但失去关联名称。`)) W.remove('materials', mt.id, `删除物料：${mt.name}`);
    });
  }
  function materialForm(id) {
    if (id) W.markEdit('materials', id);
    const mt = id ? W.get('materials', id) : { code: '', name: '', spec: '', unit: '', category: '', safe: '', note: '' };
    openModal(modalShell(id ? '✏️ 编辑物料' : '＋ 新增物料', `
      <div class="frow">
        <label>存货编码<input id="fCode" value="${W.esc(mt.code)}" placeholder="如 CL-000025"></label>
        <label>物料名称 *<input id="fName" value="${W.esc(mt.name)}"></label>
        <label>规格型号<input id="fSpec" value="${W.esc(mt.spec)}"></label>
        <label>单位<input id="fUnit" value="${W.esc(mt.unit)}" placeholder="个/包/盒"></label>
        <label>物品分类<input id="fCategory" value="${W.esc(mt.category)}" placeholder="耗材/备品备件"></label>
        <label>安全库存<input id="fSafe" type="number" min="0" value="${W.esc(mt.safe)}"></label>
      </div>
      <div class="frow"><label style="flex:1">描述 / 用途说明<textarea id="fNote" rows="2" style="width:100%">${W.esc(mt.note)}</textarea></label></div>
    `, `<button class="btn" onclick="closeModal()">取消</button><button class="btn pri" id="fSave">保存</button>`));
    $('#fSave').onclick = () => {
      const name = $('#fName').value.trim();
      if (!name) { W.toast('物料名称必填'); return; }
      W.upsert('materials', { id, code: $('#fCode').value.trim(), name, spec: $('#fSpec').value.trim(), unit: $('#fUnit').value.trim(), category: $('#fCategory').value.trim(), safe: W.num($('#fSafe').value), note: $('#fNote').value.trim() }, `物料：${name}`);
      closeModal(); W.toast('已保存');
    };
  }

  /* ================= 申领台账 ================= */
  /* OA请购提报模板 V1.0 的 34 列表头（与物料档案 OA 模板、附件请购申请一致） */
  const OA_HEADERS = ['序号', '申请人', '申请部门', '申请课级单位', '部门主管', '项目', '项目阶段',
    'Area\n详细工站', '制程\n（中文）', '物品类型', '存货编码', '存货名称', '规格型号',
    '描述（对物品详细解释）', '单位', '线体需求', '现有数量', '请购数量', '单价', '申请时间', '需求时间',
    '地点\n（一期/二期/三期）', '详细地点\n（哪个楼层，哪个位置）',
    '工程客户是否批准', '工程客户批准DRI', '工程客户批准时间',
    '物品分类\n（模治具/设备/耗材/备品备件/生产物料等）',
    '申请原因（用途）及数量逻辑\n（数量多的需要提供计算逻辑）',
    '预算名录                   （部门费用/设备预算/模治具）', '费用类别', '是否客户付费', 'BPM确认', '是否在预算内', '部门备注超预算原因'];
  const ADMIN_HEADERS = ['No', '存货编码', '存货名称', '规格', '描述', '单位', '申购数量', '月消耗量', '上月剩余量', '提需部门', '具体用途'];
  const TEMPLATE_META = {
    oa: { label: 'OA模板', required: OA_HEADERS, downloadName: 'OA请购导入模板.xlsx' },
    admin: { label: '行政模板', required: ADMIN_HEADERS, downloadName: '行政备库存物料模板.xlsx' }
  };
  function normImportHeader(value) {
    return String(value == null ? '' : value).replace(/\s+/g, '').trim();
  }
  function headersMatchTemplate(headers, templateType) {
    const actual = new Set((headers || []).map(normImportHeader).filter(Boolean));
    const required = TEMPLATE_META[templateType].required.map(normImportHeader);
    return required.every(header => actual.has(header));
  }
  function detectTemplateType(headers) {
    if (headersMatchTemplate(headers, 'admin')) return 'admin';
    if (headersMatchTemplate(headers, 'oa')) return 'oa';
    return '';
  }
  function findPurchaseTemplateTable(sheets, templateType) {
    let best = null;
    const activeSheet = sheets && sheets.__sheetInfo && sheets.__sheetInfo.activeSheet;
    for (const [sheetName, rows] of importSheetEntries(sheets)) {
      if (!Array.isArray(rows) || rows.length < 2) continue;
      const maxHeaderIndex = Math.min(rows.length - 2, 20);
      for (let headerIndex = 0; headerIndex <= maxHeaderIndex; headerIndex += 1) {
        const headers = (rows[headerIndex] || []).map(value => String(value || '').trim());
        if (!headersMatchTemplate(headers, templateType)) continue;
        const mapping = W.guessMapping(headers, 'purchases');
        const dataRows = rows.slice(headerIndex + 1);
        while (dataRows.length && dataRows[dataRows.length - 1].every(value => String(value == null ? '' : value).trim() === '')) dataRows.pop();
        const populated = dataRows.filter(row => {
          const code = mapping.code != null ? String(row[mapping.code] || '').trim() : '';
          const name = mapping.materialName != null ? String(row[mapping.materialName] || '').trim() : '';
          return Boolean(code || name);
        }).length;
        const score = populated * 1000 + (sheetName === activeSheet ? 100000 : 0) - headerIndex;
        const candidate = { sheetName, headers, mapping, rows: dataRows, firstDataRow: headerIndex + 2, populated, score };
        if (!best || candidate.score > best.score) best = candidate;
      }
    }
    return best;
  }
  function detectWorkbookTemplateType(sheets) {
    for (const [, rows] of importSheetEntries(sheets)) {
      if (!Array.isArray(rows)) continue;
      for (let index = 0; index <= Math.min(rows.length - 1, 20); index += 1) {
        const detected = detectTemplateType(rows[index] || []);
        if (detected) return detected;
      }
    }
    return '';
  }

  const OA_COLUMN_WIDTHS = [56, 92, 112, 100, 92, 100, 82, 104, 100, 100, 132, 132, 132, 190, 64, 82, 82, 82, 82, 104, 104, 92, 150, 108, 122, 112, 132, 210, 144, 104, 100, 88, 96, 160];
  const OA_NUMBER_COLUMNS = new Set([0, 15, 16, 17, 18]);
  const OA_DATE_COLUMNS = new Set([19, 20, 25]);
  const OA_LONG_COLUMNS = new Set([7, 13, 22, 27, 33]);
  const ADMIN_COLUMN_WIDTHS = [52, 112, 140, 108, 168, 62, 84, 90, 96, 108, 168];
  const ADMIN_NUMBER_COLUMNS = new Set([6, 7, 8]);
  const ADMIN_LONG_COLUMNS = new Set([4, 10]);
  const PURCHASE_OA_SHARED_COLUMNS = new Set([0, 2, 10, 11, 12, 13, 14, 17, 27]);

  const PURCHASE_SYSTEM_COLUMNS = [
    { label: '请购来源', width: 94, kind: 'text' },
    { label: '审批状态', width: 112, kind: 'status' },
    { label: '已到货数量', width: 88, kind: 'num' },
    { label: '审核人（应/实）', width: 134, kind: 'text' },
    { label: '核准人（应/实）', width: 134, kind: 'text' },
    { label: '操作', width: 240, kind: 'action' }
  ];
  const PURCHASE_SYSTEM_HEADERS = PURCHASE_SYSTEM_COLUMNS.map(column => column.label);

  function purchaseTemplateTypeOf(purchase) {
    const imported = String(purchase && purchase.importTemplateType || '').trim().toLowerCase();
    if (imported === 'admin' || imported === 'oa') return imported;
    return W.purchaseRequestSource(purchase) === '行政请购' ? 'admin' : 'oa';
  }

  function purchaseResolveTemplate(items) {
    if (FILTER.buyTemplate === 'oa' || FILTER.buyTemplate === 'admin') return FILTER.buyTemplate;
    if (!items || !items.length) return 'oa';
    const latest = items.slice().sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0))[0];
    return purchaseTemplateTypeOf(latest);
  }

  function purchaseTemplateHeaders(templateType) {
    return templateType === 'admin' ? ADMIN_HEADERS : OA_HEADERS;
  }

  function purchaseTemplateLabel(templateType) {
    return templateType === 'admin' ? '行政模板' : 'OA模板';
  }

  function purchaseColumnMeta(templateType = 'oa') {
    if (templateType === 'admin') {
      const adminColumns = ADMIN_HEADERS.map((label, index) => ({
        label,
        width: ADMIN_COLUMN_WIDTHS[index],
        kind: ADMIN_NUMBER_COLUMNS.has(index) ? 'num' : 'text',
        long: ADMIN_LONG_COLUMNS.has(index),
        sequence: index === 0
      }));
      return [...adminColumns, ...PURCHASE_SYSTEM_COLUMNS];
    }
    const oaColumns = OA_HEADERS.map((label, index) => ({
      label,
      width: OA_COLUMN_WIDTHS[index],
      kind: OA_NUMBER_COLUMNS.has(index) ? 'num' : OA_DATE_COLUMNS.has(index) ? 'date' : 'text',
      long: OA_LONG_COLUMNS.has(index),
      sequence: index === 0
    }));
    return [...oaColumns, ...PURCHASE_SYSTEM_COLUMNS];
  }

  function purchaseColumnClass(column) {
    const classes = ['purchase-col'];
    if (column.kind === 'num') classes.push('purchase-num-cell');
    if (column.kind === 'date') classes.push('purchase-date-cell');
    if (column.kind === 'status') classes.push('purchase-status-cell');
    if (column.kind === 'action') classes.push('purchase-action-cell');
    if (column.sequence) classes.push('purchase-seq-col');
    if (column.long) classes.push('purchase-long-cell');
    return classes.join(' ');
  }

  function purchaseOaRowValues(p, mt, sequence) {
    const values = [
      sequence,
      p.oaApplicant || p.by || '',
      p.dept || '',
      p.oaRequestUnit || '',
      p.oaSupervisor || '',
      p.project || '',
      p.projectStage || '',
      p.areaStation || '',
      p.processName || '',
      p.itemType || (mt ? mt.category : '') || '',
      mt ? mt.code : '',
      mt ? mt.name : '（已删物料）',
      mt ? mt.spec : '',
      p.description || (mt ? mt.note : '') || '',
      mt ? mt.unit : '',
      p.lineDemand || '',
      p.currentQty || '',
      p.qty,
      p.unitPrice || '',
      p.date || '',
      p.requiredDate || '',
      p.location || p.dest || '',
      p.detailedLocation || '',
      p.engineeringApproved || '',
      p.engineeringDri || '',
      p.engineeringApprovedAt || '',
      p.itemCategory || (mt ? mt.category : '') || '',
      p.purpose || '',
      p.budgetList || '',
      p.expenseCategory || '',
      p.customerPaid || '',
      p.bpmConfirmed || '',
      p.withinBudget || '',
      p.budgetNote || ''
    ];
    if (purchaseTemplateTypeOf(p) === 'admin') {
      return values.map((value, index) => PURCHASE_OA_SHARED_COLUMNS.has(index) ? value : '');
    }
    return values;
  }

  function purchaseAdminRowValues(p, mt, sequence) {
    const adminImported = purchaseTemplateTypeOf(p) === 'admin';
    return [
      sequence,
      mt ? mt.code : '',
      mt ? mt.name : '（已删物料）',
      mt ? mt.spec : '',
      p.description || (mt ? mt.note : '') || '',
      mt ? mt.unit : '',
      p.qty,
      adminImported ? (p.monthlyConsumption || '') : '',
      adminImported ? (p.lastMonthRemaining || '') : '',
      p.dept || '',
      p.purpose || ''
    ];
  }

  async function purchaseExport(items, month, templateType = 'oa') {
    const view = templateType === 'admin' ? 'admin' : 'oa';
    const templateHeaders = purchaseTemplateHeaders(view);
    const templateLabel = purchaseTemplateLabel(view);
    const ledgerRows = items.map((p, index) => {
      const mt = W.get('materials', p.mid);
      const arrived = W.arrivalsOf(p.id).reduce((sum, a) => sum + W.num(a.arrQty), 0);
      const values = view === 'admin' ? purchaseAdminRowValues(p, mt, index + 1) : purchaseOaRowValues(p, mt, index + 1);
      return [
        ...values,
        W.purchaseRequestSource(p),
        W.purchaseApprovalStatus(p),
        arrived,
        `${p.reviewerName || '未指定'} / ${p.reviewedBy || '—'}`,
        `${p.approverName || (p.approvalMode === W.APPROVAL_MODE_REVIEW_ONLY ? '无需核准' : '未指定')} / ${p.approvedBy || '—'}`,
        ''
      ];
    });
    const ledgerHeaders = [...templateHeaders, ...PURCHASE_SYSTEM_HEADERS];
    const instructions = view === 'admin' ? [
      ['申领台账（行政模板视图）导出说明'],
      ['1. “申领台账”工作表按行政模板表头展示，共11列并追加系统审批列；行政模板不涉及的 OA 列不展示。'],
      ['2. “导入模板”工作表为行政模板原表头：No、存货编码、存货名称、规格、描述、单位、申购数量、月消耗量、上月剩余量、提需部门、具体用途；请保持表头不变。'],
      ['3. 导入时请选择“行政模板”，系统会严格校验表头并自动映射到台账字段。'],
      ['4. 请同时填写存货编码和存货名称，系统按两项精确核对已有物料；仅名称相同但编码不同会按新增物料处理。申购数量为空或无法识别时仍会导入并标记为“待补充”。'],
      ['5. 行政模板记录在其他模板不涉及的列留空；系统审批列始终保持显示。'],
    ] : [
      ['申领台账（OA模板视图）导出说明'],
      ['1. “导入模板”工作表与物料档案现有“OA请购提报 V1.0”模板一致，共34列；请保持表头不变。'],
      ['2. 从表头下一行开始填写，每行代表一张OA请购单；请同时填写存货编码和存货名称，系统按两项精确核对已有物料。'],
      ['3. 系统读取存货编码、存货名称、规格型号、单位、物品类型、请购数量、申请时间、申请部门、申请原因和地点等字段。'],
      ['4. 请购数量必须大于0，申请时间必填，推荐格式 YYYY-MM-DD。'],
      ['5. OA模板没有“请购来源”列，因此导入后默认归为“OA请购”；行政请购和其他来源请在申领台账中编辑。'],
      ['6. 未按“存货编码 + 存货名称”匹配到物料档案时，系统会按OA模板中的编码、名称、规格、单位、物品类型自动创建物料；编码相同但名称不一致时会提示核对并跳过该行。'],
      ['7. 资料完整且审批路由正常时进入待审核或待核准；数量、日期或物料缺失时仍会导入，并标记为“待补充”。'],
      ['8. 同一文件的非空行全部导入；系统不会因业务字段相同而自动跳过，重复数据可在导入后使用“清理重复”人工检查。'],
      ['9. “申领台账”工作表是本次导出时的业务快照，可查看和归档；如需导入，请把数据填在有完整表头的工作表。'],
    ];
    try {
      const bytes = await W.xlsxBuild([
        { name: '申领台账', rows: [ledgerHeaders, ...ledgerRows] },
        { name: '导入模板', rows: [templateHeaders] },
        { name: '填写说明', rows: instructions }
      ]);
      const scope = month === 'all' ? '全部月份' : month;
      W.downloadBlob(bytes, `申领台账_${scope}_${W.today()}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      W.logOp('导出', 'purchases', '', `导出申领台账（${scope}，${templateLabel}，${items.length}条）及${templateLabel}导入模板`);
      W.saveState();
      W.toast(`申领台账与${templateLabel}导入模板已导出`);
    } catch (error) {
      W.toast('导出失败：' + error.message);
    }
  }

  function purchaseImportResult(result) {
    const details = [...result.warnings, ...result.errors];
    const templateType = result.templateType === 'admin' ? 'admin' : 'oa';
    const templateLabel = purchaseTemplateLabel(templateType);
    FILTER.buyTemplate = templateType;
    openModal(modalShell('📥 申领 Excel 导入结果', `
      <p class="muted">导入模板：<b>${W.esc(templateLabel)}</b>；申领台账表头已切换到对应模板视图。</p>
      ${result.sourceSheet ? `<p class="muted">本次读取工作表：<b>${W.esc(result.sourceSheet)}</b></p>` : ''}
      <p>共读取 <b>${result.total}</b> 行：已导入 <b class="tag green">${result.ok}</b>（其中待补充 <b class="tag ${result.needsCompletion ? 'yellow' : 'gray'}">${result.needsCompletion}</b>）· 失败 <b class="tag ${result.fail ? 'red' : 'gray'}">${result.fail}</b> · 空白 <b class="tag gray">${result.blank}</b></p>
      <p class="muted">Excel 中的非空行都会写入台账，不再按重复字段跳过。数量为空或无法识别时，整行仍会导入并标记为“待补充”。</p>
      <div class="twrap" style="max-height:300px;margin-top:8px">${details.length
        ? details.map(message => `<div class="logline">${W.esc(message)}</div>`).join('')
        : '<p class="empty">全部导入成功</p>'}</div>
    `, `<button class="btn pri" onclick="closeModal()">完成</button>`));
    W.renderAll();
  }

  function importPurchaseRows(rows, mapping, firstDataRow, sourceSheet, templateType) {
    const route = W.resolveApprovalRoute();
    const adminTemplate = templateType === 'admin';
    const templateLabel = adminTemplate ? '行政模板' : 'OA模板';
    const result = { templateType: templateType || 'oa', templateLabel, sourceSheet: sourceSheet || '', total: rows.length, ok: 0, needsCompletion: 0, duplicate: 0, fail: 0, blank: 0, warnings: [], errors: [] };
    const parseQty = raw => {
      const value = String(raw == null ? '' : raw).trim();
      const direct = W.num(value);
      if (direct > 0) return { qty: direct, valid: true };
      const match = value.match(/-?\d+(?:\.\d+)?/);
      const parsed = match ? Number(match[0]) : 0;
      return { qty: parsed > 0 ? parsed : 0, valid: parsed > 0 };
    };
    rows.forEach((row, index) => {
      const lineNo = Number(firstDataRow || 2) + index;
      const gv = field => mapping[field] != null
        ? String(row[mapping[field]] == null ? '' : row[mapping[field]]).trim()
        : '';
      try {
        if (!Array.isArray(row) || row.every(value => String(value == null ? '' : value).trim() === '')) {
          result.blank += 1;
          return;
        }
        const code = gv('code');
        let materialName = gv('materialName') || gv('name');
        let materialNeedsCompletion = false;
        if (!code && !materialName) {
          materialName = '待补充物料';
          materialNeedsCompletion = true;
          result.warnings.push(`行${lineNo}：存货编码和存货名称均为空，已按“待补充物料”原样导入`);
        }
        const qtyRaw = gv('qty');
        const parsedQty = parseQty(qtyRaw);
        const qty = parsedQty.qty;
        if (!parsedQty.valid) {
          result.warnings.push(`行${lineNo}：数量列为空或无法识别（原值“${qtyRaw || '空'}”），已原样导入并标记为待补充`);
        }
        const dateRaw = adminTemplate ? '' : gv('date');
        const normalizedDate = dateRaw ? W.normDate(dateRaw) : '';
        const dateValid = adminTemplate || /^\d{4}-\d{2}-\d{2}$/.test(normalizedDate);
        const date = adminTemplate ? W.today() : (dateValid ? normalizedDate : dateRaw);
        if (!dateValid && !adminTemplate) {
          result.warnings.push(`行${lineNo}：申领日期为空或格式无法识别（原值“${dateRaw || '空'}”），已原样导入并标记为待补充`);
        }
        const sourceRaw = gv('requestSource');
        let requestSource = adminTemplate
          ? '行政请购'
          : !sourceRaw || /^OA/i.test(sourceRaw)
          ? 'OA请购'
          : sourceRaw.includes('行政')
            ? '行政请购'
            : sourceRaw === '其他'
              ? '其他'
              : '';
        if (!requestSource) {
          requestSource = '其他';
          result.warnings.push(`行${lineNo}：请购来源「${sourceRaw}」无法识别，已归入其他`);
        }
        if (!route.ok) result.warnings.push(`行${lineNo}：${route.message}，已先按待补充导入`);
        const spec = gv('spec');
        const unit = gv('unit');
        const itemType = gv('itemType');
        const itemCategory = gv('itemCategory');
        const category = itemCategory || itemType || gv('category');
        const description = gv('description');
        const materials = W.list('materials');
        let material = null;
        if (materialNeedsCompletion) {
          material = materials.find(item => !String(item.code || '').trim() && String(item.name || '').trim() === '待补充物料') || null;
        } else {
          const materialMatch = W.materialImportMatch(materials, code, materialName);
          if (materialMatch.status === 'conflict') {
            result.fail += 1;
            result.errors.push(`行${lineNo}：${materialMatch.reason}，未导入`);
            return;
          }
          material = materialMatch.material;
        }
        if (!material) {
          material = W.upsert('materials', {
            code, name: materialName || code, spec, unit, category, note: description
          }, `申领导入自动创建物料：${materialName || code}`);
          result.warnings.push(`行${lineNo}：物料「${materialName || code}」未按存货编码与名称匹配到已有档案，已自动创建`);
        }
        const candidate = {
          mid: material.id,
          qty,
          qtyRaw,
          date,
          dateRaw,
          purpose: gv('purpose'),
          dest: gv('dest') || gv('location'),
          dept: gv('dept'),
          requestSource,
          oaApplicant: adminTemplate ? '' : (gv('applicant') || W.me().name || ''),
          oaRequestUnit: gv('requestUnit'),
          oaSupervisor: gv('supervisor'),
          project: gv('project'),
          projectStage: gv('projectStage'),
          areaStation: gv('areaStation'),
          processName: gv('processName'),
          itemType,
          description,
          lineDemand: gv('lineDemand'),
          currentQty: gv('currentQty'),
          monthlyConsumption: gv('monthlyConsumption'),
          lastMonthRemaining: gv('lastMonthRemaining'),
          importTemplateType: templateType || 'oa',
          unitPrice: gv('unitPrice'),
          requiredDate: gv('requiredDate') ? W.normDate(gv('requiredDate')) : '',
          location: gv('location') || gv('dest'),
          detailedLocation: gv('detailedLocation'),
          engineeringApproved: gv('engineeringApproved'),
          engineeringDri: gv('engineeringDri'),
          engineeringApprovedAt: gv('engineeringApprovedAt') ? W.normDate(gv('engineeringApprovedAt')) : '',
          itemCategory,
          budgetList: gv('budgetList'),
          expenseCategory: gv('expenseCategory'),
          customerPaid: gv('customerPaid'),
          bpmConfirmed: gv('bpmConfirmed'),
          withinBudget: gv('withinBudget'),
          budgetNote: gv('budgetNote')
        };
        const importKey = W.purchaseImportKey(candidate, material);
        const needsCompletion = !parsedQty.valid || !dateValid || !route.ok || materialNeedsCompletion;
        W.upsert('purchases', {
          ...candidate,
          ...W.approvalRouteSnapshot(route, W.currentMember()),
          approvalStatus: needsCompletion ? W.APPROVAL_INCOMPLETE : route.initialStatus,
          importKey
        }, `[${templateLabel}] 申领导入：${materialName || code} ×${W.fmtQty(qty)}；${needsCompletion ? '待补充' : '自动路由 ' + route.initialStatus}`);
        result.ok += 1;
        if (needsCompletion) result.needsCompletion += 1;
      } catch (error) {
        result.fail += 1;
        result.errors.push(`行${lineNo}：${error.message}`);
      }
    });
    W.logOp('导入', 'purchases', '', `[${templateLabel}] Excel 申领导入（${result.sourceSheet || '未知工作表'}）：读取 ${result.total} 行，已导入 ${result.ok}（待补充 ${result.needsCompletion}），失败 ${result.fail}，空白 ${result.blank}`);
    W.saveState();
    return result;
  }

  function purchaseDuplicatePlan(templateType) {
    const groups = new Map();
    W.list('purchases').filter(purchase => !templateType || purchaseTemplateTypeOf(purchase) === templateType).forEach(purchase => {
      const key = purchase.importKey || W.purchaseImportKey(purchase, W.get('materials', purchase.mid));
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(purchase);
    });
    const rank = { 已核准: 4, 待核准: 3, 待审核: 2, 已驳回: 1 };
    const downstream = purchase => W.arrivalsOf(purchase.id).reduce((total, arrival) => {
      const receipt = W.receiptOf(arrival.id);
      return total + 1 + (receipt ? 1 : 0) + W.dispatchesOf(arrival.id).length;
    }, 0);
    const filled = purchase => Object.keys(purchase).filter(key => !['id', 'ts', 'by', 'f'].includes(key)
      && purchase[key] != null && String(purchase[key]).trim() !== '').length;
    const duplicateGroups = [...groups.values()].filter(group => group.length > 1).map(group => {
      const rows = group.map(purchase => ({ purchase, downstream: downstream(purchase), filled: filled(purchase) }));
      const keeper = rows.slice().sort((left, right) => {
        const statusDiff = (rank[W.purchaseApprovalStatus(right.purchase)] || 0) - (rank[W.purchaseApprovalStatus(left.purchase)] || 0);
        if (statusDiff) return statusDiff;
        if (right.downstream !== left.downstream) return right.downstream - left.downstream;
        if (right.filled !== left.filled) return right.filled - left.filled;
        return left.purchase.ts - right.purchase.ts;
      })[0];
      const blocked = rows.some(row => row.downstream > 0);
      return {
        size: group.length,
        blocked,
        deletable: blocked ? [] : rows.filter(row => row.purchase.id !== keeper.purchase.id).map(row => row.purchase)
      };
    });
    return {
      groups: duplicateGroups,
      safeGroups: duplicateGroups.filter(group => !group.blocked),
      blockedGroups: duplicateGroups.filter(group => group.blocked),
      deletable: duplicateGroups.flatMap(group => group.deletable)
    };
  }

  function openDuplicateCleanup() {
    if (!(W.SYNC.admin || W.SYNC.systemAdmin)) { W.toast('重复项清理仅管理员可执行'); return; }
    const templateType = FILTER.buyTemplate === 'oa' || FILTER.buyTemplate === 'admin'
      ? FILTER.buyTemplate
      : purchaseResolveTemplate(W.list('purchases').filter(purchase => W.inScope('purchases', purchase)));
    const templateLabel = purchaseTemplateLabel(templateType);
    const plan = purchaseDuplicatePlan(templateType);
    if (!plan.groups.length) { W.toast('没有发现重复申领'); return; }
    const blockedNote = plan.blockedGroups.length
      ? `<p class="note warn">有 ${plan.blockedGroups.length} 组重复记录已经关联到货/签收/分发，系统不会自动删除，请逐条核对。</p>`
      : '';
    openModal(modalShell(`🧹 清理重复申领（${W.esc(templateLabel)}）`, `
      <p>当前仅检查 <b>${W.esc(templateLabel)}</b> 记录：发现 <b>${plan.groups.length}</b> 组重复申领，共 <b>${plan.groups.reduce((sum, group) => sum + group.size, 0)}</b> 条记录。</p>
      <p>可安全清理 <b class="tag yellow">${plan.deletable.length}</b> 条；保留每组最早或流程进度最高的一条。</p>
      ${blockedNote}
      <p class="muted">清理前请先在“设置 · 数据备份”下载整库备份。清理操作会写入操作日志，无法撤销。</p>
    `, `${plan.deletable.length ? '<button class="btn danger" id="dupCleanupGo">确认清理</button>' : ''}<button class="btn" onclick="closeModal()">取消</button>`));
    const button = $('#dupCleanupGo');
    if (!button) return;
    button.onclick = () => {
      if (!confirm(`确认删除 ${plan.deletable.length} 条重复申领？`)) return;
      plan.deletable.forEach(purchase => W.remove('purchases', purchase.id, '清理重复导入申领'));
      W.logOp('清理', 'purchases', '', `清理${templateLabel}重复申领 ${plan.deletable.length} 条，保留 ${plan.safeGroups.length} 组唯一记录`);
      W.saveState();
      W.renderAll();
      openModal(modalShell('✅ 重复申领已清理', `
        <p>已删除 <b class="tag green">${plan.deletable.length}</b> 条${W.esc(templateLabel)}重复申领。</p>
        ${plan.blockedGroups.length ? `<p class="note warn">仍有 ${plan.blockedGroups.length} 组已关联后续流程，未自动删除。</p>` : ''}
      `, '<button class="btn pri" onclick="closeModal()">完成</button>'));
      W.toast(`已清理重复申领 ${plan.deletable.length} 条`);
    };
  }

  function inspectPurchaseSheet(sheetName, rows) {
    if (!Array.isArray(rows) || rows.length < 2) return null;
    let best = null;
    const maxHeaderIndex = Math.min(rows.length - 2, 20);
    for (let headerIndex = 0; headerIndex <= maxHeaderIndex; headerIndex += 1) {
      const headers = (rows[headerIndex] || []).map(value => String(value || '').trim());
      const mapping = W.guessMapping(headers, 'purchases');
      if (mapping.code == null && mapping.materialName == null) continue;
      const dataRows = rows.slice(headerIndex + 1);
      const populated = dataRows.filter(row => {
        const code = mapping.code != null ? String(row[mapping.code] || '').trim() : '';
        const name = mapping.materialName != null ? String(row[mapping.materialName] || '').trim() : '';
        return Boolean(code || name);
      }).length;
      const requiredMapped = Number(mapping.qty != null) + Number(mapping.date != null);
      const score = populated * 1000 + Object.keys(mapping).length * 10 + requiredMapped * 5
        + (sheetName === '导入模板' ? 1 : 0) - headerIndex;
      const candidate = { sheetName, headers, mapping, rows: dataRows, firstDataRow: headerIndex + 2, populated, score };
      if (!best || candidate.score > best.score) best = candidate;
    }
    return best;
  }

  function findPurchaseImportTable(sheets) {
    let best = null;
    const activeSheet = sheets && sheets.__sheetInfo && sheets.__sheetInfo.activeSheet;
    for (const [sheetName, rows] of importSheetEntries(sheets)) {
      const candidate = inspectPurchaseSheet(sheetName, rows);
      if (candidate && sheetName === activeSheet && candidate.populated > 0) candidate.score += 100000;
      if (candidate && (!best || candidate.score > best.score)) best = candidate;
    }
    return best;
  }

  async function downloadOATemplate() {
    try {
      const bytes = await W.xlsxBuild([
        { name: 'OA请购导入模板', rows: [OA_HEADERS] },
        { name: '填写说明', rows: [
          ['OA请购导入模板填写说明'],
          ['1. 从表头下一行开始填写，保持34列表头不变。'],
          ['2. 请同时填写存货编码和存货名称，系统按两项精确核对已有物料；请购数量必须可识别。'],
          ['3. OA模板导入后默认归为OA请购，并按成员名单审批路由进入审批。'],
        ] },
      ]);
      W.downloadBlob(bytes, TEMPLATE_META.oa.downloadName, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    } catch (error) {
      W.toast('OA模板下载失败：' + error.message);
    }
  }
  function templateDownloadButtonsHtml() {
    return `<button type="button" class="btn sm" data-download-oa>下载 OA 模板</button><a class="btn sm" href="templates/行政备库存物料模板.xlsx" download="行政备库存物料模板.xlsx">下载行政模板</a>`;
  }
  function bindTemplateDownloadButtons(root) {
    (root || document).querySelectorAll('[data-download-oa]').forEach(button => {
      button.onclick = downloadOATemplate;
    });
  }
  function openPurchaseImportDialog() {
    openModal(modalShell('📥 导入申领 Excel', `
      <div class="frow">
        <label>模板类型 *<select id="purchaseTemplateType"><option value="oa">OA模板</option><option value="admin">行政模板</option></select></label>
        <label>选择文件 *<input type="file" id="purchaseImpFile" accept=".xlsx,.csv"></label>
      </div>
      <p class="muted">先选择模板类型，再上传对应文件。系统会严格校验表头并自动映射，无需手工选列；物料按“存货编码 + 存货名称”同时核对，避免同名不同码匹配错误。</p>
      <div class="batch-bar" style="margin-top:10px"><span class="batch-title">模板下载</span>${templateDownloadButtonsHtml()}</div>
    `, `<button class="btn" onclick="closeModal()">取消</button><button class="btn pri" id="purchaseImportStart">开始导入</button>`));
    bindTemplateDownloadButtons($('#modalBox'));
    $('#purchaseImportStart').onclick = () => {
      const file = $('#purchaseImpFile').files && $('#purchaseImpFile').files[0];
      const templateType = $('#purchaseTemplateType').value;
      if (!file) { W.toast('请先选择要导入的文件'); return; }
      purchaseImport(file, templateType).catch(error => W.toast('申领导入失败：' + error.message));
    };
  }
  function showTemplateMismatch(selectedType, detectedType) {
    const selectedLabel = TEMPLATE_META[selectedType] ? TEMPLATE_META[selectedType].label : '所选模板';
    const detectedLabel = TEMPLATE_META[detectedType] ? TEMPLATE_META[detectedType].label : '';
    const detectedText = detectedLabel
      ? `文件表头实际符合<b>${detectedLabel}</b>。`
      : '文件表头无法识别为 OA 模板或行政模板。';
    openModal(modalShell('❌ 模板类型不匹配', `
      <p>您选择的是<b>${selectedLabel}</b>，但${detectedText}</p>
      <p class="muted">请重新选择正确的模板类型，或下载对应模板填写后再次导入。必须保持模板原始表头。</p>
      <div class="batch-bar" style="margin-top:10px"><span class="batch-title">模板下载</span>${templateDownloadButtonsHtml()}</div>
    `, `<button class="btn" onclick="closeModal()">关闭</button><button class="btn pri" id="purchaseImportRetry">重新选择模板</button>`));
    bindTemplateDownloadButtons($('#modalBox'));
    $('#purchaseImportRetry').onclick = openPurchaseImportDialog;
  }
  async function purchaseImport(file, templateType = 'oa') {
    if (!W.canCreatePurchase()) { W.toast('当前身份不能导入申领单，请确认成员名单及审批路由'); return; }
    let sheets;
    try {
      if (/\.csv$/i.test(file.name)) sheets = { CSV: W.csvParse(await file.text()) };
      else sheets = await W.xlsxRead(new Uint8Array(await file.arrayBuffer()));
    } catch (error) {
      W.toast('文件解析失败：' + error.message);
      return;
    }
    const selected = findPurchaseTemplateTable(sheets, templateType);
    if (!selected) {
      showTemplateMismatch(templateType, detectWorkbookTemplateType(sheets));
      return;
    }
    if (!selected.rows.length) { W.toast('没有找到可导入的数据行，请从表头下一行开始填写'); return; }
    const { mapping } = selected;
    if (mapping.code == null && mapping.materialName == null) { showTemplateMismatch(templateType, detectWorkbookTemplateType(sheets)); return; }
    const result = importPurchaseRows(selected.rows, mapping, selected.firstDataRow, selected.sheetName, templateType);
    purchaseImportResult(result);
    W.toast(`申领导入完成：已导入 ${result.ok}（待补充 ${result.needsCompletion}），失败 ${result.fail}`);
  }

  function approvalTag(status) {
    if (status === W.APPROVAL_INCOMPLETE) return '<span class="tag red">待补充</span>';
    if (status === W.APPROVAL_PENDING) return '<span class="tag yellow">待审核</span>';
    if (status === W.APPROVAL_WAITING) return '<span class="tag blue">待核准</span>';
    if (status === W.APPROVAL_APPROVED) return '<span class="tag green">已核准</span>';
    if (status === W.APPROVAL_REJECTED) return '<span class="tag red">已驳回</span>';
    return `<span class="tag gray">${W.esc(status)}</span>`;
  }
  function canEditPurchase(p) {
    if (W.SYNC.admin) return true;
    if (W.purchaseApprovalStatus(p) === W.APPROVAL_APPROVED) return false;
    return String(p.by || '') === String(W.me().name || '');
  }
  function purchaseActionHtml(p) {
    const status = W.purchaseApprovalStatus(p);
    const actions = [];
    if (canEditPurchase(p)) {
      actions.push(`<button class="btn sm purchase-row-action" data-edit="${p.id}">${status === W.APPROVAL_INCOMPLETE ? '补充资料' : '编辑'}</button>`);
      actions.push(`<button class="btn sm danger purchase-row-action" data-del="${p.id}">删除</button>`);
    }
    if (status === W.APPROVAL_PENDING && W.canReviewPurchase(p)) {
      actions.push(`<button class="btn sm pri purchase-row-action" data-review="${p.id}">审核</button>`);
      actions.push(`<button class="btn sm danger purchase-row-action" data-reject-review="${p.id}">驳回</button>`);
    }
    if (status === W.APPROVAL_WAITING && W.canApprovePurchase(p)) {
      actions.push(`<button class="btn sm pri purchase-row-action" data-approve="${p.id}">核准</button>`);
      actions.push(`<button class="btn sm danger purchase-row-action" data-reject-approve="${p.id}">驳回</button>`);
    }
    if (status === W.APPROVAL_APPROVED && purchaseRemainingQty(p) > 0 && W.canEditFlow()) {
      actions.push(`<button class="btn sm pri purchase-row-action" data-arrival="${p.id}">登记到货</button>`);
    }
    if (status === W.APPROVAL_REJECTED && String(p.by || '') === String(W.me().name || '')) {
      actions.push(`<button class="btn sm purchase-row-action" data-resubmit="${p.id}">重新提交</button>`);
    }
    return actions.length ? actions.join(' ') : '<span class="muted">—</span>';
  }
  function renderPurchases() {
    const pane = $('#pane-purchases');
    const canCreate = W.canCreatePurchase();
    const canDedupe = W.SYNC.admin || W.SYNC.systemAdmin;
    const month = FILTER.buy;
    const q = FILTER.buyMat || '';
    const scopedPurchases = W.list('purchases').filter(p => W.inScope('purchases', p));
    const templateType = purchaseResolveTemplate(scopedPurchases);
    const templateLabel = purchaseTemplateLabel(templateType);
    const templatePurchases = scopedPurchases.filter(purchase => purchaseTemplateTypeOf(purchase) === templateType);
    const unit = templateType === 'oa' ? (FILTER.buyUnit || '') : '';
    const requestUnits = templateType === 'oa'
      ? [...new Set(templatePurchases.map(p => String(p.oaRequestUnit || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN'))
      : [];
    const hasBlankRequestUnit = templateType === 'oa' && templatePurchases.some(p => !String(p.oaRequestUnit || '').trim());
    const items = templatePurchases
      .filter(p => W.inMonth(p.date, month))
      .filter(p => !q || (W.get('materials', p.mid) || {}).name === q)
      .filter(p => !unit || (unit === '__blank__' ? !String(p.oaRequestUnit || '').trim() : String(p.oaRequestUnit || '').trim() === unit))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const sc = W.scopeInfo();
    const purchaseColumns = purchaseColumnMeta(templateType);
    const purchaseTableWidth = purchaseColumns.reduce((sum, column) => sum + column.width, 0);
    const purchaseColgroup = `<colgroup>${purchaseColumns.map(column => `<col style="width:${column.width}px">`).join('')}</colgroup>`;
    const scopeNote = sc.mineOnly
      ? `<p class="muted" style="margin:-2px 0 8px">当前为<b>${W.esc(sc.role)}</b>身份：仅显示本人提交的申领单（${items.length} 条）。</p>`
      : '';
    const matOpts = W.list('materials').map(mt => `<option value="${W.esc(mt.name)}" ${q === mt.name ? 'selected' : ''}>${W.esc(mt.name)}</option>`).join('');
    const unitOpts = requestUnits.map(name => `<option value="${W.esc(name)}" ${unit === name ? 'selected' : ''}>${W.esc(name)}</option>`).join('')
      + (hasBlankRequestUnit ? `<option value="__blank__" ${unit === '__blank__' ? 'selected' : ''}>未填写申请课级单位</option>` : '');
    const reviewable = items.filter(purchase => W.purchaseApprovalStatus(purchase) === W.APPROVAL_PENDING && W.canReviewPurchase(purchase));
    const approvable = items.filter(purchase => W.purchaseApprovalStatus(purchase) === W.APPROVAL_WAITING && W.canApprovePurchase(purchase));
    const hasBatchActions = reviewable.length + approvable.length > 0;
    const canUnitReturn = Boolean(unit && hasBatchActions);
    const rows = items.map((p, index) => {
      const mt = W.get('materials', p.mid);
      const status = W.purchaseApprovalStatus(p);
      const batchKind = status === W.APPROVAL_PENDING && W.canReviewPurchase(p) ? 'review'
        : status === W.APPROVAL_WAITING && W.canApprovePurchase(p) ? 'approve' : '';
      const delivery = W.purchaseStatus(p);
      const arrived = W.arrivalsOf(p.id).reduce((sum, a) => sum + W.num(a.arrQty), 0);
      const deliveryTag = status !== W.APPROVAL_APPROVED ? '<span class="muted">未进入到货流程</span>'
        : delivery === '已到货' ? '<span class="tag green">已到货</span>'
          : delivery === '部分到货' ? '<span class="tag yellow">部分到货</span>'
            : '<span class="tag gray">已申领未到货</span>';
      const reviewerText = `${p.reviewerName || '未指定'} / ${p.reviewedBy || '—'}`;
      const approverText = `${p.approverName || (p.approvalMode === W.APPROVAL_MODE_REVIEW_ONLY ? '无需核准' : '未指定')} / ${p.approvedBy || '—'}`;
      const rowValues = templateType === 'admin' ? purchaseAdminRowValues(p, mt, index + 1) : purchaseOaRowValues(p, mt, index + 1);
      const businessCells = rowValues.map((value, columnIndex) => {
        const column = purchaseColumns[columnIndex];
        if (columnIndex === 0) {
          return `<td class="${purchaseColumnClass(column)}"><label class="batch-check" title="${batchKind ? '选择后可批量处理' : '当前单据无需本人审批'}"><input type="checkbox" data-batch-id="${p.id}" data-batch-kind="${batchKind}" ${batchKind ? '' : 'disabled'}> <span>${W.esc(value)}</span></label></td>`;
        }
        return `<td class="${purchaseColumnClass(column)}" title="${W.esc(value)}"><div class="purchase-cell">${W.esc(value)}</div></td>`;
      }).join('');
      return `<tr>${businessCells}<td class="purchase-col"><div class="purchase-cell">${W.esc(W.purchaseRequestSource(p))}</div></td><td class="purchase-col purchase-status-cell">${approvalTag(status)}<br>${deliveryTag}</td><td class="purchase-col purchase-num-cell">${W.fmtQty(arrived)}</td><td class="purchase-col"><div class="purchase-cell">${W.esc(reviewerText)}</div></td><td class="purchase-col"><div class="purchase-cell">${W.esc(approverText)}</div></td><td class="purchase-col purchase-action-cell">${purchaseActionHtml(p)}</td></tr>`;
    }).join('') || `<tr><td colspan="${purchaseColumns.length}" class="empty">当前筛选条件下暂无${W.esc(templateLabel)}记录</td></tr>`;
    const headerCells = purchaseColumns
      .map((column, index) => index === 0
        ? `<th class="${purchaseColumnClass(column)}"><label class="batch-check" title="全选当前可批量处理的单据"><input type="checkbox" id="batchSelectAll" ${hasBatchActions ? '' : 'disabled'}> ${W.esc(column.label)}</label></th>`
        : `<th class="${purchaseColumnClass(column)}">${W.esc(column.label).replace(/\n/g, '<br>')}</th>`).join('');
    const batchBar = hasBatchActions ? `<div class="batch-bar">
      <span class="batch-title">批量审批</span>
      <span class="batch-count" id="batchSelectedCount">已选 0 条</span>
      ${reviewable.length ? `<button class="btn sm pri" id="btnBatchReview">批量审核通过（${reviewable.length}）</button>` : ''}
      ${approvable.length ? `<button class="btn sm pri" id="btnBatchApprove">批量核准通过（${approvable.length}）</button>` : ''}
      ${canUnitReturn ? `<button class="btn sm danger" id="btnBatchUnitReject">按申请课级单位批量退回（${reviewable.length + approvable.length}）</button>` : ''}
      <button class="btn sm danger" id="btnBatchReject">批量驳回</button>
    </div>` : '';
    const templateBar = `<div class="purchase-template-bar">
      <span class="muted">表头视图</span>
      <div class="purchase-template-switch" role="tablist" aria-label="申领台账模板表头">
        <button type="button" class="purchase-template-tab ${templateType === 'oa' ? 'active' : ''}" data-purchase-template="oa" role="tab" aria-selected="${templateType === 'oa' ? 'true' : 'false'}">OA模板</button>
        <button type="button" class="purchase-template-tab ${templateType === 'admin' ? 'active' : ''}" data-purchase-template="admin" role="tab" aria-selected="${templateType === 'admin' ? 'true' : 'false'}">行政模板</button>
      </div>
      <span class="purchase-template-hint">当前按${W.esc(templateLabel)}列展示，其他模板不涉及的列留空，系统审批列保留</span>
    </div>`;
    pane.innerHTML = `<div class="card purchase-ledger-card"><h3>🛒 申领台账
      <span class="sp">
        <input type="month" id="buyMonth" value="${month === 'all' ? W.thisMonth() : month}">
        ${templateType === 'oa' ? `<select id="buyUnit"><option value="">全部申请课级单位</option>${unitOpts}</select>` : ''}
        <select id="buyMat"><option value="">全部物料</option>${matOpts}</select>
        <button class="btn sm" id="buyAll">全部月份</button>
        <button class="btn sm" id="btnPurchaseExport">⬇ 导出 Excel</button>
        ${canDedupe ? '<button class="btn sm" id="btnPurchaseDedupe">🧹 清理重复</button>' : ''}
        ${canCreate ? '<button class="btn sm" id="btnPurchaseImport">⬆ 导入 Excel</button>' : ''}
        ${canCreate ? '<button class="btn pri sm" id="btnAddPurchase">＋ 申领登记</button>' : ''}
      </span></h3>
      ${templateBar}
      ${batchBar}
      ${scopeNote}
      <p class="muted">申领流程按成员名单自动路由：两级审批为“待审核 → 待核准 → 已核准”，直接核准从“待核准”开始，仅审核在审核通过后完成。进入到货流程后按实际到货、签收和分发继续追溯。</p>
      <div class="twrap purchase-ledger-scroll"><table class="purchase-ledger-table" data-purchase-template-type="${templateType}" style="min-width:${purchaseTableWidth}px">${purchaseColgroup}<thead><tr>${headerCells}</tr></thead><tbody>${rows}</tbody></table></div></div>`;
    $('#buyMonth').onchange = e => { FILTER.buy = e.target.value || 'all'; W.renderAll(); };
    const unitSelect = $('#buyUnit');
    if (unitSelect) unitSelect.onchange = e => { FILTER.buyUnit = e.target.value; W.renderAll(); };
    $('#buyMat').onchange = e => { FILTER.buyMat = e.target.value; W.renderAll(); };
    $('#buyAll').onclick = () => { FILTER.buy = 'all'; W.renderAll(); };
    pane.querySelectorAll('[data-purchase-template]').forEach(button => button.onclick = () => {
      FILTER.buyTemplate = button.dataset.purchaseTemplate === 'admin' ? 'admin' : 'oa';
      FILTER.buyUnit = '';
      W.renderAll();
    });
    $('#btnPurchaseExport').onclick = () => purchaseExport(items, month, templateType);
    const purchaseDedupeButton = $('#btnPurchaseDedupe');
    if (purchaseDedupeButton) purchaseDedupeButton.onclick = openDuplicateCleanup;
    const batchBoxes = [...pane.querySelectorAll('[data-batch-id]')];
    const batchCount = $('#batchSelectedCount');
    const batchButtons = ['#btnBatchReview', '#btnBatchApprove', '#btnBatchReject'].map(selector => $(selector)).filter(Boolean);
    const updateBatchSelection = () => {
      const selected = batchBoxes.filter(box => box.checked).length;
      if (batchCount) batchCount.textContent = `已选 ${selected} 条`;
      batchButtons.forEach(button => { button.disabled = selected === 0; });
    };
    const selectAll = $('#batchSelectAll');
    if (selectAll) selectAll.onchange = () => {
      batchBoxes.filter(box => !box.disabled).forEach(box => { box.checked = selectAll.checked; });
      updateBatchSelection();
    };
    batchBoxes.forEach(box => { box.onchange = updateBatchSelection; });
    const batchReviewButton = $('#btnBatchReview');
    if (batchReviewButton) batchReviewButton.onclick = () => batchApprovalForm('review-pass');
    const batchApproveButton = $('#btnBatchApprove');
    if (batchApproveButton) batchApproveButton.onclick = () => batchApprovalForm('approve-pass');
    const batchRejectButton = $('#btnBatchReject');
    if (batchRejectButton) batchRejectButton.onclick = () => batchApprovalForm('reject');
    const batchUnitRejectButton = $('#btnBatchUnitReject');
    if (batchUnitRejectButton) batchUnitRejectButton.onclick = () => {
      batchBoxes.filter(box => !box.disabled).forEach(box => { box.checked = true; });
      updateBatchSelection();
      batchApprovalForm('reject');
    };
    updateBatchSelection();
    const purchaseImportButton = $('#btnPurchaseImport');
    if (purchaseImportButton) purchaseImportButton.onclick = openPurchaseImportDialog;
    const add = $('#btnAddPurchase');
    if (add) add.onclick = () => purchaseForm(null);
    pane.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => purchaseForm(b.dataset.edit));
    pane.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      const p = W.get('purchases', b.dataset.del);
      if (confirm('确认删除该申领记录？')) W.remove('purchases', p.id, `删除申领：${p.date} ${W.fmtQty(p.qty)}`);
    });
    pane.querySelectorAll('[data-review]').forEach(b => b.onclick = () => approvalForm(b.dataset.review, 'review-pass'));
    pane.querySelectorAll('[data-reject-review]').forEach(b => b.onclick = () => approvalForm(b.dataset.rejectReview, 'review-reject'));
    pane.querySelectorAll('[data-approve]').forEach(b => b.onclick = () => approvalForm(b.dataset.approve, 'approve-pass'));
    pane.querySelectorAll('[data-reject-approve]').forEach(b => b.onclick = () => approvalForm(b.dataset.rejectApprove, 'approve-reject'));
    pane.querySelectorAll('[data-arrival]').forEach(b => b.onclick = () => goArrival(b.dataset.arrival));
    pane.querySelectorAll('[data-resubmit]').forEach(b => b.onclick = () => {
      const p = W.get('purchases', b.dataset.resubmit);
      const submitter = W.submitterMemberFor(p);
      const route = W.resolveApprovalRoute(submitter);
      if (!route.ok) { W.toast(route.message); return; }
      W.upsert('purchases', {
        id: p.id,
        ...W.approvalRouteSnapshot(route, submitter),
        approvalStatus: route.initialStatus,
        reviewedBy: '', reviewedAt: '', reviewComment: '',
        approvedBy: '', approvedAt: '', approvalComment: '',
        rejectedBy: '', rejectedAt: '', rejectionReason: ''
      }, `重新提交申领${route.initialStatus === W.APPROVAL_WAITING ? '核准' : '审核'}：${p.id}；提交人 ${p.by}`);
      W.toast(route.initialStatus === W.APPROVAL_WAITING ? '已重新提交核准' : '已重新提交审核');
    });
  }
  function approvalForm(id, action) {
    const p = W.get('purchases', id);
    const mt = W.get('materials', p.mid);
    const review = action.startsWith('review');
    const pass = action.endsWith('pass');
    if (review && !W.canReviewPurchase(p)) { W.toast('该申领单未分配给当前审核人'); return; }
    if (!review && !W.canApprovePurchase(p)) { W.toast('该申领单未分配给当前核准人'); return; }
    const reviewOnly = review && p.approvalMode === W.APPROVAL_MODE_REVIEW_ONLY;
    const title = review ? (pass ? (reviewOnly ? '申领审核（仅审核模式）' : '申领一级审核') : '申领审核驳回') : (pass ? '申领最终核准' : '申领核准驳回');
    const routeText = p.approvalMode === W.APPROVAL_MODE_DIRECT_APPROVE
      ? `直接核准：${p.approverName || '未配置'}`
      : p.approvalMode === W.APPROVAL_MODE_REVIEW_ONLY
        ? `仅审核：${p.reviewerName || '未配置'}`
        : `审核：${p.reviewerName || '未配置'} → 核准：${p.approverName || '未配置'}`;
    openModal(modalShell(title, `
      <p>物料：<b>${W.esc(mt ? mt.name : '?')}</b> · 数量 ${W.fmtQty(p.qty)} · 申请人 ${W.esc(p.by || '')}</p>
      <p class="muted">审批路由快照：${W.esc(routeText)}</p>
      <div class="frow"><label style="flex:1">${pass ? '审批意见（可选）' : '驳回原因 *'}<textarea id="approvalNote" rows="3" style="width:100%"></textarea></label></div>
    `, `<button class="btn" onclick="closeModal()">取消</button><button class="btn ${pass ? 'pri' : 'danger'}" id="approvalSave">${pass ? '确认' : '确认驳回'}</button>`));
    $('#approvalSave').onclick = () => {
      const note = $('#approvalNote').value.trim();
      if (!pass && !note) { W.toast('驳回必须填写原因'); return; }
      const at = W.nowStr();
      if (review && pass) {
        if (reviewOnly) {
          W.upsert('purchases', {
            id, approvalStatus: W.APPROVAL_APPROVED, reviewedBy: W.me().name, reviewedAt: at,
            reviewComment: note, approvedBy: W.me().name, approvedAt: at,
            approvalComment: note || '仅审核流程完成，无需核准', rejectedBy: '', rejectedAt: '', rejectionReason: ''
          }, `申领仅审核流程通过并完成：${p.id}；审核人 ${W.me().name}`);
        } else {
          W.upsert('purchases', { id, approvalStatus: W.APPROVAL_WAITING, reviewedBy: W.me().name, reviewedAt: at, reviewComment: note, rejectedBy: '', rejectedAt: '', rejectionReason: '' }, `申领一级审核通过：${p.id}；审核人 ${W.me().name}`);
        }
      } else if (review && !pass) {
        W.upsert('purchases', { id, approvalStatus: W.APPROVAL_REJECTED, reviewedBy: W.me().name, reviewedAt: at, reviewComment: note, rejectedBy: W.me().name, rejectedAt: at, rejectionReason: note }, `申领审核驳回：${p.id}；审核人 ${W.me().name}；原因 ${note}`);
      } else if (!review && pass) {
        W.upsert('purchases', { id, approvalStatus: W.APPROVAL_APPROVED, approvedBy: W.me().name, approvedAt: at, approvalComment: note, rejectedBy: '', rejectedAt: '', rejectionReason: '' }, `申领最终核准：${p.id}；核准人 ${W.me().name}${p.approvalMode === W.APPROVAL_MODE_DIRECT_APPROVE ? '；直接核准' : ''}`);
      } else {
        W.upsert('purchases', { id, approvalStatus: W.APPROVAL_REJECTED, rejectedBy: W.me().name, rejectedAt: at, rejectionReason: note, approvalComment: note }, `申领核准驳回：${p.id}；核准人 ${W.me().name}；原因 ${note}`);
      }
      closeModal();
      W.toast(pass ? '审批完成' : '已驳回');
    };
  }

  function batchApprovalForm(action) {
    const selectedIds = [...document.querySelectorAll('[data-batch-id]:checked')].map(input => input.dataset.batchId);
    const selected = selectedIds.map(id => W.get('purchases', id)).filter(Boolean);
    const eligible = selected.filter(purchase => {
      const status = W.purchaseApprovalStatus(purchase);
      if (action === 'review-pass') return status === W.APPROVAL_PENDING && W.canReviewPurchase(purchase);
      if (action === 'approve-pass') return status === W.APPROVAL_WAITING && W.canApprovePurchase(purchase);
      return (status === W.APPROVAL_PENDING && W.canReviewPurchase(purchase))
        || (status === W.APPROVAL_WAITING && W.canApprovePurchase(purchase));
    });
    if (!eligible.length) { W.toast('请先勾选当前身份可处理的待审批单据'); return; }
    const pass = action !== 'reject';
    const title = action === 'review-pass' ? '批量审核通过'
      : action === 'approve-pass' ? '批量核准通过' : '批量退回申领';
    const preview = eligible.slice(0, 8).map(purchase => {
      const material = W.get('materials', purchase.mid);
      return `<div class="logline">${W.esc(purchase.date || '')} · ${W.esc(material ? material.name : '（已删物料）')} · ${W.fmtQty(purchase.qty)} · ${W.esc(purchase.by || '')}</div>`;
    }).join('');
    openModal(modalShell(title, `
      <p>已选择 <b>${eligible.length}</b> 条可处理单据${selected.length > eligible.length ? `；另有 ${selected.length - eligible.length} 条无权限或状态已变化，将自动跳过` : ''}。</p>
      <div class="twrap" style="max-height:220px;margin:8px 0">${preview}${eligible.length > 8 ? `<p class="muted">其余 ${eligible.length - 8} 条未逐条展示</p>` : ''}</div>
      <div class="frow"><label style="flex:1">${pass ? '审批意见（可选，应用到本次全部单据）' : '退回原因 *（应用到本次全部单据）'}<textarea id="batchApprovalNote" rows="3" style="width:100%"></textarea></label></div>
      <p class="muted">系统会逐条重新校验审批权限和当前状态；已变化的单据会跳过并写入结果。</p>
    `, `<button class="btn" onclick="closeModal()">取消</button><button class="btn ${pass ? 'pri' : 'danger'}" id="batchApprovalSave">${pass ? '确认通过' : '确认批量退回'}</button>`));
    $('#batchApprovalSave').onclick = () => {
      const note = $('#batchApprovalNote').value.trim();
      if (!pass && !note) { W.toast('退回必须填写原因'); return; }
      const at = W.nowStr();
      let ok = 0, skipped = 0, failed = 0;
      const errors = [];
      eligible.forEach(original => {
        const purchase = W.get('purchases', original.id);
        const status = purchase ? W.purchaseApprovalStatus(purchase) : '';
        const canProcess = purchase && (
          (action === 'review-pass' && status === W.APPROVAL_PENDING && W.canReviewPurchase(purchase))
          || (action === 'approve-pass' && status === W.APPROVAL_WAITING && W.canApprovePurchase(purchase))
          || (action === 'reject' && ((status === W.APPROVAL_PENDING && W.canReviewPurchase(purchase)) || (status === W.APPROVAL_WAITING && W.canApprovePurchase(purchase))))
        );
        if (!canProcess) {
          skipped += 1;
          errors.push(`${original.id}：状态已变化或当前身份无权处理，已跳过`);
          return;
        }
        try {
          if (action === 'review-pass') {
            if (purchase.approvalMode === W.APPROVAL_MODE_REVIEW_ONLY) {
              W.upsert('purchases', {
                id: purchase.id, approvalStatus: W.APPROVAL_APPROVED, reviewedBy: W.me().name, reviewedAt: at,
                reviewComment: note, approvedBy: W.me().name, approvedAt: at,
                approvalComment: note || '仅审核流程完成，无需核准', rejectedBy: '', rejectedAt: '', rejectionReason: ''
              }, `批量审核通过并完成：${purchase.id}；审核人 ${W.me().name}`);
            } else {
              W.upsert('purchases', {
                id: purchase.id, approvalStatus: W.APPROVAL_WAITING, reviewedBy: W.me().name, reviewedAt: at,
                reviewComment: note, rejectedBy: '', rejectedAt: '', rejectionReason: ''
              }, `批量审核通过：${purchase.id}；审核人 ${W.me().name}`);
            }
          } else if (action === 'approve-pass') {
            W.upsert('purchases', {
              id: purchase.id, approvalStatus: W.APPROVAL_APPROVED, approvedBy: W.me().name, approvedAt: at,
              approvalComment: note, rejectedBy: '', rejectedAt: '', rejectionReason: ''
            }, `批量最终核准：${purchase.id}；核准人 ${W.me().name}`);
          } else if (status === W.APPROVAL_PENDING) {
            W.upsert('purchases', {
              id: purchase.id, approvalStatus: W.APPROVAL_REJECTED, reviewedBy: W.me().name, reviewedAt: at,
              reviewComment: note, rejectedBy: W.me().name, rejectedAt: at, rejectionReason: note
            }, `批量审核退回：${purchase.id}；原因 ${note}`);
          } else {
            W.upsert('purchases', {
              id: purchase.id, approvalStatus: W.APPROVAL_REJECTED, rejectedBy: W.me().name, rejectedAt: at,
              rejectionReason: note, approvalComment: note
            }, `批量核准退回：${purchase.id}；原因 ${note}`);
          }
          ok += 1;
        } catch (error) {
          failed += 1;
          errors.push(`${purchase.id}：${error.message || '处理失败'}`);
        }
      });
      const actionText = action === 'review-pass' ? '批量审核通过' : action === 'approve-pass' ? '批量核准通过' : '批量退回';
      W.logOp('批量审批', 'purchases', '', `${actionText}：成功 ${ok}，跳过 ${skipped}，失败 ${failed}`);
      W.saveState();
      W.renderAll();
      openModal(modalShell(`✅ ${actionText}结果`, `
        <p>成功 <b class="tag green">${ok}</b> · 跳过 <b class="tag ${skipped ? 'yellow' : 'gray'}">${skipped}</b> · 失败 <b class="tag ${failed ? 'red' : 'gray'}">${failed}</b></p>
        ${errors.length ? `<div class="twrap" style="max-height:240px;margin-top:8px">${errors.map(error => `<div class="logline">${W.esc(error)}</div>`).join('')}</div>` : '<p class="muted">所选单据已全部处理。</p>'}
      `, '<button class="btn pri" onclick="closeModal()">完成</button>'));
      W.toast(`${actionText}完成：成功 ${ok}，跳过 ${skipped}`);
    };
  }
  function purchaseForm(id) {
    if (id) W.markEdit('purchases', id);
    const p = id ? W.get('purchases', id) : { mid: '', qty: '', date: W.today(), purpose: '', dest: '', dept: '', requestSource: 'OA请购' };
    if (id && !canEditPurchase(p)) { W.toast('该申领单当前状态不允许修改'); return; }
    const submitter = id ? W.submitterMemberFor(p) : W.currentMember();
    const route = W.resolveApprovalRoute(submitter);
    const routeText = route.ok
      ? route.mode === W.APPROVAL_MODE_DIRECT_APPROVE
        ? `直接核准：${route.approver.name}（跳过审核）`
        : route.mode === W.APPROVAL_MODE_REVIEW_ONLY
          ? `仅审核：${route.reviewer.name}（审核通过后完成）`
          : `审核：${route.reviewer.name} → 核准：${route.approver.name}`
      : route.message;
    const opts = W.list('materials').map(mt => `<option value="${mt.id}" ${p.mid === mt.id ? 'selected' : ''}>${W.esc(mt.name)}${mt.spec ? '（' + W.esc(mt.spec) + '）' : ''}</option>`).join('');
    if (!W.list('materials').length) { W.toast('请先在「物料档案」新增物料'); return; }
    openModal(modalShell(id ? '✏️ 编辑申领' : '🛒 申领登记', `
      <div class="frow">
        <label>物料 *<select id="fMid">${opts}</select></label>
        <label>申领数量 *<input id="fQty" type="number" min="0" step="any" value="${W.esc(p.qty)}"></label>
        <label>申领日期 *<input id="fDate" type="date" value="${W.esc(p.date)}"></label>
      </div>
      <div class="frow">
        <label style="flex:1">用途说明<input id="fPurpose" style="width:100%" value="${W.esc(p.purpose)}"></label>
        <label style="flex:1">使用去向<input id="fDest" style="width:100%" value="${W.esc(p.dest)}"></label>
        <label style="flex:1">申请部门<select id="fDept" style="width:100%"><option value="">— 未选择 —</option>${W.DEPTS.map(d0 => `<option ${p.dept === d0 ? 'selected' : ''}>${W.esc(d0)}</option>`).join('')}</select></label>
        <label style="flex:1">请购来源<select id="fSource">${['OA请购','行政请购','其他'].map(source => `<option ${W.purchaseRequestSource(p) === source ? 'selected' : ''}>${source}</option>`).join('')}</select></label>
      </div>
      <div class="note ${route.ok ? 'info' : 'err'}"><b>${route.ok ? '自动审批路由' : '无法提交'}</b><br>${W.esc(routeText)}${route.ok ? `<br><span class="muted">提交后按当前成员名单固化到申领单，后续调整名单不影响在途单据。</span>` : `<br><span class="muted">请管理员 ${W.esc(W.systemAdminLabel())} 在成员名单中补充本人的审核人 / 核准人配置。</span>`}</div>
      <p class="muted">${route.ok && route.initialStatus === W.APPROVAL_WAITING ? '保存后直接进入「待核准」；核准完成后才能登记到货。' : '保存后申领单进入「待审核」；审核通过后按审批模式进入「待核准」或直接完成，已核准后才能登记到货。'}</p>
    `, `<button class="btn" onclick="closeModal()">取消</button><button class="btn pri" id="fSave">${route.ok && route.initialStatus === W.APPROVAL_WAITING ? '保存并提交核准' : '保存并提交审核'}</button>`));
    $('#fSave').onclick = () => {
      if (!route.ok) { W.toast(route.message); return; }
      const qty = W.num($('#fQty').value);
      if (qty <= 0) { W.toast('申领数量必须大于 0'); return; }
      const mid = $('#fMid').value, mt = W.get('materials', mid);
      W.upsert('purchases', {
        id, mid, qty, qtyRaw: '', date: $('#fDate').value || W.today(), dateRaw: '', purpose: $('#fPurpose').value.trim(), dest: $('#fDest').value.trim(), dept: $('#fDept').value, requestSource: $('#fSource').value,
        ...W.approvalRouteSnapshot(route, submitter),
        approvalStatus: route.initialStatus, reviewedBy: '', reviewedAt: '', reviewComment: '',
        approvedBy: '', approvedAt: '', approvalComment: '', rejectedBy: '', rejectedAt: '', rejectionReason: ''
      }, `申领 ${mt ? mt.name : ''} ×${W.fmtQty(qty)}`);
      closeModal(); W.toast(route.initialStatus === W.APPROVAL_WAITING ? '已提交核准' : '已提交审核');
    };
  }

  /* ================= 到货 & 签收 ================= */
  function purchaseRemainingQty(purchase) {
    const arrived = W.arrivalsOf(purchase.id).reduce((sum, arrival) => sum + W.num(arrival.arrQty), 0);
    return Math.max(0, W.num(purchase.qty) - arrived);
  }

  function arrivalPurchaseContext(purchase) {
    const text = value => String(value == null ? '' : value).trim() || '—';
    const stationLocation = [...new Set([
      purchase && purchase.areaStation,
      purchase && purchase.location,
      purchase && purchase.detailedLocation
    ].map(value => String(value == null ? '' : value).trim()).filter(Boolean))].join(' / ') || '—';
    return [
      ['申请课级单位', text(purchase && purchase.oaRequestUnit)],
      ['项目', text(purchase && purchase.project)],
      ['项目阶段', text(purchase && purchase.projectStage)],
      ['详细工站地点', stationLocation]
    ];
  }

  function arrivalContextCells(purchase) {
    return arrivalPurchaseContext(purchase)
      .map(([, value]) => `<td title="${W.esc(value)}"><div class="arrival-context-cell">${W.esc(value)}</div></td>`)
      .join('');
  }

  function renderArrivals() {
    const pane = $('#pane-arrivals');
    const editable = W.canEditFlow();
    const month = FILTER.arr || 'all';
    const pendingPurchases = editable
      ? W.list('purchases')
        .filter(purchase => W.inScope('purchases', purchase))
        .filter(purchase => W.purchaseApprovalStatus(purchase) === W.APPROVAL_APPROVED)
        .filter(purchase => purchaseRemainingQty(purchase) > 0)
        .sort((a, b) => String(b.approvedAt || b.date).localeCompare(String(a.approvedAt || a.date)))
      : [];
    const pendingRows = pendingPurchases.map(purchase => {
      const material = W.get('materials', purchase.mid);
      const arrived = W.arrivalsOf(purchase.id).reduce((sum, arrival) => sum + W.num(arrival.arrQty), 0);
      return `<tr><td><label class="batch-check" title="选择后批量登记到货"><input type="checkbox" data-arrival-pick="${purchase.id}" aria-label="选择${W.esc(material ? material.name : '申领单')}批量登记到货"></label></td><td>${W.esc(purchase.date)}</td><td><b>${W.esc(material ? material.name : '（已删物料）')}</b>${material && material.spec ? '<br><span class="muted">' + W.esc(material.spec) + '</span>' : ''}</td>${arrivalContextCells(purchase)}<td class="num-cell">${W.fmtQty(purchase.qty)}</td><td class="num-cell">${W.fmtQty(arrived)}</td><td class="num-cell"><b>${W.fmtQty(purchaseRemainingQty(purchase))}</b></td><td>${W.esc(purchase.by || '—')}</td><td>${W.esc(purchase.approvedBy || purchase.approverName || '—')}</td><td><button class="btn sm pri" data-arrival-link="${purchase.id}">登记到货</button></td></tr>`;
    }).join('') || '<tr><td colspan="13" class="empty">暂无已核准待关联到货的申领单</td></tr>';
    const items = W.list('arrivals').filter(a => W.inMonth(a.arrDate, month)).sort((a, b) => String(b.arrDate).localeCompare(String(a.arrDate)));
    const rows = items.map(a => {
      const mt = W.get('materials', a.mid);
      const p = W.get('purchases', a.pid);
      const rc = W.receiptOf(a.id);
      const disp = W.dispatchedOf(a.id);
      const available = rc ? Math.max(0, W.num(rc.recvQty) - disp) : 0;
      const recvTag = rc ? `<span class="tag green">已签收 ${W.fmtQty(rc.recvQty)}</span>` : `<span class="tag yellow">待签收</span>`;
      return `<tr><td><label class="batch-check" title="选择后批量操作"><input type="checkbox" data-receipt-pick="${a.id}" data-has-receipt="${rc ? '1' : '0'}" data-available="${available}" aria-label="选择${W.esc(mt ? mt.name : '到货记录')}"></label></td><td>${W.esc(a.arrDate)}</td><td>${W.esc(mt ? mt.name : '（已删物料）')}</td><td>${p ? W.esc(p.date) + ' 申领' + W.fmtQty(p.qty) : '—'}</td>${arrivalContextCells(p)}<td>${W.fmtQty(a.arrQty)}</td><td>${W.fmtQty(disp)}</td><td>${recvTag}<br><span class="muted">${rc ? W.esc(rc.recvBy) + ' ' + W.esc(rc.recvAt || '') : ''}</span></td>
        <td>${editable && !rc ? `<button class="btn sm pri" data-recv="${a.id}">签收</button> ` : ''}${editable ? `<button class="btn sm" data-edit="${a.id}">编辑</button> <button class="btn sm danger" data-del="${a.id}">删除</button>` : ''}</td></tr>`;
    }).join('') || `<tr><td colspan="12" class="empty">暂无到货记录</td></tr>`;
    pane.innerHTML = `<div class="card"><h3>📌 已核准待关联到货
      <span class="sp muted">审批完成后自动带出，可勾选多条批量登记到货</span>
      ${editable ? '<button class="btn sm" id="btnBatchArrival" disabled>批量登记到货 <span id="arrivalPickCount">0</span></button>' : ''}
      </h3>
      <div class="twrap" style="max-height:34vh"><table><thead><tr><th><input type="checkbox" id="arrivalSelectAll" aria-label="全选已核准待关联到货"></th><th>申领日期</th><th>物料</th><th>申请课级单位</th><th>项目</th><th>项目阶段</th><th>详细工站地点</th><th>申领数量</th><th>已到货</th><th>剩余可到货</th><th>申请人</th><th>核准人</th><th>操作</th></tr></thead><tbody>${pendingRows}</tbody></table></div></div>
      <div class="card"><h3>🚚 到货登记 & 实收签收
      <span class="sp">
        <input type="month" id="arrMonth" value="${month === 'all' ? W.thisMonth() : month}">
        <button class="btn sm" id="arrAll">全部月份</button>
        ${editable ? '<button class="btn sm" id="btnBatchReceipt" disabled>批量签收 <span id="receiptPickCount">0</span></button>' : ''}
        ${editable ? '<button class="btn sm" id="btnBatchDispatch" disabled>批量下发 <span id="dispatchPickCount">0</span></button>' : ''}
        ${editable ? '<button class="btn pri sm" id="btnAddArrival">＋ 到货登记</button>' : ''}
      </span></h3>
      <div class="twrap"><table><thead><tr><th><input type="checkbox" id="receiptSelectAll" aria-label="全选到货签收记录"></th><th>到货日期</th><th>物料</th><th>关联申领</th><th>申请课级单位</th><th>项目</th><th>项目阶段</th><th>详细工站地点</th><th>到货数量</th><th>已分发</th><th>签收状态</th><th>操作</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
    $('#arrMonth').onchange = e => { FILTER.arr = e.target.value || 'all'; W.renderAll(); };
    $('#arrAll').onclick = () => { FILTER.arr = 'all'; W.renderAll(); };
    const add = $('#btnAddArrival');
    if (add) add.onclick = () => arrivalForm(null);
    const arrivalPicks = [...pane.querySelectorAll('[data-arrival-pick]')];
    const arrivalSelectAll = $('#arrivalSelectAll');
    const batchArrivalButton = $('#btnBatchArrival');
    const arrivalPickCount = $('#arrivalPickCount');
    const selectedArrivalPids = () => [...pane.querySelectorAll('[data-arrival-pick]:checked')].map(input => input.dataset.arrivalPick);
    const refreshArrivalPicks = () => {
      const count = selectedArrivalPids().length;
      if (arrivalPickCount) arrivalPickCount.textContent = String(count);
      if (batchArrivalButton) batchArrivalButton.disabled = count === 0;
      if (arrivalSelectAll) {
        arrivalSelectAll.disabled = arrivalPicks.length === 0;
        arrivalSelectAll.checked = count > 0 && count === arrivalPicks.length;
        arrivalSelectAll.indeterminate = count > 0 && count < arrivalPicks.length;
      }
    };
    if (arrivalSelectAll) arrivalSelectAll.onchange = () => {
      arrivalPicks.forEach(input => { input.checked = arrivalSelectAll.checked; });
      refreshArrivalPicks();
    };
    arrivalPicks.forEach(input => { input.onchange = refreshArrivalPicks; });
    refreshArrivalPicks();
    if (batchArrivalButton) batchArrivalButton.onclick = () => batchArrivalForm(selectedArrivalPids());
    const receiptPicks = [...pane.querySelectorAll('[data-receipt-pick]')];
    const receiptSelectAll = $('#receiptSelectAll');
    const selectedReceiptRecords = () => receiptPicks.filter(input => input.checked).map(input => ({
      id: input.dataset.receiptPick,
      hasReceipt: input.dataset.hasReceipt === '1',
      available: W.num(input.dataset.available)
    }));
    const refreshReceiptPicks = () => {
      const selected = selectedReceiptRecords();
      const count = selected.length;
      const receiptCount = selected.filter(item => !item.hasReceipt).length;
      const dispatchCount = selected.filter(item => item.hasReceipt && item.available > 0).length;
      if ($('#receiptPickCount')) $('#receiptPickCount').textContent = String(count);
      if ($('#dispatchPickCount')) $('#dispatchPickCount').textContent = String(dispatchCount);
      if ($('#btnBatchReceipt')) $('#btnBatchReceipt').disabled = receiptCount === 0;
      if ($('#btnBatchDispatch')) $('#btnBatchDispatch').disabled = dispatchCount === 0;
      if (receiptSelectAll) {
        receiptSelectAll.disabled = receiptPicks.length === 0;
        receiptSelectAll.checked = count > 0 && count === receiptPicks.length;
        receiptSelectAll.indeterminate = count > 0 && count < receiptPicks.length;
      }
    };
    if (receiptSelectAll) receiptSelectAll.onchange = () => {
      receiptPicks.forEach(input => { input.checked = receiptSelectAll.checked; });
      refreshReceiptPicks();
    };
    receiptPicks.forEach(input => { input.onchange = refreshReceiptPicks; });
    refreshReceiptPicks();
    if ($('#btnBatchReceipt')) $('#btnBatchReceipt').onclick = () => batchReceiptForm(selectedReceiptRecords().filter(item => !item.hasReceipt).map(item => item.id));
    if ($('#btnBatchDispatch')) $('#btnBatchDispatch').onclick = () => dispatchForm(null, selectedReceiptRecords().filter(item => item.hasReceipt && item.available > 0).map(item => item.id));
    pane.querySelectorAll('[data-arrival-link]').forEach(button => button.onclick = () => arrivalForm(null, button.dataset.arrivalLink));
    pane.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => arrivalForm(b.dataset.edit));
    pane.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      if (confirm('确认删除该到货记录？')) W.remove('arrivals', b.dataset.del, '删除到货记录');
    });
    pane.querySelectorAll('[data-recv]').forEach(b => b.onclick = () => recvForm(b.dataset.recv));
  }
  function arrivalForm(id, presetPid = '') {
    if (id) W.markEdit('arrivals', id);
    const a = id ? W.get('arrivals', id) : { pid: presetPid, arrQty: '', arrDate: W.today() };
    const purchases = W.list('purchases')
      .filter(p => W.purchaseApprovalStatus(p) === W.APPROVAL_APPROVED)
      .filter(p => id || p.id === presetPid || purchaseRemainingQty(p) > 0)
      .sort((x, y) => String(y.date).localeCompare(String(x.date)));
    if (!purchases.length) { W.toast('没有已完成审核和核准的申领单，不能登记到货'); return; }
    const selectedPid = a.pid || (purchases[0] && purchases[0].id) || '';
    const selectedPurchase = W.get('purchases', selectedPid);
    const selectedRemaining = selectedPurchase ? purchaseRemainingQty(selectedPurchase) : 0;
    const suggestedQty = a.arrQty || (presetPid ? selectedRemaining : '');
    const opts = purchases.map(p => {
      const mt = W.get('materials', p.mid);
      const arrived = W.arrivalsOf(p.id).reduce((sum, arrival) => sum + W.num(arrival.arrQty), 0);
      return `<option value="${p.id}" ${selectedPid === p.id ? 'selected' : ''}>${W.esc(p.date)} ${W.esc(mt ? mt.name : '?')} · 申领${W.fmtQty(p.qty)} · 已到${W.fmtQty(arrived)} · 剩余${W.fmtQty(purchaseRemainingQty(p))}</option>`;
    }).join('');
    openModal(modalShell(id ? '✏️ 编辑到货' : '🚚 到货登记', `
      <div class="frow">
        <label>关联申领单 *<select id="fPid">${opts}</select></label>
        <label>实际到货数量 *<input id="fArrQty" type="number" min="0" step="any" value="${W.esc(suggestedQty)}"></label>
        <label>到货日期 *<input id="fArrDate" type="date" value="${W.esc(a.arrDate)}"></label>
      </div>
      <div class="note info" id="arrivalLinkInfo"></div>
      <p class="muted">一单申领可分批多次到货；到货后由审核员或核准员在本页「签收」。</p>
    `, `<button class="btn" onclick="closeModal()">取消</button><button class="btn pri" id="fSave">保存</button>`), '960px');
    function refreshArrivalLink() {
      const pid = $('#fPid').value;
      const purchase = W.get('purchases', pid);
      const material = purchase ? W.get('materials', purchase.mid) : null;
      const currentArrived = purchase ? W.arrivalsOf(purchase.id).reduce((sum, arrival) => sum + W.num(arrival.arrQty), 0) : 0;
      const editingQty = id && purchase && a.pid === purchase.id ? W.num(a.arrQty) : 0;
      const remaining = purchase ? Math.max(0, W.num(purchase.qty) - currentArrived + editingQty) : 0;
      const contextHtml = arrivalPurchaseContext(purchase).map(([label, value]) =>
        `<div><span class="muted">${W.esc(label)}</span><br><b>${W.esc(value)}</b></div>`
      ).join('');
      $('#arrivalLinkInfo').innerHTML = purchase
        ? `<div>已自动关联：<b>${W.esc(material ? material.name : '（已删物料）')}</b> · 申领数量 ${W.fmtQty(purchase.qty)} · 已到货 ${W.fmtQty(currentArrived)} · 可登记 ${W.fmtQty(remaining)}</div><div class="arrival-context-grid">${contextHtml}</div>`
        : '未找到关联申领单';
      const qtyInput = $('#fArrQty');
      qtyInput.max = String(remaining);
      if (!id) qtyInput.value = String(remaining);
    }
    $('#fPid').onchange = refreshArrivalLink;
    refreshArrivalLink();
    $('#fSave').onclick = () => {
      const qty = W.num($('#fArrQty').value);
      if (qty <= 0) { W.toast('到货数量必须大于 0'); return; }
      const pid = $('#fPid').value, p = W.get('purchases', pid);
      W.upsert('arrivals', { id, pid, mid: p ? p.mid : '', arrQty: qty, arrDate: $('#fArrDate').value || W.today() }, `到货 ${W.fmtQty(qty)}`);
      closeModal(); W.renderAll(); W.toast('已保存');
    };
  }

  function batchArrivalForm(presetPids = []) {
    const purchases = presetPids
      .map(pid => W.get('purchases', pid))
      .filter(purchase => purchase && W.purchaseApprovalStatus(purchase) === W.APPROVAL_APPROVED && purchaseRemainingQty(purchase) > 0);
    if (!purchases.length) { W.toast('请先勾选可登记到货的已核准申领单'); return; }
    const rows = purchases.map(purchase => {
      const material = W.get('materials', purchase.mid);
      const remaining = purchaseRemainingQty(purchase);
      const [requestUnit, project, projectStage, stationLocation] = arrivalPurchaseContext(purchase).map(([, value]) => value);
      return `<tr><td><b>${W.esc(material ? material.name : '（已删物料）')}</b>${material && material.spec ? '<br><span class="muted">' + W.esc(material.spec) + '</span>' : ''}</td><td>${W.esc(requestUnit)}</td><td>${W.esc(project)}</td><td>${W.esc(projectStage)}</td><td>${W.esc(stationLocation)}</td><td class="num-cell"><b>${W.fmtQty(remaining)}</b></td><td><input type="number" min="0" max="${remaining}" step="any" value="${remaining}" data-arrival-qty="${purchase.id}" data-arrival-available="${remaining}" aria-label="${W.esc(material ? material.name : '物料')}本次到货数量"></td></tr>`;
    }).join('');
    openModal(modalShell('🚚 批量登记到货', `
      <div class="frow"><label>到货日期 *<input id="fBatchArrDate" type="date" value="${W.esc(W.today())}"></label></div>
      <div class="twrap" style="max-height:420px"><table><thead><tr><th>物料</th><th>申请课级单位</th><th>项目</th><th>项目阶段</th><th>详细工站地点</th><th>剩余可到货</th><th>本次到货数量</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="muted">每个申领单会分别生成独立到货记录，默认本次到货数量等于剩余可到货数量，可逐项调整。</p>
    `, `<button class="btn" onclick="closeModal()">取消</button><button class="btn pri" id="fSave">批量保存</button>`), '1100px');
    $('#fSave').onclick = () => {
      const arrDate = $('#fBatchArrDate').value || W.today();
      const selected = [...document.querySelectorAll('#modalBox [data-arrival-qty]')].map(input => ({
        pid: input.dataset.arrivalQty,
        qty: W.num(input.value),
        available: W.num(input.dataset.arrivalAvailable)
      }));
      if (!selected.length) { W.toast('没有可保存的到货记录'); return; }
      for (const item of selected) {
        if (item.qty <= 0) { W.toast('每项到货数量必须大于 0'); return; }
        if (item.qty > item.available) { W.toast('本次到货数量不能超过剩余可到货数量'); return; }
      }
      for (const item of selected) {
        const purchase = W.get('purchases', item.pid);
        W.upsert('arrivals', { pid: item.pid, mid: purchase ? purchase.mid : '', arrQty: item.qty, arrDate }, `批量到货 ${W.fmtQty(item.qty)}`);
      }
      closeModal(); W.renderAll(); W.toast(`已批量登记 ${selected.length} 条到货记录`);
    };
  }
  function batchReceiptForm(presetAids = []) {
    const arrivals = presetAids
      .map(aid => W.get('arrivals', aid))
      .filter(arrival => arrival && !W.receiptOf(arrival.id));
    if (!arrivals.length) { W.toast('请先勾选待签收的到货记录'); return; }
    const rows = arrivals.map(arrival => {
      const material = W.get('materials', arrival.mid);
      return `<tr><td><b>${W.esc(material ? material.name : '（已删物料）')}</b>${material && material.spec ? '<br><span class="muted">' + W.esc(material.spec) + '</span>' : ''}</td><td>${W.esc(arrival.arrDate)}</td><td class="num-cell">${W.fmtQty(arrival.arrQty)}</td><td><input type="number" min="0" max="${W.num(arrival.arrQty)}" step="any" value="${W.num(arrival.arrQty)}" data-receipt-qty="${arrival.id}" data-receipt-max="${W.num(arrival.arrQty)}" aria-label="${W.esc(material ? material.name : '物料')}实收数量"></td></tr>`;
    }).join('');
    openModal(modalShell('✍️ 批量实收签收', `
      <p>签收人：<b>${W.esc(W.me().name || '—')}</b>。系统将按当前时间分别为每条到货记录生成签收结果。</p>
      <div class="twrap" style="max-height:420px"><table><thead><tr><th>物料</th><th>到货日期</th><th>到货数量</th><th>实收数量</th></tr></thead><tbody>${rows}</tbody></table></div>
    `, `<button class="btn" onclick="closeModal()">取消</button><button class="btn pri" id="fSave">批量确认签收</button>`), '1000px');
    $('#fSave').onclick = () => {
      const values = [...document.querySelectorAll('#modalBox [data-receipt-qty]')].map(input => ({
        aid: input.dataset.receiptQty,
        qty: W.num(input.value),
        max: W.num(input.dataset.receiptMax)
      }));
      for (const item of values) {
        if (item.qty <= 0) { W.toast('每项实收数量必须大于 0'); return; }
        if (item.qty > item.max) { W.toast('实收数量不能超过到货数量'); return; }
      }
      const recvBy = W.me().name || '—';
      for (const item of values) {
        W.upsert('receipts', { aid: item.aid, recvQty: item.qty, recvBy, recvAt: W.nowStr() }, `批量签收 ${W.fmtQty(item.qty)}`);
      }
      closeModal(); W.renderAll(); W.toast(`已完成 ${values.length} 条批量签收`);
    };
  }
  function recvForm(aid) {
    const a = W.get('arrivals', aid);
    const mt = W.get('materials', a.mid);
    openModal(modalShell('✍️ 实收签收', `
      <p style="margin-bottom:10px">物料：<b>${W.esc(mt ? mt.name : '?')}</b> · 到货数量 <b>${W.fmtQty(a.arrQty)}</b> · 到货日期 ${W.esc(a.arrDate)}</p>
      <div class="frow">
        <label>实收数量 *<input id="fRecvQty" type="number" min="0" step="any" value="${W.esc(a.arrQty)}"></label>
        <label>签收人<input id="fRecvBy" value="${W.esc(W.me().name || '')}" readonly></label>
      </div>
    `, `<button class="btn" onclick="closeModal()">取消</button><button class="btn pri" id="fSave">确认签收</button>`));
    $('#fSave').onclick = () => {
      const qty = W.num($('#fRecvQty').value);
      if (qty <= 0) { W.toast('实收数量必须大于 0'); return; }
      W.upsert('receipts', { aid, recvQty: qty, recvBy: W.me().name || '—', recvAt: W.nowStr() }, `签收 ${W.fmtQty(qty)}`);
      closeModal(); W.renderAll(); W.toast('签收完成');
    };
  }

  /* ================= 分发 & 领用确认 ================= */
  function dispatchLevelText(level) {
    const names = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
    return `${names[level] || level}级`;
  }
  function renderDispatch() {
    const pane = $('#pane-dispatch');
    const editable = W.canEditFlow();
    const month = FILTER.dsp || 'all';
    const region = FILTER.dspRegion || '';
    let items = W.list('dispatches').filter(d => W.inScope('dispatches', d)).filter(d => W.inMonth(d.at, month));
    if (region) items = items.filter(d => d.region === region);
    items.sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const signableCount = items.filter(d => !W.signoffOf(d.id) && W.canConfirmDispatch(d)).length;
    const rows = items.map(d => {
      const mt = W.get('materials', d.mid);
      const s = W.signoffOf(d.id);
      const sigTag = s ? `<span class="tag green">已确认</span>` : `<span class="tag red">待领用确认</span>`;
      const canOp = W.canOperateRec('dispatches', d);
      const canSign = !s && W.canConfirmDispatch(d);
      const level = W.dispatchLevel(d);
      const levelTag = level === 1 ? 'blue' : level === 2 ? 'green' : 'yellow';
      const parent = d.parentDispatchId ? W.get('dispatches', d.parentDispatchId) : null;
      const childQty = W.dispatchChildQty(d.id);
      const remaining = W.dispatchRemainingQty(d);
      const canContinue = Boolean(s) && remaining > 0 && W.canContinueDispatch(d);
      const pick = canSign ? `<label class="batch-check" title="选择后批量电子签字"><input type="checkbox" data-signoff-pick="${d.id}" aria-label="选择${W.esc(mt ? mt.name : '分发记录')}电子签字"></label>` : '<span class="muted">—</span>';
      const parentText = dispatchParentLabel(d) || '—';
      const regionText = dispatchRegionLabel(d) || '—';
      const parentHint = parent ? `<br><span class="muted">来自 ${W.esc(parent.claimantName || '上级')} · ${W.esc(dispatchScopeText(dispatchParentLabel(parent), dispatchRegionLabel(parent)))}</span>` : '';
      const qtyHint = childQty > 0 ? `<br><span class="muted">已续发 ${W.fmtQty(childQty)} · 余 ${W.fmtQty(remaining)}</span>` : '';
      const actions = [
        canSign ? `<button class="btn sm pri" data-sign="${d.id}">电子签字</button>` : '',
        s && s.sigData ? `<button class="btn sm" data-view="${d.id}">查看电子签名</button>` : '',
        canContinue ? `<button class="btn sm pri" data-continue="${d.id}" title="剩余可继续下发 ${W.fmtQty(remaining)}">继续下发</button>` : '',
        `<button class="btn sm" data-flow="${d.id}">流程</button>`,
        editable ? (canOp ? `<button class="btn sm" data-edit="${d.id}">编辑</button><button class="btn sm danger" data-del="${d.id}">删除</button>` : '<span class="muted">他人单据</span>') : ''
      ].filter(Boolean).join(' ');
      return `<tr data-dispatch-row="${d.id}" data-dispatch-level="${level}"><td>${pick}</td><td>${W.esc(d.at)}</td><td><span class="tag ${levelTag}">${dispatchLevelText(level)}</span>${parentHint}</td><td>${W.esc(mt ? mt.name : '（已删物料）')}</td><td>${W.esc(parentText)}</td><td>${W.esc(regionText)}</td><td>${W.esc(d.claimantName || '—')}</td><td>${W.esc(d.subordinateLeaderName || d.dept || '—')}</td><td>${W.fmtQty(d.qty)}${qtyHint}</td><td>${W.esc(d.byWho)}</td><td>${sigTag}<br><span class="muted">${s ? W.esc(s.signer) + ' ' + W.esc(s.sigAt || '') : ''}</span></td>
        <td class="dispatch-action-cell">${actions}</td></tr>`;
    }).join('') || `<tr><td colspan="12" class="empty">暂无分发记录</td></tr>`;
    pane.innerHTML = `<div class="card"><h3>📤 物料分发 & 领用电子签字确认
      <span class="sp">
        <input type="month" id="dspMonth" value="${month === 'all' ? W.thisMonth() : month}">
        <select id="dspRegion"><option value="">全部区域</option>${W.REGIONS.map(r => `<option value="${r}" ${region === r ? 'selected' : ''}>${W.REGION_LABEL[r]}</option>`).join('')}</select>
        <button class="btn sm" id="dspAll">全部月份</button>
        ${signableCount ? '<button class="btn sm" id="btnBatchSignoff" disabled>批量电子签字 <span id="signoffPickCount">0</span></button>' : ''}
        ${editable ? '<button class="btn pri sm" id="btnAddDispatch">＋ 物料下发</button>' : ''}
      </span></h3>
      <p class="muted">区域领用人可电子确认本区域分配单；签收确认后可继续向下级下发，每一级生成独立分发记录、领用签字与流转留痕。可勾选多条共用一次电子签名。</p>
      <div class="twrap"><table><thead><tr><th><input type="checkbox" id="signoffSelectAll" aria-label="全选可电子签字的分发单"></th><th>分发时间</th><th>层级</th><th>物料</th><th>上级部门</th><th>分发区域</th><th>领用人</th><th>隶属区域负责人</th><th>分发数量</th><th>分发人</th><th>领用确认</th><th>操作</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
    $('#dspMonth').onchange = e => { FILTER.dsp = e.target.value || 'all'; W.renderAll(); };
    $('#dspRegion').onchange = e => { FILTER.dspRegion = e.target.value; W.renderAll(); };
    $('#dspAll').onclick = () => { FILTER.dsp = 'all'; FILTER.dspRegion = ''; W.renderAll(); };
    const add = $('#btnAddDispatch');
    if (add) add.onclick = () => dispatchForm(null);
    const signPicks = [...pane.querySelectorAll('[data-signoff-pick]')];
    const signAll = $('#signoffSelectAll');
    const batchSignButton = $('#btnBatchSignoff');
    const refreshSignPicks = () => {
      const selected = signPicks.filter(input => input.checked).map(input => input.dataset.signoffPick);
      if ($('#signoffPickCount')) $('#signoffPickCount').textContent = String(selected.length);
      if (batchSignButton) batchSignButton.disabled = selected.length === 0;
      if (signAll) {
        signAll.checked = selected.length > 0 && selected.length === signPicks.length;
        signAll.indeterminate = selected.length > 0 && selected.length < signPicks.length;
        signAll.disabled = signPicks.length === 0;
      }
    };
    if (signAll) signAll.onchange = () => {
      signPicks.forEach(input => { input.checked = signAll.checked; });
      refreshSignPicks();
    };
    signPicks.forEach(input => { input.onchange = refreshSignPicks; });
    if (batchSignButton) batchSignButton.onclick = () => batchSignForm(signPicks.filter(input => input.checked).map(input => input.dataset.signoffPick));
    refreshSignPicks();
    pane.querySelectorAll('[data-continue]').forEach(b => b.onclick = () => openDispatchChildForm(b.dataset.continue));
    pane.querySelectorAll('[data-flow]').forEach(b => b.onclick = () => openDispatchFlow(b.dataset.flow));
    pane.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => dispatchForm(b.dataset.edit));
    pane.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      if (confirm('确认删除该分发记录？')) W.remove('dispatches', b.dataset.del, '删除分发记录');
    });
    pane.querySelectorAll('[data-sign]').forEach(b => b.onclick = () => signForm(b.dataset.sign));
    pane.querySelectorAll('[data-view]').forEach(b => b.onclick = () => {
      const s = W.signoffOf(b.dataset.view);
      openModal(modalShell('🖼️ 领用签名', `<p>领用人：<b>${W.esc(s.signer)}</b> · ${W.esc(s.sigAt || '')}</p>${s.sigData ? `<img src="${s.sigData}" alt="签名" style="max-width:100%;border:1px solid var(--line);border-radius:8px">` : '<p class="muted">（姓名确认，无手写笔迹）</p>'}`));
    });
  }
  function claimantOptions(region, selectedId, parentDept) {
    const members = W.membersForDispatchScope(region, parentDept);
    if (!members.length) return `<option value="">${parentDept ? '— 暂无可用领用人 —' : '— 请先选择上级部门 —'}</option>`;
    return members.map(member => `<option value="${member.id}" ${selectedId === member.id ? 'selected' : ''}>${W.esc(member.name)}（${W.esc(member.role)}）</option>`).join('');
  }
  function dispatchParentSelectOptions(selected) {
    const parents = W.dispatchParentDepartments();
    const current = parents.includes(selected) ? selected : '';
    return '<option value="">— 请选择 —</option>' + parents.map(parent => `<option value="${W.esc(parent)}" ${parent === current ? 'selected' : ''}>${W.esc(parent)}</option>`).join('');
  }
  function dispatchRegionSelectOptions(parent, selected) {
    const target = W.dispatchParentDepartments().includes(parent) ? parent : '';
    if (!target) return '<option value="">— 请先选择上级部门 —</option>';
    const regions = W.dispatchRegionsForParent(target);
    if (selected && !regions.includes(selected) && (W.REGION_LABEL[selected] || '')) regions.unshift(selected);
    const preferred = regions.includes(selected) ? selected : '';
    return '<option value="">— 可不选 —</option>' + regions.map(region => `<option value="${W.esc(region)}" ${region === preferred ? 'selected' : ''}>${W.esc(W.REGION_LABEL[region] || region)}</option>`).join('');
  }
  function dispatchRegionBelongsToParent(region, parent) {
    return !String(region || '').trim() || W.dispatchParentOfRegion(region) === parent;
  }
  function dispatchScopeText(parentDept, region) {
    const regionText = region ? (W.REGION_LABEL[region] || region) : '';
    return regionText ? `${parentDept} / ${regionText}` : parentDept;
  }
  function openDispatchChildForm(parentId) {
    const parent = W.get('dispatches', parentId);
    if (!parent) { W.toast('上级分发记录不存在'); return; }
    const parentSignoff = W.signoffOf(parent.id);
    if (!parentSignoff) { W.toast('上级分发尚未签收确认，不能继续下发'); return; }
    const parentDept = String(parent.parentDept || W.dispatchParentOfRegion(parent.region) || '').trim();
    if (parentDept !== 'QC') { W.toast('仅 QC 上级部门的分发支持继续下发'); return; }
    if (!W.canContinueDispatch(parent)) { W.toast('当前身份不能继续下发该记录'); return; }
    const remaining = W.dispatchRemainingQty(parent);
    if (remaining <= 0) { W.toast('该分发数量已全部继续下发'); return; }
    const baseParent = String(parent.parentDept || W.dispatchParentOfRegion(parent.region) || '').trim();
    if (!baseParent) { W.toast('上级分发缺少上级部门，无法继续下发'); return; }
    const parentMaterial = W.get('materials', parent.mid);
    const parentLevel = W.dispatchLevel(parent);
    const childLevel = parentLevel + 1;
    const baseRegion = String(parent.region || '').trim();
    const initialRegion = W.dispatchRegionsForParent(baseParent).includes(baseRegion) ? baseRegion : '';
    const parentScope = dispatchScopeText(baseParent, baseRegion);
    openModal(modalShell(`↳ 继续下发（第${childLevel}级）`, `
      <div class="dispatch-context-panel">
        <div class="dispatch-context-head">当前上级分发：<b>${W.esc(parentMaterial ? parentMaterial.name : '（已删物料）')}</b><span class="muted">${dispatchLevelText(parentLevel)} · ${W.esc(parent.claimantName || '—')} · ${W.esc(parentScope)}</span></div>
        <div class="dispatch-context-grid">
          <div><span class="muted">上级签收人</span><br><b>${W.esc(parent.claimantName || '—')}</b></div>
          <div><span class="muted">上级分发数量</span><br><b>${W.fmtQty(parent.qty)}</b></div>
          <div><span class="muted">已继续下发</span><br><b>${W.fmtQty(W.dispatchChildQty(parent.id))}</b></div>
          <div><span class="muted">剩余可下发</span><br><b>${W.fmtQty(remaining)}</b></div>
          <div><span class="muted">签收人</span><br><b>${W.esc(parentSignoff.signer || parent.claimantName || '—')}</b></div>
          <div><span class="muted">签收时间</span><br><b>${W.esc(parentSignoff.sigAt || '—')}</b></div>
        </div>
      </div>
      <div class="frow">
        <label>上级部门 *<input id="fChildParent" value="${W.esc(baseParent)}" readonly></label>
        <label>分发区域<select id="fChildRegion">${dispatchRegionSelectOptions(baseParent, initialRegion)}</select></label>
        <label>领用人 *<select id="fChildClaimant">${claimantOptions(initialRegion, '', baseParent)}</select></label>
        <label>隶属区域负责人<input id="fChildLeader" placeholder="可手动输入姓名"></label>
        <label>本次下发数量 *<input id="fChildQty" type="number" min="0" max="${remaining}" step="any" value="${W.esc(remaining)}"></label>
        <label>分发时间<input id="fChildAt" value="${W.esc(W.nowStr())}"></label>
      </div>
      <p class="muted">继续下发将生成第 ${childLevel} 级独立分发记录；领用人电子签收后仍可继续往下流转。上级部门继承当前签收部门，分发区域可选。</p>
    `, `<button class="btn" onclick="closeModal()">取消</button><button class="btn pri" id="fChildSave">确认继续下发</button>`), '1100px');
    $('#fChildRegion').onchange = event => {
      $('#fChildClaimant').innerHTML = claimantOptions(event.target.value, '', baseParent);
    };
    $('#fChildSave').onclick = () => {
      const freshParent = W.get('dispatches', parent.id);
      const freshRemaining = W.dispatchRemainingQty(freshParent);
      if (!W.signoffOf(parent.id)) { W.toast('上级分发尚未签收确认，不能继续下发'); return; }
      if (!W.canContinueDispatch(freshParent)) { W.toast('当前身份不能继续下发该记录'); return; }
      if (freshRemaining <= 0) { W.toast('该分发数量已全部继续下发'); return; }
      const qty = W.num($('#fChildQty').value);
      if (qty <= 0) { W.toast('本次下发数量必须大于 0'); return; }
      if (qty > freshRemaining) { W.toast(`本次下发数量不能超过剩余可下发数量 ${W.fmtQty(freshRemaining)}`); return; }
      const region = $('#fChildRegion').value;
      if (!dispatchRegionBelongsToParent(region, baseParent)) { W.toast('分发区域与上级部门不匹配'); return; }
      const claimant = W.memberById($('#fChildClaimant').value);
      if (!claimant) { W.toast('请选择领用人'); return; }
      if (!W.membersForDispatchScope(region, baseParent).some(member => member.id === claimant.id)) { W.toast('领用人不属于该上级部门或分发区域'); return; }
      const at = $('#fChildAt').value || W.nowStr();
      W.upsert('dispatches', {
        aid: parent.aid || '', mid: parent.mid || '', parentDispatchId: parent.id, dispatchLevel: childLevel,
        parentDept: baseParent, region, dept: claimant.dept || '', subordinateLeaderName: $('#fChildLeader').value.trim(),
        qty, at, byWho: W.me().name || '—', claimantId: claimant.id, claimantName: claimant.name
      }, `继续下发（第${childLevel}级）${dispatchScopeText(baseParent, region)} → ${claimant.name} ×${W.fmtQty(qty)}，来源 ${parent.claimantName || '上级'}（${dispatchLevelText(parentLevel)}）`);
      closeModal(); W.renderAll();
      const left = W.dispatchRemainingQty(freshParent);
      W.toast(left > 0 ? `已完成第${childLevel}级继续下发，还剩 ${W.fmtQty(left)} 可继续下发` : `已完成第${childLevel}级继续下发`);
    };
  }
  function openDispatchFlow(did) {
    const current = W.get('dispatches', did);
    if (!current) { W.toast('分发记录不存在'); return; }
    let root = current;
    const ancestors = new Set();
    while (root.parentDispatchId && !ancestors.has(root.id)) {
      ancestors.add(root.id);
      const parent = W.get('dispatches', root.parentDispatchId);
      if (!parent) break;
      root = parent;
    }
    const nodes = [];
    const visited = new Set();
    const walk = (node, depth) => {
      if (!node || visited.has(node.id)) return;
      visited.add(node.id);
      nodes.push({ node, depth });
      W.dispatchChildren(node.id).forEach(child => walk(child, depth + 1));
    };
    walk(root, 0);
    const material = W.get('materials', current.mid);
    const html = nodes.map(({ node, depth }) => {
      const level = W.dispatchLevel(node);
      const signoff = W.signoffOf(node.id);
      const parent = node.parentDispatchId ? W.get('dispatches', node.parentDispatchId) : null;
      const nodeMaterial = W.get('materials', node.mid);
      const parentLabel = dispatchParentLabel(node) || '—';
      const regionLabel = dispatchRegionLabel(node) || '未指定';
      const tagClass = level === 1 ? 'blue' : level === 2 ? 'green' : 'yellow';
      const parentText = parent ? `来自上级：${W.esc(parent.claimantName || '—')}（${W.esc(dispatchScopeText(dispatchParentLabel(parent) || '—', dispatchRegionLabel(parent)))}）` : '起始下发';
      const remaining = W.dispatchRemainingQty(node);
      return `<div class="dispatch-flow-node ${node.id === did ? 'current' : ''}" style="margin-left:${Math.min(depth, 8) * 24}px" data-flow-node="${W.esc(node.id)}" data-flow-level="${level}">
        <div class="dispatch-flow-title"><span class="tag ${tagClass}">${dispatchLevelText(level)}</span> <b>${W.esc(nodeMaterial ? nodeMaterial.name : '（已删物料）')}</b> <span class="muted">${W.esc(node.at || '')}</span></div>
        <div class="dispatch-flow-meta">上级部门：<b>${W.esc(parentLabel)}</b> · 分发区域：<b>${W.esc(regionLabel)}</b> · 领用人：<b>${W.esc(node.claimantName || '—')}</b> · 数量：<b>${W.fmtQty(node.qty)}</b> · 下发人：${W.esc(node.byWho || '—')}</div>
        <div class="dispatch-flow-meta">${signoff ? `<span class="tag green">已签收</span> ${W.esc(signoff.signer || '—')} ${W.esc(signoff.sigAt || '')}` : '<span class="tag red">待签收</span>'} · ${parentText}${node.id === did && remaining > 0 ? ` · 剩余可继续下发 ${W.fmtQty(remaining)}` : ''}</div>
      </div>`;
    }).join('');
    const canContinue = W.canContinueDispatch(current) && W.dispatchRemainingQty(current) > 0;
    openModal(modalShell(`🔗 下发流转记录 · ${W.esc(material ? material.name : '物料')}`, `
      <p class="muted">共 ${nodes.length} 个分发节点，每级均保留独立分发记录、电子签字与操作日志；节点按上下级关系展示。</p>
      <div class="dispatch-flow-tree">${html}</div>
    `, `<button class="btn" onclick="closeModal()">关闭</button>${canContinue ? '<button class="btn pri" id="flowContinue">继续下发</button>' : ''}`), '960px');
    const continueButton = $('#flowContinue');
    if (continueButton) continueButton.onclick = () => { closeModal(); openDispatchChildForm(current.id); };
  }
  function dispatchForm(id, presetAids = []) {
    if (id) return dispatchEditForm(id);
    return dispatchBatchForm(presetAids);
  }
  function dispatchEditForm(id) {
    W.markEdit('dispatches', id);
    const d = id ? W.get('dispatches', id) : { aid: '', parentDept: '', region: '', dept: '', subordinateLeaderName: '', qty: '', at: W.nowStr(), claimantId: '', claimantName: '' };
    const initialParent = String(d.parentDept || W.dispatchParentOfRegion(d.region) || '').trim();
    const initialRegion = String(d.region || '').trim();
    const arrivals = W.list('arrivals')
      .filter(a => W.receiptOf(a.id))
      .sort((x, y) => String(y.arrDate).localeCompare(String(x.arrDate)));
    if (!arrivals.length) { W.toast('请先完成到货批次的实收签收，再进行分发'); return; }
    if (!W.membersForDispatchScope(initialRegion, initialParent).length) { W.toast('当前上级部门或分发区域没有可用的领用人，请先由系统管理员维护成员名单'); return; }
    const opts = arrivals.map(a => {
      const mt = W.get('materials', a.mid);
      const disp = W.dispatchedOf(a.id);
      const rc = W.receiptOf(a.id);
      const avail = W.num(rc.recvQty) - disp;
      return `<option value="${a.id}" ${d.aid === a.id ? 'selected' : ''}>${W.esc(a.arrDate)} ${W.esc(mt ? mt.name : '?')}（已签收 ${W.fmtQty(rc.recvQty)}，可发 ${W.fmtQty(avail)}）</option>`;
    }).join('');
    openModal(modalShell(id ? '✏️ 编辑分发' : '📤 物料下发', `
      <div class="frow">
        <label>选择到货批次 *<select id="fAid">${opts}</select></label>
        <label>上级部门 *<select id="fRegionParent">${dispatchParentSelectOptions(initialParent)}</select></label>
        <label>分发区域<select id="fRegion">${dispatchRegionSelectOptions(initialParent, initialRegion)}</select></label>
        <label>领用人 *<select id="fClaimant">${claimantOptions(initialRegion, d.claimantId, initialParent)}</select></label>
        <label>隶属区域负责人<input id="fSubordinateLeader" value="${W.esc(d.subordinateLeaderName || '')}" placeholder="可手动输入姓名"></label>
        <label>分发数量 *<input id="fQty" type="number" min="0" step="any" value="${W.esc(d.qty)}"></label>
        <label>分发时间<input id="fAt" value="${W.esc(d.at)}"></label>
      </div>
      <div class="dispatch-context-panel" id="dispatchPurchaseContext"></div>
      <p class="muted">上级部门必选，分发区域可选；未选分发区域时，领用人按上级部门范围匹配。下发后由指定领用人确认，区域领用人可确认本区域单据，隶属区域领用人只能确认分配给自己的单据。</p>
    `, `<button class="btn" onclick="closeModal()">取消</button><button class="btn pri" id="fSave">保存</button>`), '1100px');
    function refreshDispatchContext() {
      const arrival = W.get('arrivals', $('#fAid').value);
      const purchase = arrival && arrival.pid ? W.get('purchases', arrival.pid) : null;
      const material = arrival ? W.get('materials', arrival.mid) : null;
      if (!purchase) {
        $('#dispatchPurchaseContext').innerHTML = '<div class="note warn">未找到关联申领单，无法带出申领上下文。</div>';
        return;
      }
      const contextHtml = arrivalPurchaseContext(purchase).map(([label, value]) =>
        `<div><span class="muted">${W.esc(label)}</span><br><b>${W.esc(value)}</b></div>`
      ).join('');
      $('#dispatchPurchaseContext').innerHTML = `<div class="dispatch-context-head">已自动关联申领：<b>${W.esc(material ? material.name : '（已删物料）')}</b><span class="muted">申领日期 ${W.esc(purchase.date)} · 申领数量 ${W.fmtQty(purchase.qty)}</span></div><div class="dispatch-context-grid">${contextHtml}</div>`;
    }
    $('#fAid').onchange = refreshDispatchContext;
    refreshDispatchContext();
    const refreshClaimants = (region, parentDept) => {
      $('#fClaimant').innerHTML = claimantOptions(region, '', parentDept);
    };
    $('#fRegionParent').onchange = e => {
      $('#fRegion').innerHTML = dispatchRegionSelectOptions(e.target.value, '');
      refreshClaimants($('#fRegion').value, e.target.value);
    };
    $('#fRegion').onchange = e => refreshClaimants(e.target.value, $('#fRegionParent').value);
    $('#fSave').onclick = () => {
      const qty = W.num($('#fQty').value);
      if (qty <= 0) { W.toast('分发数量必须大于 0'); return; }
      const childQty = id ? W.dispatchChildQty(id) : 0;
      if (qty < childQty) { W.toast(`分发数量不能小于已继续下发数量 ${W.fmtQty(childQty)}`); return; }
      const aid = $('#fAid').value, a = W.get('arrivals', aid);
      const parent = $('#fRegionParent').value;
      if (!parent) { W.toast('请选择上级部门'); return; }
      const region = $('#fRegion').value;
      if (!dispatchRegionBelongsToParent(region, parent)) { W.toast('分发区域与上级部门不匹配'); return; }
      const claimant = W.memberById($('#fClaimant').value);
      if (!claimant) { W.toast('请选择领用人'); return; }
      if (!W.membersForDispatchScope(region, parent).some(member => member.id === claimant.id)) { W.toast('领用人与上级部门或分发区域不匹配'); return; }
      W.upsert('dispatches', {
        id, aid, mid: a ? a.mid : '', parentDept: parent, parentDispatchId: d.parentDispatchId || '', dispatchLevel: d.dispatchLevel || W.dispatchLevel(d), region,
        dept: claimant.dept || '', subordinateLeaderName: $('#fSubordinateLeader').value.trim(), qty,
        at: $('#fAt').value || W.nowStr(), byWho: W.me().name || '—',
        claimantId: claimant.id, claimantName: claimant.name
      }, `下发 ${dispatchScopeText(parent, region)} ${claimant.name} ${W.fmtQty(qty)}`);
      closeModal(); W.toast('已下发，等待领用人电子签字确认');
    };
  }


  function dispatchBatchForm(presetAids = []) {
    const selectedPreset = new Set(presetAids);
    const arrivals = W.list('arrivals')
      .map(arrival => {
        const receipt = W.receiptOf(arrival.id);
        return receipt ? { arrival, receipt, available: Math.max(0, W.num(receipt.recvQty) - W.dispatchedOf(arrival.id)) } : null;
      })
      .filter(item => item && item.available > 0)
      .sort((a, b) => String(b.arrival.arrDate).localeCompare(String(a.arrival.arrDate)));
    if (!arrivals.length) { W.toast('没有可下发的已签收物料，请先完成到货签收'); return; }
    const rows = arrivals.map(({ arrival, receipt, available }) => {
      const material = W.get('materials', arrival.mid);
      const purchase = arrival.pid ? W.get('purchases', arrival.pid) : null;
      const [requestUnit, project, projectStage, stationLocation] = arrivalPurchaseContext(purchase).map(([, value]) => value);
      const spec = (material && material.spec) || (purchase && purchase.spec) || '';
      const description = (material && material.note) || (purchase && (purchase.description || purchase.note)) || '';
      const checked = selectedPreset.has(arrival.id);
      return `<tr><td><input type="checkbox" data-dispatch-pick="${arrival.id}" data-available="${available}" ${checked ? 'checked' : ''} aria-label="选择${W.esc(material ? material.name : '物料')}下发"></td><td><b>${W.esc(material ? material.name : '（已删物料）')}</b><br><span class="muted">${W.esc(arrival.arrDate)} · 已签收 ${W.fmtQty(receipt.recvQty)} · 已发 ${W.fmtQty(W.dispatchedOf(arrival.id))}</span></td><td><div class="dispatch-spec-cell" title="${W.esc(spec)}">${W.esc(spec || '—')}</div></td><td><div class="dispatch-description-cell" title="${W.esc(description)}">${W.esc(description || '—')}</div></td><td>${W.esc(requestUnit)}</td><td>${W.esc(project)}</td><td>${W.esc(projectStage)}</td><td>${W.esc(stationLocation)}</td><td class="num-cell"><b>${W.fmtQty(available)}</b></td><td><input type="number" min="0" max="${available}" step="any" value="${available}" data-dispatch-qty="${arrival.id}" data-dispatch-available="${available}" ${checked ? '' : 'disabled'} aria-label="${W.esc(material ? material.name : '物料')}本次下发数量"></td></tr>`;
    }).join('');
    openModal(modalShell('📤 批量物料下发', `
      <div class="frow">
        <label>上级部门 *<select id="fDispatchParent">${dispatchParentSelectOptions('')}</select></label>
        <label>分发区域<select id="fDispatchRegion">${dispatchRegionSelectOptions('', '')}</select></label>
        <label>领用人 *<select id="fDispatchClaimant">${claimantOptions('', '', '')}</select></label>
        <label>隶属区域负责人<input id="fDispatchLeader" placeholder="可手动输入姓名"></label>
        <label>分发时间<input id="fDispatchAt" value="${W.esc(W.nowStr())}"></label>
      </div>
      <div class="batch-bar"><span class="batch-title">选择物料</span><span class="batch-count" id="dispatchBatchCount">已选 0 项</span><button class="btn sm" type="button" id="dispatchBatchAll">全选</button></div>
      <div class="twrap" style="max-height:440px"><table class="dispatch-batch-table"><thead><tr><th><input type="checkbox" id="dispatchBatchSelectAll" aria-label="全选可下发物料"></th><th>物料 / 签收信息</th><th>规格型号</th><th>描述</th><th>申请课级单位</th><th>项目</th><th>项目阶段</th><th>详细工站地点</th><th>可发数量</th><th>本次数量</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="muted">上级部门必选，分发区域可选；未选分发区域时，领用人按上级部门范围匹配。每项物料会分别生成独立分发记录，并保留对应申领、到货和签收追溯关系。</p>
    `, `<button class="btn" onclick="closeModal()">取消</button><button class="btn pri" id="fSave">批量下发</button>`), '1520px');
    const picks = [...document.querySelectorAll('#modalBox [data-dispatch-pick]')];
    const refreshPicks = () => {
      let count = 0;
      picks.forEach(pick => {
        const qty = document.querySelector(`#modalBox [data-dispatch-qty="${pick.dataset.dispatchPick}"]`);
        if (qty) qty.disabled = !pick.checked;
        if (pick.checked) count += 1;
      });
      $('#dispatchBatchCount').textContent = `已选 ${count} 项`;
      const all = $('#dispatchBatchSelectAll');
      all.checked = count > 0 && count === picks.length;
      all.indeterminate = count > 0 && count < picks.length;
    };
    picks.forEach(pick => { pick.onchange = refreshPicks; });
    $('#dispatchBatchSelectAll').onchange = event => {
      picks.forEach(pick => { pick.checked = event.target.checked; });
      refreshPicks();
    };
    $('#dispatchBatchAll').onclick = () => {
      picks.forEach(pick => { pick.checked = true; });
      refreshPicks();
    };
    refreshPicks();
    $('#fDispatchParent').onchange = event => {
      const parent = event.target.value;
      $('#fDispatchRegion').innerHTML = dispatchRegionSelectOptions(parent, '');
      $('#fDispatchClaimant').innerHTML = claimantOptions('', '', parent);
    };
    $('#fDispatchRegion').onchange = event => {
      const region = event.target.value;
      const parent = $('#fDispatchParent').value;
      $('#fDispatchClaimant').innerHTML = claimantOptions(region, '', parent);
    };
    $('#fSave').onclick = () => {
      const parent = $('#fDispatchParent').value;
      if (!parent) { W.toast('请选择上级部门'); return; }
      const region = $('#fDispatchRegion').value;
      if (!dispatchRegionBelongsToParent(region, parent)) { W.toast('分发区域与上级部门不匹配'); return; }
      const claimant = W.memberById($('#fDispatchClaimant').value);
      if (!claimant) { W.toast('请选择领用人'); return; }
      if (!W.membersForDispatchScope(region, parent).some(member => member.id === claimant.id)) { W.toast('领用人与上级部门或分发区域不匹配'); return; }
      const selected = [...document.querySelectorAll('#modalBox [data-dispatch-pick]:checked')].map(pick => {
        const qtyInput = document.querySelector(`#modalBox [data-dispatch-qty="${pick.dataset.dispatchPick}"]`);
        return {
          aid: pick.dataset.dispatchPick,
          available: W.num(pick.dataset.available),
          qty: W.num(qtyInput && qtyInput.value)
        };
      });
      if (!selected.length) { W.toast('请至少勾选一项物料'); return; }
      for (const item of selected) {
        if (item.qty <= 0) { W.toast('每项下发数量必须大于 0'); return; }
        if (item.qty > item.available) { W.toast('本次下发数量不能超过可发数量'); return; }
      }
      const at = $('#fDispatchAt').value || W.nowStr();
      const subordinateLeaderName = $('#fDispatchLeader').value.trim();
      for (const item of selected) {
        const arrival = W.get('arrivals', item.aid);
        W.upsert('dispatches', {
          aid: item.aid, mid: arrival ? arrival.mid : '', parentDept: parent, parentDispatchId: '', dispatchLevel: 1, region,
          dept: claimant.dept || '', subordinateLeaderName, qty: item.qty, at, byWho: W.me().name || '—',
          claimantId: claimant.id, claimantName: claimant.name
        }, `批量下发 ${dispatchScopeText(parent, region)} ${claimant.name} ${W.fmtQty(item.qty)}`);
      }
      closeModal(); W.renderAll(); W.toast(`已完成 ${selected.length} 项物料批量下发`);
    };
  }

  /* ---------------- 电子签名板 ---------------- */
  function initializeElectronicSignaturePad() {
    try {
      const canvas = $('#sigCanvas');
      const ctx = canvas.getContext('2d');
      ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111827';
      let drawing = false, lx = 0, ly = 0, drawn = false;
      const pos = event => {
        const rect = canvas.getBoundingClientRect();
        const source = event.touches && event.touches[0] ? event.touches[0] : event;
        return { x: (source.clientX - rect.left) * canvas.width / rect.width, y: (source.clientY - rect.top) * canvas.height / rect.height };
      };
      const down = event => { drawing = true; const point = pos(event); lx = point.x; ly = point.y; event.preventDefault(); };
      const move = event => {
        if (!drawing) return;
        const point = pos(event); drawn = true;
        ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(point.x, point.y); ctx.stroke();
        lx = point.x; ly = point.y; event.preventDefault();
      };
      const up = () => { drawing = false; };
      canvas.addEventListener('mousedown', down); canvas.addEventListener('mousemove', move); canvas.addEventListener('mouseup', up); canvas.addEventListener('mouseleave', up);
      canvas.addEventListener('touchstart', down, { passive: false }); canvas.addEventListener('touchmove', move, { passive: false }); canvas.addEventListener('touchend', up);
      $('#sigClear').onclick = () => { ctx.clearRect(0, 0, canvas.width, canvas.height); drawn = false; };
      return {
        getSignature: () => drawn ? canvas.toDataURL('image/png') : '',
        clear: () => { ctx.clearRect(0, 0, canvas.width, canvas.height); drawn = false; }
      };
    } catch (error) {
      const canvas = $('#sigCanvas'); if (canvas) canvas.style.display = 'none';
      if ($('#sigClear')) $('#sigClear').style.display = 'none';
      if ($('#sigHint')) $('#sigHint').textContent = '（当前环境不支持手写，将以姓名确认留档）';
      return null;
    }
  }

  function signForm(did) {
    const dispatch = W.get('dispatches', did);
    if (!dispatch || W.signoffOf(dispatch.id) || !W.canConfirmDispatch(dispatch)) { W.toast('该分发单当前不可电子签字'); return; }
    const material = W.get('materials', dispatch.mid);
    openModal(modalShell('✍️ 单条电子签字确认', `
      <p style="margin-bottom:10px">物料：<b>${W.esc(material ? material.name : '?')}</b> · 数量 <b>${W.fmtQty(dispatch.qty)}</b> → ${W.esc(dashRegionOf(dispatch))}<br><span class="muted">领用人 ${W.esc(dispatch.claimantName || '未指定')} · 隶属区域负责人 ${W.esc(dispatch.subordinateLeaderName || '未填写')} · 分发时间 ${W.esc(dispatch.at)} · 分发人 ${W.esc(dispatch.byWho)}</span></p>
      <canvas id="sigCanvas" class="sigpad" width="560" height="200" style="width:100%"></canvas>
      <div class="frow" style="margin-top:8px">
        <label>电子签字人 *<input id="fSigner" value="${W.esc(W.me().name || '')}"></label>
        <button class="btn sm" id="sigClear">清除重签</button>
        <span class="muted" id="sigHint">请在上方白框内完成电子签名</span>
      </div>
    `, `<button class="btn" onclick="closeModal()">取消</button><button class="btn pri" id="fSave">确认电子签字</button>`), '900px');
    const pad = initializeElectronicSignaturePad();
    $('#fSave').onclick = () => {
      const signer = $('#fSigner').value.trim();
      if (!signer) { W.toast('请填写电子签字人'); return; }
      const sigData = pad ? pad.getSignature() : '';
      if (pad && !sigData) { W.toast('请先完成电子签名'); return; }
      const sigAt = W.nowStr();
      W.upsert('signoffs', { did, signer, sigData, sigAt }, `电子签字确认 ${dashRegionOf(dispatch)}：${signer}`);
      closeModal(); W.renderAll(); W.toast('电子签字确认完成 ✓');
    };
  }

  function batchSignForm(presetDids = []) {
    const dispatches = presetDids
      .map(did => W.get('dispatches', did))
      .filter(dispatch => dispatch && !W.signoffOf(dispatch.id) && W.canConfirmDispatch(dispatch));
    if (!dispatches.length) { W.toast('请先勾选当前有权电子签字的分发单'); return; }
    const rows = dispatches.map(dispatch => {
      const material = W.get('materials', dispatch.mid);
      return `<tr><td><b>${W.esc(material ? material.name : '（已删物料）')}</b></td><td>${W.esc(dashRegionOf(dispatch))}</td><td>${W.esc(dispatch.claimantName || '—')}</td><td>${W.esc(dispatch.subordinateLeaderName || dispatch.dept || '—')}</td><td class="num-cell">${W.fmtQty(dispatch.qty)}</td><td>${W.esc(dispatch.at)}</td></tr>`;
    }).join('');
    openModal(modalShell('✍️ 批量电子签字确认', `
      <p>共选择 <b>${dispatches.length}</b> 条分发单。一次电子签名将分别写入每条分发记录。</p>
      <div class="twrap" style="max-height:260px"><table><thead><tr><th>物料</th><th>分发区域</th><th>领用人</th><th>隶属区域负责人</th><th>分发数量</th><th>分发时间</th></tr></thead><tbody>${rows}</tbody></table></div>
      <canvas id="sigCanvas" class="sigpad" width="760" height="200" style="width:100%;margin-top:12px"></canvas>
      <div class="frow" style="margin-top:8px">
        <label>电子签字人 *<input id="fSigner" value="${W.esc(W.me().name || '')}"></label>
        <button class="btn sm" id="sigClear">清除重签</button>
        <span class="muted" id="sigHint">请在上方白框内完成电子签名</span>
      </div>
    `, `<button class="btn" onclick="closeModal()">取消</button><button class="btn pri" id="fSave">批量确认电子签字</button>`), '1100px');
    const pad = initializeElectronicSignaturePad();
    $('#fSave').onclick = () => {
      const signer = $('#fSigner').value.trim();
      if (!signer) { W.toast('请填写电子签字人'); return; }
      const sigData = pad ? pad.getSignature() : '';
      if (pad && !sigData) { W.toast('请先完成电子签名'); return; }
      const sigAt = W.nowStr();
      for (const dispatch of dispatches) {
        W.upsert('signoffs', { did: dispatch.id, signer, sigData, sigAt }, `批量电子签字确认 ${dashRegionOf(dispatch)}：${signer}`);
      }
      closeModal(); W.renderAll(); W.toast(`已完成 ${dispatches.length} 条批量电子签字`);
    };
  }

  /* ================= 查询 / 操作日志 ================= */
  function renderQuery() {
    const pane = $('#pane-query');
    const month = FILTER.qry, mat = FILTER.qMat, region = FILTER.qRegion, dept = FILTER.qDept || '', st = FILTER.qStatus;
    const matNames = [...new Set(W.list('materials').map(m => m.name))];
    const sec = FILTER.qTab || 'docs';
    const docsRows = [];
    if (st === '' || st === 'all' || ['待补充', '待审核', '待核准', '已驳回', '待到货'].includes(st)) {
      for (const p of W.list('purchases').filter(record => W.inScope('purchases', record))) {
        const s = W.purchaseStatus(p);
        const deliveryPending = ['已申领未到货', '部分到货'].includes(s);
        const matchesStatus = !st || st === 'all' || s === st || (st === '待到货' && deliveryPending);
        if (!matchesStatus) continue;
        if (!W.inMonth(p.date, month)) continue;
        const mt = W.get('materials', p.mid);
        if (mat && (!mt || mt.name !== mat)) continue;
        if (dept && (p.dept || '') !== dept) continue;
        docsRows.push({ t: '申领', date: p.date, mt: mt ? mt.name : '?', qty: W.fmtQty(p.qty) + '（' + s + '）', region: '—', by: p.by, ref: p });
      }
    }
    if (st === '' || st === '待签收' || st === 'all') {
      for (const a of W.list('arrivals')) {
        const rc = W.receiptOf(a.id);
        const ps = rc ? null : '待签收';
        if (st && st !== 'all' && ps !== st) continue;
        if (st === 'all' && !ps) continue;
        if (!W.inMonth(a.arrDate, month)) continue;
        const mt = W.get('materials', a.mid);
        if (mat && (!mt || mt.name !== mat)) continue;
        docsRows.push({ t: '到货', date: a.arrDate, mt: mt ? mt.name : '?', qty: W.fmtQty(a.arrQty) + (rc ? '（已签收' + W.fmtQty(rc.recvQty) + '）' : '（待签收）'), region: '—', by: rc ? rc.recvBy : a.by, ref: a });
      }
    }
    if (st === '' || st === '待领用确认' || st === 'all') {
      for (const d of W.list('dispatches').filter(record => W.inScope('dispatches', record))) {
        const s = W.signoffOf(d.id);
        const ps = s ? null : '待领用确认';
        if (st && st !== 'all' && ps !== st) continue;
        if (st === 'all' && !ps) continue;
        if (!W.inMonth(d.at, month)) continue;
        const mt = W.get('materials', d.mid);
        if (mat && (!mt || mt.name !== mat)) continue;
        if (region && d.region !== region) continue;
        if (dept && (d.dept || '') !== dept) continue;
        docsRows.push({ t: '分发', date: d.at, mt: mt ? mt.name : '?', qty: W.fmtQty(d.qty) + (s ? '（已确认）' : '（待确认）'), region: dashRegionOf(d), by: s ? s.signer : (d.byWho || ''), ref: d });
      }
    }
    docsRows.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const docHtml = docsRows.slice(0, 400).map(r => `<tr><td><span class="tag ${r.t === '申领' ? 'blue' : r.t === '到货' ? 'yellow' : 'green'}">${r.t}</span></td><td>${W.esc(r.date)}</td><td>${W.esc(r.mt)}</td><td>${r.qty}</td><td>${r.region}</td><td>${W.esc(r.by)}</td></tr>`).join('') || `<tr><td colspan="6" class="empty">无匹配记录</td></tr>`;
    const logs = W.list('logs').sort((a, b) => b.ts - a.ts).slice(0, 200).map(l =>
      `<div class="logline"><span class="t">${W.esc(new Date(l.ts).toLocaleString('zh-CN'))}</span><b>${W.esc(l.by)}</b> ${W.esc(l.action)} <span class="tag gray">${W.esc(l.entity)}</span> ${W.esc(l.detail)}</div>`).join('') || '<p class="empty">暂无操作日志</p>';
    pane.innerHTML = `<div class="card"><h3>🔍 全部记录查询
      <span class="sp">
        <input type="month" id="qMonth" value="${month === 'all' ? W.thisMonth() : month}">
        <select id="qMat"><option value="">全部物料</option>${matNames.map(n => `<option ${mat === n ? 'selected' : ''}>${W.esc(n)}</option>`).join('')}</select>
        <select id="qRegion"><option value="">全部区域</option>${W.REGIONS.map(r => `<option value="${r}" ${region === r ? 'selected' : ''}>${W.REGION_LABEL[r]}</option>`).join('')}</select>
        <select id="qDept"><option value="">全部部门</option>${W.DEPTS.map(d0 => `<option ${dept === d0 ? 'selected' : ''}>${W.esc(d0)}</option>`).join('')}</select>
        <select id="qStatus"><option value="">全部状态</option>${['待补充', '待审核', '待核准', '待到货', '待签收', '待领用确认', '已驳回'].map(s => `<option ${st === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
        <button class="btn sm" id="qAll">全部月份</button>
      </span></h3>
      <div class="twrap"><table><thead><tr><th>类型</th><th>日期</th><th>物料</th><th>数量/状态</th><th>区域</th><th>经手人</th></tr></thead><tbody>${docHtml}</tbody></table></div></div>
      <div class="card"><h3>📜 操作日志 <span class="sp muted">操作人 · 操作时间 · 动作（近 200 条）</span></h3>${logs}</div>`;
    $('#qMonth').onchange = e => { FILTER.qry = e.target.value || 'all'; W.renderAll(); };
    $('#qMat').onchange = e => { FILTER.qMat = e.target.value; W.renderAll(); };
    $('#qRegion').onchange = e => { FILTER.qRegion = e.target.value; W.renderAll(); };
    $('#qDept').onchange = e => { FILTER.qDept = e.target.value; W.renderAll(); };
    $('#qStatus').onchange = e => { FILTER.qStatus = e.target.value; W.renderAll(); };
    $('#qAll').onclick = () => { FILTER.qry = 'all'; W.renderAll(); };
  }

  /* ================= 设置 · 成员 · 导入导出 ================= */
  function renderSettings() {
    const pane = $('#pane-settings');
    const m = W.me();
    const canManageMaterials = W.canManageMaterials();
    const canManageMembers = W.canManageMembers();
    const isAdmin = canManageMaterials;
    const members = W.list('members').sort((a, b) => String(a.name).localeCompare(String(b.name)));

    /* ---- 云端共享：状态条 / 团队概览 / 分享网址（与送测 cloudStatus、cloudTeam、cloudShare 同结构） ---- */
    function connStyle() {
      const online = W.SYNC.mode === 'server';
      return 'margin-top:10px;padding:10px 12px;border-radius:8px;font-size:13px;line-height:1.75;border:1px solid ' +
        (online ? '#bbf7d0' : '#e5e7eb') + ';background:' + (online ? '#f0fdf4' : '#f9fafb');
    }
    function cloudStatusHtml() {
      const S = W.SYNC, sc = W.scopeInfo();
      if (S.mode !== 'server') return '本地模式：数据只存在本机，不与他人同步。填好服务地址后点「保存并连接」即可共享。';
      const c = W.syncCounts(W._getState().data);
      const at = S.lastSyncAt ? new Date(S.lastSyncAt).toLocaleTimeString() : '—';
      /* UI 优化（2026-11-17）：状态条改为「主行 + chips 明细 + 分级提示框」结构，
         替代原先多色文字堆叠；口令未认可只保留一条警示框，不再黄/红重复。 */
      const badge = sc.admin
        ? '<span class="badge">身份：' + W.esc(W.scopeLabel()) + '</span>'
        : '<span class="badge warnbg">身份：' + W.esc(W.scopeLabel()) + '</span>';
      const chips = '<span class="chips">' +
        ['物料 ' + c.materials, '申领 ' + c.purchases, '到货 ' + c.arrivals, '收货 ' + (c.receipts || 0), '分发 ' + c.dispatches, '签字 ' + c.signoffs, '成员 ' + c.members, '日志 ' + (c.logs || 0)]
          .map(x => '<span class="chip">' + x + '</span>').join('') + '</span>';
      let t = '<div>✅ 已连接共享　' + badge + '　最近同步：' + at + '　在线：' + W.esc((S.online || []).join('、') || '—') + '</div>' +
        '<div style="margin-top:6px">' + chips + '</div>';
      const pend = (typeof W.pendingOps === 'function' ? W.pendingOps() : 0);
      t += pend
        ? '<div class="note warn" style="margin-top:8px">⏳ 还有 ' + pend + ' 条改动在排队上传（' + (S.pushing ? '正在发送…' : '稍后自动重试') + '），期间可以继续录入，不会丢。</div>'
        : '<div class="muted" style="margin-top:6px">✔ 所有改动已同步　·　并发录入按「每条记录 + 每个字段」独立合并：改同一单的不同字段两边都保留，改同一字段以更晚提交为准。</div>';
      if (!sc.admin) {
        if (String(W.cloudCfg.adminKey || '').trim()) {
          /* 口令未认可：合并为一条警示框（此前黄/红/灰三行重复表达同一问题） */
          t += '<div class="note warn"><div><b>⚠ 已填管理员口令但服务端未认可</b> — 当前按非管理员处理：物料档案与成员名单只读，此身份下保存的物料/成员会被服务端拒绝并从列表消失。</div>' +
            '<div style="margin-top:4px">多半是口令不对：① 注意<b>大小写</b>　② 复制时可能带了<b>前后空格 / 不可见字符</b>（本版已自动剔除）　③ 服务端口令可能已被人改过。' + (W.adminKeyHint ? W.adminKeyHint() : '') + '</div>' +
            '<div style="margin-top:4px">修复后操作：在口令框内点一下再点别处（或回车）→ 框下方<b>当场显示校验结果</b>；出现「✓ 校验通过」后点「保存并连接」，状态条出现「身份：管理员」即成功。</div></div>';
        }
        else {
          t += '<div class="note info">当前不是管理员：物料档案只读；成员名单仅系统管理员可维护。申领审批按成员名单中的提交人路由，只有被指定的审核人 / 核准人能处理对应待办。</div>';
        }
      }
      if (S.mode === 'server' && !S.lastSyncAt && S.lastError) {
        t += '<div class="note err">✗ 数据尚未成功拉取（最近同步：—）：' + W.esc(S.lastError.detail || '') + ' → 检查服务是否启动后点「立即拉取云端」重试。</div>';
      }
      return t;
    }
    function teamTableHtml() {
      const st = W.teamStats();
      if (!st.total) return '<span class="muted">暂无申领单数据</span>';
      const head = (st.admin || W.canEditFlow())
        ? '团队数据（全员 ' + st.total + ' 单）'
        : '我的数据（' + W.esc(W.me().name || '未设身份') + ' · ' + st.total + ' 单，仅本人录入）';
      const rows = st.rows.map(r => `<tr><td>${W.esc(r.name)}</td><td>${r.n}</td><td>${r.pct.toFixed(1)}%</td></tr>`).join('');
      return `<div style="font-size:13px;font-weight:600;margin-bottom:6px">${head}</div>
        <div class="twrap"><table><thead><tr><th>录入人</th><th>申领单数</th><th>占比</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    }
    function shareHtml() {
      const u = W.shareUrl();
      if (!u) return '本地文件打开时不会自动共享：请把程序部署到一台电脑并启动服务，或用网址打开本页。';
      return '分享网址：<b style="user-select:all">' + W.esc(u) + '</b>　（发到工作群，同事打开即可；管理员填口令后看全员）';
    }
    function scopeBtnHtml() {
      const sc = W.scopeInfo();
      if (!sc.online || sc.admin) return '';
      if (sc.role === '区域领用人') return '<span class="muted" style="align-self:center">视图：本人申领 + 本区域分发</span>';
      if (sc.role === '隶属区域领用人') return '<span class="muted" style="align-self:center">视图：本人申领 + 分配给我的分发</span>';
      return '<span class="muted" style="align-self:center">视图：全部业务台账</span>';
    }
    const memberRows = members.map(x => {
      const supervisor = x.supervisorId ? W.memberById(x.supervisorId) : null;
      const regions = W.memberRegions(x).map(region => W.REGION_LABEL[region] || region).join('、');
      return `<tr><td>${W.esc(x.name)}</td><td>${W.esc(x.username || '—')}</td><td>${W.esc(x.dept || '—')}</td><td>${W.esc(x.role)}</td><td>${regions ? W.esc(regions) : '—'}</td><td>${W.esc(supervisor ? supervisor.name : '—')}</td><td>${x.enabled === false ? '<span class="tag gray">停用</span>' : '<span class="tag green">启用</span>'}</td><td>${W.esc(x.by)}</td>${canManageMembers ? `<td><button class="btn sm" data-editmem="${x.id}">编辑</button> <button class="btn sm danger" data-delmem="${x.id}">删除</button></td>` : ''}</tr>`;
    }).join('') || `<tr><td colspan="9" class="empty">暂无成员${canManageMembers ? '，点击「添加成员」' : ''}</td></tr>`;
    pane.innerHTML = `
      <div class="card"><h3>👤 我的身份</h3>
        <p>当前：<b>${W.esc(m.name || '未设置')}</b> · ${W.esc(m.role || '—')}${m.dept ? ' · ' + W.esc(m.dept) : ''}${W.memberRegions(m).length ? ' · ' + W.esc(W.memberRegions(m).map(region => W.REGION_LABEL[region] || region).join('、')) : ''} <button class="btn sm" id="btnMe">切换身份</button></p>
      </div>
      <div class="card"><h3>👥 成员名单 <span class="sp">${canManageMembers ? '<button class="btn pri sm" id="btnAddMember">＋ 添加成员</button>' : '<span class="muted">仅系统管理员可维护</span>'}</span></h3>
        <div class="twrap"><table><thead><tr><th>姓名</th><th>品集账号</th><th>部门</th><th>角色</th><th>区域</th><th>上级</th><th>状态</th><th>录入人</th>${canManageMembers ? '<th>操作</th>' : ''}</tr></thead><tbody>${memberRows}</tbody></table></div></div>
      <div class="card"><h3>🏢 部门与区域 <span class="sp muted">全公司部门 / 全部区域 · 表单下拉、仪表盘、筛选器的取值来源</span></h3>
        ${canManageMembers ? `
        <div class="frow">
          <label style="flex:1">部门清单（每行一个部门）<textarea id="orgDepts" rows="7" style="width:100%;font-family:inherit">${W.esc(W.DEPTS.join('\n'))}</textarea></label>
          <label style="flex:1">区域清单（每行一个区域）<textarea id="orgRegions" rows="7" style="width:100%;font-family:inherit">${W.esc(W.REGIONS.map(r => W.REGION_LABEL[r] || r).join('\n'))}</textarea></label>
        </div>
        <button class="btn pri sm" id="btnOrgSave">保存清单</button>
        <span class="muted"> 保存后所有下拉与仪表盘区域卡片同步更新；历史记录保留原区域名，删除的项不再出现在新单据中。</span>
        ` : `<p class="muted">部门：${W.esc(W.DEPTS.join('、'))}</p><p class="muted">区域：${W.esc(W.REGIONS.map(r => W.REGION_LABEL[r] || r).join('、'))}（清单由管理员在设置页维护）</p>`}
      </div>
      <div class="card"><h3>📁 共享文件同步（推荐 · 免防火墙） <span class="sp muted">免服务器 · 免端口 · 免放行：用共享文件在电脑之间交换数据</span></h3>
        <p class="muted" style="margin-bottom:8px"><b>为什么不会被防火墙拦</b>：本模式不监听任何端口、不建立任何网络连接——「导出」就是浏览器把数据存成一个文件，「合并导入」就是读入文件做字段级合并，防火墙完全不参与，任何电脑、任何网络策略下都可用。<b>协作节奏</b>：每人把共享包放进共享盘 / 企业微信群 / 邮件 → 大家各自选「共享文件夹」或「共享包文件」→ 点「③ 合并导入」。合并是<b>字段级自动合并</b>：只补不覆盖，同一字段以较新改动为准，删除同步为墓碑不会复活；<b>重复导入同一个包会自动跳过</b>，不会误算。</p>
        <div class="frow">
          <button class="btn pri" id="btnSyncExp">① 导出共享包（全部数据）</button>
          <button class="btn" id="btnSyncExpInc" title="只含上次导出之后的新改动，体积小、流转快；对方合并过你之前的包即可无缝接上">① 导出增量包（仅新改动）</button>
          <label>② 选择共享包文件（可多选）<input type="file" id="syncImpFile" accept=".json,application/json" multiple></label>
          <label>② 或选共享文件夹（合并其中全部 .json）<input type="file" id="syncDirFile" webkitdirectory directory multiple></label>
          <button class="btn pri" id="btnSyncImpRun">③ 合并导入</button>
        </div>
        <div id="syncArea" class="muted">${syncResult || syncDefaultHtml()}</div>
      </div>
      <div class="card"><h3>🔗 云端共享（多人实时） <span class="sp muted">同一地址 · 口令鉴权 · 服务端权限校验 · 实时同步（需服务端在线）</span></h3>
        <p class="muted" style="margin-bottom:8px">申领由申请人提交后按成员名单自动路由：<b>指定审核人</b>执行一级审核，<b>指定核准人</b>执行最终核准；直接核准会跳过审核，仅审核在审核通过后完成。<b>审核员/核准员</b>负责到货、签收和分发；<b>区域领用人</b>确认本区域领用，<b>隶属区域领用人</b>只确认分配给本人的单据；成员名单仅系统管理员（${W.esc(W.systemAdminLabel())}）维护。</p>
        <div class="frow">
          <label style="flex:2 1 220px">服务地址<input id="srvAddr" value="${W.esc(W.SYNC.server)}" placeholder="http://192.168.x.x:8082 或站点网址"></label>
          <label style="flex:1 1 170px">管理员口令<span style="display:flex;gap:4px"><input id="admKey" type="password" value="${W.esc(W.cloudCfg.adminKey)}" placeholder="仅管理员填写" style="flex:1;min-width:0"><button class="btn sm" id="btnEye" title="显示/隐藏口令原文（核对大小写与空格）" style="padding:6px 9px">👁</button></span></label>
          <label style="flex:1 1 130px">我的姓名（录入人）<input id="meName" value="${W.esc(m.name)}" placeholder="填写你的姓名"></label>
          <label style="flex:1 1 170px">自动同步<select id="autoSync">
            <option value="1" ${W.cloudCfg.auto ? 'selected' : ''}>开启（实时推送 + 30 秒兜底）</option>
            <option value="0" ${!W.cloudCfg.auto ? 'selected' : ''}>关闭（仅手动同步）</option>
          </select></label>
        </div>
        <div id="keyCheck" class="muted" style="font-size:12px;min-height:16px;margin:-6px 0 8px"></div>
        <div class="btnrow">
          <button class="btn" id="btnTestConn">测试连接</button>
          <button class="btn pri" id="btnConn">保存并连接</button>
          <span class="spacer"></span>
          ${isAdmin ? '<button class="btn danger" id="btnWipe">管理员清空云端</button>' : ''}
        </div>
        <div class="btnrow" style="margin-bottom:0">
          <button class="btn" id="btnPullNow">立即拉取云端</button>
          <button class="btn" id="btnPushNow">上传本机未同步</button>
          <button class="btn" id="btnLocal">切换本地模式</button>
          ${scopeBtnHtml()}
        </div>
        <div id="connInfo" style="${connStyle()}">${cloudStatusHtml()}</div>
        <div id="teamBox" style="margin-top:12px">${teamTableHtml()}</div>
        <p class="muted" id="shareLine" style="margin-top:10px">${shareHtml()}</p>
        <p class="muted">权限口径：申领申请人提交后按名单自动进入待审核或待核准；只有被指定的审核人 / 核准人能处理对应待办，驳回必须填写原因并写入操作日志；审核员/核准员负责到货、签收和分发；<b>区域领用人</b>确认本区域单据，<b>隶属区域领用人</b>只确认分配给本人的单据；成员名单仅系统管理员（${W.esc(W.systemAdminLabel())}）维护。已核准申领不能由普通用户直接修改。</p></div>
      <div class="card"><h3>💾 数据备份与恢复 <span class="sp muted">自动备份在服务器 data/backup/ 目录</span></h3>
        <div class="frow">
          <button class="btn" id="btnBackup">下载整库备份（store.json）</button>
          <label>恢复文件<input type="file" id="restoreFile" accept=".json"></label>
          <button class="btn danger" id="btnRestore">上传恢复（整库覆盖）</button>
        </div>
        <p class="muted">恢复会把云端数据整体替换，请谨慎操作；恢复前建议先下载一份备份。</p></div>
      <div class="card"><h3>📥 Excel 导入 <span class="sp muted">支持 物料档案 / 申领 / 到货 / 分发 / 成员名单 五张表 · 列可手动映射</span></h3>
        <div class="frow">
          <label>目标表<select id="impTarget"><option value="materials">物料档案</option><option value="purchases">申领记录</option><option value="arrivals">到货记录</option><option value="dispatches">分发记录</option><option value="members">成员名单</option></select></label>
          <label>选择文件<input type="file" id="impFile" accept=".xlsx,.csv"></label>
          <button class="btn" id="btnTemplate">下载空白模板</button>
          <button class="btn pri" id="btnImpPreview">解析并预览</button>
        </div>
        <div id="impArea"></div>
      </div>
      <div class="card"><h3>📤 Excel 导出</h3>
        <div class="frow">
          <button class="btn" id="btnExpAll">导出全部台账（多工作表）</button>
          <button class="btn" id="btnExpCsv">导出 CSV 兜底</button>
        </div></div>`;
    if (W.SYNC.authMode === 'qnexus') {
      const localCard = Array.from(pane.querySelectorAll('.card')).find(card => card.querySelector('#srvAddr'));
      if (localCard) {
        localCard.style.display = 'none';
        localCard.insertAdjacentHTML('beforebegin', `<div class="card"><h3>🔐 品集身份</h3>
          <p><b>${W.esc(m.name || '')}</b>${m.username ? ' · ' + W.esc(m.username) : ''} · ${W.esc(m.role || '')}${m.dept ? ' · ' + W.esc(m.dept) : ''}${m.region ? ' · ' + W.esc(W.REGION_LABEL[m.region] || m.region) : ''}</p>
          <p class="muted">部门、角色、区域、上级和审批路由均从成员名单自动读取，个人不能在应用内修改。</p>
          ${m.memberMatched ? `<p>上级：<b>${W.esc(m.supervisorName || '未配置')}</b></p>` : `<div class="note err"><b>未匹配成员名单，请联系管理员</b><br>当前账号只能查看数据，不能提交申领、审批或领用签字。请联系管理员 ${W.esc(W.systemAdminLabel())} 补建成员档案。</div>`}
          <p>${m.memberMatched ? (W.SYNC.systemAdmin ? '✅ 当前为系统管理员，可维护成员名单及全部业务。' : isAdmin ? '✅ 当前具备管理员权限，可维护物料并处理审批业务。' : '当前为业务角色：按角色提交、审核、核准或确认相关单据。') : '待管理员完成成员名单匹配后才能办理业务。'}</p>
          <a class="btn" href="/apps">返回品集应用中心</a></div>`);
      }
      const restoreButton = $('#btnRestore');
      if (restoreButton && !isAdmin) restoreButton.style.display = 'none';
    }
    $('#btnMe').onclick = showMeModal;
    if (canManageMembers) {
      $('#btnAddMember').onclick = () => memberForm(null);
      pane.querySelectorAll('[data-editmem]').forEach(b => b.onclick = () => memberForm(b.dataset.editmem));
      pane.querySelectorAll('[data-delmem]').forEach(b => b.onclick = () => {
        if (confirm('确认删除该成员？')) W.remove('members', b.dataset.delmem, '删除成员');
      });
    }
    $('#btnOrgSave') && ($('#btnOrgSave').onclick = () => {
      const parse = t => t.split(/\n+/).map(s => s.trim()).filter(Boolean);
      const depts = parse($('#orgDepts').value);
      // 区域：优先沿用已有 id（保证旧记录统计不丢），新增项以名称为 id
      const regions = parse($('#orgRegions').value).map(line => {
        const hit = W.REGIONS.find(id => id === line || (W.REGION_LABEL[id] || '') === line);
        return hit ? { id: hit, label: W.REGION_LABEL[hit] || hit } : { id: line, label: line };
      });
      if (!depts.length || !regions.length) { W.toast('清单不能为空'); return; }
      W.saveOrgCfg(depts, regions);
      W.toast('部门与区域清单已保存');
      renderSettings(); W.renderAll();
    });
    $('#btnTemplate').onclick = downloadTemplate;
    $('#btnImpPreview').onclick = importPreview;
    // 缓存已选文件：同步刷新重渲染后文件选择框会被重建，避免已选文件丢失
    $('#impFile').onchange = e => { impFileCache = (e.target.files && e.target.files[0]) || null; };
    $('#btnExpAll').onclick = exportAll;
    $('#btnExpCsv').onclick = exportCsv;
    $('#btnBackup').onclick = downloadBackup;
    /* ---- 共享文件同步（无服务器 / 免端口 / 免防火墙） ---- */
    const doExport = (mode) => {
      try {
        if (mode === 'inc' && !W.getLastExportAt()) { W.toast('本机还没导出过全量包：第一次请先点「导出共享包（全部数据）」'); return; }
        W.downloadBlob(new TextEncoder().encode(W.syncBundleText({ mode })), W.syncBundleName({ mode }), 'application/json');
        W.markExported();
        const last = W.getLastExportAt();
        W.toast(mode === 'inc' ? '已导出增量包：只含上次导出后的新改动' : '已导出共享包：发给同事或放进共享盘');
        if ($('#syncArea')) $('#syncArea').textContent = '上次导出：' + new Date(last).toLocaleString() + '（之后的新改动可用增量包）';
      } catch (e) { W.toast('导出失败：' + e.message); }
    };
    $('#btnSyncExp').onclick = () => doExport('full');
    $('#btnSyncExpInc').onclick = () => doExport('inc');
    const syncInp = $('#syncImpFile'), syncDir = $('#syncDirFile');
    const showPick = () => {
      const a = $('#syncArea');
      const all = Array.prototype.slice.call((syncInp.files || [])).concat(Array.prototype.slice.call((syncDir.files || [])));
      const jsons = all.filter(f => /\.json$/i.test(f.name));
      if (a && jsons.length) a.textContent = '已选 ' + jsons.length + ' 个 .json：' + jsons.slice(0, 6).map(f => f.name).join('、') + (jsons.length > 6 ? ' 等' : '') + '（点「③ 合并导入」执行）';
    };
    syncInp.onchange = showPick;
    syncDir.onchange = showPick;
    $('#btnSyncImpRun').onclick = async () => {
      /* 缓存的文件优先（重渲染后输入框会被重建，避免已选文件丢失）；文件夹模式自动过滤出 .json */
      let files = Array.prototype.slice.call((syncInp.files || [])).concat(Array.prototype.slice.call((syncDir.files || [])));
      if (!files.length) files = syncFileCache;
      files = files.filter(f => /\.json$/i.test(f.name));
      if (!files.length) { W.toast('请先选共享包文件或共享文件夹'); return; }
      syncFileCache = files;
      const area = $('#syncArea');
      if (area) area.textContent = '正在合并 ' + files.length + ' 个文件…';
      const readOne = f => (typeof f.text === 'function')
        ? f.text()
        : new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result || '')); fr.onerror = () => rej(new Error('读取文件失败')); fr.readAsText(f, 'utf-8'); });
      /* 先全部读入并解析 → 按包内导出时间从旧到新排序 → 依次合并（时间戳合并与顺序无关，排序只为报告清晰） */
      const entries = [];
      for (const f of files) {
        try { entries.push({ name: f.name, txt: await readOne(f) }); }
        catch (e) { entries.push({ name: f.name, err: e.message || '读取失败' }); }
      }
      for (const en of entries) {
        if (en.err) continue;
        try { en.at = Number(JSON.parse(en.txt).exportedAt) || 0; } catch (e) { en.err = '不是有效的 JSON：可能选错了文件，或文件被改坏'; }
      }
      entries.sort((a, b) => (a.at || 0) - (b.at || 0));
      const lines = [];
      let done = 0, dup = 0, fail = 0, addedTotal = 0;
      for (const en of entries) {
        if (en.err) { fail++; lines.push('✗ ' + en.name + '：' + en.err); continue; }
        try {
          const r = W.syncMergeText(en.txt);
          if (r.skipped) { dup++; lines.push('↷ ' + en.name + '（来自 ' + W.esc(r.from || '未知') + '）：重复包，已自动跳过'); continue; }
          done++; addedTotal += r.added;
          lines.push('✓ ' + en.name + '（来自 ' + W.esc(r.from || '未知') + '）：合并后本机 ' + r.after + ' 条，新增 ' + r.added + ' 条');
        } catch (e) { fail++; lines.push('✗ ' + en.name + '：' + e.message); }
      }
      syncResult = lines.join('<br>')
        + '<br><b>结果</b>：成功合并 ' + done + ' · 重复跳过 ' + dup + ' · 失败 ' + fail + (done ? ' · 共新增 ' + addedTotal + ' 条' : '')
        + (fail ? '<br><span style="color:#dc2626">失败文件请确认是本系统导出的 .json 共享包（Excel/备份以外的文件不会合并）</span>'
          : done ? '<br>合并完成：可继续录入，或再导出一份共享包给下一位同事。' : '');
      syncFileCache = [];
      W.toast('合并完成：成功 ' + done + (dup ? ' · 跳过重复 ' + dup : '') + (fail ? ' · 失败 ' + fail : ''));
      renderSettings();
    };
    $('#btnRestore').onclick = restoreBackup;
    /* 连接结果 → 用户可读的诊断文案（与 core.js probeEx 的 reason 对应） */
    function connMsg(x, base) {
      x = x || {};
      const where = x.url || (base ? base.replace(/\/$/, '') + '/api/health' : '');
      const localHit = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(where);
      const oldPort = /:8787(\D|$)/.test(base || '');
      const fixed = oldPort ? '（已把旧端口 8787 自动更正为 8082）' : '';
      if (x.ok) {
        const h = x.health || {};
        return '✓ 连接正常（' + where + '）· 已存 ' + (h.records || 0) + ' 条记录 · 在线 ' + ((h.online || []).join('、') || '—') + fixed;
      }
      if (x.reason === 'empty') return '✗ 地址为空且未探测到服务。请：① 在服务器电脑以管理员运行「一键启动_自动放行防火墙.bat」② 填写地址（看服务器目录下「访问地址.txt」，如 http://192.168.28.5:8082）③ 点「测试连接」确认 ✓ 后再「保存并连接」';
      if (x.reason === 'timeout') return '✗ 连不上 ' + where + '：4 秒无响应（网络不可达）。请依次检查：① 服务器是否用「一键启动_自动放行防火墙.bat」以管理员运行（放行 8082）② 两台电脑是否同一网段 ③ 地址是否为服务器当前 IP（看服务器目录下「访问地址.txt」）';
      if (x.reason === 'refused') return localHit
        ? '✗ 连不上 ' + where + '：连接被拒绝。本机直连也被拒 → 服务未启动。请在服务器电脑以管理员运行「一键启动_自动放行防火墙.bat」，然后本机浏览器访问 http://localhost:8082/api/health 自检（应返回 {"ok":true}）'
        : '✗ 连不上 ' + where + '：连接被拒绝。服务未启动或端口不对：① 确认服务器已启动且端口为 8082 ② 若服务器本机 localhost 能打开而这里被拒，多为地址写错（看「访问地址.txt」取当前 IP）' + fixed;
      if (x.reason === 'badreply') return '✗ ' + where + ' 有响应但不是物资申领与消耗追溯 V1.2.55服务（核对地址与端口是否指向别的程序）' + fixed;
      return '✗ 连不上 ' + where + '（' + (x.detail || x.reason || 'HTTP 异常') + '）' + fixed;
    }
    /* 读取输入框地址：升级旧端口并把结果写回输入框（用户可见纠正） */
    function readAddr() {
      const inp = $('#srvAddr');
      const fixed = W.upgradeLegacyPort(inp.value.trim());
      if (fixed !== inp.value.trim()) inp.value = fixed;
      return fixed;
    }
    /* 口令可见切换：核对大小写与前后空格时必须能看到原文（UI 优化 2026-11-17） */
    const eyeBtn = $('#btnEye');
    if (eyeBtn) eyeBtn.onclick = () => {
      const k = $('#admKey');
      k.type = k.type === 'password' ? 'text' : 'password';
      eyeBtn.style.background = k.type === 'text' ? '#eff6ff' : '';
      eyeBtn.style.borderColor = k.type === 'text' ? '#93c5fd' : '';
    };
    /* 口令即时校验（修复 2026-11-17）：失焦 / 回车当场问服务端「这个口令认不认」，
       不再等「保存并连接」之后才从状态条降级提示里反推。 */
    const runKeyCheck = async (auto) => {
      const box = $('#keyCheck');
      const k = ($('#admKey').value || '');
      if (!k.trim()) { box.textContent = ''; box.style.color = ''; return; }
      const base = readAddr().replace(/\/$/, '');
      if (!base) { box.textContent = '先填服务地址再校验口令'; box.style.color = '#92400e'; return; }
      box.textContent = '口令校验中…';
      box.style.color = '';
      const j = await W.verifyAdminKey(base, k);
      if (!j || !j.ok) {
        box.textContent = '✗ 无法校验：' + (j ? j.detail : '网络错误') + '（服务是否启动？）';
        box.style.color = '#b91c1c';
        return;
      }
      if (j.isAdmin) {
        box.textContent = '✓ 管理员口令校验通过 — 点「保存并连接」后生效' + (auto ? '（回车可直接连接）' : '');
        box.style.color = '#166534';
        if (j.adminKeySource) W.SYNC.adminKeySource = j.adminKeySource;
      } else {
        let why = '口令不匹配（服务端' + (j.adminKeySource === 'default' ? '使用默认口令' : '口令为自定义，需找启动服务的人核对') + '）';
        if (j.hadInvisible) why += '；已自动剔除口令里的不可见字符（常见于从微信/文档复制）';
        if (j.hadFullWidth) why += '；检测到全角字符（中文输入法易把 - 打成 －），已按转换后重试仍不匹配';
        why += '。注意大小写；服务端口令默认 wuzhi-admin-2026（config.json / 环境变量可改）。';
        box.textContent = '✗ ' + why;
        box.style.color = '#b91c1c';
      }
    };
    const admKeyInput = $('#admKey');
    if (admKeyInput) {
      admKeyInput.addEventListener('blur', () => { runKeyCheck(true); });
      admKeyInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); runKeyCheck(false).then(() => $('#btnConn').click()); } });
    }
    $('#btnTestConn').onclick = async () => {
      const base = readAddr().replace(/\/$/, '');
      const info = $('#connInfo');
      if (!base) { info.textContent = connMsg({ reason: 'empty' }); return; }
      info.textContent = '测试中…（最长 4 秒）';
      const x = await W.probeEx(base);
      info.textContent = connMsg(x, base);
      /* 顺带把已填的口令一并校验（修复 2026-11-17）：测试连接不再只测连通性 */
      if (x.ok && ($('#admKey').value || '').trim()) runKeyCheck(false);
    };
    $('#btnConn').onclick = async () => {
      const typedName = ($('#meName') && $('#meName').value || '').trim();
      W.cloudCfg.adminKey = W.normKey($('#admKey').value);
      W.saveCloudCfg();
      const info = $('#connInfo');
      let base = readAddr();
      /* 地址为空 → 自动探测候选（保存过的地址 / 同源 / 本机 8082），命中即填入并连接 */
      if (!base) {
        info.textContent = '地址为空，正在自动探测候选地址…（最长约 16 秒）';
        const det = await W.autoDetect();
        if (!det.ok) {
          info.textContent = connMsg({ reason: 'empty' });
          W.toast('连接失败：未探测到服务，请先启动服务器（详见提示）');
          return;
        }
        base = det.base;
        $('#srvAddr').value = base;
        W.toast('已自动识别服务器地址：' + base);
      }
      info.textContent = '连接中…（最长 4 秒）';
      const ok = await W.switchMode('server', base);
      if (ok) {
        /* 填了姓名就一并保存，并按新身份重拉一次（身份参与服务端权限判定） */
        if (typedName && typedName !== W.me().name) {
          const m0 = W.me();
          W.setMe(typedName, m0.role || '', m0.region || '');
          await W.pullStore(true).catch(() => { });
        }
        /* 修复（2026-11-17）：连接成功 ≠ 口令校验通过。填了口令但服务端未认可时必须明确警告，
           不能再笼统提示「已连接共享（管理员）」（此前 scopeLabel 用本机角色，口令错了也显示管理员）。
           UI 优化：toast 只做简短提示，详细排查指引统一放在下方状态条，避免三处重复。 */
        if (W.cloudCfg.adminKey && !W.SYNC.admin) {
          W.toast('⚠ 已连接，但管理员口令未通过服务端校验（详见下方提示）', 4200);
        } else if (W.cloudCfg.adminKey && W.SYNC.admin) {
          W.toast('✓ 已连接共享，管理员口令校验通过');
        } else {
          W.toast('已连接共享（' + W.scopeLabel() + '）');
        }
        renderSettings();
      }
      else {
        const x = W.SYNC.lastError || { reason: 'unknown' };
        W.toast('连接失败：' + (x.detail || x.reason || '请先用「测试连接」查看原因'));
        info.textContent = connMsg(x, base);
      }
    };
    $('#btnLocal').onclick = async () => { await W.switchMode('local'); W.toast('已切换本地模式'); renderSettings(); };
    /* ---- 自动同步 / 我的姓名 / 立即拉取 / 上传未同步 / 视图范围（对齐送测同名按钮） ---- */
    $('#autoSync').onchange = e => {
      W.cloudCfg.auto = e.target.value === '1' ? 1 : 0;
      W.saveCloudCfg(); W.startAutoSync();
      W.toast(W.cloudCfg.auto ? '已开启自动同步（实时推送 + 30 秒兜底拉取）' : '已关闭自动同步（可手动点「立即拉取云端」）');
    };
    $('#meName').onchange = e => {
      const nm = e.target.value.trim(), m0 = W.me();
      W.setMe(nm, m0.role || '', m0.region || '');
      W.toast('姓名已保存：' + (nm || '未设身份'));
      renderSettings();
    };
    $('#btnPullNow').onclick = async () => {
      const info = $('#connInfo');
      if (W.SYNC.mode !== 'server') { info.textContent = '尚未连接共享，请先点「保存并连接」'; return; }
      info.textContent = '正在拉取云端数据…';
      try { await W.pullStore(true); W.toast('已拉取云端最新数据'); renderSettings(); }
      catch (e) { info.textContent = '拉取失败：' + e.message + '（数据仍在本机，网络恢复后点「上传本机未同步」补传）'; }
    };
    $('#btnPushNow').onclick = async () => {
      const info = $('#connInfo');
      if (W.SYNC.mode !== 'server') { info.textContent = '尚未连接共享，无法上传'; return; }
      try { const had = await W.pushPending(); W.toast(had ? '已上传本机未同步的改动' : '本机没有待上传的改动'); renderSettings(); }
      catch (e) { W.toast('上传失败：' + e.message); }
    };
    const wipeBtn = $('#btnWipe');
    if (wipeBtn) wipeBtn.onclick = async () => {
      if (!confirm('⚠️ 将清空云端服务器上的全部数据（物料/申领/到货/分发/签字/成员/日志），且不可恢复！所有同事下次同步会一并清掉。确定继续？')) return;
      try { await W.wipeCloud(); W.toast('云端数据已清空'); renderSettings(); }
      catch (e) { W.toast('清空失败：' + e.message); }
    };
  }

  function memberForm(id) {
    if (!W.canManageMembers()) { W.toast('成员名单仅系统管理员可维护'); return; }
    if (id) W.markEdit('members', id);
    const x = id ? W.get('members', id) : {
      name: '', username: '', role: '区域领用人', region: '', dept: '', enabled: true,
      supervisorId: '', approvalMode: '', reviewerId: '', approverId: ''
    };
    const selectedRegions = W.memberRegions(x);
    function supervisorCovers(member, regions) {
      const own = W.memberRegions(member);
      return regions.length > 0 && regions.every(region => own.includes(region));
    }
    function supervisors(regions, selected) {
      return W.list('members').filter(member => member.enabled !== false && member.role === '区域领用人' && member.id !== id && supervisorCovers(member, regions))
        .sort((a, b) => String(a.name).localeCompare(String(b.name)))
        .map(member => `<option value="${member.id}" ${selected === member.id ? 'selected' : ''}>${W.esc(member.name)}（${W.memberRegions(member).map(region => W.REGION_LABEL[region] || region).join('、')}）</option>`).join('');
    }
    function reviewerOptions(selected) {
      return W.list('members').filter(member => member.enabled !== false && member.role === '审核员')
        .sort((a, b) => String(a.name).localeCompare(String(b.name)))
        .map(member => `<option value="${member.id}" ${selected === member.id ? 'selected' : ''}>${W.esc(member.name)}${member.username ? '（' + W.esc(member.username) + '）' : ''}</option>`).join('');
    }
    function approverOptions(selected) {
      return W.list('members').filter(member => member.enabled !== false && member.role === '核准员')
        .sort((a, b) => String(a.name).localeCompare(String(b.name)))
        .map(member => `<option value="${member.id}" ${selected === member.id ? 'selected' : ''}>${W.esc(member.name)}${member.username ? '（' + W.esc(member.username) + '）' : ''}</option>`).join('');
    }
    openModal(modalShell(id ? '✏️ 编辑成员' : '＋ 添加成员', `
      <div class="frow">
        <label>姓名 *<input id="fName" value="${W.esc(x.name)}"></label>
        <label>品集账号<input id="fUsername" value="${W.esc(x.username || '')}" placeholder="用于匹配品集登录账号"></label>
        <label>部门<select id="fDept"><option value="">— 未选择 —</option>${W.DEPTS.map(d0 => `<option ${x.dept === d0 ? 'selected' : ''}>${W.esc(d0)}</option>`).join('')}</select></label>
        <label>角色<select id="fRole">${W.ROLES.map(r => `<option ${x.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
        <label class="member-region-select">区域（可多选）<select id="fRegions" multiple size="5">${W.REGIONS.map(r => `<option value="${r}" ${selectedRegions.includes(r) ? 'selected' : ''}>${W.REGION_LABEL[r]}</option>`).join('')}</select></label>
        <label>状态<select id="fEnabled"><option value="true" ${x.enabled !== false ? 'selected' : ''}>启用</option><option value="false" ${x.enabled === false ? 'selected' : ''}>停用</option></select></label>
        <label id="supervisorRow">上级区域领用人 *<select id="fSupervisor"><option value="">— 请选择 —</option>${supervisors(selectedRegions, x.supervisorId)}</select></label>
      </div>
      <div class="frow" style="margin-top:10px">
        <label>审批模式<select id="fApprovalMode"><option value="">— 未配置（不可提交申领）—</option>${Object.entries(W.APPROVAL_MODE_LABELS).map(([value, label]) => `<option value="${value}" ${x.approvalMode === value ? 'selected' : ''}>${W.esc(label)}</option>`).join('')}</select></label>
        <label id="reviewerRow">指定审核人<select id="fReviewer"><option value="">— 请选择审核员 —</option>${reviewerOptions(x.reviewerId)}</select></label>
        <label id="approverRow">指定核准人<select id="fApprover"><option value="">— 请选择核准员 —</option>${approverOptions(x.approverId)}</select></label>
      </div>
      <p class="muted">审批路由以本表为准：两级审批会先到指定审核人，再到指定核准人；直接核准会跳过审核；仅审核在审核通过后完成。区域支持多选；隶属区域领用人必须选择能覆盖本人全部区域的区域领用人作为上级。</p>
    `, `<button class="btn" onclick="closeModal()">取消</button><button class="btn pri" id="fSave">保存</button>`));
    function refreshSupervisor() {
      const role = $('#fRole').value;
      const regions = [...$('#fRegions').selectedOptions].map(option => option.value);
      const subordinate = role === '隶属区域领用人';
      $('#supervisorRow').style.display = subordinate ? '' : 'none';
      if (subordinate) $('#fSupervisor').innerHTML = `<option value="">— 请选择 —</option>${supervisors(regions, '')}`;
    }
    $('#fRole').onchange = refreshSupervisor;
    $('#fRegions').onchange = refreshSupervisor;
    function refreshApprovalRoute() {
      const mode = $('#fApprovalMode').value;
      const needsReviewer = mode === W.APPROVAL_MODE_TWO_STEP || mode === W.APPROVAL_MODE_REVIEW_ONLY;
      const needsApprover = mode === W.APPROVAL_MODE_TWO_STEP || mode === W.APPROVAL_MODE_DIRECT_APPROVE;
      $('#reviewerRow').style.display = needsReviewer ? '' : 'none';
      $('#approverRow').style.display = needsApprover ? '' : 'none';
    }
    $('#fApprovalMode').onchange = refreshApprovalRoute;
    refreshSupervisor();
    refreshApprovalRoute();
    $('#fSave').onclick = () => {
      const name = $('#fName').value.trim();
      const role = $('#fRole').value;
      const regions = [...$('#fRegions').selectedOptions].map(option => option.value);
      const region = regions[0] || '';
      const supervisorId = role === '隶属区域领用人' ? $('#fSupervisor').value : '';
      const approvalMode = $('#fApprovalMode').value;
      const reviewerId = approvalMode === W.APPROVAL_MODE_TWO_STEP || approvalMode === W.APPROVAL_MODE_REVIEW_ONLY ? $('#fReviewer').value : '';
      const approverId = approvalMode === W.APPROVAL_MODE_TWO_STEP || approvalMode === W.APPROVAL_MODE_DIRECT_APPROVE ? $('#fApprover').value : '';
      if (!name) { W.toast('姓名必填'); return; }
      if (['区域领用人', '隶属区域领用人'].includes(role) && !regions.length) { W.toast('该角色必须至少选择一个所属区域'); return; }
      if (role === '隶属区域领用人' && !supervisorId) { W.toast('请选择上级区域领用人'); return; }
      if (approvalMode && !reviewerId && !approverId) { W.toast('请为审批模式选择对应审批人'); return; }
      if ((approvalMode === W.APPROVAL_MODE_TWO_STEP || approvalMode === W.APPROVAL_MODE_REVIEW_ONLY) && !reviewerId) { W.toast('请选择指定审核人'); return; }
      if ((approvalMode === W.APPROVAL_MODE_TWO_STEP || approvalMode === W.APPROVAL_MODE_DIRECT_APPROVE) && !approverId) { W.toast('请选择指定核准人'); return; }
      W.upsert('members', {
        id, name, username: $('#fUsername').value.trim().toLowerCase(), role, region, regions,
        dept: $('#fDept').value, supervisorId, enabled: $('#fEnabled').value === 'true',
        approvalMode, reviewerId, approverId
      }, `成员：${name}（${role}）`);
      closeModal(); W.toast('成员已保存');
    };
  }

  /* ---------------- 物料档案 · OA 模板导入导出 ---------------- */
  const OA_XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  /* 导出：Sheet1 = OA请购提报 V1.0 格式（严格复刻模板样式），Sheet2 = 物料档案全字段快照 */
  async function oaExportBytes() {
    const mats = W.list('materials').slice().sort((a, b) => String(a.code || '').localeCompare(String(b.code || '')));
    const oaRows = mats.map((mt, i) => {
      const st = W.stockOf(mt.id);
      const row = new Array(34).fill('');
      row[0] = i + 1;                        // 序号
      row[9] = mt.category || '';            // 物品类型
      row[10] = mt.code || '';               // 存货编码
      row[11] = mt.name;                     // 存货名称
      row[12] = mt.spec || '';               // 规格型号
      row[13] = mt.note || '';               // 描述（对物品详细解释）
      row[14] = mt.unit || '';               // 单位
      row[16] = Number(st.remain) || 0;      // 现有数量 = 剩余库存
      row[26] = mt.category || '';           // 物品分类（模治具/设备/耗材…）
      return row;
    });
    const archiveHeaders = ['存货编码', '物料名称', '规格型号', '单位', '物品分类', '安全库存', '实收累计', '已领用', '剩余库存', '预估可用(天)', '备注'];
    const archiveRows = mats.map(mt => {
      const st = W.stockOf(mt.id), dl = W.daysLeftOf(mt.id);
      return [mt.code || '', mt.name, mt.spec || '', mt.unit || '', mt.category || '',
        W.num(mt.safe) || '', st.recvTotal, st.usedTotal, st.remain, dl.days == null ? '' : dl.days, mt.note || ''];
    });
    return W.xlsxBuildOA({ headers: OA_HEADERS, oaRows: oaRows, archiveHeaders: archiveHeaders, archiveRows: archiveRows });
  }

  async function oaExport() {
    try {
      const bytes = await oaExportBytes();
      W.downloadBlob(bytes, '物料档案_OA请购提报V1.0格式_' + W.today().replace(/-/g, '') + '.xlsx', OA_XLSX_MIME);
      W.toast('已按 OA 模板格式导出');
    } catch (e) { W.toast('导出失败：' + e.message); }
  }

  /* 解析：自动识别 OA 模板（34 列）或系统档案表头；返回分类计划（不落库）。bytes: Uint8Array */
  async function oaImportPlan(bytes) {
    const sheets = await W.xlsxRead(bytes);
    const norm = h => String(h || '').replace(/\s+/g, '');
    let pick = null;
    for (const [name, rows] of importSheetEntries(sheets)) {
      if (!rows || !rows.length) continue;
      const hs = rows[0].map(norm);
      if (hs.includes('存货编码') && (hs.includes('存货名称') || hs.includes('物料名称'))) { pick = { name: name, rows: rows }; break; }
    }
    if (!pick) {
      const [first, firstRows] = activeImportSheet(sheets);
      if (!first) throw new Error('文件里没有可见工作表');
      pick = { name: first, rows: firstRows || [] };
    }
    const rows = pick.rows || [];
    if (rows.length < 2) return { pickName: pick.name, headers: [], mapping: {}, plan: { add: [], upd: [], conflict: [], skip: 0, empty: true } };
    const headers = rows[0].map(h => String(h || '').trim());
    const mapping = W.guessMapping(headers, 'materials');
    if (mapping.name == null && mapping.code == null) throw new Error('未识别表头：需要「存货编码」或「存货名称」列');
    const classify = mp => {
      const plan = { add: [], upd: [], conflict: [], skip: 0 };
      const gv = (r, f) => mp[f] != null ? String(r[mp[f]] == null ? '' : r[mp[f]]).trim() : '';
      const materials = W.list('materials');
      rows.slice(1).forEach((r, index) => {
        const code = gv(r, 'code'), name = gv(r, 'name');
        if ((!code && !name) || name === '存货名称' || name === '物料名称') { plan.skip++; return; }
        const match = W.materialImportMatch(materials, code, name);
        if (match.status === 'conflict') {
          plan.conflict.push({ lineNo: index + 2, code, name, reason: match.reason });
          return;
        }
        const rec = { code: code, name: name || code, spec: gv(r, 'spec'), unit: gv(r, 'unit'), category: gv(r, 'category'), note: gv(r, 'note') };
        const safeRaw = gv(r, 'safe');
        if (safeRaw !== '' && W.num(safeRaw) > 0) rec.safe = W.num(safeRaw);
        if (match.material) plan.upd.push({ id: match.material.id, name: match.material.name, rec: rec }); else plan.add.push({ rec: rec });
      });
      return plan;
    };
    return { pickName: pick.name, headers: headers, mapping: mapping, plan: classify(mapping), classify: classify };
  }

  /* 导入 UI：弹窗展示列映射 + 新增/更新统计，可改映射后重算，确认后落库 */
  async function oaImport(file) {
    let res;
    try { res = await oaImportPlan(new Uint8Array(await file.arrayBuffer())); }
    catch (e) { W.toast('导入失败：' + e.message); return; }
    if (res.plan.empty) { W.toast('「' + res.pickName + '」没有数据行'); return; }
    const mapDesc = { code: '存货编码', name: '存货名称', spec: '规格型号', unit: '单位', category: '物品分类', safe: '安全库存', note: '描述/备注' };
    const mapping = Object.assign({}, res.mapping);
    const opts = () => '<option value="-1">— 未映射 —</option>' + res.headers.map((h, i) => '<option value="' + i + '">' + W.esc(h || '列' + (i + 1)) + '</option>').join('');
    const mapGrid = () => Object.entries(mapDesc).map(([f, lb]) =>
      '<span class="h">' + lb + '</span><select data-mf="' + f + '">' + opts() + '</select>').join('');
    openModal(modalShell('⬆ 导入 OA 模板 · ' + W.esc(res.pickName), `
      <div class="imp-grid">${mapGrid()}</div>
      <p id="oaImpSummary"></p>
      <p class="muted">同时按「存货编码 + 存货名称」精确核对已有物料：两项同时一致才更新；名称相同但编码不同按新增处理；编码相同但名称不同列为冲突、不会覆盖原物料。</p>
    `, '<button class="btn" onclick="closeModal()">取消</button><button class="btn pri" id="oaImpGo">确认导入</button>'));
    const summary = () => {
      const plan = res.classify(mapping);
      const conflicts = plan.conflict && plan.conflict.length ? ` · <b class="tag red">冲突 ${plan.conflict.length}</b>` : '';
      $('#oaImpSummary').innerHTML = '识别数据行：<b>' + (plan.add.length + plan.upd.length + (plan.conflict ? plan.conflict.length : 0)) + '</b> 条（<b>新增 ' + plan.add.length + '</b> · <b>更新 ' + plan.upd.length + '</b>' + conflicts + '），空行/示例行跳过 ' + plan.skip + ' 条。';
      return plan;
    };
    document.querySelectorAll('[data-mf]').forEach(sel => {
      if (mapping[sel.dataset.mf] != null) sel.value = mapping[sel.dataset.mf];
      sel.onchange = () => { mapping[sel.dataset.mf] = Number(sel.value) >= 0 ? Number(sel.value) : null; summary(); };
    });
    let plan = summary();
    $('#oaImpGo').onclick = async () => {
      plan = summary();
      const conflictMessages = (plan.conflict || []).map(item => `行${item.lineNo}：${item.reason}`);
      const showResult = (okCount, failures) => {
        openModal(modalShell('📥 物料导入结果', `
          <p>成功 <b class="tag green">${okCount}</b> · 失败 <b class="tag ${failures.length ? 'red' : 'gray'}">${failures.length}</b></p>
          <div class="twrap" style="max-height:260px;margin-top:8px">${failures.length ? failures.map(message => `<div class="logline">${W.esc(message)}</div>`).join('') : '<p class="empty">全部导入成功</p>'}</div>
        `, '<button class="btn pri" onclick="closeModal()">完成</button>'));
      };
      if (!plan.add.length && !plan.upd.length) {
        if (conflictMessages.length) showResult(0, conflictMessages);
        else W.toast('没有可导入的数据行');
        return;
      }
      const records = [];
      plan.add.forEach(({ rec }) => records.push({ ...rec, id: W.uid('mat'), safe: rec.safe == null ? 0 : rec.safe }));
      plan.upd.forEach(({ id, rec }) => {
        const patch = { id };
        ['code', 'name', 'spec', 'unit', 'category', 'note'].forEach(k => { if (rec[k] !== '' && rec[k] != null) patch[k] = rec[k]; });
        if (rec.safe != null) patch.safe = rec.safe;
        records.push(patch);
      });
      try {
        const result = await W.importMaterials(records);
        const failures = [...conflictMessages, ...(result.rejected || []).map(item => item.reason || '导入失败')];
        closeModal();
        if (failures.length) showResult((result.applied || []).length, failures);
        else W.toast('已导入 ' + (result.applied || []).length + ' 条物料');
        W.renderAll();
      } catch (error) { W.toast('导入失败：' + error.message); }
    };
  }

  /* ---------------- 模板 / 导入 ---------------- */
  /* OA请购提报模板 V1.0 示例行。 */
  function oaExampleRow() {
    return [1, '张三', '品质部', '品质一课', '李四', 'Jupiter', '量产', 'MP IPQC AOI', '自动光学检测', '耗材',
      'CL-000025', '无尘布', '9寸 100片/包', 'AOI 镜头与光源清洁用，无尘室级别', '包', 'L2 线体',
      10, 50, 0.8, W.today(), W.today(),
      '二期', '3F MP IPQC线边仓', '是', '王工', W.today(),
      '耗材', 'AOI 镜头每日清洁 1 包 × 2 线 × 25 天 = 50 包', '部门费用', '耗材费', '否', '待确认', '是', ''];
  }
  function templateRows(target) {
    if (target === 'materials') return [['存货编码', '存货名称', '规格型号', '单位', '物品分类', '安全库存', '描述（对物品详细解释）'], ['CL-000025', '无尘布', '9寸 100片/包', '包', '耗材', 20, 'IPQC 表面检查用']];
    if (target === 'purchases') return [OA_HEADERS];
    if (target === 'arrivals') return [['存货编码', '存货名称', '实际到货数量', '到货日期'], ['CL-000025', '无尘布', 50, W.today()]];
    if (target === 'members') return [
      ['姓名', '品集账号', '业务角色', '所属区域', '所属部门', '上级区域领用人', '指定审核人', '指定核准人', '审批模式', '启用状态'],
      ['领用人甲', 'area.lead', '区域领用人', 'MP IPQC', '品质部', '', '审核员甲', '核准员甲', '两级审批', '启用'],
      ['领用人乙', 'area.member', '隶属区域领用人', 'MP IPQC', '品质部', '领用人甲', '', '', '', '启用'],
      ['直接核准人员', 'direct.user', '区域领用人', 'OQC', '品质部', '', '', '核准员甲', '直接核准', '启用']
    ];
    return [['存货编码', '存货名称', '分发区域', '隶属区域负责人', '分发数量', '分发时间'], ['CL-000025', '无尘布', 'MP IPQC', '张三', 10, W.nowStr()]];
  }
  function downloadTemplate() {
    const target = $('#impTarget').value;
    const rows = templateRows(target);
    try {
      W.xlsxBuild([{ name: '导入模板', rows }]).then(bytes => {
        W.downloadBlob(bytes, `导入模板_${$('#impTarget').selectedOptions[0].text}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        W.toast('模板已下载');
      }).catch(e => {
        W.downloadBlob(new TextEncoder().encode(W.csvBuild(rows)), '导入模板.csv', 'text/csv');
        W.toast('当前环境不支持 xlsx，已下载 CSV 模板');
      });
    } catch (e) { W.downloadBlob(new TextEncoder().encode(W.csvBuild(rows)), '导入模板.csv', 'text/csv'); }
  }

  let impSession = null, impFileCache = null, syncFileCache = [], syncResult = '';
  function syncDefaultHtml() {
    const c = W.syncCounts(W._getState().data);
    const last = W.getLastExportAt();
    return '当前本机：' + c.total + ' 条记录（物料 ' + c.materials + ' · 申领 ' + c.purchases + ' · 到货 ' + c.arrivals
      + ' · 分发 ' + c.dispatches + ' · 签字 ' + c.signoffs + ' · 成员 ' + c.members + '）'
      + (last ? ' · 上次导出：' + new Date(last).toLocaleString() + '，之后的新改动可导出增量包' : ' · 尚未导出过，首次请导出「全部数据」');
  }
  async function importPreview() {
    const target = $('#impTarget').value;
    const inEl = $('#impFile');
    const fileIn = (inEl.files && inEl.files[0]) || impFileCache;
    if (!fileIn) { W.toast('请先选择文件'); return; }
    let sheets;
    try {
      if (/\.csv$/i.test(fileIn.name)) {
        sheets = { CSV: W.csvParse(await fileIn.text()) };
      } else {
        const buf = new Uint8Array(await fileIn.arrayBuffer());
        sheets = await W.xlsxRead(buf);
      }
    } catch (e) { W.toast('解析失败：' + e.message); return; }
    let headers, rows, mapping, firstDataRow = 2, sheetName = '';
    if (target === 'purchases') {
      const selected = findPurchaseImportTable(sheets);
      if (!selected) { W.toast('未找到申领表头，请至少保留“存货编码”或“存货名称”列'); return; }
      headers = selected.headers;
      rows = selected.rows;
      mapping = selected.mapping;
      firstDataRow = selected.firstDataRow;
      sheetName = selected.sheetName;
      if (!rows.length) { W.toast('文件没有数据行'); return; }
    } else {
      const [first, rawSheet] = activeImportSheet(sheets);
      if (!first) { W.toast('文件里没有可见工作表'); return; }
      const rawRows = rawSheet || [];
      if (rawRows.length < 2) { W.toast('文件没有数据行'); return; }
      headers = rawRows[0].map(h => String(h || '').trim());
      rows = rawRows.slice(1);
      mapping = W.guessMapping(headers, target);
      sheetName = first;
    }
    impSession = { target, headers, rows, mapping, firstDataRow, sheetName };
    const fieldNames = {
      materials: { code: '存货编码', name: '存货名称*', spec: '规格型号', unit: '单位', category: '物品分类', safe: '安全库存', note: '描述/备注' },
      purchases: { code: '存货编码', materialName: '存货名称*', spec: '规格型号', unit: '单位', category: '物品分类', requestSource: '请购来源', qty: '请购数量*', date: '申请时间*', purpose: '申请原因/用途', dest: '地点/使用去向', dept: '申请部门' },
      arrivals: { code: '存货编码', materialName: '存货名称*', arrQty: '实际到货数量*', arrDate: '到货日期*' },
      dispatches: { code: '存货编码', materialName: '存货名称*', region: '分发区域*', subordinateLeaderName: '隶属区域负责人', qty: '分发数量*', at: '分发时间' },
      members: { name: '姓名*', username: '品集账号', role: '业务角色*', region: '所属区域', dept: '所属部门', supervisorName: '上级区域领用人', reviewerName: '指定审核人', approverName: '指定核准人', approvalMode: '审批模式', enabled: '启用状态' }
    }[target];
    const opts = h => `<option value="-1">— 未映射 —</option>` + headers.map((h2, i) => `<option value="${i}">${W.esc(h2 || '列' + (i + 1))}</option>`).join('');
    const grid = Object.entries(fieldNames).map(([f, label]) => `<span class="h">${label}</span><select data-field="${f}">${opts()}</select><span data-hit="${f}" class="muted">${mapping[f] != null ? '✓ ' + W.esc(headers[mapping[f]]) : '未识别'}</span>`).join('');
    $('#impArea').innerHTML = `
      <div class="imp-grid">${grid}</div>
      <div id="impPreview"></div>
      <button class="btn pri" id="btnImpGo">确认导入</button>`;
    $('#impArea').querySelectorAll('select[data-field]').forEach(sel => {
      if (mapping[sel.dataset.field] != null) sel.value = mapping[sel.dataset.field];
      sel.onchange = () => {
        impSession.mapping[sel.dataset.field] = Number(sel.value) >= 0 ? Number(sel.value) : null;
        const hit = $('#impArea').querySelector(`[data-hit="${sel.dataset.field}"]`);
        hit.textContent = sel.value >= 0 ? '✓ ' + headers[sel.value] : '未识别';
      };
    });
    $('#btnImpGo').onclick = importGo;
    doPreview();
  }
  function doPreview() {
    const { target, rows, mapping } = impSession;
    const firstDataRow = Number(impSession.firstDataRow) || 2;
    const pv = [];
    const need = Object.keys(mapping).filter(k => mapping[k] == null);
    for (let i = 0; i < Math.min(rows.length, 8); i++) {
      pv.push(`<tr><td>${firstDataRow + i}</td>${Object.keys(mapping).map(f => { const c = mapping[f] != null ? rows[i][mapping[f]] : ''; return `<td>${W.esc(c == null ? '' : c)}</td>`; }).join('')}</tr>`);
    }
    $('#impPreview').innerHTML = `<p class="muted">工作表「${W.esc(impSession.sheetName || '')}」 · 预览前 ${Math.min(rows.length, 8)} / ${rows.length} 行${need.length ? ` · ⚠ 未映射字段：${need.join('、')}` : ''}</p>
      <div class="twrap" style="max-height:200px"><table><thead><tr>${Object.keys(mapping).map(f => `<th>${f}</th>`).join('')}</tr></thead><tbody>${pv.join('')}</tbody></table></div>`;
  }
  function normalizeImportedRole(raw) {
    const value = String(raw || '').replace(/\s+/g, '');
    const aliases = {
      '审核': '审核员', '审核员': '审核员',
      '核准': '核准员', '核准员': '核准员',
      '区域领用': '区域领用人', '区域领用人': '区域领用人', '领用人': '区域领用人',
      '隶属区域领用': '隶属区域领用人', '隶属区域领用人': '隶属区域领用人',
      '隶属领用': '隶属区域领用人', '隶属领用人': '隶属区域领用人'
    };
    return aliases[value] || '';
  }
  function normalizeImportedRegion(raw) {
    const value = String(raw || '').trim();
    if (!value) return '';
    const norm = s => String(s || '').replace(/\s+/g, '').toUpperCase().replace(/期/g, '');
    return W.REGIONS.find(id => id === value || (W.REGION_LABEL[id] || '') === value)
      || W.REGIONS.find(id => norm(id) === norm(value))
      || W.REGIONS.find(id => norm(W.REGION_LABEL[id] || id).includes(norm(value)))
      || '';
  }
  function normalizeImportedRegions(raw) {
    return [...new Set(String(raw || '').split(/[,，、;；/|]+/).map(normalizeImportedRegion).filter(Boolean))];
  }
  function importedEnabled(raw) {
    const value = String(raw || '').trim();
    if (!value) return true;
    return !/^(停用|禁用|否|false|no|0)$/i.test(value);
  }
  function normalizeImportedApprovalMode(raw, hasReviewer, hasApprover) {
    const value = String(raw || '').replace(/\s+/g, '');
    if (!value) {
      if (hasReviewer && hasApprover) return W.APPROVAL_MODE_TWO_STEP;
      if (hasReviewer) return W.APPROVAL_MODE_REVIEW_ONLY;
      if (hasApprover) return W.APPROVAL_MODE_DIRECT_APPROVE;
      return '';
    }
    const aliases = {
      '两级审批': W.APPROVAL_MODE_TWO_STEP,
      '两级审核': W.APPROVAL_MODE_TWO_STEP,
      '审核核准': W.APPROVAL_MODE_TWO_STEP,
      '审核→核准': W.APPROVAL_MODE_TWO_STEP,
      'two_steps': W.APPROVAL_MODE_TWO_STEP,
      'two_step': W.APPROVAL_MODE_TWO_STEP,
      '直接核准': W.APPROVAL_MODE_DIRECT_APPROVE,
      '直接审批': W.APPROVAL_MODE_DIRECT_APPROVE,
      '跳过审核': W.APPROVAL_MODE_DIRECT_APPROVE,
      'direct_approve': W.APPROVAL_MODE_DIRECT_APPROVE,
      '仅审核': W.APPROVAL_MODE_REVIEW_ONLY,
      '只审核': W.APPROVAL_MODE_REVIEW_ONLY,
      '审核后完成': W.APPROVAL_MODE_REVIEW_ONLY,
      'review_only': W.APPROVAL_MODE_REVIEW_ONLY
    };
    return aliases[value] || '';
  }
  function importMembers() {
    const { rows, mapping } = impSession;
    if (!W.canManageMembers()) { W.toast('成员名单导入仅系统管理员可执行'); return; }
    if (mapping.name == null) { W.toast('姓名列必须映射'); return; }
    const gv = (row, field) => mapping[field] != null
      ? String(row[mapping[field]] == null ? '' : row[mapping[field]]).trim()
      : '';
    const parsed = [];
    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      const name = gv(row, 'name');
      if (!name || name === '姓名' || name === '成员姓名') continue;
      const role = normalizeImportedRole(gv(row, 'role'));
      parsed.push({
        lineNo: index + 2,
        name,
        username: gv(row, 'username').toLowerCase(),
        role,
        roleRaw: gv(row, 'role'),
        regionRaw: gv(row, 'region'),
        dept: gv(row, 'dept'),
        supervisorName: gv(row, 'supervisorName'),
        reviewerName: gv(row, 'reviewerName'),
        approverName: gv(row, 'approverName'),
        approvalModeRaw: gv(row, 'approvalMode'),
        enabled: importedEnabled(gv(row, 'enabled')),
      });
    }

    let ok = 0;
    let fail = 0;
    const warnings = [];
    const errors = [];
    const subordinates = [];
    const savedMembers = [];
    for (const item of parsed) {
      try {
        if (!item.role) throw new Error(`业务角色「${item.roleRaw || '空'}」无效`);
        item.regions = normalizeImportedRegions(item.regionRaw);
        item.region = item.regions[0] || '';
        if (['区域领用人', '隶属区域领用人'].includes(item.role) && !item.regions.length) {
          throw new Error(`区域「${item.regionRaw || '空'}」无效`);
        }
        if (item.role === '隶属区域领用人') { subordinates.push(item); continue; }
        const existing = W.list('members').find(member =>
          (item.username && String(member.username || '').toLowerCase() === item.username)
          || (!item.username && String(member.name || '').trim() === item.name));
        const saved = W.upsert('members', {
          id: existing ? existing.id : undefined,
          name: item.name,
          username: item.username,
          role: item.role,
          region: item.region,
          regions: item.regions,
          dept: item.dept,
          supervisorId: '',
          enabled: item.enabled,
        }, `导入成员：${item.name}（${item.role}）`);
        item.memberId = saved.id;
        savedMembers.push(item);
        if (existing) warnings.push(`行${item.lineNo}：已更新成员「${item.name}」`);
        ok += 1;
      } catch (error) {
        fail += 1;
        errors.push(`行${item.lineNo}：${error.message}`);
      }
    }
    for (const item of subordinates) {
      try {
        const supervisor = W.list('members').find(member =>
          member.role === '区域领用人'
          && member.enabled !== false
          && String(member.name || '').trim() === item.supervisorName
          && item.regions.every(region => W.memberRegions(member).includes(region)));
        if (!supervisor) throw new Error(`上级区域领用人「${item.supervisorName || '空'}」不存在或未覆盖本人全部区域`);
        const existing = W.list('members').find(member =>
          (item.username && String(member.username || '').toLowerCase() === item.username)
          || (!item.username && String(member.name || '').trim() === item.name));
        const saved = W.upsert('members', {
          id: existing ? existing.id : undefined,
          name: item.name,
          username: item.username,
          role: item.role,
          region: item.region,
          regions: item.regions,
          dept: item.dept,
          supervisorId: supervisor.id,
          enabled: item.enabled,
        }, `导入成员：${item.name}（${item.role}，上级 ${supervisor.name}）`);
        item.memberId = saved.id;
        savedMembers.push(item);
        if (existing) warnings.push(`行${item.lineNo}：已更新成员「${item.name}」`);
        ok += 1;
      } catch (error) {
        fail += 1;
        errors.push(`行${item.lineNo}：${error.message}`);
      }
    }

    let routeFail = 0;
    for (const item of savedMembers) {
      if (!item.reviewerName && !item.approverName && !item.approvalModeRaw) continue;
      const member = W.get('members', item.memberId);
      if (!member) { routeFail += 1; errors.push(`行${item.lineNo}：成员已保存，但找不到成员记录，审批路由未写入`); continue; }
      const findManager = (raw, role) => {
        const key = String(raw || '').trim().toLowerCase();
        if (!key) return null;
        return W.list('members').find(candidate => candidate.enabled !== false && candidate.role === role && (
          String(candidate.id || '').toLowerCase() === key
          || String(candidate.username || '').trim().toLowerCase() === key
          || String(candidate.name || '').trim().toLowerCase() === key
        )) || null;
      };
      const reviewer = findManager(item.reviewerName, '审核员');
      const approver = findManager(item.approverName, '核准员');
      const mode = normalizeImportedApprovalMode(item.approvalModeRaw, Boolean(item.reviewerName), Boolean(item.approverName));
      if (!mode) {
        routeFail += 1;
        errors.push(`行${item.lineNo}：审批模式「${item.approvalModeRaw || '空'}」无效，成员已保存但审批路由未更新`);
        continue;
      }
      if ((mode === W.APPROVAL_MODE_TWO_STEP || mode === W.APPROVAL_MODE_REVIEW_ONLY) && !reviewer) {
        routeFail += 1;
        errors.push(`行${item.lineNo}：指定审核人「${item.reviewerName || '空'}」不存在、已停用或角色不是审核员`);
        continue;
      }
      if ((mode === W.APPROVAL_MODE_TWO_STEP || mode === W.APPROVAL_MODE_DIRECT_APPROVE) && !approver) {
        routeFail += 1;
        errors.push(`行${item.lineNo}：指定核准人「${item.approverName || '空'}」不存在、已停用或角色不是核准员`);
        continue;
      }
      W.upsert('members', {
        id: member.id,
        approvalMode: mode,
        reviewerId: (mode === W.APPROVAL_MODE_TWO_STEP || mode === W.APPROVAL_MODE_REVIEW_ONLY) && reviewer ? reviewer.id : '',
        approverId: (mode === W.APPROVAL_MODE_TWO_STEP || mode === W.APPROVAL_MODE_DIRECT_APPROVE) && approver ? approver.id : ''
      }, `导入审批路由：${member.name} → ${W.APPROVAL_MODE_LABELS[mode]}${reviewer ? '；审核 ' + reviewer.name : ''}${approver ? '；核准 ' + approver.name : ''}`);
    }
    openModal(modalShell('📥 成员名单导入结果', `
      <p>成员写入 <b class="tag green">${ok}</b> · 成员失败 <b class="tag ${fail ? 'red' : 'gray'}">${fail}</b> · 路由失败 <b class="tag ${routeFail ? 'red' : 'gray'}">${routeFail}</b> · 更新提示 <b class="tag ${warnings.length ? 'yellow' : 'gray'}">${warnings.length}</b></p>
      <div class="twrap" style="max-height:260px;margin-top:8px">${[...warnings, ...errors].length ? [...warnings, ...errors].map(message => `<div class="logline">${W.esc(message)}</div>`).join('') : '<p class="empty">全部导入成功</p>'}</div>
    `, `<button class="btn pri" onclick="closeModal()">完成</button>`));
    W.toast(`成员导入完成：成员写入 ${ok}，失败 ${fail}，审批路由失败 ${routeFail}`);
  }
  async function importMaterialRows() {
    const { rows, mapping } = impSession;
    if (!W.canImportMaterials()) { W.toast('只有成员名单中的已登记人员或管理员可以导入物料档案'); return; }
    if (mapping.name == null && mapping.code == null) { W.toast('存货编码或物料名称列必须至少映射一个'); return; }
    const records = [];
    const rowErrors = [];
    rows.forEach((row, index) => {
      const value = field => mapping[field] != null ? String(row[mapping[field]] == null ? '' : row[mapping[field]]).trim() : '';
      const code = value('code');
      const name = value('name');
      if ((!code && !name) || name === '存货名称' || name === '物料名称') return;
      const match = W.materialImportMatch(W.list('materials'), code, name);
      if (match.status === 'conflict') {
        rowErrors.push(`行${index + 2}：${match.reason}`);
        return;
      }
      const existing = match.material;
      const record = { id: existing ? existing.id : W.uid('mat'), name: name || code };
      const optional = { code, spec: value('spec'), unit: value('unit'), category: value('category'), note: value('note') };
      for (const [key, val] of Object.entries(optional)) {
        if (existing && !val) continue;
        record[key] = val;
      }
      const safe = value('safe');
      if (safe !== '') record.safe = W.num(safe);
      else if (!existing) record.safe = 0;
      records.push(record);
    });
    try {
      const result = records.length ? await W.importMaterials(records) : { applied: [], rejected: [] };
      const applied = result.applied || [];
      const failures = [...rowErrors, ...(result.rejected || []).map(item => item.reason || '导入失败')];
      if (!applied.length && !failures.length) { W.toast('没有可导入的数据行'); return; }
      openModal(modalShell('📥 物料导入结果', `
        <p>成功 <b class="tag green">${applied.length}</b> · 失败 <b class="tag ${failures.length ? 'red' : 'gray'}">${failures.length}</b></p>
        <div class="twrap" style="max-height:260px;margin-top:8px">${failures.length ? failures.map(message => `<div class="logline">${W.esc(message)}</div>`).join('') : '<p class="empty">全部导入成功</p>'}</div>
      `, '<button class="btn pri" onclick="closeModal()">完成</button>'));
      W.toast(`物料导入完成：成功 ${applied.length}，失败 ${failures.length}`);
      W.renderAll();
    } catch (error) { W.toast('导入失败：' + error.message); }
  }
  async function importGo() {
    const { target, rows, mapping } = impSession;
    if (target === 'members') { importMembers(); return; }
    if (target === 'materials') { await importMaterialRows(); return; }
    if (target === 'purchases') {
      if (mapping.code == null && mapping.materialName == null) { W.toast('模板缺少“存货编码”或“物料名称”列'); return; }
      const result = importPurchaseRows(rows, mapping, impSession.firstDataRow, impSession.sheetName);
      purchaseImportResult(result);
      W.toast(`申领导入完成：已导入 ${result.ok}（待补充 ${result.needsCompletion}），失败 ${result.fail}`);
      return;
    }
    if (['arrivals', 'dispatches'].includes(target) && !W.SYNC.admin) { W.toast('历史到货/分发链路导入仅管理员可执行'); return; }
    if (mapping.name == null && mapping.materialName == null) { W.toast('物料名称列必须映射'); return; }
    let ok = 0, fail = 0, warn = 0;
    const errs = [];
    rows.forEach((r, idx) => {
      const lineNo = idx + 2;
      const gv = f => mapping[f] != null ? String(r[mapping[f]] == null ? '' : r[mapping[f]]).trim() : '';
      try {
        const code = gv('code');
        const matName = gv('name') || gv('materialName');
        if ((!matName && !code) || matName === '存货名称' || matName === '物料名称') return;   // 跳过示例/空行
        const spec = gv('spec'), unit = gv('unit'), category = gv('category');
        const L = W.list('materials');
        const materialMatch = W.materialImportMatch(L, code, matName);
        if (materialMatch.status === 'conflict') throw new Error(materialMatch.reason);
        let mt = materialMatch.material;
        if (!mt && target !== 'materials') {
          mt = W.upsert('materials', { code, name: matName || code, spec, unit, category }, `导入时自动创建物料：${matName || code}`);
          warn++; errs.push(`行${lineNo}：物料「${matName || code}」未按存货编码与名称匹配到已有档案，已自动创建`);
        }
        if (target === 'materials') {
          W.upsert('materials', { id: mt ? mt.id : undefined, code, name: matName || code, spec, unit, category, safe: W.num(gv('safe')), note: gv('note') }, `导入物料：${matName || code}`); ok++;
        } else if (target === 'arrivals') {
          const qty = W.num(gv('arrQty'));
          if (qty <= 0) throw new Error('到货数量无效');
          const arrDate = W.normDate(gv('arrDate')) || W.today();
          const purchase = W.upsert('purchases', { mid: mt.id, qty, date: arrDate, purpose: '导入到货自动关联', dest: '', dept: '', approvalStatus: W.APPROVAL_APPROVED, approvedBy: W.me().name || '导入', approvedAt: W.nowStr(), approvalComment: '历史导入自动核准' }, `导入到货补建申领：${matName} ×${W.fmtQty(qty)}`);
          W.upsert('arrivals', { pid: purchase.id, mid: mt.id, arrQty: qty, arrDate }, `导入到货：${matName} ×${W.fmtQty(qty)}`); ok++;
        } else if (target === 'dispatches') {
          const qty = W.num(gv('qty'));
          const regionRaw = gv('region').trim();
          const rn = s => String(s || '').replace(/\s+/g, '').toUpperCase().replace(/期/g, '');
          const region = W.REGIONS.find(x => regionRaw === x || regionRaw === (W.REGION_LABEL[x] || ''))
            || W.REGIONS.find(x => rn(regionRaw) && rn(regionRaw) === rn(x))
            || W.REGIONS.find(x => rn(regionRaw) && rn(x) && rn(regionRaw).includes(rn(x)));
          if (!region) throw new Error(`区域「${gv('region')}」无效（当前可选：${W.REGIONS.map(r => W.REGION_LABEL[r] || r).join('、')}，可在设置页维护清单）`);
          if (qty <= 0) throw new Error('分发数量无效');
          const at = W.normDate(gv('at')) || W.nowStr();
          const purchase = W.upsert('purchases', { mid: mt.id, qty, date: at.slice(0, 10), purpose: '导入分发自动补链', dest: '', dept: '', approvalStatus: W.APPROVAL_APPROVED, approvedBy: W.me().name || '导入', approvedAt: W.nowStr(), approvalComment: '历史导入自动核准' }, `导入分发补建申领：${matName} ×${W.fmtQty(qty)}`);
          const arrival = W.upsert('arrivals', { pid: purchase.id, mid: mt.id, arrQty: qty, arrDate: at.slice(0, 10) }, `导入分发补建到货：${matName} ×${W.fmtQty(qty)}`);
          W.upsert('receipts', { aid: arrival.id, recvQty: qty, recvBy: W.me().name || '导入', recvAt: at }, `导入分发补建签收：${matName} ×${W.fmtQty(qty)}`);
          const claimant = W.membersForRegion(region)[0];
          if (!claimant) throw new Error(`区域「${W.REGION_LABEL[region] || region}」没有可用的区域领用人，无法导入分发`);
          W.upsert('dispatches', { aid: arrival.id, mid: mt.id, parentDept: W.dispatchParentOfRegion(region), parentDispatchId: '', dispatchLevel: 1, region, dept: claimant.dept || '', subordinateLeaderName: gv('subordinateLeaderName'), qty, at, byWho: W.me().name || '导入', claimantId: claimant.id, claimantName: claimant.name }, `导入分发：${matName} →${region} ${claimant.name} ×${W.fmtQty(qty)}`); ok++;
        }
      } catch (e) { fail++; errs.push(`行${lineNo}：${e.message}`); }
    });
    W.saveState();
    openModal(modalShell('📥 导入结果', `
      <p>成功 <b class="tag green">${ok}</b> · 失败 <b class="tag ${fail ? 'red' : 'gray'}">${fail}</b> · 提示 <b class="tag ${warn ? 'yellow' : 'gray'}">${warn}</b></p>
      <div class="twrap" style="max-height:240px;margin-top:8px">${errs.length ? errs.map(e => `<div class="logline">${W.esc(e)}</div>`).join('') : '<p class="empty">全部导入成功</p>'}</div>
    `, `<button class="btn pri" onclick="closeModal()">完成</button>`));
    W.toast(`导入完成：成功 ${ok}，失败 ${fail}`);
  }

  /* ---------------- 导出全部 / CSV ---------------- */
  async function exportAll() {
    const L = W.list.bind(W), G = W.get.bind(W);
    const matName = id => { const m = G('materials', id); return m ? m.name : ''; };
    const sheets = [
      { name: '物料档案', rows: [['存货编码', '存货名称', '规格型号', '单位', '物品分类', '安全库存', '描述/备注'], ...L('materials').map(m => [m.code, m.name, m.spec, m.unit, m.category, m.safe, m.note])] },
      { name: '成员名单', rows: [['姓名', '品集账号', '业务角色', '所属区域', '所属部门', '上级区域领用人', '指定审核人', '指定核准人', '审批模式', '启用状态'], ...L('members').sort((a, b) => String(a.name).localeCompare(String(b.name))).map(member => { const supervisor = member.supervisorId ? G('members', member.supervisorId) : null; const reviewer = member.reviewerId ? G('members', member.reviewerId) : null; const approver = member.approverId ? G('members', member.approverId) : null; return [member.name, member.username || '', member.role, W.memberRegions(member).map(region => W.REGION_LABEL[region] || region).join('、'), member.dept || '', supervisor ? supervisor.name : '', reviewer ? reviewer.name : '', approver ? approver.name : '', W.APPROVAL_MODE_LABELS[member.approvalMode] || '', member.enabled === false ? '停用' : '启用']; })] },
      { name: '申领台账', rows: [['申领日期', '存货编码', '存货名称', '规格型号', '请购来源', '申领数量', '已到货', '状态', '用途说明', '使用去向', '申请部门', '申请人', '指定审核人', '指定核准人', '审批模式', '实际审核人', '实际核准人'], ...L('purchases').sort((a, b) => String(a.date).localeCompare(String(b.date))).map(p => { const mt = G('materials', p.mid); return [p.date, mt ? mt.code : '', matName(p.mid), mt ? mt.spec : '', W.purchaseRequestSource(p), p.qty, W.fmtQty(W.arrivalsOf(p.id).reduce((s, a) => s + W.num(a.arrQty), 0)), W.purchaseStatus(p), p.purpose, p.dest, p.dept || '', p.by, p.reviewerName || '', p.approverName || '', W.APPROVAL_MODE_LABELS[p.approvalMode] || '', p.reviewedBy || '', p.approvedBy || '']; })] },
      { name: '到货签收', rows: [['到货日期', '存货编码', '存货名称', '到货数量', '签收状态', '实收数量', '签收人', '签收时间'], ...L('arrivals').sort((a, b) => String(a.arrDate).localeCompare(String(b.arrDate))).map(a => { const rc = W.receiptOf(a.id); const mt = G('materials', a.mid); return [a.arrDate, mt ? mt.code : '', matName(a.mid), a.arrQty, rc ? '已签收' : '待签收', rc ? rc.recvQty : '', rc ? rc.recvBy : '', rc ? rc.recvAt : '']; })] },
      { name: '分发领用', rows: [['分发时间', '层级', '存货编码', '存货名称', '上级部门', '分发区域', '隶属区域负责人', '分发数量', '分发人', '确认状态', '领用人', '电子签名时间', '上级分发'], ...L('dispatches').sort((a, b) => String(a.at).localeCompare(String(b.at))).map(d => { const s = W.signoffOf(d.id); const mt = G('materials', d.mid); const parent = d.parentDispatchId ? G('dispatches', d.parentDispatchId) : null; return [d.at, dispatchLevelText(W.dispatchLevel(d)), mt ? mt.code : '', matName(d.mid), dispatchParentLabel(d), dispatchRegionLabel(d), d.subordinateLeaderName || d.dept || '', d.qty, d.byWho, s ? '已确认' : '待领用确认', s ? s.signer : '', s ? s.sigAt : '', parent ? `${parent.claimantName || parent.id} / ${parent.id}` : '']; })] },
      { name: '操作日志', rows: [['时间', '操作人', '动作', '对象', '详情'], ...L('logs').sort((a, b) => a.ts - b.ts).map(l => [new Date(l.ts).toLocaleString('zh-CN'), l.by, l.action, l.entity, l.detail])] }
    ];
    try {
      const bytes = await W.xlsxBuild(sheets);
      W.downloadBlob(bytes, `物资申领追溯台账_${W.today()}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      W.logOp('导出', 'all', '', '导出全部台账 Excel'); W.saveState();
      W.toast('已导出');
    } catch (e) { W.toast('导出失败：' + e.message); }
  }
  function exportCsv() {
    const rows = [['类型', '日期', '存货编码', '物料', '数量', '区域', '状态', '经手人', '用途/详情']];
    for (const p of W.list('purchases')) { const mt = W.get('materials', p.mid); rows.push(['申领', p.date, mt ? (mt.code || '') : '', mt ? mt.name : '', p.qty, '', W.purchaseStatus(p), p.by, (p.purpose || '') + ' ' + (p.dest || '')]); }
    for (const a of W.list('arrivals')) { const rc = W.receiptOf(a.id); const mt = W.get('materials', a.mid); rows.push(['到货', a.arrDate, mt ? (mt.code || '') : '', mt ? mt.name : '', a.arrQty, '', rc ? '已签收' : '待签收', rc ? rc.recvBy : a.by, '']); }
    for (const d of W.list('dispatches')) { const s = W.signoffOf(d.id); const mt = W.get('materials', d.mid); rows.push(['分发', d.at, mt ? (mt.code || '') : '', mt ? mt.name : '', d.qty, dashRegionOf(d), s ? '已确认' : '待领用确认', s ? s.signer : d.byWho, '']); }
    W.downloadBlob(new TextEncoder().encode(W.csvBuild(rows)), `物资台账_${W.today()}.csv`, 'text/csv');
    W.toast('CSV 已导出');
  }

  /* ---------------- 备份恢复 ---------------- */
  async function downloadBackup() {
    let data;
    if (W.SYNC.mode === 'server') {
      try {
        const r = await fetch(W.SYNC.server + '/api/store');
        data = await r.json();
      } catch (e) { W.toast('拉取云端数据失败'); return; }
    } else data = W._getState();
    W.downloadBlob(new TextEncoder().encode(JSON.stringify(data, null, 1)), `store_备份_${W.today()}.json`, 'application/json');
    W.toast('备份已下载');
  }
  async function restoreBackup() {
    const f = $('#restoreFile').files[0];
    if (!f) { W.toast('请先选择备份 json 文件'); return; }
    if (!W.SYNC.admin) { W.toast('整库恢复仅限管理员'); return; }
    if (!confirm('⚠️ 恢复会用备份文件整体覆盖当前云端数据，确定继续？')) return;
    if (!confirm('再次确认：此操作不可撤销，建议先「下载整库备份」。确定恢复？')) return;
    try {
      const txt = await f.text();
      const parsed = JSON.parse(txt);
      const restored = W.normalize(parsed);
      if (W.SYNC.mode !== 'server') { W.toast('请先连接品集共享服务后再恢复'); return; }
      const response = await fetch(W.SYNC.server + '/api/restore', {
        method: 'POST',
        headers: W.cloudHeaders({ 'content-type': 'application/json' }),
        body: JSON.stringify({ confirm: 'REPLACE_ALL', data: restored.data })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || ('HTTP ' + response.status));
      await W.pullStore(true);
      W.renderAll();
      W.toast('整库恢复完成');
    } catch (error) {
      W.toast('恢复失败：' + error.message);
    }
  }

  /* ---------------- 接线 ---------------- */
  W.testHooks = { templateRows, OA_HEADERS, purchaseTemplateHeaders: OA_HEADERS, purchaseDuplicatePlan, dashboardRecords, filterDashboardRecords, summarizeDashboardRecords, dashboardTrend, dashboardConsumptionDetails, filterDashboardConsumptionDetails, summarizeDashboardConsumptionDetails, dashboardOverview, mgmtOverview, mgmtDepartmentRows, mgmtTrendPoints, mgmtMaterialRows, mgmtFilteredPurchases, mgmtFilteredConsumption, invAllRows, invFilterRows, invSnapshot, sfBuildBase, sfComputeFlow, sfPeriodSummary, sfRangeMaterialRows, sfDepartmentRows, sfIntQty, mlBuildLedger, calcMonth, mlRangeSummary, mlWarningRowsForMonths, mlMaterialTable, ovSnapshot, ovSummary, ovTypeRows, ovDepartmentRows, ovTrendPoints };
  document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => switchTab(b.dataset.tab));
  $('#meChip').onclick = showMeModal;
  $('#syncPill').onclick = () => { switchTab('settings'); };
  $('#modalMask').addEventListener('click', e => { if (e.target === $('#modalMask')) closeModal(); });

  try { const h = (location.hash || '').match(/#tab=(\w+)/); if (h) curTab = h[1]; } catch (e) { }
  const initial = curTab;
  W.onRender(() => {
    try {
      if (!W.me().name) ensureIdentity();
      if (curTab !== initial) { /* 保持当前页签 */ }
      switch (curTab) {
        case 'stockflow': renderStockFlowDashboard(); break;
        case 'monthledger': renderMonthLedgerDashboard(); break;
        case 'inventory': renderInventoryDashboard(); break;
        case 'materials': renderMaterials(); break;
        case 'purchases': renderPurchases(); break;
        case 'arrivals': renderArrivals(); break;
        case 'dispatch': renderDispatch(); break;
        case 'query': renderQuery(); break;
        case 'settings': renderSettings(); break;
      }
      const meB = $('#meName'); if (meB) meB.textContent = W.me().name ? `${W.me().name} · ${W.scopeLabel()}` : '未设置身份';
      const purchaseTab = document.querySelector('#tabs [data-tab="purchases"]');
      if (purchaseTab) {
        const pending = W.pendingDocs();
        const myApprovals = pending['待审核'].filter(W.canReviewPurchase).length + pending['待核准'].filter(W.canApprovePurchase).length;
        purchaseTab.textContent = '申领台账' + (myApprovals ? ` · 待办 ${myApprovals}` : '');
      }
    } catch (e) { console.error(e); if (window.PAGE_ERRORS != null) window.PAGE_ERRORS++; }
  });
  window.__TEST__ = Object.assign({}, window.__TEST__, {
    oaExportBytes: oaExportBytes,
    oaImportPlan: oaImportPlan,
    importPurchaseRows: importPurchaseRows,
    purchaseDuplicatePlan: purchaseDuplicatePlan,
    findPurchaseImportTable: findPurchaseImportTable,
    dashboardRecords,
    filterDashboardRecords,
    summarizeDashboardRecords,
    dashboardTrend,
    dashboardConsumptionDetails,
    filterDashboardConsumptionDetails,
    summarizeDashboardConsumptionDetails,
    dashboardOverview,
    mgmtOverview,
    mgmtDepartmentRows,
    mgmtTrendPoints,
    mgmtMaterialRows,
    mgmtFilteredPurchases,
    mgmtFilteredConsumption,
    invAllRows,
    invFilterRows,
    invSnapshot,
    sfBuildBase,
    sfComputeFlow,
    sfPeriodSummary,
    sfRangeMaterialRows,
    sfDepartmentRows,
    mlBuildLedger,
    calcMonth,
    mlRangeSummary,
    mlWarningRowsForMonths,
    mlMaterialTable,
    ovSnapshot,
    ovSummary,
    ovTypeRows,
    ovDepartmentRows,
    ovTrendPoints
  });
  switchTab(VISIBLE_TABS.includes(initial) ? initial : 'stockflow');
})();
