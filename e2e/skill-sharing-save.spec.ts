import { expect, test } from "@playwright/test";
test.use({ channel: process.env.PLAYWRIGHT_CHANNEL });
test.beforeEach(async ({ page }) => {
  await page.route("**/*", route =>
    new URL(route.request().url()).hostname === "127.0.0.1"
      ? route.continue()
      : route.abort()
  );
  await page.goto("/#my-resources", { waitUntil: "domcontentloaded" });
});

test("member sharing, duplicate validation, revoke, public and private persist", async ({
  page,
}, testInfo) => {
  await page
    .getByRole("button", { name: "更多操作 Rosetta 能量特征计算", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "分享权限", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "指定成员", exact: true }).click();
  await dialog.getByRole("textbox", { name: "成员邮箱" }).fill("not-an-email");
  await dialog.getByRole("button", { name: "添加成员", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText(/有效的成员邮箱/);
  await dialog
    .getByRole("textbox", { name: "成员邮箱" })
    .fill("COLLEAGUE@example.com");
  await dialog.getByRole("button", { name: "添加成员", exact: true }).click();
  await expect(
    dialog.getByText("colleague@example.com", { exact: true })
  ).toBeVisible();
  await dialog
    .getByRole("textbox", { name: "成员邮箱" })
    .fill("colleague@example.com");
  await dialog.getByRole("button", { name: "添加成员", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText(/已在分享列表/);
  await dialog
    .getByRole("button", {
      name: "撤销分享 colleague@example.com",
      exact: true,
    })
    .click();
  await expect(
    dialog.getByText("colleague@example.com", { exact: true })
  ).toHaveCount(0);
  await dialog
    .getByRole("button", { name: "所有人（公开）", exact: true })
    .click();
  await expect(
    dialog.getByRole("button", { name: "所有人（公开）", exact: true })
  ).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({
    path: testInfo.outputPath("skill-public-sharing.png"),
    fullPage: true,
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  const data = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("ailux-personal-resources-v1")!)
  );
  expect(
    data.find((r: { id: string }) => r.id === "ur-tool-1").permission
  ).toBe("public");
  await page
    .getByRole("button", { name: "更多操作 Rosetta 能量特征计算", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "分享权限", exact: true }).click();
  await dialog.getByRole("button", { name: "仅自己", exact: true }).click();
  await expect(
    dialog.getByRole("button", { name: "仅自己", exact: true })
  ).toHaveAttribute("aria-pressed", "true");
});

test("shared recipients only see view and use", async ({ page }) => {
  await page.getByRole("button", { name: "公开 Skill", exact: true }).click();
  await page.getByText("EGFR CDR 优化 Skill", { exact: true }).click();
  await page.getByRole("button", { name: "添加到我的资源", exact: true }).click();
  await page.getByText("EGFR CDR 优化 Skill", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "编辑", exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "在 Agent 中调用", exact: true })
  ).toBeVisible();
});

test("natural-language content saves only that segment, by confirmation", async ({
  page,
}) => {
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
  await page
    .locator("textarea")
    .fill(
      "把下面内容保存为 Skill：\n1. 检查结构输入。\n2. 调用工具并整理评分。"
    );
  await page.getByRole("button", { name: "发送", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "将对话内容保存为 Skill" })
  ).toBeVisible();
  if (
    await dialog.getByRole("button", { name: "调整内容", exact: true }).count()
  )
    await dialog.getByRole("button", { name: "调整内容", exact: true }).click();
  await expect(dialog.locator("pre")).toHaveText("1. 检查结构输入。\n2. 调用工具并整理评分。");
  await dialog
    .getByRole("textbox", { name: "Skill 名称", exact: true })
    .fill("对话里的结构检查");
  await dialog
    .getByLabel("使用说明", { exact: true })
    .fill("适用于复用对话里的结构检查步骤。");
  await dialog
    .getByRole("button", { name: "确认保存 Skill", exact: true })
    .click();
  await page.getByRole("button", { name: "查看我的资源", exact: true }).click();
  await page.getByText("对话里的结构检查", { exact: true }).click();
  await expect(
    page.getByText("1. 检查结构输入。\n2. 调用工具并整理评分。", {
      exact: true,
    })
  ).toBeVisible();
});

test("ambiguous save request requires specifying content", async ({ page }) => {
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
  await page.locator("textarea").fill("帮我保存为 Skill");
  await page.getByRole("button", { name: "发送", exact: true }).click();
  const dialog = page.getByRole("dialog");
  if (
    await dialog.getByRole("button", { name: "调整内容", exact: true }).count()
  )
    await dialog.getByRole("button", { name: "调整内容", exact: true }).click();
  await expect(
    dialog.getByRole("textbox", { name: "保存内容", exact: true })
  ).toHaveValue("");
  await dialog
    .getByLabel("使用说明", { exact: true })
    .fill("适用于复用对话里的结构检查步骤。");
  await dialog
    .getByRole("button", { name: "确认保存 Skill", exact: true })
    .click();
  await expect(dialog.getByRole("alert")).toHaveText(/指定要保存的内容/);
  await dialog.getByRole("button", { name: "取消", exact: true }).click();
  expect(
    await page.evaluate(() =>
      localStorage.getItem("ailux-personal-resources-v1")
    )
  ).toBeNull();
});

test("running conversation can save the previous assistant reply", async ({
  page,
}) => {
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
  await page.locator("textarea").fill("帮我分析抗体结构");
  await page.getByRole("button", { name: "发送", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "保存为 Skill", exact: true }).first()
  ).toBeVisible();
  await page
    .locator("textarea")
    .fill("把上一段回答保存为 Skill，命名为「结构分析」");
  await page.getByRole("button", { name: "发送", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("textbox", { name: "Skill 名称", exact: true })
  ).toHaveValue("结构分析");
  if (
    await dialog.getByRole("button", { name: "调整内容", exact: true }).count()
  )
    await dialog.getByRole("button", { name: "调整内容", exact: true }).click();
  await expect(
    dialog.locator("pre")
  ).not.toBeEmpty();
  await expect(
    dialog.getByText("来源：最近一条 Agent 回复", { exact: true })
  ).toBeVisible();
});
