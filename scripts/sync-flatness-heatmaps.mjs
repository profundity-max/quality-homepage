import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const repositoryRoot = path.resolve(import.meta.dirname, "..");
const destinationDirectory = path.join(
  repositoryRoot,
  "app-assets",
  "flatness-heatmap",
);
const projects = [
  { id: "everest", sourceProject: "everest-heatmap" },
  { id: "himalaya", sourceProject: "flatness-heatmap" },
];
const forbiddenCodePattern = /X(?:9600|9601|7092|7082)/i;

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function fail(message) {
  console.error(`热力图同步失败：${message}`);
  process.exitCode = 1;
}

async function verifySyncedAssets() {
  const manifestPath = path.join(destinationDirectory, "manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  for (const project of projects) {
    const synced = manifest.projects?.[project.id];
    if (!synced) throw new Error(`manifest 缺少 ${project.id}`);
    const html = await readFile(
      path.join(destinationDirectory, synced.file),
      "utf8",
    );
    if (forbiddenCodePattern.test(html)) {
      throw new Error(`${project.id} 包含禁止出现的 X 开头的旧项目编号`);
    }
    if (sha256(html) !== synced.sha256) {
      throw new Error(`${project.id} 文件校验值与 manifest 不一致`);
    }
    console.log(
      `${project.id}: ${synced.displayVersion} · ${synced.sha256.slice(0, 12)} · 通过`,
    );
  }
}

async function syncFromSource(sourceDirectory) {
  await mkdir(destinationDirectory, { recursive: true });
  const syncedProjects = {};

  for (const project of projects) {
    const projectDirectory = path.join(sourceDirectory, project.sourceProject);
    const buildPath = path.join(projectDirectory, ".build", "index.html");
    const versionPath = path.join(projectDirectory, "VERSION");
    const [buffer, versionText] = await Promise.all([
      readFile(buildPath),
      readFile(versionPath, "utf8"),
    ]);
    const html = buffer.toString("utf8");
    if (forbiddenCodePattern.test(html)) {
      throw new Error(
        `${project.id} 构建文件包含禁止出现的 X 开头的旧项目编号`,
      );
    }
    if (!html.includes("下载输入模板")) {
      throw new Error(`${project.id} 构建文件缺少输入模板入口`);
    }

    const version = versionText.trim();
    const displayVersion = `V${version.split(".").slice(0, 2).join(".")}`;
    const file = `${project.id}.html`;
    await copyFile(buildPath, path.join(destinationDirectory, file));
    syncedProjects[project.id] = {
      sourceProject: project.sourceProject,
      version,
      displayVersion,
      file,
      bytes: buffer.byteLength,
      sha256: sha256(buffer),
    };
    console.log(
      `${project.id}: ${displayVersion} · ${buffer.byteLength} bytes · 已同步`,
    );
  }

  const manifest = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    projects: syncedProjects,
  };
  await writeFile(
    path.join(destinationDirectory, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  console.log("已更新 app-assets/flatness-heatmap/manifest.json");
}

try {
  const args = process.argv.slice(2);
  if (args.includes("--check")) {
    await verifySyncedAssets();
  } else {
    const sourceDirectory = args[0] ?? process.env.Q_NEXUS_HEATMAP_SOURCE_DIR;
    if (!sourceDirectory) {
      throw new Error(
        '请传入原项目根目录，例如 node scripts/sync-flatness-heatmaps.mjs "/path/to/07-AI Workfollow project"',
      );
    }
    await syncFromSource(path.resolve(sourceDirectory));
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
