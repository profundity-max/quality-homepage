'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const { validateMutation, dispatchParentOfRegion } = require('../src/domain/business-rules');
const { normRec, normalize } = require('../src/domain/model');

function rec(id, fields, ts = Date.now(), by = '张三') {
  return normRec({ id, ts, by, ...fields, f: Object.fromEntries(Object.keys(fields).map((key) => [key, ts])) });
}

function stateWith(records) {
  return normalize({ data: { tomb: {}, ...records } });
}

const systemAdmin = {
  name: '武欣雨', username: 'wuxinyu', role: '审核员', region: '', admin: true,
  systemAdmin: true, authMode: 'qnexus',
};
const reviewer = {
  name: '审核员甲', username: 'reviewer', role: '审核员', region: '', admin: false,
  memberId: 'm-reviewer', systemAdmin: false, authMode: 'qnexus',
};
const approver = {
  name: '核准员甲', username: 'approver', role: '核准员', region: '', admin: false,
  memberId: 'm-approver', systemAdmin: false, authMode: 'qnexus',
};
const areaLead = {
  name: '领用人甲', username: 'area.lead', role: '区域领用人', region: 'IPQC2',
  memberId: 'm-lead', admin: false, systemAdmin: false, authMode: 'qnexus',
};
const subordinate = {
  name: '领用人乙', username: 'area.member', role: '隶属区域领用人', region: 'IPQC2',
  memberId: 'm-sub', supervisorId: 'm-lead', admin: false, systemAdmin: false,
  authMode: 'qnexus',
};
const members = {
  'm-lead': rec('m-lead', {
    name: '领用人甲', username: 'area.lead', role: '区域领用人', region: 'IPQC2', enabled: true,
    approvalMode: 'two_step', reviewerId: 'm-reviewer', approverId: 'm-approver',
  }),
  'm-sub': rec('m-sub', {
    name: '领用人乙', username: 'area.member', role: '隶属区域领用人', region: 'IPQC2',
    enabled: true, supervisorId: 'm-lead',
  }),
  'm-reviewer': rec('m-reviewer', {
    name: '审核员甲', username: 'reviewer', role: '审核员', region: '', enabled: true,
  }),
  'm-approver': rec('m-approver', {
    name: '核准员甲', username: 'approver', role: '核准员', region: '', enabled: true,
  }),
};

const twoStepRoute = {
  submitterMemberId: 'm-lead',
  approvalMode: 'two_step',
  reviewerId: 'm-reviewer',
  reviewerName: '审核员甲',
  reviewerUsername: 'reviewer',
  approverId: 'm-approver',
  approverName: '核准员甲',
  approverUsername: 'approver',
  routeResolvedAt: '2026-11-19 08:00',
};

function purchase(overrides = {}) {
  return rec('p1', {
    mid: 'm1', qty: 10, date: '2026-11-18', approvalStatus: '已核准',
    ...twoStepRoute,
    reviewedBy: '审核员甲', reviewedAt: '2026-11-18 09:00', approvedBy: '核准员甲',
    approvedAt: '2026-11-18 10:00', ...overrides,
  });
}

test('申领必须依次经过审核员一级审核和核准员最终核准', () => {
  const draft = rec('p1', { mid: 'm1', qty: 10, approvalStatus: '待审核', ...twoStepRoute }, Date.now(), '领用人甲');
  const reviewed = rec('p1', {
    mid: 'm1', qty: 10, approvalStatus: '待核准', reviewedBy: '审核员甲',
    reviewedAt: '2026-11-18 09:00', ...twoStepRoute,
  }, Date.now() + 1, '领用人甲');
  const approved = rec('p1', {
    mid: 'm1', qty: 10, approvalStatus: '已核准', reviewedBy: '审核员甲',
    reviewedAt: '2026-11-18 09:00', approvedBy: '核准员甲', approvedAt: '2026-11-18 10:00',
    ...twoStepRoute,
  }, Date.now() + 2, '领用人甲');
  const data = stateWith({ materials: { m1: rec('m1', { name: '无尘布' }) }, members }).data;

  assert.deepEqual(validateMutation({
    previousData: { tomb: {}, purchases: {} },
    nextData: { tomb: {}, purchases: { p1: draft } },
    fullData: data,
    who: areaLead,
  }), []);
  assert.deepEqual(validateMutation({
    previousData: { tomb: {}, purchases: { p1: draft } },
    nextData: { tomb: {}, purchases: { p1: reviewed } },
    fullData: data,
    who: reviewer,
  }), []);
  assert.deepEqual(validateMutation({
    previousData: { tomb: {}, purchases: { p1: reviewed } },
    nextData: { tomb: {}, purchases: { p1: approved } },
    fullData: data,
    who: approver,
  }), []);
});

