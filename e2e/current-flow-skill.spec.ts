import { expect, test } from "@playwright/test";
test.use({ channel: process.env.PLAYWRIGHT_CHANNEL });
test.beforeEach(async ({ page }) => {
  await page.route("**/*", route =>
    new URL(route.request().url()).hostname === "127.0.0.1"
      ? route.continue()
      : route.abort()
  );
  await page.goto("/", { waitUntil: "domcontentloaded" });
});

async function openWorkflow(page: import("@playwright/test").Page) {
  await page
    .locator("textarea")
    .fill("分析当前抗体结构流程，本次文件是 PRIVATE_INPUT_ABC.pdb。");
  await page.getByRole("button", { name: "发送", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "将当前流程保存为 Skill", exact: true })
  ).toBeVisible();
}

test("current plan saves its definition without a new conversation or execution data", async ({
  page,
}, testInfo) => {
  await openWorkflow(page);
  const messageCount = await page.locator("[data-msg-index]").count();
  await page
    .getByRole("button", { name: "将当前流程保存为 Skill", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "将当前流程保存为 Skill" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/当前会话的流程定义/)).toBeVisible();
  await expect(
    dialog.getByRole("textbox", { name: "Skill 名称", exact: true })
  ).not.toHaveValue("");
  await expect(
    dialog.getByRole("textbox", { name: "使用说明", exact: true })
  ).not.toHaveValue("");
  await expect(dialog.locator("pre")).toContainText("数据摄取与准备");
  await expect(dialog.locator("pre")).toContainText("{{input_files}}");
  await expect(dialog.locator("pre")).not.toContainText(
    "PRIVATE_INPUT_ABC.pdb"
  );
  await page.screenshot({
    path: testInfo.outputPath("save-current-flow-skill.png"),
    animations: "disabled",
  });
  const name = await dialog
    .getByRole("textbox", { name: "Skill 名称", exact: true })
    .inputValue();
  await dialog
    .getByRole("button", { name: "确认保存 Skill", exact: true })
    .click();
  await expect(page.locator("[data-msg-index]")).toHaveCount(messageCount);
  await expect(page.getByRole("dialog", { name: "将当前流程保存为 Skill" })).toHaveCount(0);
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("ailux-personal-resources-v1")!)
  );
  expect(saved[0]).toMatchObject({ name, permission: "private", steps: 5 });
  expect(saved[0].content).not.toContain("PRIVATE_INPUT_ABC.pdb");
  expect(saved[0].content).not.toContain("[INFO]");
  await page.getByRole("button", { name: "查看我的资源", exact: true }).click();
  await page.getByText(name, { exact: true }).click();
  await expect(page.getByText(/每次变化的文件、路径及参数/)).toBeVisible();
});

test("natural-language save uses the current flow and can be cancelled", async ({
  page,
}) => {
  await openWorkflow(page);
  await page
    .locator("textarea")
    .fill("把当前流程保存到我的资源，命名为「结构分析复用」");
  await page.getByRole("button", { name: "发送", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "将当前流程保存为 Skill" });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("textbox", { name: "Skill 名称", exact: true })
  ).toHaveValue("结构分析复用");
  await expect(dialog.locator("pre")).toContainText("预测模型评估");
  await dialog.getByRole("button", { name: "取消", exact: true }).click();
  expect(
    await page.evaluate(() =>
      localStorage.getItem("ailux-personal-resources-v1")
    )
  ).toBeNull();
  await expect(
    page.getByRole("button", { name: "将当前流程保存为 Skill", exact: true })
  ).toBeVisible();
});

test("flow graph opens the same save confirmation and an empty conversation cannot save a default flow", async ({
  page,
}) => {
  await page.locator("textarea").fill("把当前流程保存为 Skill");
  await page.getByRole("button", { name: "发送", exact: true }).click();
  await expect(
    page.getByText("当前会话没有可保存的流程，请先打开已有流程。", {
      exact: true,
    })
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await openWorkflow(page);
  await page.getByRole("button", { name: "流程图", exact: true }).click();
  const graph = page.getByRole("dialog", { name: "执行流程图" });
  await expect(graph).toBeVisible();
  await graph
    .getByRole("button", { name: "保存为 Skill", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "将当前流程保存为 Skill" })
  ).toBeVisible();
  await expect(
    page.getByRole("dialog", { name: "执行流程图" })
  ).not.toBeVisible();
});
