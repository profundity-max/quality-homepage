"use client";

import { useState } from "react";
import type { LearningReport } from "@/modules/learning-stats/types";
import styles from "./stats.module.css";

const series = {
  activeUsers: "活跃人数",
  courseOpens: "课程打开",
  applicationLaunches: "应用启动",
  visits: "文章访问",
  downloads: "模板下载",
} as const;

export function ActivityTrend({ trend }: { trend: LearningReport["trend"] }) {
  const [key, setKey] = useState<keyof typeof series>("activeUsers");
  const peak = Math.max(0, ...trend.map((row) => row[key] ?? 0));
  const step = Math.max(1, Math.ceil(peak / 4));
  const scale = step * 4;
  const showChart = trend.some((row) => row[key] !== null);
  const labelIndexes = Array.from(
    new Set([0, Math.floor((trend.length - 1) / 2), trend.length - 1]),
  );
  return (
    <>
      <div className={styles.sectionHeader}>
        <h2 id="activity-trend-heading">每日参与趋势</h2>
        <label className={styles.chartControl}>
          <span>趋势指标</span>
          <select
            value={key}
            onChange={(event) =>
              setKey(event.target.value as keyof typeof series)
            }
          >
            {Object.entries(series).map(([name, label]) => (
              <option key={name} value={name}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {showChart ? (
        <figure className={styles.trend}>
          <div
            className={styles.plot}
            role="img"
            aria-label={`${series[key]}每日柱状图，单日最高 ${peak}。逐日数值见趋势数据表。`}
          >
            <div className={styles.plotScale} aria-hidden="true">
              {[scale, step * 3, step * 2, step, 0].map((value) => (
                <span key={value}>{value}</span>
              ))}
            </div>
            <div className={styles.plotBars} aria-hidden="true">
              {trend.map((row) => (
                <span
                  key={row.day}
                  title={`${row.day} · ${row[key] ?? "未采集"}`}
                >
                  {row[key] === null ? (
                    <i className={styles.unmeasured} />
                  ) : (
                    <i style={{ height: `${(row[key] / scale) * 100}%` }} />
                  )}
                </span>
              ))}
            </div>
          </div>
          <div className={styles.plotDates} aria-hidden="true">
            {labelIndexes.map((index) => (
              <span key={index}>{trend[index]?.day.slice(5)}</span>
            ))}
          </div>
          <figcaption className={styles.note}>
            按上海自然日统计 · 单日最高 {peak.toLocaleString("zh-CN")} ·
            灰色底纹表示未采集
          </figcaption>
        </figure>
      ) : (
        <p className={styles.note}>
          {trend.length
            ? "所选时段尚未采集此指标。"
            : "所选时段暂无可展示日期。"}
        </p>
      )}
    </>
  );
}