test('核准员不能代替审核员执行一级审核', () => {
  const draft = rec('p1', { mid: 'm1', qty: 10, approvalStatus: '待审核', ...twoStepRoute }, Date.now(), '领用人甲');
  const waiting = rec('p1', {
    mid: 'm1', qty: 10, approvalStatus: '待核准', reviewedBy: '核准员甲',
    reviewedAt: '2026-11-18 09:00', ...twoStepRoute,
  }, Date.now() + 1, '领用人甲');
  const data = stateWith({ materials: { m1: rec('m1', { name: '无尘布' }) }, members }).data;
  const violations = validateMutation({
    previousData: { tomb: {}, purchases: { p1: draft } },
    nextData: { tomb: {}, purchases: { p1: waiting } },
    fullData: data,
    who: approver,
  });
  assert.match(violations.join('\n'), /未分配给该审核人/);
});

test('直接核准模式跳过审核，只允许指定核准人处理', () => {
  const directSubmitter = {
    ...areaLead, name: '直接申请人', username: 'direct.user', memberId: 'm-direct',
  };
  const directMember = rec('m-direct', {
    name: '直接申请人', username: 'direct.user', role: '区域领用人', region: 'IPQC2',
    enabled: true, approvalMode: 'direct_approve', approverId: 'm-approver',
  });
  const route = {
    submitterMemberId: 'm-direct', approvalMode: 'direct_approve',
    reviewerId: '', reviewerName: '', reviewerUsername: '',
    approverId: 'm-approver', approverName: '核准员甲', approverUsername: 'approver',
    routeResolvedAt: '2026-11-19 08:00',
  };
  const draft = rec('p1', { mid: 'm1', qty: 10, approvalStatus: '待核准', ...route }, Date.now(), '直接申请人');
  const approved = rec('p1', {
    mid: 'm1', qty: 10, approvalStatus: '已核准', ...route,
    approvedBy: '核准员甲', approvedAt: '2026-11-19 09:00',
  }, Date.now() + 1, '直接申请人');
  const data = stateWith({
    materials: { m1: rec('m1', { name: '无尘布' }) },
    members: { ...members, 'm-direct': directMember },
  }).data;

  assert.deepEqual(validateMutation({
    previousData: { tomb: {}, purchases: {} },
    nextData: { tomb: {}, purchases: { p1: draft } },
    fullData: data,
    who: directSubmitter,
  }), []);
  assert.deepEqual(validateMutation({
    previousData: { tomb: {}, purchases: { p1: draft } },
    nextData: { tomb: {}, purchases: { p1: approved } },
    fullData: data,
    who: approver,
  }), []);
  const notAssigned = { ...reviewer, memberId: 'm-reviewer' };
  assert.match(validateMutation({
    previousData: { tomb: {}, purchases: { p1: draft } },
    nextData: { tomb: {}, purchases: { p1: approved } },
    fullData: data,
    who: notAssigned,
  }).join('\n'), /未分配给该核准人/);
});

test('仅审核模式由指定审核人审核后直接完成', () => {
  const reviewOnlySubmitter = {
    ...areaLead, name: '仅审核申请人', username: 'review.only', memberId: 'm-review-only',
  };
  const reviewOnlyMember = rec('m-review-only', {
    name: '仅审核申请人', username: 'review.only', role: '区域领用人', region: 'IPQC2',
    enabled: true, approvalMode: 'review_only', reviewerId: 'm-reviewer',
  });
  const route = {
    submitterMemberId: 'm-review-only', approvalMode: 'review_only',
    reviewerId: 'm-reviewer', reviewerName: '审核员甲', reviewerUsername: 'reviewer',
    approverId: '', approverName: '', approverUsername: '',
    routeResolvedAt: '2026-11-19 08:00',
  };
  const draft = rec('p1', { mid: 'm1', qty: 10, approvalStatus: '待审核', ...route }, Date.now(), '仅审核申请人');
  const completed = rec('p1', {
    mid: 'm1', qty: 10, approvalStatus: '已核准', ...route,
    reviewedBy: '审核员甲', reviewedAt: '2026-11-19 09:00',
    approvedBy: '审核员甲', approvedAt: '2026-11-19 09:00',
    approvalComment: '仅审核流程完成，无需核准',
  }, Date.now() + 1, '仅审核申请人');
  const data = stateWith({
    materials: { m1: rec('m1', { name: '无尘布' }) },
    members: { ...members, 'm-review-only': reviewOnlyMember },
  }).data;

  assert.deepEqual(validateMutation({
    previousData: { tomb: {}, purchases: { p1: draft } },
    nextData: { tomb: {}, purchases: { p1: completed } },
    fullData: data,
    who: reviewer,
  }), []);
});

