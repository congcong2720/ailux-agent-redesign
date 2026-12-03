import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { strToU8, zipSync, unzipSync, strFromU8 } from "fflate";
test.use({ channel: process.env.PLAYWRIGHT_CHANNEL });
const markdown =
  "---\nname: 个人结构检查\ndescription: 用于检查结构输入并整理评分。\nversion: 1.2.0\n---\n\n## 输入\n结构文件\n\n## 执行说明\n检查输入并调用工具\n\n## 输出\n评分结果\n\n## 依赖工具\n- Rosetta";
test.beforeEach(async ({ page }) => {
  await page.route("**/*", route =>
    new URL(route.request().url()).hostname === "127.0.0.1"
      ? route.continue()
      : route.abort()
  );
  await page.goto("/#my-resources", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { name: "我的资源", exact: true })
  ).toBeVisible();
});

test("upload starts with a file, readonly review, save, reuse, edit and delete", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.getByRole("button", { name: "上传 Skill", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("textbox")).toHaveCount(0);
  await expect(
    dialog.getByRole("button", { name: "保存到我的资源", exact: true })
  ).toBeDisabled();
  await page.screenshot({
    path: testInfo.outputPath("skill-upload-select.png"),
    animations: "disabled",
  });
  await dialog.getByLabel("上传资源文件").setInputFiles({
    name: "结构检查.md",
    mimeType: "text/markdown",
    buffer: Buffer.from(markdown),
  });
  await expect(
    dialog.getByRole("heading", { name: "个人结构检查" })
  ).toBeVisible();
  await expect(dialog.locator("textarea")).toHaveCount(0);
  await dialog.getByText("Skill 内容（自动读取）", { exact: true }).click();
  await expect(dialog.getByTestId("uploaded-skill-content")).toContainText(
    "评分结果"
  );
  await page.screenshot({
    path: testInfo.outputPath("skill-upload-review.png"),
    animations: "disabled",
  });
  await dialog
    .getByRole("button", { name: "保存到我的资源", exact: true })
    .click();
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByText("个人结构检查", { exact: true }).click();
  await page.getByText("依赖工具", { exact: true }).click();
  await expect(page.getByText("Rosetta", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "编辑信息", exact: true }).click();
  await expect(page.getByLabel("内容", { exact: true })).toHaveCount(0);
  await page.getByLabel("使用说明", { exact: true }).fill("更新后的使用说明");
  await page.getByRole("button", { name: "保存修改", exact: true }).click();
  await page.getByText("个人结构检查", { exact: true }).click();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "下载 Skill 包 ↓", exact: true }).click();
  const download = await pending;
  const exported = strFromU8(unzipSync(await readFile((await download.path())!))["SKILL.md"]);
  expect(exported).toContain("version: 1.2.0");
  expect(exported).toContain("更新后的使用说明");
  expect(exported).toContain("评分结果");
  await page
    .getByRole("button", { name: "在 Agent 中调用", exact: true })
    .click();
  await expect(
    page.getByText("已选择资源：个人结构检查 · v1.2.0", { exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "发送", exact: true }).click();
  await expect(
    page.getByText("Agent · 执行状态", { exact: true })
  ).toBeVisible();
  await expect(page.getByText(/尚未提交计算任务/)).toBeVisible();
  await page.goto("/#my-resources", { waitUntil: "domcontentloaded" });
  await page
    .getByRole("button", { name: "更多操作 个人结构检查", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "删除", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "删除", exact: true })
    .click();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByText("个人结构检查", { exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("resources only offers upload and explains saving an existing workflow", async ({
  page,
}) => {
  await expect(
    page.getByRole("button", { name: "新建 Skill", exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByText(
      "也可以在会话的流程区域或通过自然语言，将当前流程保存为 Skill。",
      { exact: true }
    )
  ).toBeVisible();
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
  await expect(page.locator("textarea")).toHaveValue("");
});
test("missing metadata is supplemented without writing the body, cancellation does not save", async ({
  page,
}) => {
  await page.getByRole("button", { name: "上传 Skill", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("上传资源文件").setInputFiles({
    name: "结构检查.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("# 补充说明\n\n检查输入并返回结果。"),
  });
  await expect(dialog.getByLabel("名称", { exact: true })).toHaveValue(
    "补充说明"
  );
  await expect(dialog.getByLabel("使用说明", { exact: true })).toHaveValue("");
  await expect(dialog.getByLabel("内容", { exact: true })).toHaveCount(0);
  await dialog
    .getByRole("button", { name: "保存到我的资源", exact: true })
    .click();
  await expect(dialog.getByRole("alert")).toHaveText("请补充名称和使用说明。");
  await dialog.getByRole("button", { name: "取消", exact: true }).click();
  await page.getByRole("button", { name: "放弃上传", exact: true }).click();
  expect(
    await page.evaluate(() =>
      localStorage.getItem("ailux-personal-resources-v1")
    )
  ).toBeNull();
});

test("ZIP includes attachments and source download survives refresh", async ({
  page,
}) => {
  const content =
    markdown +
    "\n\n运行 [脚本](scripts/check.py)，参考 [参数](references/params.json)。";
  const zipped = zipSync({
    "my-skill/SKILL.md": strToU8(content),
    "my-skill/scripts/check.py": strToU8("print('not executed')"),
    "my-skill/references/params.json": strToU8('{"count": 10}'),
  });
  await page.getByRole("button", { name: "上传 Skill", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("上传资源文件").setInputFiles({
    name: "structure.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(zipped),
  });
  await expect(
    dialog.getByRole("heading", { name: "个人结构检查" })
  ).toBeVisible();
  await expect(dialog.getByText(/配套文件随 Skill 包保存/)).toBeVisible();
  await expect(dialog.getByText(/包含脚本文件/)).toBeVisible();
  await dialog
    .getByRole("button", { name: "保存到我的资源", exact: true })
    .click();
  await page.reload({ waitUntil: "domcontentloaded" });
  const stored = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("ailux-personal-resources-v1")!)
  );
  expect(stored[0].sourcePackage.files).toHaveLength(3);
  await page.getByText("个人结构检查", { exact: true }).click();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "下载 Skill 包 ↓", exact: true }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe("个人结构检查-v1.2.0.zip");
  const files = unzipSync(await readFile((await download.path())!));
  expect(strFromU8(files["my-skill/scripts/check.py"])).toBe("print('not executed')");
  expect(strFromU8(files["my-skill/references/params.json"])).toBe('{"count": 10}');
});

test("bad archives, missing references and failed replacement cannot be saved", async ({
  page,
}) => {
  await page.getByRole("button", { name: "上传 Skill", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const upload = async (files: Record<string, Uint8Array>) =>
    dialog.getByLabel("上传资源文件").setInputFiles({
      name: "invalid.zip",
      mimeType: "application/zip",
      buffer: Buffer.from(zipSync(files)),
    });
  await upload({ "README.md": strToU8("no entry") });
  await expect(dialog.getByRole("alert")).toHaveText(/缺少入口/);
  await upload({
    "SKILL.md": strToU8(markdown + "\n\n[脚本](scripts/missing.py)"),
  });
  await expect(dialog.getByText(/部分文件未包含在包内/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "保存到我的资源", exact: true })).toBeEnabled();
  await dialog.getByLabel("上传资源文件").setInputFiles({
    name: "结构检查.md",
    mimeType: "text/markdown",
    buffer: Buffer.from(markdown),
  });
  await expect(
    dialog.getByRole("heading", { name: "个人结构检查" })
  ).toBeVisible();
  await upload({
    "a/SKILL.md": strToU8(markdown),
    "b/SKILL.md": strToU8(markdown),
  });
  await expect(dialog.getByRole("alert")).toHaveText(/多个 SKILL.md/);
  await expect(
    dialog.getByRole("button", { name: "保存到我的资源", exact: true })
  ).toBeDisabled();
});

test("storage failure preserves the upload and reports failure without success", async ({
  page,
}) => {
  await page.getByRole("button", { name: "上传 Skill", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("上传资源文件").setInputFiles({
    name: "结构检查.md",
    mimeType: "text/markdown",
    buffer: Buffer.from(markdown),
  });
  await expect(
    dialog.getByRole("heading", { name: "个人结构检查" })
  ).toBeVisible();
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await dialog
    .getByRole("button", { name: "保存到我的资源", exact: true })
    .click();
  await expect(dialog.getByRole("alert")).toHaveText(/保存失败，内容已保留/);
  await expect(
    dialog.getByRole("heading", { name: "个人结构检查" })
  ).toBeVisible();
});

test("resource pages do not include implementation or demonstration copy", async ({
  page,
}) => {
  await expect(page.locator("body")).not.toContainText(
    /交互预览|预览版|模拟数据|原型|demo/i
  );
  await page.getByRole("button", { name: "上传 Skill", exact: true }).click();
  await expect(page.getByRole("dialog")).not.toContainText(/原型|demo|预览版/i);
});
