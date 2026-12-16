import { describe, expect, test, vi } from "vitest";

import { GET as runApplication } from "@/app/apps/flatness-heatmap/run/[project]/route";

const context = vi.hoisted(() => ({
  signedIn: true,
  username: "quality.user",
}));

vi.mock("@/app/session", () => ({
  getCurrentSession: async () =>
    context.signedIn
      ? {
          member: {
            id: "00000000-0000-4000-8000-000000000005",
            username: context.username,
            displayName: "质量用户",
            role: "reader",
          },
          mustChangePassword: false,
        }
      : null,
}));

vi.mock("@/modules/learning-stats/center-activity", () => ({
  recordApplicationLaunch: async () => undefined,
}));

function request(project: string) {
  return new Request(`http://localhost/apps/flatness-heatmap/run/${project}`);
}

function routeContext(project: string) {
  return { params: Promise.resolve({ project }) };
}

describe("7x flatness heatmap HTTP boundary", () => {
  test("anonymous visitors are redirected to login", async () => {
    context.signedIn = false;
    context.username = "quality.user";
    const response = await runApplication(
      request("everest"),
      routeContext("everest"),
    );
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "/login?next=%2Fapps%2Fflatness-heatmap%2Frun%2Feverest",
    );
  });

  test("signed-in users receive both self-contained project tools", async () => {
    context.signedIn = true;
    context.username = "quality.user";

    const everest = await runApplication(
      request("everest"),
      routeContext("everest"),
    );
    expect(everest.status).toBe(200);
    expect(everest.headers.get("content-type")).toBe(
      "text/html; charset=utf-8",
    );
    expect(everest.headers.get("cache-control")).toContain("private");
    const everestHtml = await everest.text();
    expect(everestHtml).toContain("Everest 平面度与裙边高度热力图小程序 V1.2");
    expect(everestHtml).not.toMatch(/X(?:9600|9601|7092|7082)/i);

    const himalaya = await runApplication(
      request("himalaya"),
      routeContext("himalaya"),
    );
    expect(himalaya.status).toBe(200);
    const himalayaHtml = await himalaya.text();
    expect(himalayaHtml).toContain("Himalaya");
    expect(himalayaHtml).toContain("FAI106 平面度热力图");
    expect(himalayaHtml).not.toMatch(/X(?:9600|9601|7092|7082)/i);
  });

  test("unknown projects are rejected and app-only accounts remain restricted", async () => {
    context.signedIn = true;
    context.username = "quality.user";
    const unknown = await runApplication(
      request("unknown"),
      routeContext("unknown"),
    );
    expect(unknown.status).toBe(404);

    context.username = "18114";
    const restricted = await runApplication(
      request("everest"),
      routeContext("everest"),
    );
    expect(restricted.status).toBe(403);
  });
});