test('未配置审批路由时禁止提交，并给出管理员处理提示', () => {
  const noRouteMember = rec('m-no-route', {
    name: '未配置人员', username: 'no.route', role: '区域领用人', region: 'IPQC2', enabled: true,
  });
  const noRouteSubmitter = {
    ...areaLead, name: '未配置人员', username: 'no.route', memberId: 'm-no-route',
  };
  const draft = rec('p1', { mid: 'm1', qty: 10, approvalStatus: '待审核' }, Date.now(), '未配置人员');
  const data = stateWith({
    materials: { m1: rec('m1', { name: '无尘布' }) },
    members: { 'm-no-route': noRouteMember },
  }).data;
  const violations = validateMutation({
    previousData: { tomb: {}, purchases: {} },
    nextData: { tomb: {}, purchases: { p1: draft } },
    fullData: data,
    who: noRouteSubmitter,
  });
  assert.match(violations.join('\n'), /未配置审核人，请联系管理员/);
});

test('驳回必须填写原因，非指定审核人不能处理待办', () => {
  const draft = rec('p1', { mid: 'm1', qty: 10, approvalStatus: '待审核', ...twoStepRoute }, Date.now(), '领用人甲');
  const rejected = rec('p1', {
    mid: 'm1', qty: 10, approvalStatus: '已驳回', ...twoStepRoute,
    reviewedBy: '审核员甲', reviewedAt: '2026-11-19 09:00',
    rejectedBy: '审核员甲', rejectedAt: '2026-11-19 09:00', rejectionReason: '',
  }, Date.now() + 1, '领用人甲');
  const data = stateWith({ materials: { m1: rec('m1', { name: '无尘布' }) }, members }).data;
  assert.match(validateMutation({
    previousData: { tomb: {}, purchases: { p1: draft } },
    nextData: { tomb: {}, purchases: { p1: rejected } },
    fullData: data,
    who: reviewer,
  }).join('\n'), /驳回必须填写原因/);

  const otherReviewer = { ...reviewer, name: '审核员乙', username: 'other.reviewer', memberId: 'm-other-reviewer' };
  const waiting = rec('p1', {
    mid: 'm1', qty: 10, approvalStatus: '待核准', ...twoStepRoute,
    reviewedBy: '审核员乙', reviewedAt: '2026-11-19 09:00',
  }, Date.now() + 2, '领用人甲');
  const data2 = stateWith({
    materials: { m1: rec('m1', { name: '无尘布' }) },
    members: {
      ...members,
      'm-other-reviewer': rec('m-other-reviewer', {
        name: '审核员乙', username: 'other.reviewer', role: '审核员', enabled: true,
      }),
    },
  }).data;
  assert.match(validateMutation({
    previousData: { tomb: {}, purchases: { p1: draft } },
    nextData: { tomb: {}, purchases: { p1: waiting } },
    fullData: data2,
    who: otherReviewer,
  }).join('\n'), /未分配给该审核人/);
});

test('审批人不能修改申请人的申领业务内容', () => {
  const before = rec('p1', { mid: 'm1', qty: 10, approvalStatus: '待审核', ...twoStepRoute }, Date.now(), '领用人甲');
  const changed = rec('p1', { mid: 'm1', qty: 99, approvalStatus: '待审核', ...twoStepRoute }, Date.now() + 1, '领用人甲');
  const data = stateWith({ materials: { m1: rec('m1', { name: '无尘布' }) }, members }).data;
  const violations = validateMutation({
    previousData: { tomb: {}, purchases: { p1: before } },
    nextData: { tomb: {}, purchases: { p1: changed } },
    fullData: data,
    who: reviewer,
  });
  assert.match(violations.join('\n'), /只有申请人或系统管理员可以修改申领业务内容/);
});

test('完整主流程可写入：核准申领 → 到货 → 实收 → 分发 → 签字', () => {
  const data = stateWith({
    materials: { m1: rec('m1', { name: '无尘布', unit: '包', safe: 2 }) },
    members,
    purchases: { p1: purchase() },
    arrivals: { a1: rec('a1', { pid: 'p1', mid: 'm1', arrQty: 10, arrDate: '2026-11-18' }) },
    receipts: { r1: rec('r1', { aid: 'a1', recvQty: 10, recvBy: '审核员甲' }) },
    dispatches: {
      d1: rec('d1', {
        aid: 'a1', mid: 'm1', parentDept: 'QC', region: 'IPQC2', qty: 4,
        claimantId: 'm-lead', claimantName: '领用人甲',
      }),
    },
  }).data;
  const signoff = rec('s1', { did: 'd1', signer: '领用人甲' }, Date.now(), '领用人甲');
  const violations = validateMutation({
    previousData: { tomb: {}, signoffs: {} },
    nextData: { tomb: {}, signoffs: { s1: signoff } },
    fullData: data,
    who: areaLead,
  });
  assert.deepEqual(violations, []);
});

