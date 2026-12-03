import { parseDocument, stringify } from "yaml";

export const skillExample = {
  name: "抗体结构检查",
  description:
    "适用于已有抗体结构的初步检查，整理输入信息、能量评分和异常说明。",
  content:
    "## 适用场景\n已有抗体结构，需要进行初步检查。\n\n## 输入\n结构文件和本次分析要求。\n\n## 执行说明\n1. 检查输入是否完整。\n2. 通过已有 MCP 工具进行结构检查。\n3. 整理评分及异常；工具或授权不可用时说明原因。\n\n## 输出\n评分结果、异常说明和运行日志。\n\n## 依赖工具\n- Rosetta\n\n涉及计算提交时，沿用平台计划与参数确认规则。",
};

export function parseSkillMarkdown(
  text: string,
  fileName: string,
  allowIncomplete = false
) {
  const normalized = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) {
    return {
      name:
        normalized.match(/^#\s+(.+)$/m)?.[1]?.trim() ||
        fileName.replace(/\.[^.]+$/, ""),
      description: "",
      content: normalized.trim(),
    };
  }
  const end = normalized.indexOf("\n---", 4);
  if (end < 0 || !/^\n---(?:\n|$)/.test(normalized.slice(end)))
    throw new Error("SKILL.md 的信息区缺少结束分隔符 ---。");
  const doc = parseDocument(normalized.slice(4, end), { uniqueKeys: true });
  if (doc.errors.length)
    throw new Error(
      "SKILL.md 信息区格式错误：" + doc.errors[0].message.split("\n")[0]
    );
  const data = doc.toJS({ maxAliasCount: 20 });
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw new Error("SKILL.md 信息区必须是字段对象。");
  if (
    typeof data.name !== "string" ||
    !data.name.trim() ||
    typeof data.description !== "string" ||
    !data.description.trim()
  )
    if (!allowIncomplete)
      throw new Error(
        "SKILL.md 需包含 name（名称）和 description（使用说明）。"
      );
  try {
    JSON.stringify(data);
  } catch {
    throw new Error("SKILL.md 信息区不能包含循环引用。");
  }
  const content = normalized.slice(end + 4).trim();
  if (!content) throw new Error("SKILL.md 缺少正文内容。");
  return {
    name: typeof data.name === "string" ? data.name.trim() : "",
    description:
      typeof data.description === "string" ? data.description.trim() : "",
    content,
    frontmatter: data as Record<string, unknown>,
  };
}

// Dependencies are declarations, never evidence of tool availability or authorization.
export function declaredSkillTools(content: string) {
  const section = content.match(
    /^##\s*(?:依赖工具|MCP 工具|工具依赖|Dependencies|MCP tools)\s*\n([\s\S]*?)(?=^##\s|$(?![\s\S]))/im
  )?.[1];
  return Array.from(
    new Set(
      (section?.match(/^\s*[-*]\s+(.+)$/gm) ?? [])
        .map(line => line.replace(/^\s*[-*]\s+/, "").trim())
        .filter(line => line && !/^(无|暂无|不依赖工具|none)$/i.test(line))
    )
  );
}

export function serializeSkillMarkdown(skill: {
  name: string;
  description: string;
  content: string;
  frontmatter?: Record<string, unknown>;
}) {
  return (
    "---\n" +
    stringify(
      {
        ...skill.frontmatter,
        name: skill.name,
        description: skill.description,
      },
      { lineWidth: 0 }
    ) +
    "---\n\n" +
    skill.content.trim() +
    "\n"
  );
}

export function downloadSkillMarkdown(
  skill: {
    name: string;
    description: string;
    content: string;
    frontmatter?: Record<string, unknown>;
  },
  fileName = "SKILL.md"
) {
  const url = URL.createObjectURL(
    new Blob([serializeSkillMarkdown(skill)], {
      type: "text/markdown;charset=utf-8",
    })
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
