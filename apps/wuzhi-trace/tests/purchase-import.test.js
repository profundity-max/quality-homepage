'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function loadCore() {
  const source = readFileSync(join(__dirname, '..', 'public', 'core.js'), 'utf8');
  const context = {
    window: {},
    document: { readyState: 'loading', addEventListener() {} },
    console,
    setTimeout,
    clearTimeout,
    Blob,
    TextEncoder,
    TextDecoder,
    Response,
  };
  vm.createContext(context);
  vm.runInContext(source, context, { filename: 'public/core.js' });
  return context.window.WZ;
}

const W = loadCore();
const material = { code: 'CL-0001', name: '无尘布', spec: '9寸', unit: '包', note: '清洁用' };
const purchase = {
  mid: 'm1',
  oaApplicant: '张三',
  dept: '品质部',
  requestUnit: '品质一课',
  project: 'Jupiter',
  projectStage: '量产',
  areaStation: 'MP IPQC AOI',
  processName: '自动光学检测',
  qty: 50,
  date: '2026-12-01',
  purpose: '镜头清洁',
  location: '二期',
  requestSource: 'OA请购',
};

test('申领导入业务指纹忽略状态、随机 ID 和序号，同一业务数据得到同一指纹', () => {
  const first = W.purchaseImportKey({ ...purchase, id: 'pur_random_1', approvalStatus: '待审核' }, material);
  const second = W.purchaseImportKey({ ...purchase, id: 'pur_random_2', approvalStatus: '已核准', sequence: 99 }, material);
  assert.equal(first, second);
});

test('申领导入业务指纹能区分数量、日期、用途和物料', () => {
  const base = W.purchaseImportKey(purchase, material);
  assert.notEqual(base, W.purchaseImportKey({ ...purchase, qty: 51 }, material));
  assert.notEqual(base, W.purchaseImportKey({ ...purchase, date: '2026-12-02' }, material));
  assert.notEqual(base, W.purchaseImportKey({ ...purchase, purpose: '设备维护' }, material));
  assert.notEqual(base, W.purchaseImportKey(purchase, { ...material, code: 'CL-0002' }));
});

test('申领导入业务指纹对空白、全角半角和多余空格做稳定归一化', () => {
  const left = W.purchaseImportKey({ ...purchase, oaApplicant: ' 张三 ', purpose: '镜头 清洁' }, material);
  const right = W.purchaseImportKey({ ...purchase, oaApplicant: '张三', purpose: '镜头  清洁' }, material);
  assert.equal(left, right);
});