test('未核准申领不能登记到货', () => {
  const data = stateWith({
    materials: { m1: rec('m1', { name: '无尘布' }) },
    purchases: { p1: purchase({ approvalStatus: '待核准' }) },
  }).data;
  const arrival = rec('a1', { pid: 'p1', mid: 'm1', arrQty: 1, arrDate: '2026-11-18' });
  const violations = validateMutation({
    previousData: { tomb: {}, arrivals: {} },
    nextData: { tomb: {}, arrivals: { a1: arrival } },
    fullData: data,
    who: reviewer,
  });
  assert.match(violations.join('\n'), /尚未完成核准/);
});

test('未签收的到货批次不能分发', () => {
  const data = stateWith({
    materials: { m1: rec('m1', { name: '无尘布' }) },
    members,
    purchases: { p1: purchase() },
    arrivals: { a1: rec('a1', { pid: 'p1', mid: 'm1', arrQty: 10 }) },
  }).data;
  const dispatch = rec('d1', {
    aid: 'a1', mid: 'm1', parentDept: 'QC', region: 'IPQC2', qty: 1,
    claimantId: 'm-lead', claimantName: '领用人甲',
  });
  const violations = validateMutation({
    previousData: { tomb: {}, dispatches: {} },
    nextData: { tomb: {}, dispatches: { d1: dispatch } },
    fullData: data,
    who: reviewer,
  });
  assert.match(violations.join('\n'), /尚未签收/);
});

test('分发区域上级部门映射完整', () => {
  const expected = {
    IPQC2: 'QC', IPQC3: 'QC', OQC: 'QC',
    量测室二期: 'Metrology Lab', 量测室三期: 'Metrology Lab',
    实验室二期: 'Rel Lab', 实验室三期: 'Rel Lab',
    QPM: 'QPM', AIM: 'AIM', SQE: 'SQE', PQE: 'PQE', IQC: 'IQC', 品质办公室: '品质办公室',
  };
  for (const [region, parent] of Object.entries(expected)) {
    assert.equal(dispatchParentOfRegion(region), parent, region);
  }
});

test('分发单必须填写上级部门，分发区域可选填写', () => {
  const data = stateWith({
    materials: { m1: rec('m1', { name: '无尘布' }) },
    members,
    purchases: { p1: purchase() },
    arrivals: { a1: rec('a1', { pid: 'p1', mid: 'm1', arrQty: 10 }) },
    receipts: { r1: rec('r1', { aid: 'a1', recvQty: 10 }) },
  }).data;
  const scoped = rec('d1', {
    aid: 'a1', mid: 'm1', parentDept: 'QC', region: '', qty: 1,
    claimantId: 'm-lead', claimantName: '领用人甲',
  });
  assert.deepEqual(validateMutation({
    previousData: { tomb: {}, dispatches: {} },
    nextData: { tomb: {}, dispatches: { d1: scoped } },
    fullData: data,
    who: reviewer,
  }), []);

  const missingParent = rec('d2', {
    aid: 'a1', mid: 'm1', region: 'IPQC2', qty: 1,
    claimantId: 'm-lead', claimantName: '领用人甲',
  });
  const violations = validateMutation({
    previousData: { tomb: {}, dispatches: {} },
    nextData: { tomb: {}, dispatches: { d2: missingParent } },
    fullData: data,
    who: reviewer,
  });
  assert.match(violations.join('\n'), /上级部门不能为空/);
});

test('分发区域与上级部门不匹配或领用人不属于上级部门时拒绝保存', () => {
  const data = stateWith({
    materials: { m1: rec('m1', { name: '无尘布' }) },
    members,
    purchases: { p1: purchase() },
    arrivals: { a1: rec('a1', { pid: 'p1', mid: 'm1', arrQty: 10 }) },
    receipts: { r1: rec('r1', { aid: 'a1', recvQty: 10 }) },
  }).data;
  const mismatch = rec('d1', {
    aid: 'a1', mid: 'm1', parentDept: 'QC', region: '实验室二期', qty: 1,
    claimantId: 'm-lead', claimantName: '领用人甲',
  });
  const regionViolations = validateMutation({
    previousData: { tomb: {}, dispatches: {} },
    nextData: { tomb: {}, dispatches: { d1: mismatch } },
    fullData: data,
    who: reviewer,
  });
  assert.match(regionViolations.join('\n'), /分发区域与上级部门不匹配/);

  const wrongScope = rec('d2', {
    aid: 'a1', mid: 'm1', parentDept: 'Rel Lab', region: '', qty: 1,
    claimantId: 'm-lead', claimantName: '领用人甲',
  });
  const claimantViolations = validateMutation({
    previousData: { tomb: {}, dispatches: {} },
    nextData: { tomb: {}, dispatches: { d2: wrongScope } },
    fullData: data,
    who: reviewer,
  });
  assert.match(claimantViolations.join('\n'), /分发领用人与上级部门不一致/);
});

