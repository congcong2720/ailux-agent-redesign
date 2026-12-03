import { Unzip, UnzipInflate, zipSync, unzipSync } from "fflate";
import { parseSkillMarkdown, serializeSkillMarkdown } from "./skillFormat";

export type SkillSource = {
  id: string;
  fileName: string;
  size: number;
  entryPath: string;
  files: { path: string; size: number }[];
  frontmatter?: Record<string, unknown>;
};
export type ParsedSkillPackage = {
  name: string;
  description: string;
  content: string;
  source: Omit<SkillSource, "id">;
  warnings: string[];
};
const UPLOAD_LIMIT = 10 * 1024 * 1024;
const EXPANDED_LIMIT = 30 * 1024 * 1024;

function safePath(path: string) {
  if (
    !path ||
    path.includes("\\") ||
    path.startsWith("/") ||
    /^[A-Za-z]:/.test(path) ||
    path.split("/").some(p => p === ".." || p === "." || p.includes("\0"))
  )
    throw new Error("文件包包含不安全或重复的文件路径，请重新打包。");
  return path;
}

export async function readSkillPackage(
  file: File
): Promise<ParsedSkillPackage> {
  if (!/\.(md|zip)$/i.test(file.name))
    throw new Error("请选择 SKILL.md 文件，或包含 SKILL.md 的 ZIP 文件包。");
  if (file.size > UPLOAD_LIMIT) throw new Error("文件不能超过 10 MB。");
  if (!file.size) throw new Error("文件为空，请重新选择。");
  const files: Record<string, Uint8Array> = Object.create(null);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (/\.zip$/i.test(file.name)) {
    let failure: Error | undefined,
      expanded = 0,
      count = 0,
      pending = 0;
    const unzip = new Unzip(entry => {
      if (failure) return;
      try {
        const path = safePath(entry.name);
        if (path.endsWith("/")) return;
        if (++count > 200) throw new Error("文件包最多包含 200 个文件。");
        if (Object.prototype.hasOwnProperty.call(files, path))
          throw new Error("文件包存在重复路径：" + path);
        if (entry.originalSize && entry.originalSize > EXPANDED_LIMIT)
          throw new Error("解压后总大小不能超过 30 MB。");
        files[path] = new Uint8Array();
        pending++;
        const chunks: Uint8Array[] = [];
        let size = 0;
        entry.ondata = (error, data, final) => {
          if (failure) return;
          if (error) {
            failure = new Error("文件包损坏或使用了不支持的压缩方式。");
            entry.terminate();
            return;
          }
          expanded += data.length;
          size += data.length;
          if (expanded > EXPANDED_LIMIT) {
            failure = new Error("解压后总大小不能超过 30 MB。");
            entry.terminate();
            return;
          }
          chunks.push(data);
          if (final) {
            const all = new Uint8Array(size);
            let offset = 0;
            chunks.forEach(chunk => {
              all.set(chunk, offset);
              offset += chunk.length;
            });
            files[path] = all;
            pending--;
          }
        };
        entry.start();
      } catch (error) {
        failure = error as Error;
      }
    });
    unzip.register(UnzipInflate);
    try {
      for (let offset = 0; offset < bytes.length && !failure; offset += 16384)
        unzip.push(
          bytes.subarray(offset, offset + 16384),
          offset + 16384 >= bytes.length
        );
    } catch {
      throw new Error("无法读取 ZIP，请确认文件完整且未加密。");
    }
    if (failure) throw failure;
    if (pending) throw new Error("文件包不完整，请重新上传。");
  } else files[file.name] = bytes;
  const paths = Object.keys(files);
  const entries = paths.filter(
    path => /(?:^|\/)SKILL\.md$/i.test(path) && !path.startsWith("__MACOSX/")
  );
  const entryPath = /\.md$/i.test(file.name)
    ? file.name
    : entries.length === 1
      ? entries[0]
      : "";
  if (!entryPath)
    throw new Error(
      entries.length
        ? "发现多个 SKILL.md，请每次上传一个 Skill。"
        : "文件包缺少入口 SKILL.md。"
    );
  if (files[entryPath].length > 1024 * 1024)
    throw new Error("SKILL.md 正文不能超过 1 MB。");
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(files[entryPath]);
  } catch {
    throw new Error("SKILL.md 需使用 UTF-8 文本编码。");
  }
  if (!text.trim() || text.includes("\0"))
    throw new Error("Skill 正文为空或不是有效文本。");
  const parsed = parseSkillMarkdown(text, entryPath, true);
  const root = entryPath.includes("/")
    ? entryPath.slice(0, entryPath.lastIndexOf("/") + 1)
    : "";
  const references = Array.from(
    new Set(
      Array.from(
        parsed.content.matchAll(/!?\[[^\]]*\]\(([^)\s]+)(?:\s+[^)]*)?\)/g)
      )
        .map(match => match[1])
        .concat(
          parsed.content.match(/(?:scripts|assets|references)\/[\w./-]+/g) ?? []
        )
    )
  );
  const missing = references.filter(ref => {
    if (/^(?:[a-z]+:|#)/i.test(ref)) return false;
    let decoded: string;
    try {
      decoded = decodeURIComponent(ref.split("#")[0]);
    } catch {
      return true;
    }
    const normalized: string[] = [];
    for (const part of (root + decoded).split("/")) {
      if (part === "..") {
        if (!normalized.length) return true;
        normalized.pop();
      } else if (part && part !== ".") normalized.push(part);
    }
    const path = normalized.join("/");
    return (
      !Object.prototype.hasOwnProperty.call(files, path) &&
      !paths.some(file => file.startsWith(path + "/"))
    );
  });
  const warnings = paths.some(path => /\.(?:py|sh|js|ts|ipynb)$/i.test(path))
    ? ["包含脚本文件，执行前需检查对应运行环境。"]
    : [];
  if (missing.length) warnings.push("入口中声明的部分文件未包含在包内：" + missing.slice(0, 3).join("、") + "。保存仅做格式检查，不验证运行结果。");
  return {
    ...parsed,
    source: {
      fileName: file.name,
      size: file.size,
      entryPath,
      files: paths.map(path => ({ path, size: files[path].length })),
      frontmatter: "frontmatter" in parsed ? parsed.frontmatter : undefined,
    },
    warnings,
  };
}

function openStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("ailux-skill-packages", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("packages");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}
export async function saveSkillSource(id: string, file: File) {
  const db = await openStore();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("packages", "readwrite");
      transaction.objectStore("packages").put(file, id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}
export async function deleteSkillSource(id: string) {
  const db = await openStore();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("packages", "readwrite");
      transaction.objectStore("packages").delete(id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}
export async function downloadSkillSource(source: SkillSource) {
  const db = await openStore();
  try {
    const file = await new Promise<Blob>((resolve, reject) => {
      const request = db
        .transaction("packages")
        .objectStore("packages")
        .get(source.id);
      request.onsuccess = () =>
        request.result instanceof Blob
          ? resolve(request.result)
          : reject(new Error("原始文件暂不可用，请重新上传。"));
      request.onerror = () => reject(request.error);
    });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = source.fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } finally {
    db.close();
  }
}


export async function loadSkillSource(source: SkillSource): Promise<Blob> {
  const db = await openStore();
  try {
    return await new Promise<Blob>((resolve, reject) => {
      const request = db.transaction("packages").objectStore("packages").get(source.id);
      request.onsuccess = () => request.result instanceof Blob ? resolve(request.result) : reject(new Error("Skill 文件包暂不可用。"));
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}
export type SkillAttachment = { path: string; file: File };
export async function buildSkillPackage(skill: { name: string; description: string; content: string; versionLabel?: string; sourcePackage?: SkillSource }, attachments: SkillAttachment[] = []) {
  const files: Record<string, Uint8Array> = Object.create(null);
  let entryPath = "SKILL.md";
  if (skill.sourcePackage) {
    const source = await loadSkillSource(skill.sourcePackage);
    entryPath = /\.zip$/i.test(skill.sourcePackage.fileName) ? skill.sourcePackage.entryPath : "SKILL.md";
    if (/\.zip$/i.test(skill.sourcePackage.fileName)) Object.assign(files, unzipSync(new Uint8Array(await source.arrayBuffer())));
  }
  const root = entryPath.includes("/") ? entryPath.slice(0, entryPath.lastIndexOf("/") + 1) : "";
  for (const attachment of attachments) {
    const path = safePath(root + attachment.path);
    if (/(?:^|\/)skill\.md$/i.test(path)) throw new Error("配套文件不能覆盖 Skill 入口。");
    files[path] = new Uint8Array(await attachment.file.arrayBuffer());
  }
  files[entryPath] = new TextEncoder().encode(serializeSkillMarkdown({ ...skill, frontmatter: { ...skill.sourcePackage?.frontmatter, ...(skill.versionLabel ? { version: skill.versionLabel } : {}) } }));
  const packageFile = new File([zipSync(files).slice().buffer as ArrayBuffer], "skill.zip", { type: "application/zip" });
  const parsed = await readSkillPackage(packageFile);
  return { file: packageFile, parsed };
}
export async function downloadCurrentSkillPackage(skill: { name: string; description: string; content: string; sourcePackage?: SkillSource; versionLabel?: string; version?: number }) {
  const result = await buildSkillPackage(skill);
  const url = URL.createObjectURL(result.file);
  const link = document.createElement("a"); link.href = url;
  link.download = skill.name.replace(/[\\/:*?"<>|]/g, "_") + "-v" + (skill.versionLabel ?? skill.version ?? 1) + ".zip";
  link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}


export function scriptFilesFromContent(content: string): SkillAttachment[] {
  const extensions: Record<string, string> = { python: "py", py: "py", javascript: "js", js: "js", typescript: "ts", ts: "ts", bash: "sh", sh: "sh" };
  const files: SkillAttachment[] = [];
  for (const match of Array.from(content.matchAll(/^```(\w+)(?:[ \t]+([^\n]+))?\n([\s\S]*?)^```[ \t]*$/gm))) {
    const extension = extensions[match[1].toLowerCase()];
    if (!extension) continue;
    const path = match[2]?.trim() || `scripts/generated-${files.length + 1}.${extension}`;
    safePath(path);
    if (files.some(file => file.path === path)) throw new Error("对话脚本包含重复文件路径。");
    files.push({ path, file: new File([match[3]], path.split("/").pop()!, { type: "text/plain;charset=utf-8" }) });
  }
  return files;
}
