export interface PortalApplication {
  id: string;
  name: string;
  shortName: string;
  summary: string;
  category: string;
  version: string;
  owner: string;
  status: "available" | "maintenance";
  href: string;
  runtimeHref: string;
  templateHref?: string;
}

const applications: readonly PortalApplication[] = [
  {
    id: "bof-boxplot",
    name: "BOF 箱线图与散点图",
    shortName: "BOF",
    summary:
      "按 BinType 混合绘制 Bin 区间或 Spec 上下限；BinPlot 不完整自动降级，BinType 空白时一尺寸一图。",
    category: "质量分析",
    version: "V1.3",
    owner: "品质部",
    status: "available",
    href: "/apps/bof-boxplot",
    runtimeHref: "/apps/bof-boxplot/run",
    templateHref: "/apps/bof-boxplot/template",
  },
  {
    id: "cqe-yield-analysis",
    name: "CQE 测试线良率分析",
    shortName: "CQE",
    summary:
      "查看 AOI、Delta-T 与 Tester 良率趋势，支持日期、线体和测试项分析。",
    category: "良率分析",
    version: "V1.9.5",
    owner: "品质部",
    status: "available",
    href: "/apps/cqe-yield-analysis",
    runtimeHref: "/apps/cqe-yield-analysis/launch",
  },
  {
    id: "wuzhi-trace",
    name: "物资申领与消耗追溯",
    shortName: "物资追溯",
    summary:
      "支持成员多区域、批量到货签收与完整上级部门/分发区域两级联动下发、仅QC多级流转下发与流程留痕、批量物料下发展示物料档案规格与描述、批量电子签字、申领两级审批、OA/行政双模板导入、表头自动匹配与物料编码名称双字段核对、模板视图记录隔离、总仪表盘（默认首页、当前行政用品、二级部门树形多选与上级聚合筛选、月度-部门-物料三级堆叠柱状图〔请购在下、结余在上、物料明细请购/结余普通白字标签、小值/零值补显、柱顶显示消耗、悬停显示千分位明细〕、独立预警图表区〔库存周转与预警趋势图：月度库存/领用比蓝线、橙色阈值线、超领/积压预警点、悬停与点击下钻、预警明细导出〕、界面精简）、库存预警（企业微信应用消息、部门/二级部门负责人分区、管理员全量接收、每两周汇总、周期去重、处理状态回写与预警中心）、库存仪表盘（待下发蓝色/库存绿色图表下钻、筛选导出与删除物料同步剔除）、多级部门联动筛选（含完整上级部门归并）、对比图表和台账导出。",
    category: "物资管理",
    version: "V1.2.58",
    owner: "品质部",
    status: "available",
    href: "/apps/wuzhi-trace",
    runtimeHref: "/apps/wuzhi-trace/launch",
  },
  {
    id: "ipqc-timeliness",
    name: "IPQC 时效看板",
    shortName: "IPQC 时效",
    summary: "跳转至 IPQC 时效看板，查看 IPQC 检验任务时效信息。",
    category: "时效管理",
    version: "外部看板",
    owner: "品质部",
    status: "available",
    href: "/apps/ipqc-timeliness/launch",
    runtimeHref: "/apps/ipqc-timeliness/launch",
  },
  {
    id: "spc-ctq-monitor",
    name: "SPC CTQ 数据图",
    shortName: "SPC CTQ",
    summary: "跳转至 SPC CTQ 数据图，查看 CTQ 过程数据监控。",
    category: "过程质量",
    version: "外部看板",
    owner: "品质部",
    status: "available",
    href: "/apps/spc-ctq-monitor/launch",
    runtimeHref: "/apps/spc-ctq-monitor/launch",
  },
  {
    id: "flatness-heatmap",
    name: "7x 平面度热力图",
    shortName: "7x 热力图",
    summary:
      "按 Everest 和 Himalaya 项目分析平面度与裙边高度点位，支持 SN 均值、等高线、色域调控和 PNG 导出。",
    category: "平面度分析",
    version: "双项目",
    owner: "品质部",
    status: "available",
    href: "/apps/flatness-heatmap",
    runtimeHref: "/apps/flatness-heatmap/run/everest",
  },
];

export function listApplications(): readonly PortalApplication[] {
  return applications;
}

export function getApplication(id: string): PortalApplication | undefined {
  return applications.find((application) => application.id === id);
}