test('未填写分发区域时，上级部门范围内的区域领用人可电子签字', () => {
  const dispatch = rec('d1', {
    aid: 'a1', mid: 'm1', parentDept: 'QC', region: '', qty: 1,
    claimantId: 'm-lead', claimantName: '领用人甲',
  });
  const data = stateWith({ members, dispatches: { d1: dispatch } }).data;
  const signoff = rec('s1', { did: 'd1', signer: '领用人甲' }, Date.now(), '领用人甲');
  assert.deepEqual(validateMutation({
    previousData: { tomb: {}, signoffs: {} },
    nextData: { tomb: {}, signoffs: { s1: signoff } },
    fullData: data,
    who: areaLead,
  }), []);
});

test('已签收分发支持继续下发，且下级数量不能超过上级', () => {
  const now = Date.now();
  const root = rec('d1', {
    mid: 'm1', parentDept: 'QC', region: '', qty: 10,
    claimantId: 'm-lead', claimantName: '领用人甲',
  }, now - 2000, '审核员甲');
  const parentSignoff = rec('s1', { did: 'd1', signer: '领用人甲' }, now - 500, '领用人甲');
  const child = rec('d2', {
    parentDispatchId: 'd1', dispatchLevel: 2, mid: 'm1', parentDept: 'QC', region: 'IPQC2', qty: 4,
    claimantId: 'm-sub', claimantName: '领用人乙',
  }, now, '领用人甲');
  const signedData = stateWith({
    materials: { m1: rec('m1', { name: '无尘布' }) },
    members,
    dispatches: { d1: root, d2: child },
    signoffs: { s1: parentSignoff },
  }).data;
  const childViolations = validateMutation({
    previousData: { tomb: {}, dispatches: {}, signoffs: {} },
    nextData: { tomb: {}, dispatches: { d2: child } },
    fullData: signedData,
    who: areaLead,
  });
  assert.deepEqual(childViolations, []);

  const tooBig = rec('d3', {
    parentDispatchId: 'd1', dispatchLevel: 2, mid: 'm1', parentDept: 'QC', region: 'IPQC2', qty: 7,
    claimantId: 'm-sub', claimantName: '领用人乙',
  }, now + 1, '领用人甲');
  const tooBigViolations = validateMutation({
    previousData: { tomb: {}, dispatches: {}, signoffs: {} },
    nextData: { tomb: {}, dispatches: { d3: tooBig } },
    fullData: signedData,
    who: areaLead,
  });
  assert.match(tooBigViolations.join('\n'), /累计下发数量不能超过上级分发数量/);
});

test('未签收的上级分发不能继续下发，非签收人也不能代为继续下发', () => {
  const root = rec('d1', {
    mid: 'm1', parentDept: 'QC', region: '', qty: 10,
    claimantId: 'm-lead', claimantName: '领用人甲',
  }, Date.now() - 1000, '审核员甲');
  const child = rec('d2', {
    parentDispatchId: 'd1', dispatchLevel: 2, mid: 'm1', parentDept: 'QC', region: 'IPQC2', qty: 4,
    claimantId: 'm-sub', claimantName: '领用人乙',
  }, Date.now(), '领用人甲');
  const unsignedData = stateWith({ members, dispatches: { d1: root } }).data;
  const unsignedViolations = validateMutation({
    previousData: { tomb: {}, dispatches: {} },
    nextData: { tomb: {}, dispatches: { d2: child } },
    fullData: unsignedData,
    who: reviewer,
  });
  assert.match(unsignedViolations.join('\n'), /上级分发尚未签收确认/);

  const signoff = rec('s1', { did: 'd1', signer: '领用人甲' }, Date.now(), '领用人甲');
  const signedData = stateWith({ members, dispatches: { d1: root }, signoffs: { s1: signoff } }).data;
  const otherLead = { ...areaLead, name: '其他领用人', username: 'other.lead', memberId: 'm-other' };
  const permissionViolations = validateMutation({
    previousData: { tomb: {}, dispatches: {} },
    nextData: { tomb: {}, dispatches: { d2: child } },
    fullData: signedData,
    who: otherLead,
  });
  assert.match(permissionViolations.join('\n'), /只有上级分发签收人或管理员可以继续下发/);
});

