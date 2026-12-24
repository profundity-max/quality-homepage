import { describe, expect, it } from "vitest";

import {
  getApplication,
  listApplications,
} from "@/modules/application-catalog";

describe("application catalog", () => {
  it("exposes the BOF application with stable navigation metadata", () => {
    expect(getApplication("bof-boxplot")).toMatchObject({
      name: "BOF 箱线图与散点图",
      version: "V1.3",
      status: "available",
      href: "/apps/bof-boxplot",
      runtimeHref: "/apps/bof-boxplot/run",
      templateHref: "/apps/bof-boxplot/template",
    });
  });

  it("keeps application identifiers unique", () => {
    const ids = listApplications().map((application) => application.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("exposes the CQE yield site through the controlled launch route", () => {
    expect(getApplication("cqe-yield-analysis")).toMatchObject({
      name: "CQE 测试线良率分析",
      version: "V1.9.5",
      status: "available",
      href: "/apps/cqe-yield-analysis",
      runtimeHref: "/apps/cqe-yield-analysis/launch",
    });
    expect(getApplication("cqe-yield-analysis")?.templateHref).toBeUndefined();
  });

  it("exposes the material trace application through the portal launch route", () => {
    expect(getApplication("wuzhi-trace")).toMatchObject({
      name: "物资申领与消耗追溯",
      version: "V1.2.58",
      status: "available",
      summary:
        "支持成员多区域、批量到货签收与完整上级部门/分发区域两级联动下发、仅QC多级流转下发与流程留痕、批量物料下发展示物料档案规格与描述、批量电子签字、申领两级审批、OA/行政双模板导入、表头自动匹配与物料编码名称双字段核对、模板视图记录隔离、总仪表盘（默认首页、当前行政用品、二级部门树形多选与上级聚合筛选、月度-部门-物料三级堆叠柱状图〔请购在下、结余在上、物料明细请购/结余普通白字标签、小值/零值补显、柱顶显示消耗、悬停显示千分位明细〕、独立预警图表区〔库存周转与预警趋势图：月度库存/领用比蓝线、橙色阈值线、超领/积压预警点、悬停与点击下钻、预警明细导出〕、界面精简）、库存预警（企业微信应用消息、部门/二级部门负责人分区、管理员全量接收、每两周汇总、周期去重、处理状态回写与预警中心）、库存仪表盘（待下发蓝色/库存绿色图表下钻、筛选导出与删除物料同步剔除）、多级部门联动筛选（含完整上级部门归并）、对比图表和台账导出。",
      href: "/apps/wuzhi-trace",
      runtimeHref: "/apps/wuzhi-trace/launch",
    });
  });

  it("exposes the IPQC timeliness dashboard through the authenticated launch route", () => {
    expect(getApplication("ipqc-timeliness")).toMatchObject({
      name: "IPQC 时效看板",
      category: "时效管理",
      status: "available",
      href: "/apps/ipqc-timeliness/launch",
      runtimeHref: "/apps/ipqc-timeliness/launch",
    });
  });

  it("exposes the SPC CTQ dashboard through the authenticated launch route", () => {
    expect(getApplication("spc-ctq-monitor")).toMatchObject({
      name: "SPC CTQ 数据图",
      category: "过程质量",
      status: "available",
      href: "/apps/spc-ctq-monitor/launch",
      runtimeHref: "/apps/spc-ctq-monitor/launch",
    });
  });

  it("exposes the 7x flatness heatmap with two project tools", () => {
    expect(getApplication("flatness-heatmap")).toMatchObject({
      name: "7x 平面度热力图",
      category: "平面度分析",
      status: "available",
      href: "/apps/flatness-heatmap",
      runtimeHref: "/apps/flatness-heatmap/run/everest",
    });
  });
});
