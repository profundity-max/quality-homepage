import { expect, test } from "@playwright/test";

test("app-only employee can enter material trace but no other portal module", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("用户名").fill("app-only-member");
  await page.getByLabel("密码").fill("app only secure password");
  await page.getByRole("button", { name: "登录", exact: true }).click();

  await expect(page).toHaveURL(/\/apps\/wuzhi-trace$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "物资申领与消耗追溯" }),
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "受限账号导航" }),
  ).toContainText("物资申领与消耗追溯");
  await expect(page.getByRole("link", { name: "品质知识" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "返回应用中心" })).toHaveCount(0);

  await page.goto("/apps/bof-boxplot");
  await expect(page).toHaveURL(/\/apps\/wuzhi-trace$/);
  await page.goto("/apps");
  await expect(page).toHaveURL(/\/apps\/wuzhi-trace$/);
  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/apps\/wuzhi-trace$/);

  const bof = await page.request.get("/apps/bof-boxplot/run", {
    maxRedirects: 0,
  });
  expect(bof.status()).toBe(403);
  const onboardingApi = await page.request.get("/api/search/quick?q=test", {
    maxRedirects: 0,
  });
  expect(onboardingApi.status()).toBe(403);

  const launch = await page.request.get("/apps/wuzhi-trace/launch", {
    maxRedirects: 0,
  });
  expect(launch.status()).toBe(302);
  expect(new URL(launch.headers().location!).pathname).toBe(
    "/wz/__qnexus_entry",
  );
});