test('仅 QC 上级部门的分发支持继续下发', () => {
  const now = Date.now();
  const parent = rec('d1', {
    mid: 'm1', parentDept: 'Rel Lab', region: '实验室二期', qty: 4,
    claimantId: 'm-lead', claimantName: '领用人甲',
  }, now - 1000, '审核员甲');
  const signoff = rec('s1', { did: 'd1', signer: '领用人甲' }, now, '领用人甲');
  const child = rec('d2', {
    parentDispatchId: 'd1', dispatchLevel: 2, mid: 'm1', parentDept: 'Rel Lab', region: '实验室二期', qty: 1,
    claimantId: 'm-lead', claimantName: '领用人甲',
  }, now + 1, '审核员甲');
  const data = stateWith({ members, dispatches: { d1: parent }, signoffs: { s1: signoff } }).data;
  const violations = validateMutation({
    previousData: { tomb: {}, dispatches: {} },
    nextData: { tomb: {}, dispatches: { d2: child } },
    fullData: data,
    who: reviewer,
  });
  assert.match(violations.join('\n'), /仅 QC 上级部门的分发支持继续下发/);
});

test('上级分发数量不能小于已继续下发数量，也不能删除已有下级的分发', () => {
  const now = Date.now();
  const root = rec('d1', {
    mid: 'm1', parentDept: 'QC', region: '', qty: 10,
    claimantId: 'm-lead', claimantName: '领用人甲',
  }, now - 2000, '审核员甲');
  const child = rec('d2', {
    parentDispatchId: 'd1', dispatchLevel: 2, mid: 'm1', parentDept: 'QC', region: 'IPQC2', qty: 4,
    claimantId: 'm-sub', claimantName: '领用人乙',
  }, now - 1000, '领用人甲');
  const data = stateWith({ members, dispatches: { d1: root, d2: child } }).data;
  const reduced = rec('d1', {
    mid: 'm1', parentDept: 'QC', region: '', qty: 3,
    claimantId: 'm-lead', claimantName: '领用人甲',
  }, now, '审核员甲');
  const qtyViolations = validateMutation({
    previousData: { tomb: {}, dispatches: { d1: root, d2: child } },
    nextData: { tomb: {}, dispatches: { d1: reduced } },
    fullData: data,
    who: reviewer,
  });
  assert.match(qtyViolations.join('\n'), /分发数量不能小于已继续下发的数量/);

  const deleteViolations = validateMutation({
    previousData: { tomb: {}, dispatches: { d1: root, d2: child } },
    nextData: { tomb: { d1: now + 1 }, dispatches: { d1: root, d2: child } },
    fullData: data,
    who: systemAdmin,
  });
  assert.match(deleteViolations.join('\n'), /该分发已有下级流转记录，不能删除/);
});

test('分发数量不能超过该批次实收数量', () => {
  const data = stateWith({
    materials: { m1: rec('m1', { name: '无尘布' }) },
    members,
    purchases: { p1: purchase() },
    arrivals: { a1: rec('a1', { pid: 'p1', mid: 'm1', arrQty: 10 }) },
    receipts: { r1: rec('r1', { aid: 'a1', recvQty: 5 }) },
    dispatches: {
      d0: rec('d0', {
        aid: 'a1', mid: 'm1', parentDept: 'QC', region: 'IPQC2', qty: 4,
        claimantId: 'm-lead', claimantName: '领用人甲',
      }),
    },
  }).data;
  const dispatch = rec('d1', {
    aid: 'a1', mid: 'm1', parentDept: 'QC', region: 'IPQC2', qty: 2,
    claimantId: 'm-lead', claimantName: '领用人甲',
  });
  const violations = validateMutation({
    previousData: { tomb: {}, dispatches: {} },
    nextData: { tomb: {}, dispatches: { d1: dispatch } },
    fullData: data,
    who: reviewer,
  });
  assert.match(violations.join('\n'), /不能超过该批次的实收数量/);
});

