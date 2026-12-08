import { chromium } from "playwright";
import { expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { rcaCourse } from "../../../src/modules/learning/rca.ts";
import { problemDefinitionCourse } from "../../../src/modules/learning/problem-definition.ts";

const problemDefinition = process.env.RCA_COURSE === "problem-definition";
const course = problemDefinition ? problemDefinitionCourse : rcaCourse;
const output = problemDefinition
  ? "test-results/problem-definition"
  : "test-results/rca";
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const origin = process.env.RCA_BASE ?? "http://127.0.0.1:3011";
const fixture =
  process.env.RCA_ARTICLE ??
  (problemDefinition ? "article-3f3ed646" : "article-e93d377c");
const base = `${origin}/articles/${fixture}`;
const context = await browser.newContext({
  viewport: { width: 1440, height: 960 },
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
const main = page.getByRole("main");
const heading = () => main.getByRole("heading", { level: 1 });
const button = (name) => main.getByRole("button", { name, exact: true });
const snap = (name) =>
  page.screenshot({
    path: `${output}/${name}.png`,
    fullPage: true,
    animations: "disabled",
    style: "nextjs-portal { visibility: hidden }",
  });
const hit = async (name) => button(name).click();
const goNext = () => hit("下一步");
const navigate = (name) =>
  main
    .getByRole("navigation", { name: "课程导航" })
    .getByRole("button", { name, exact: true })
    .click();
const choose = (answer) => main.getByRole("radio").nth(answer).check();

try {
  await page.goto(`${origin}/learning`);
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("用户名").fill("editor");
  await page.getByLabel("密码").fill("editor secure password");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(heading()).toHaveText("学习中心");
  await page
    .getByRole("navigation", { name: "主导航" })
    .getByRole("link", { name: "首页", exact: true })
    .click();
  const center = main.getByRole("link", { name: "进入学习中心", exact: true });
  await expect(center).toBeVisible();
  await snap("desktop-learning-entry");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(center).toBeInViewport();
  await snap("mobile-learning-entry");
  await page.setViewportSize({ width: 1440, height: 960 });
  await center.click();
  await expect(heading()).toHaveText("学习中心");
  await snap("desktop-learning-center");
  await main
    .getByRole("link", { name: `进入 ${course.title}`, exact: true })
    .click();
  await expect(heading()).toHaveText(course.title);
  if (!course.selfStudy) await expect(button("案例模拟")).toBeDisabled();
  await expect(button("后测")).toBeDisabled();
  const a11y = await new AxeBuilder({ page })
    .include("main")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  assert.deepEqual(
    a11y.violations.map((v) => v.id),
    [],
  );
  await snap("desktop-map");
  await main.getByRole("link", { name: "原文查阅", exact: true }).click();
  await expect(page).toHaveURL(base);
  await main
    .getByRole("link", { name: `进入 ${course.title} 学习模式`, exact: true })
    .click();
  const assessment = async (set, label, wrongFirst) => {
    for (let i = 0; i < set.length; i++) {
      const item = set[i];
      const answer =
        i === 0 && wrongFirst ? (item.correct + 1) % 3 : item.correct;
      await choose(answer);
      if (i + 1 < set.length) {
        await expect(button(`提交${label}`)).toBeDisabled();
        await hit("下一题");
      }
    }
    await expect(main.getByText("正确答案", { exact: false })).toHaveCount(0);
    await hit(`提交${label}`);
    await hit("确认提交");
    await expect(main.getByRole("status")).toContainText(
      `${set.length - Number(wrongFirst)} / ${set.length}`,
    );
  };
  if (course.pre.length) {
    await hit("开始前测");
    await assessment(course.pre, "前测", true);
    await goNext();
  } else {
    await expect(button("前测")).toHaveCount(0);
    await hit("开始学习");
    await expect(main.getByText(/VC（Vapor Chamber，均热板）/)).toBeVisible();
    await snap("desktop-scenario");
  }
  await expect(heading()).toHaveText("工程情景");
  await goNext();
  const practice = async (item, wrong = false) => {
    await choose(wrong ? (item.correct + 1) % 3 : item.correct);
    await hit("检验判断");
    await expect(main.getByRole("status")).toHaveText(
      wrong ? "需要复核" : "判断正确",
    );
  };
  for (const [mi, m] of course.modules.entries()) {
    for (const card of m.cards) {
      await expect(heading()).toHaveText(card.title);
      if (course.inlineChecks) {
        const item = m.checks.find((check) => check.card === card.id);
        assert.ok(item);
        const last = mi === course.modules.length - 1;
        const next = last ? "进入案例阶段" : "下一步";
        await expect(button(next)).toBeEnabled();
        await expect(main.getByRole("radio")).toHaveCount(item.options.length);
        if (mi === 0) {
          await expect(button(course.modules[mi + 1].title)).toBeEnabled();
          await snap("desktop-first-lesson");
          const reference = main.getByRole("link", { name: /原文 按目标选择/ });
          await expect(reference).toBeHidden();
          await main.getByText("查阅相关原文章节", { exact: true }).click();
          await expect(reference).toBeVisible();
          await main.getByText("查阅相关原文章节", { exact: true }).click();
        }
        if (mi !== 1) await practice(item, mi === 0);
        if (mi === 0) {
          await expect(
            main.locator("li").filter({ hasText: "正确答案 · " }),
          ).toHaveCSS("color", "rgb(40, 98, 68)");
          await expect(
            main.locator("li").filter({ hasText: "你的选择（错误）" }),
          ).toHaveCSS("color", "rgb(163, 51, 54)");
          await snap("desktop-colored-feedback");
          await navigate("知识地图");
          await page.reload();
          await expect(button("继续学习")).toBeVisible();
          await main
            .getByRole("link", { name: "学习中心", exact: true })
            .click();
          await main
            .getByRole("link", {
              name: `继续学习 ${course.title}`,
              exact: true,
            })
            .click();
          await expect(heading()).toHaveText(card.title);
          await hit("再练一次");
          await practice(item);
        }
        if (!last) await goNext();
        continue;
      }
      await goNext();
      if (card.recall) {
        const flip = button("翻转卡片");
        await flip.focus();
        await page.keyboard.press("Enter");
        await expect(main.locator("#recall-answer")).toBeVisible();
        await hit("隐藏答案");
        await expect(main.locator("#recall-answer")).toBeHidden();
        await goNext();
      }
    }
    if (course.inlineChecks) continue;
    for (const [qi, item] of m.checks.entries()) {
      await practice(item, mi === 0 && qi === 0);
      if (mi === 0 && qi === 0) {
        await hit("回顾相关卡片");
        await expect(heading()).toHaveText(m.cards[0].title);
        await hit("返回题目");
        await expect(main.getByRole("status")).toHaveText("需要复核");
        await hit("再练一次");
        await practice(item);
      }
      if (mi < course.modules.length - 1 || qi + 1 < m.checks.length)
        await goNext();
    }
  }
  await hit("进入案例阶段");
  for (const [i, stage] of course.simulation.stages.entries()) {
    await expect(heading()).toHaveText(stage.title);
    const last = i === course.simulation.stages.length - 1;
    await expect(button(last ? "下一步" : "进入案例阶段")).toBeDisabled();
    if (!last)
      await expect(
        main.getByText(course.simulation.stages[i + 1].evidence, {
          exact: true,
        }),
      ).toHaveCount(0);
    if (i === 3 || (problemDefinition && stage.table)) {
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(
        main.getByRole("region", {
          name: stage.table?.label ?? "受控试验数据",
        }),
      ).toBeVisible();
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      );
      await page.evaluate(() => window.scrollTo(0, 0));
      await snap("mobile-evidence");
      await page.reload();
      await expect(heading()).toHaveText(stage.title);
      await navigate("知识地图");
      await hit(course.selfStudy ? "继续学习" : "返回学习位置");
      await expect(heading()).toHaveText(stage.title);
      await page.setViewportSize({ width: 1440, height: 960 });
    }
    if (stage.writeUp) {
      const draft = main.getByRole("textbox", { name: stage.writeUp.prompt });
      const value =
        "7 月 8 日发货前检验发现，3 号线 VC 漏率超限，实检 5/25 件，两批待追溯。";
      await draft.fill(value);
      await page.reload();
      await expect(draft).toHaveValue(value);
      await hit("开始自评");
      await expect(button("保存自评")).toBeDisabled();
      for (const [index, field] of (
        await main.getByRole("combobox").all()
      ).entries()) {
        await field.selectOption(index === 0 ? "no" : "yes");
      }
      await hit("保存自评");
      await expect(main.getByRole("status")).toContainText("1 项待补充");
      await page.reload();
      await expect(main.getByRole("status")).toContainText("1 项待补充");
      await expect(
        main.getByText(stage.writeUp.example, { exact: false }),
      ).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 0));
      await snap("desktop-write-up");
    } else {
      await practice(stage.question);
    }
    await hit(last ? "下一步" : "进入案例阶段");
  }
  await expect(heading()).toHaveText("后测");
  await assessment(course.post, "后测", true);
  await hit("查看学习总结");
  await expect(heading()).toHaveText("学习总结");
  const totalPractice =
    course.modules.flatMap((module) => module.checks).length +
    course.simulation.stages.length -
    (course.selfStudy ? 2 : 0);
  await expect(
    main.getByText(`${totalPractice - 1} / ${totalPractice}`, { exact: true }),
  ).toBeVisible();
  await expect(
    main.getByText(`${course.post.length - 1} / ${course.post.length}`, {
      exact: true,
    }),
  ).toBeVisible();
  await snap("desktop-summary");
  await page.reload();
  await expect(heading()).toHaveText("学习总结");
  await main.getByRole("link", { name: "改版对比", exact: true }).click();
  await expect(
    main.getByRole("region", { name: "知识覆盖矩阵" }).locator("tbody tr"),
  ).toHaveCount(course.coverage.length);
  await expect(
    main.getByRole("region", { name: "改版对比表" }).locator("tbody tr"),
  ).toHaveCount(10);
  await snap("desktop-comparison");
  await main
    .getByRole("link", {
      name: problemDefinition ? "3W1H 与诊断阶段分工" : "问题定义与 3W1H",
      exact: true,
    })
    .click();
  await expect(page).toHaveURL(/#toc-/);
  await expect(
    page.locator("article").getByRole("heading", {
      name: problemDefinition ? /用 3W1H 描述/ : /先把 Problem/,
    }),
  ).toBeVisible();
  const otherArticle = problemDefinition
    ? "article-e93d377c"
    : "article-3f3ed646";
  await page.goto(`${origin}/articles/${otherArticle}/learn`);
  await expect(
    button(problemDefinition ? "开始前测" : "开始学习"),
  ).toBeVisible();
  await page.goto(`${base}/learn`);
  await expect(heading()).toHaveText("学习总结");
  await page.goto(`${origin}/articles/anova-intro`);
  await expect(main.getByRole("link", { name: /进入.*学习模式/ })).toHaveCount(
    0,
  );
  assert.equal(
    (await page.goto(`${origin}/articles/anova-intro/learn`)).status(),
    404,
  );
  assert.deepEqual(errors, []);
  console.log(
    `PASS: authentication, original/reference route, ${course.inlineChecks ? "direct start, optional checks, feedback colors and saved self-review" : "pre-test and keyboard recall"}, retry and first score, ${course.simulation.stages.length} gated case stage(s), mobile table, resume, post-test, summary, matrix, unrelated article, Axe WCAG and no page errors`,
  );
} finally {
  await browser.close();
}
