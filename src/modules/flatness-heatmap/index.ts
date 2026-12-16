import { readFile } from "node:fs/promises";
import path from "node:path";

export const flatnessHeatmapProjectIds = ["everest", "himalaya"] as const;

export type FlatnessHeatmapProjectId =
  (typeof flatnessHeatmapProjectIds)[number];

interface ProjectDefinition {
  id: FlatnessHeatmapProjectId;
  name: string;
  file: string;
  summary: string;
  charts: readonly string[];
  pointColumnSummary: string;
  pointCount: number;
  requiredPointCount: number;
  templateColumnCount: number;
  requiredColumns: string;
  optionalColumns: string;
  missingValueRule: string;
}

export interface FlatnessHeatmapProject extends ProjectDefinition {
  version: string;
  displayVersion: string;
  sha256: string;
  sourceProject: string;
}

const definitions: Record<FlatnessHeatmapProjectId, ProjectDefinition> = {
  everest: {
    id: "everest",
    name: "Everest",
    file: "everest.html",
    summary:
      "分析 FAI84、FAI85 平面度与 FAI81 裙边高度，共 3 张图和 48 个点位。",
    charts: ["FAI84 平面度", "FAI85 平面度", "FAI81 裙边高度"],
    pointColumnSummary: "FAI84_TC1～15、FAI85_BC1～15、FAI81_1～18",
    pointCount: 48,
    requiredPointCount: 48,
    templateColumnCount: 50,
    requiredColumns:
      "SN 列、FAI84_TC1～15、FAI85_BC1～15、FAI81_1～18，共 48 个点位列",
    optionalColumns: "检测时间",
    missingValueRule: "999、-999、空白或非数值均按缺测排除",
  },
  himalaya: {
    id: "himalaya",
    name: "Himalaya",
    file: "himalaya.html",
    summary:
      "分析 FAI106、FAI107 平面度与 FAI101 MID、IN 尺寸高度，共 4 张图和 128 个点位。",
    charts: ["FAI106 平面度", "FAI107 平面度", "FAI101 MID", "FAI101 IN"],
    pointColumnSummary:
      "FAI106_1～40、FAI107_1～40、FAI101_MID_1～24、FAI101_IN_49～72",
    pointCount: 128,
    requiredPointCount: 80,
    templateColumnCount: 130,
    requiredColumns: "SN 列、FAI106_1～40、FAI107_1～40，共 80 个平度点位列",
    optionalColumns:
      "检测时间、FAI101_MID_1～24、FAI101_IN_49～72，共 48 个尺寸点位列",
    missingValueRule: "空白或非数值按缺测处理",
  },
};

export function isFlatnessHeatmapProjectId(
  value: string,
): value is FlatnessHeatmapProjectId {
  return flatnessHeatmapProjectIds.includes(value as FlatnessHeatmapProjectId);
}

export function getFlatnessHeatmapProjectDefinition(
  id: FlatnessHeatmapProjectId,
): ProjectDefinition {
  return definitions[id];
}

interface SyncedManifest {
  schemaVersion: number;
  generatedAt: string;
  projects: Record<
    FlatnessHeatmapProjectId,
    {
      sourceProject: string;
      version: string;
      displayVersion: string;
      file: string;
      bytes: number;
      sha256: string;
    }
  >;
}

export async function getFlatnessHeatmapProjects(): Promise<
  readonly FlatnessHeatmapProject[]
> {
  const manifestPath = path.join(
    process.cwd(),
    "app-assets",
    "flatness-heatmap",
    "manifest.json",
  );
  const manifest = JSON.parse(
    await readFile(manifestPath, "utf8"),
  ) as SyncedManifest;

  return flatnessHeatmapProjectIds.map((id) => {
    const synced = manifest.projects[id];
    if (!synced) throw new Error(`热力图 manifest 缺少 ${id}`);
    return {
      ...definitions[id],
      version: synced.version,
      displayVersion: synced.displayVersion,
      sha256: synced.sha256,
      sourceProject: synced.sourceProject,
    };
  });
}
