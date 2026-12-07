import { describe, expect, it } from "vitest";

import {
  isApplicationOnlyPath,
  resolvePortalLandingPath,
} from "@/modules/portal-access";

describe("portal access scope", () => {
  it("allows only the material trace application for app-only accounts", () => {
    expect(isApplicationOnlyPath("/apps/wuzhi-trace")).toBe(true);
    expect(isApplicationOnlyPath("/apps/wuzhi-trace/launch")).toBe(true);
    expect(isApplicationOnlyPath("/apps/wuzhi-trace?source=portal")).toBe(true);
    expect(isApplicationOnlyPath("/apps")).toBe(false);
    expect(isApplicationOnlyPath("/apps/bof-boxplot")).toBe(false);
    expect(isApplicationOnlyPath("/quality")).toBe(false);
  });

  it("redirects app-only accounts back to material trace from portal modules", () => {
    expect(resolvePortalLandingPath("/", true)).toBe("/apps/wuzhi-trace");
    expect(resolvePortalLandingPath("/onboarding", true)).toBe(
      "/apps/wuzhi-trace",
    );
    expect(resolvePortalLandingPath("/apps/wuzhi-trace/launch", true)).toBe(
      "/apps/wuzhi-trace/launch",
    );
  });

  it("does not alter full-portal accounts", () => {
    expect(resolvePortalLandingPath("/quality", false)).toBe("/quality");
  });
});
