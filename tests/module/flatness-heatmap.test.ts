import { describe, expect, test } from "vitest";

import { getFlatnessHeatmapProjects } from "@/modules/flatness-heatmap";

describe("flatness heatmap project catalog", () => {
  test("loads the synced Everest and Himalaya build metadata", async () => {
    const projects = await getFlatnessHeatmapProjects();

    expect(projects).toHaveLength(2);
    expect(projects[0]).toMatchObject({
      id: "everest",
      name: "Everest",
      displayVersion: "V1.2",
      file: "everest.html",
      pointCount: 48,
      requiredPointCount: 48,
      templateColumnCount: 50,
    });
    expect(projects[1]).toMatchObject({
      id: "himalaya",
      name: "Himalaya",
      displayVersion: "V3.4",
      file: "himalaya.html",
      pointCount: 128,
      requiredPointCount: 80,
      templateColumnCount: 130,
    });
    expect(projects.every((project) => project.sha256.length === 64)).toBe(
      true,
    );
  });
});