test('区域领用人不能跨区域签字，且签字人必须与品集身份一致', () => {
  const dispatch = rec('d1', {
    aid: 'a1', mid: 'm1', region: 'IPQC3', qty: 1,
    claimantId: 'm-lead', claimantName: '领用人甲',
  });
  const data = stateWith({ members, dispatches: { d1: dispatch } }).data;
  const signoff = rec('s1', { did: 'd1', signer: '领用人甲' }, Date.now(), '领用人甲');
  const wrongRegion = validateMutation({
    previousData: { tomb: {}, signoffs: {} },
    nextData: { tomb: {}, signoffs: { s1: signoff } },
    fullData: data,
    who: areaLead,
  });
  assert.match(wrongRegion.join('\n'), /只能确认所属区域/);

  const multiRegionLead = { ...areaLead, regions: ['IPQC2', 'IPQC3'] };
  assert.deepEqual(validateMutation({
    previousData: { tomb: {}, signoffs: {} },
    nextData: { tomb: {}, signoffs: { s1: signoff } },
    fullData: data,
    who: multiRegionLead,
  }), []);

  const area3 = { ...areaLead, region: 'IPQC3' };
  const wrongSigner = rec('s2', { did: 'd1', signer: '其他人' }, Date.now(), '领用人甲');
  const signerViolations = validateMutation({
    previousData: { tomb: {}, signoffs: {} },
    nextData: { tomb: {}, signoffs: { s2: wrongSigner } },
    fullData: data,
    who: area3,
  });
  assert.match(signerViolations.join('\n'), /必须与当前品集登录身份一致/);
});

test('隶属区域领用人只能确认分配给本人的分发单', () => {
  const data = stateWith({
    members,
    dispatches: {
      d1: rec('d1', {
        aid: 'a1', mid: 'm1', region: 'IPQC2', qty: 1,
        claimantId: 'm-lead', claimantName: '领用人甲',
      }),
    },
  }).data;
  const signoff = rec('s1', { did: 'd1', signer: '领用人乙' }, Date.now(), '领用人乙');
  const violations = validateMutation({
    previousData: { tomb: {}, signoffs: {} },
    nextData: { tomb: {}, signoffs: { s1: signoff } },
    fullData: data,
    who: subordinate,
  });
  assert.match(violations.join('\n'), /只能确认分配给本人的单据/);
});

test('同一分发单只能确认一次', () => {
  const data = stateWith({
    members,
    dispatches: {
      d1: rec('d1', {
        aid: 'a1', mid: 'm1', region: 'IPQC2', qty: 1,
        claimantId: 'm-lead', claimantName: '领用人甲',
      }),
    },
    signoffs: { s1: rec('s1', { did: 'd1', signer: '领用人甲' }) },
  }).data;
  const duplicate = rec('s2', { did: 'd1', signer: '领用人甲' }, Date.now() + 1);
  const violations = validateMutation({
    previousData: { tomb: {}, signoffs: {} },
    nextData: { tomb: {}, signoffs: { s2: duplicate } },
    fullData: data,
    who: systemAdmin,
  });
  assert.match(violations.join('\n'), /只能签字确认一次/);
});

test('成员名单仅系统管理员可维护，隶属领用人必须绑定同区域上级', () => {
  const data = stateWith({ members }).data;
  const candidate = rec('m-new', {
    name: '领用人丙', username: 'area.c', role: '隶属区域领用人', region: 'IPQC2',
    supervisorId: 'm-lead', enabled: true,
  });
  const allowed = validateMutation({
    previousData: { tomb: {}, members },
    nextData: { tomb: {}, members: { ...members, 'm-new': candidate } },
    fullData: data,
    who: systemAdmin,
  });
  assert.deepEqual(allowed, []);

  const denied = validateMutation({
    previousData: { tomb: {}, members },
    nextData: { tomb: {}, members: { ...members, 'm-new': candidate } },
    fullData: data,
    who: reviewer,
  });
  assert.match(denied.join('\n'), /仅系统管理员可维护/);

  const invalid = rec('m-bad', {
    name: '领用人丁', role: '隶属区域领用人', region: 'IPQC3', supervisorId: 'm-lead',
  });
  const invalidViolations = validateMutation({
    previousData: { tomb: {}, members },
    nextData: { tomb: {}, members: { ...members, 'm-bad': invalid } },
    fullData: data,
    who: systemAdmin,
  });
  assert.match(invalidViolations.join('\n'), /全部区域必须由上级区域领用人覆盖/);

  const multiLead = rec('m-multi-lead', {
    name: '多区域负责人', username: 'multi.lead', role: '区域领用人',
    region: 'IPQC2', regions: ['IPQC2', 'IPQC3'], enabled: true,
  });
  const multiSubordinate = rec('m-multi-sub', {
    name: '多区域隶属领用人', username: 'multi.sub', role: '隶属区域领用人',
    region: 'IPQC2', regions: ['IPQC2', 'IPQC3'], supervisorId: 'm-multi-lead', enabled: true,
  });
  const multiData = stateWith({
    members: { ...members, 'm-multi-lead': multiLead, 'm-multi-sub': multiSubordinate },
  }).data;
  assert.deepEqual(validateMutation({
    previousData: { tomb: {}, members: { ...members, 'm-multi-lead': multiLead } },
    nextData: { tomb: {}, members: { ...members, 'm-multi-lead': multiLead, 'm-multi-sub': multiSubordinate } },
    fullData: multiData,
    who: systemAdmin,
  }), []);
});

