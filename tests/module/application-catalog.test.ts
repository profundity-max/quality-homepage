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
      version: "V1.2.23",
      status: "available",
      summary:
        "支持申领两级审批与批量处理、OA/行政双模板导入与自动字段映射、OA/行政请购来源分析、成员区域归属、到货签收并自动带出申领上下文、指定领用人分发、库存预警与台账导出。",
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
});
