import { normalizeVersionLabel } from "@/lib/skillVersions";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, FileText, Upload } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  declaredSkillTools,
  downloadSkillMarkdown,
  skillExample,
} from "@/lib/skillFormat";
import {
  readSkillPackage,
  saveSkillSource,
  deleteSkillSource,
  type ParsedSkillPackage,
} from "@/lib/skillPackage";
import { useProject } from "@/contexts/ProjectContext";
import { toast } from "sonner";

export function UploadSkillDialog({
  onClose,
  lang,
}: {
  onClose: () => void;
  lang: "zh" | "en";
}) {
  const { addUserResource } = useProject();
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const [parsed, setParsed] = useState<ParsedSkillPackage | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [versionLabel, setVersionLabel] = useState("1.0.0");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [edit, setEdit] = useState(false);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const [fileError, setFileError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [discard, setDiscard] = useState(false);
  const generation = useRef(0);
  const mounted = useRef(true);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      generation.current++;
    };
  }, []);
  const close = () => {
    generation.current++;
    mounted.current = false;
    onClose();
  };
  const requestClose = () => {
    if (saving) return;
    if (parsed) setDiscard(true);
    else close();
  };
  const read = async (next?: File) => {
    if (!next) return;
    const id = ++generation.current;
    setReading(true);
    setError("");
    setFileError(false);
    try {
      const result = await readSkillPackage(next);
      if (id !== generation.current) return;
      setVersionLabel(String(result.source.frontmatter?.version ?? "1.0.0").replace(/^v/i, ""));
      setParsed(result);
      setFile(next);
      setName(result.name);
      setDescription(result.description);
      setEdit(!result.name || !result.description);
    } catch (e) {
      if (id === generation.current) {
        setError((e as Error).message);
        setFileError(true);
      }
    } finally {
      if (id === generation.current) setReading(false);
    }
  };
  const save = async () => {
    if (!parsed || !file || saving || reading || fileError) return;
    if (!name.trim() || !description.trim()) {
      setEdit(true);
      setError(
        t("请补充名称和使用说明。", "Add a name and usage description.")
      );
      return;
    }
    if (name.trim().length > 100 || description.trim().length > 300) {
      setEdit(true);
      setError(
        t(
          "名称最多 100 字，使用说明最多 300 字。",
          "Name: 100 characters. Description: 300 characters."
        )
      );
      return;
    }
    try { normalizeVersionLabel(versionLabel); } catch (e) { setError((e as Error).message); return; }
    setSaving(true);
    setError("");
    const sourceId = crypto.randomUUID();
    try {
      await saveSkillSource(sourceId, file);
      if (!mounted.current) {
        await deleteSkillSource(sourceId);
        return;
      }
      addUserResource({
        versionLabel: normalizeVersionLabel(versionLabel),
        kind: "tool",
        name: name.trim(),
        description: description.trim(),
        content: parsed.content,
        fileName: file.name,
        sourcePackage: { ...parsed.source, id: sourceId, frontmatter: { ...parsed.source.frontmatter, version: normalizeVersionLabel(versionLabel) } },
        category: "个人资源",
        owner: "mine",
        permission: "private",
        sharedWith: [],
      });
      toast.success(t("Skill 已保存到我的资源", "Skill saved to My Resources"));
      close();
    } catch {
      try {
        await deleteSkillSource(sourceId);
      } catch {
        /* Orphan cleanup may be retried by the storage adapter. */
      }
      if (mounted.current) {
        setError(
          t(
            "保存失败，内容已保留，请重试。",
            "Could not save. Your upload is retained; please retry."
          )
        );
        setSaving(false);
      }
    }
  };
  const tools = parsed ? declaredSkillTools(parsed.content) : [];
  return (
    <>
      <Dialog
        open
        onOpenChange={open => {
          if (!open) requestClose();
        }}
      >
        <DialogContent
          onEscapeKeyDown={event => {
            if (saving) event.preventDefault();
          }}
          onPointerDownOutside={event => {
            if (saving) event.preventDefault();
          }}
          className="flex max-h-[88vh] flex-col overflow-hidden rounded-2xl sm:max-w-[620px]"
        >
          <DialogHeader>
            <DialogTitle className="text-[#070261]">
              {t("上传 Skill", "Upload Skill")}
            </DialogTitle>
            <DialogDescription>
              {t(
                "自动读取 Skill 内容，确认后保存到个人资源。",
                "Read the Skill automatically, then confirm and save."
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <span className="text-[#161FAD]">
                {t("1 选择文件", "1 Choose file")}
              </span>
              <span>→</span>
              <span className={parsed ? "text-[#161FAD]" : ""}>
                {t("2 确认内容", "2 Review")}
              </span>
              <span>→</span>
              <span>{t("3 保存", "3 Save")}</span>
            </div>
            <div
              onDragOver={event => event.preventDefault()}
              onDrop={event => {
                event.preventDefault();
                if (!reading && !saving) {
                  if (event.dataTransfer.files.length !== 1)
                    setError(
                      t(
                        "每次请选择一个 Skill 文件或 ZIP 包。",
                        "Select one file or ZIP package at a time."
                      )
                    );
                  else void read(event.dataTransfer.files[0]);
                }
              }}
              className="rounded-xl border border-dashed border-[#848CFE]/50 bg-[#F8FAFF] p-5 text-center"
            >
              <Upload className="mx-auto mb-2 h-5 w-5 text-[#161FAD]" />
              <button
                type="button"
                disabled={reading || saving}
                onClick={() => input.current?.click()}
                className="text-[13px] font-medium text-[#161FAD]"
              >
                {reading
                  ? t("正在读取并检查…", "Reading and checking…")
                  : parsed
                    ? t("重新选择文件", "Choose another file")
                    : t(
                        "选择或拖入 SKILL.md / ZIP",
                        "Choose or drop SKILL.md / ZIP"
                      )}
              </button>
              <p className="mt-1 text-[11px] text-slate-400">
                {parsed
                  ? parsed.source.fileName
                  : t(
                      "ZIP 中需包含一个 SKILL.md；文件不超过 10 MB。",
                      "ZIP must contain one SKILL.md. Up to 10 MB."
                    )}
              </p>
              <input
                ref={input}
                className="sr-only"
                tabIndex={-1}
                type="file"
                accept=".md,.zip"
                aria-label={t("上传资源文件", "Upload resource file")}
                disabled={reading || saving}
                onChange={event => {
                  void read(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
            </div>
            {!parsed && (
              <div className="flex justify-between text-[12px] text-slate-500">
                <span>
                  {t(
                    "也可以在已有流程中选择“保存为 Skill”。",
                    "You can also save an existing workflow as a Skill."
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => downloadSkillMarkdown(skillExample)}
                  className="shrink-0 text-[#161FAD]"
                >
                  {t("下载示例", "Download example")}
                </button>
              </div>
            )}
            {error && (
              <p
                role="alert"
                className="rounded-xl bg-red-50 p-3 text-[12px] leading-5 text-red-700"
              >
                {error}
              </p>
            )}
            {parsed && (
              <>
                <div className="flex items-center gap-2 text-[12px] text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  {t(
                    "入口与文件结构检查通过",
                    "Entry and file structure checked"
                  )}
                </div>
                <div className="rounded-xl border border-slate-200 p-4">
                  <div className="mb-3 flex justify-between text-[11px] text-slate-400">
                    <span>{t("从 Skill 自动读取", "Read from Skill")}</span>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setEdit(!edit)}
                      className="text-[#161FAD]"
                    >
                      {edit
                        ? t("收起编辑", "Collapse")
                        : t("修改名称和说明", "Edit name and description")}
                    </button>
                  </div>
                  {edit ? (
                    <div className="grid gap-3">
                      <label className="grid gap-1 text-[12px] text-slate-500">
                        {t("名称", "Name")}
                        <input
                          aria-label={t("名称", "Name")}
                          value={name}
                          onChange={event => {
                            setName(event.target.value);
                            setError("");
                          }}
                          maxLength={100}
                          disabled={saving}
                          className="rounded-lg border border-slate-200 p-2 text-[13px] text-slate-800"
                        />
                      </label>
                      <label className="grid gap-1 text-[12px] text-slate-500">
                        {t("使用说明", "Usage description")}
                        <textarea
                          aria-label={t("使用说明", "Usage description")}
                          value={description}
                          onChange={event => {
                            setDescription(event.target.value);
                            setError("");
                          }}
                          maxLength={300}
                          rows={2}
                          disabled={saving}
                          className="resize-none rounded-lg border border-slate-200 p-2 text-[13px] leading-6 text-slate-800"
                        />
                      </label>
                    </div>
                  ) : (
                    <>
                      <h3 className="text-[14px] font-semibold text-[#070261]">
                        {name}
                      </h3>
                      <p className="mt-2 text-[12px] leading-6 text-slate-600">
                        {description}
                      </p>
                    </>
                  )}
                </div>
                <label className="flex flex-col gap-2 text-[12px] text-slate-600">{t("版本号", "Version")}<input aria-label={t("版本号", "Version")} value={versionLabel} onChange={e => { setVersionLabel(e.target.value); setError(""); }} maxLength={20} placeholder="1.0.0" className="h-10 w-full rounded-xl border border-slate-200 px-3 text-[13px] outline-none focus:border-[#848CFE]" /><span className="text-[11px] text-slate-400">{t("自动读取文件中的版本号；未声明时默认 1.0.0，可自行修改。", "Read from the file; defaults to 1.0.0 and can be changed.")}</span></label>
                <details className="rounded-xl border border-slate-200 p-3">
                  <summary className="cursor-pointer text-[12px] font-medium text-slate-600">
                    {t(
                      "Skill 内容（自动读取）",
                      "Skill content (automatically read)"
                    )}
                  </summary>
                  <pre
                    data-testid="uploaded-skill-content"
                    className="mt-3 max-h-48 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-[#F8FAFF] p-3 text-[12px] leading-6 text-slate-600"
                  >
                    {parsed.content}
                  </pre>
                </details>
                <p className="text-[11px] leading-6 text-slate-400">{t("配套文件随 Skill 包保存，可在保存后下载查看。仅检查文件格式和必填字段，不验证业务逻辑或执行结果。", "Supporting files are retained in the package. Only format and required metadata are checked.")}</p>
                <p className="text-[11px] leading-5 text-slate-500">
                  {t("工具依赖：", "Tool dependencies: ")}
                  {tools.length
                    ? tools.join("、")
                    : t("未声明", "Not declared")}
                  <br />
                  {t(
                    "调用时检查工具权限与本次输入；保存不会执行任务。",
                    "Tool permissions and inputs are checked on invocation. Saving does not execute tasks."
                  )}
                </p>
                {parsed.warnings.map(warning => (
                  <p key={warning} className="text-[11px] text-amber-700">
                    {warning}
                  </p>
                ))}
              </>
            )}
          </div>
          <footer className="mt-2 flex shrink-0 items-center justify-between border-t border-slate-100 pt-4">
            <span className="text-[11px] text-slate-400">
              {t("新建 v1 · 默认仅自己可用", "Private by default")}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                disabled={saving}
                onClick={requestClose}
              >
                {t("取消", "Cancel")}
              </Button>
              <Button
                disabled={!parsed || reading || saving || fileError}
                className="bg-[#161FAD] hover:bg-[#070261]"
                onClick={() => void save()}
              >
                {saving
                  ? t("正在保存…", "Saving…")
                  : t("保存到我的资源", "Save to My Resources")}
              </Button>
            </div>
          </footer>
        </DialogContent>
      </Dialog>
      <Dialog open={discard} onOpenChange={setDiscard}>
        <DialogContent className="rounded-2xl sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>
              {t("放弃本次上传？", "Discard this upload?")}
            </DialogTitle>
            <DialogDescription>
              {t(
                "已读取的内容尚未保存。",
                "The uploaded content has not been saved."
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDiscard(false)}>
              {t("继续确认", "Continue reviewing")}
            </Button>
            <Button variant="destructive" onClick={close}>
              {t("放弃上传", "Discard upload")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