test('成员审批路由必须引用启用且角色匹配的审核人与核准人', () => {
  const data = stateWith({ members }).data;
  const invalid = rec('m-route-invalid', {
    name: '路由错误人员', username: 'bad.route', role: '区域领用人', region: 'IPQC2',
    enabled: true, approvalMode: 'two_step', reviewerId: 'm-sub', approverId: 'm-reviewer',
  });
  const violations = validateMutation({
    previousData: { tomb: {}, members },
    nextData: { tomb: {}, members: { ...members, 'm-route-invalid': invalid } },
    fullData: data,
    who: systemAdmin,
  });
  assert.match(violations.join('\n'), /两级审核必须指定有效的审核员/);
  assert.match(violations.join('\n'), /两级审核必须指定有效的核准员/);
});

test('隶属区域领用人可以确认分配给本人的分发单', () => {
  const data = stateWith({
    members,
    dispatches: {
      d1: rec('d1', {
        aid: 'a1', mid: 'm1', region: 'IPQC2', qty: 1,
        claimantId: 'm-sub', claimantName: '领用人乙',
      }),
    },
  }).data;
  const signoff = rec('s1', { did: 'd1', signer: '领用人乙' }, Date.now(), '领用人乙');
  const violations = validateMutation({
    previousData: { tomb: {}, signoffs: {} },
    nextData: { tomb: {}, signoffs: { s1: signoff } },
    fullData: data,
    who: subordinate,
  });
  assert.deepEqual(violations, []);
});

test('系统管理员修改已核准申领时必须重新进入审核流程', () => {
  const before = purchase();
  const after = rec('p1', {
    mid: 'm1', qty: 12, date: '2026-11-18', approvalStatus: '待审核', ...twoStepRoute,
  }, Date.now() + 1, '张三');
  const data = stateWith({
    materials: { m1: rec('m1', { name: '无尘布' }) },
    members,
    purchases: { p1: before },
  }).data;
  const violations = validateMutation({
    previousData: { tomb: {}, purchases: { p1: before } },
    nextData: { tomb: {}, purchases: { p1: after } },
    fullData: data,
    who: systemAdmin,
  });
  assert.deepEqual(violations, []);
});

test('申领请购来源只接受 OA请购、行政请购和其他', () => {
  const data = stateWith({
    materials: { m1: rec('m1', { name: '无尘布' }) },
    members,
  }).data;
  const valid = rec('p1', {
    mid: 'm1', qty: 1, approvalStatus: '待审核', requestSource: '行政请购', ...twoStepRoute,
  }, Date.now(), '领用人甲');
  assert.deepEqual(validateMutation({
    previousData: { tomb: {}, purchases: {} },
    nextData: { tomb: {}, purchases: { p1: valid } },
    fullData: data,
    who: areaLead,
  }), []);
  const invalid = rec('p2', {
    mid: 'm1', qty: 1, approvalStatus: '待审核', requestSource: '外部来源', ...twoStepRoute,
  }, Date.now(), '领用人甲');
  assert.match(validateMutation({
    previousData: { tomb: {}, purchases: {} },
    nextData: { tomb: {}, purchases: { p2: invalid } },
    fullData: data,
    who: areaLead,
  }).join('\n'), /请购来源无效/);
});

test('数量缺失的导入行可作为待补充保存，但不能以零数量进入审核', () => {
  const data = stateWith({
    materials: { m1: rec('m1', { name: '无尘布' }) },
    members,
  }).data;
  const incomplete = rec('p-incomplete', {
    mid: 'm1', qty: 0, qtyRaw: '', date: '', dateRaw: '',
    approvalStatus: '待补充', requestSource: '其他', ...twoStepRoute,
  }, Date.now(), '领用人甲');
  assert.deepEqual(validateMutation({
    previousData: { tomb: {}, purchases: {} },
    nextData: { tomb: {}, purchases: { 'p-incomplete': incomplete } },
    fullData: data,
    who: areaLead,
  }), []);

  const pending = rec('p-incomplete', {
    mid: 'm1', qty: 0, qtyRaw: '', date: '', dateRaw: '',
    approvalStatus: '待审核', requestSource: '其他', ...twoStepRoute,
  }, Date.now() + 1, '领用人甲');
  assert.match(validateMutation({
    previousData: { tomb: {}, purchases: { 'p-incomplete': incomplete } },
    nextData: { tomb: {}, purchases: { 'p-incomplete': pending } },
    fullData: data,
    who: areaLead,
  }).join('\n'), /申领数量必须大于 0/);
});
