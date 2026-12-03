import { expect, test } from "@playwright/test";
import {
  parseSkillMarkdown,
  serializeSkillMarkdown,
  declaredSkillTools,
} from "../client/src/lib/skillFormat";
import { readSkillPackage } from "../client/src/lib/skillPackage";
import { strToU8, zipSync } from "fflate";

test("YAML parsing preserves metadata and rejects broken structures", () => {
  const value = parseSkillMarkdown(
    "---\nname: 检查\ndescription: >-\n  检查输入\n  并返回结果\nmetadata:\n  algorithms: [rosetta]\n---\n## 依赖工具\n- Rosetta",
    "SKILL.md"
  );
  expect(value.description).toBe("检查输入 并返回结果");
  expect(serializeSkillMarkdown({ ...value, name: "更新名称" })).toContain(
    "algorithms:"
  );
  expect(declaredSkillTools(value.content)).toEqual(["Rosetta"]);
  expect(() =>
    parseSkillMarkdown("---\nname: [broken\n---\nbody", "SKILL.md")
  ).toThrow(/格式错误/);
});

test("archive paths cannot escape the package", async () => {
  const bytes = zipSync({
    "../SKILL.md": strToU8("---\nname: a\ndescription: b\n---\nbody"),
  });
  await expect(
    readSkillPackage(new File([bytes as BlobPart], "bad.zip"))
  ).rejects.toThrow(/不安全/);
});
