# 7x 平面度热力图同步说明

品集应用中心的“7x 平面度热力图”由原 `07-AI Workfollow project` 中的两个独立单文件工具提供运行产物：

- Everest：`everest-heatmap/.build/index.html`
- Himalaya：`flatness-heatmap/.build/index.html`

原对话完成优化后，按以下流程同步到品集，避免在品集内重复维护算法代码。

## 1. 在原项目完成构建

在原 `07-AI Workfollow project` 目录执行对应构建命令：

```bash
npm run build:everest-heatmap
npm run build:flatness-heatmap
```

构建后会生成各自最新的 `.build/index.html` 和 `VERSION`。

## 2. 同步到品集

在品集仓库执行：

```bash
node scripts/sync-flatness-heatmaps.mjs "/path/to/07-AI Workfollow project"
```

同步脚本会：

1. 读取两个项目的 `.build/index.html` 和 `VERSION`。
2. 扫描并拒绝包含 `X9600`、`X9601`、`X7092`、`X7082` 的构建结果。
3. 覆盖 `app-assets/flatness-heatmap/everest.html` 和 `himalaya.html`。
4. 更新 `manifest.json`，记录版本、字节数、SHA-256 和同步时间。

## 3. 校验与发布

```bash
node scripts/sync-flatness-heatmaps.mjs --check
npm run test:module
npm run typecheck
npm run build
```

同步后按品集版本规则递增小版本、追加 `Q-Nexus项目变更说明.xlsx`、提交并推送 GitHub，构建并部署 Web 容器。若点位列或输入规则发生变化，还需同步更新 `src/modules/flatness-heatmap/index.ts` 与说明页上的模板要求。
