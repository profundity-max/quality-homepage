import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Download,
  FileSpreadsheet,
  ImageDown,
  Layers3,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
} from "lucide-react";
import { notFound } from "next/navigation";

import { getApplication } from "@/modules/application-catalog";
import { getFlatnessHeatmapProjects } from "@/modules/flatness-heatmap";

import { requirePortalSession } from "../../authorization";
import { PortalShell } from "../../portal-shell";
import styles from "./flatness-heatmap.module.css";

const sopSteps = [
  {
    title: "选择项目并下载模板",
    description:
      "Everest 与 Himalaya 使用不同点位列。先进入对应项目，在工具顶部点击“下载输入模板”。",
    icon: Download,
  },
  {
    title: "按列名填写测量数据",
    description:
      "每行填写一条检测记录并保留 SN。文件支持 XLSX、XLS 和 CSV，列名应与模板一致。",
    icon: FileSpreadsheet,
  },
  {
    title: "上传并确认 SN",
    description:
      "上传数据后可切换 SN 列，按自然顺序、记录数或最新检测时间排序，并搜索目标 SN。",
    icon: Search,
  },
  {
    title: "选择样本并调整视图",
    description:
      "未选 SN 时使用全部记录均值；单选或多选 SN 时按 SN 等权计算。可调控色域、点位标签和等高线。",
    icon: SlidersHorizontal,
  },
  {
    title: "查看并导出 PNG",
    description:
      "确认项目、样本和色标后导出图片。连续背景和等高线表示空间趋势，不代表未测区域的实测值。",
    icon: ImageDown,
  },
];

