import { describe, expect, it } from "vitest";

import {
  configuredApplicationOnlyIdentities,
  isApplicationOnlyMember,
  isApplicationOnlyPath,
  resolvePortalLandingPath,
} from "@/modules/portal-access";

describe("portal app-only allowlist", () => {
  it("contains only the nine configured production identities", () => {
    const identities = configuredApplicationOnlyIdentities({});
    expect([...identities].sort()).toEqual(
      [
        "10078",
        "18114",
        "22284",
        "6463",
        "8154",
        "8532",
        "9388",
        "9887",
        "王巧平",
      ].sort(),
    );
  });

  it("matches listed users by username or display name", () => {
    const identities = configuredApplicationOnlyIdentities({});
    expect(
      isApplicationOnlyMember(
        { username: "8154", displayName: "徐昊龙" },
        identities,
      ),
    ).toBe(true);
    expect(
      isApplicationOnlyMember(
        { username: "other", displayName: "王巧平" },
        identities,
      ),
    ).toBe(true);
    expect(
      isApplicationOnlyMember(
        { username: "member", displayName: "其他员工" },
        identities,
      ),
    ).toBe(false);
  });

  it("only allows the material trace application and its subpaths", () => {
    expect(isApplicationOnlyPath("/apps/wuzhi-trace")).toBe(true);
    expect(isApplicationOnlyPath("/apps/wuzhi-trace/launch")).toBe(true);
    expect(isApplicationOnlyPath("/apps")).toBe(false);
    expect(isApplicationOnlyPath("/quality")).toBe(false);
  });

  it("redirects app-only users back to material trace", () => {
    expect(resolvePortalLandingPath("/", true)).toBe("/apps/wuzhi-trace");
    expect(resolvePortalLandingPath("/apps/wuzhi-trace/launch", true)).toBe(
      "/apps/wuzhi-trace/launch",
    );
    expect(resolvePortalLandingPath("/quality", false)).toBe("/quality");
  });
});