export default async function FlatnessHeatmapApplicationPage() {
  await requirePortalSession("/apps/flatness-heatmap");
  const application = getApplication("flatness-heatmap");
  if (!application) notFound();
  const projects = await getFlatnessHeatmapProjects();
  const chartCount = projects.reduce(
    (total, project) => total + project.charts.length,
    0,
  );
  const pointCount = projects.reduce(
    (total, project) => total + project.pointCount,
    0,
  );

  return (
    <PortalShell currentPath="/apps">
      <main id="main-content" tabIndex={-1} className={styles.layout}>
        <Link className={styles.backLink} href="/apps">
          <ArrowLeft size={16} aria-hidden="true" />
          返回应用中心
        </Link>

        <header className={styles.hero}>
          <div>
            <p className={styles.eyebrow}>
              {application.category} · {application.version}
            </p>
            <h1>{application.name}</h1>
            <p className={styles.lead}>{application.summary}</p>
            <p className={styles.privacy}>
              <ShieldCheck size={17} aria-hidden="true" />
              上传的测量文件只在当前浏览器本地处理，不上传到服务器。
            </p>
          </div>
          <div className={styles.projectActions} aria-label="选择热力图项目">
            {projects.map((project) => (
              <Link
                className={styles.projectAction}
                href={`/apps/flatness-heatmap/run/${project.id}`}
                key={project.id}
                target="_blank"
                rel="noreferrer"
              >
                <span>
                  <strong>{project.name}</strong>
                  <small>{project.displayVersion}</small>
                </span>
                <ArrowUpRight size={18} aria-hidden="true" />
              </Link>
            ))}
            <small>将在新窗口打开；运行版本随原工具构建同步更新。</small>
          </div>
        </header>

        <section className={styles.facts} aria-label="热力图概况">
          <div>
            <Layers3 size={19} aria-hidden="true" />
            <span>项目范围</span>
            <strong>Everest + Himalaya</strong>
          </div>
          <div>
            <FileSpreadsheet size={19} aria-hidden="true" />
            <span>分析内容</span>
            <strong>
              {chartCount} 张图 · {pointCount} 个点位
            </strong>
          </div>
          <div>
            <ShieldCheck size={19} aria-hidden="true" />
            <span>隐私边界</span>
            <strong>浏览器本地处理</strong>
          </div>
        </section>

        <section className={styles.projects} aria-labelledby="projects-title">
          <div className={styles.sectionHeading}>
            <p>项目入口</p>
            <h2 id="projects-title">按项目进入专用工具</h2>
          </div>
          <div className={styles.projectGrid}>
            {projects.map((project) => (
              <article className={styles.projectCard} key={project.id}>
                <div className={styles.projectCardHeader}>
                  <div>
                    <p>{project.displayVersion}</p>
                    <h3>{project.name}</h3>
                  </div>
                  <span className={styles.pointBadge}>
                    {project.pointCount} 个点位
                  </span>
                </div>
                <p className={styles.projectSummary}>{project.summary}</p>
                <div
                  className={styles.chartList}
                  aria-label={`${project.name} 图组`}
                >
                  {project.charts.map((chart) => (
                    <span key={chart}>{chart}</span>
                  ))}
                </div>
                <Link
                  className={styles.openProjectLink}
                  href={`/apps/flatness-heatmap/run/${project.id}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  打开 {project.name} 热力图
                  <ArrowUpRight size={17} aria-hidden="true" />
                </Link>
              </article>
            ))}
          </div>
        </section>

        <div className={styles.contentGrid}>
          <section className={styles.guide} aria-labelledby="sop-title">
            <div className={styles.sectionHeading}>
              <p>操作 SOP</p>
              <h2 id="sop-title">五步完成点位热力图</h2>
            </div>
            <ol>
              {sopSteps.map((step, index) => {
                const Icon = step.icon;
                return (
                  <li key={step.title}>
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    <div>
                      <div className={styles.stepTitle}>
                        <Icon size={17} aria-hidden="true" />
                        <h3>{step.title}</h3>
                      </div>
                      <p>{step.description}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          <aside className={styles.privacyCard} aria-labelledby="privacy-title">
            <ShieldCheck size={25} aria-hidden="true" />
            <p>数据处理说明</p>
            <h2 id="privacy-title">文件不上传服务器</h2>
            <ul>
              <li>只读取用户主动选择的本地文件</li>
              <li>SN 搜索、均值和插值均在浏览器完成</li>
              <li>页面不嵌入真实 SN，也不发起外部请求</li>
              <li>导出的 PNG 不会回写原始数据文件</li>
            </ul>
          </aside>
        </div>

        <section
          className={styles.requirements}
          aria-labelledby="requirements-title"
        >
          <div className={styles.sectionHeading}>
            <p>数据模板要求</p>
            <h2 id="requirements-title">按项目使用对应列结构</h2>
          </div>
          <div className={styles.requirementGrid}>
            {projects.map((project) => (
              <article className={styles.requirementCard} key={project.id}>
                <div className={styles.requirementHeader}>
                  <div>
                    <span>{project.displayVersion}</span>
                    <h3>{project.name}</h3>
                  </div>
                  <Upload size={19} aria-hidden="true" />
                </div>
                <dl>
                  <div>
                    <dt>文件格式</dt>
                    <dd>XLSX、XLS、CSV</dd>
                  </div>
                  <div>
                    <dt>输入模板</dt>
                    <dd>{project.templateColumnCount} 列，由工具内按钮生成</dd>
                  </div>
                  <div>
                    <dt>点位列</dt>
                    <dd>{project.pointColumnSummary}</dd>
                  </div>
                  <div>
                    <dt>必要数据</dt>
                    <dd>{project.requiredColumns}</dd>
                  </div>
                  <div>
                    <dt>可选数据</dt>
                    <dd>{project.optionalColumns}</dd>
                  </div>
                  <div>
                    <dt>缺测处理</dt>
                    <dd>{project.missingValueRule}</dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
          <p className={styles.note}>
            SN 列支持“产品 SN”“流程
            SN”“SN”“序列号”等名称。每行代表一条测量记录；同一 SN
            有多条记录时先计算该 SN 的点位均值，多选 SN 时再对各 SN 等权平均。
          </p>
        </section>
      </main>
    </PortalShell>
  );
}
