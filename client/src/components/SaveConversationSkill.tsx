import { useEffect, useState, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { UserResource } from "@/contexts/ProjectContext";
import { buildSkillPackage, scriptFilesFromContent, saveSkillSource, deleteSkillSource, type SkillAttachment } from "@/lib/skillPackage";
import { skillVersion, displaySkillVersion, suggestNextVersion, normalizeVersionLabel, compareVersionLabels } from "@/lib/skillVersions";
import { useProject } from "@/contexts/ProjectContext";
import { toast } from "sonner";

export type ConversationSkillDraft = {
  name: string;
  content: string;
  source: string;
  description?: string;
  flow?: { title: string; stepCount: number };
  files?: SkillAttachment[];
  baseResource?: UserResource;
  changeSummary?: string;
};

export function isSaveSkillRequest(text: string) {
  return /(?:保存|存成|存为|固化|save|store)[\s\S]*skill|skill[\s\S]*(?:保存|存下来|save)|(?:保存|存入|存到)[\s\S]*(?:我的资源|个人资源)|(?:流程|计划)[\s\S]*(?:保存|存下来)|(?:保存|存下)[\s\S]*(?:当前|这个|本次).{0,6}(?:流程|计划)/i.test(
    text
  );
}

export function conversationSkillDraft(
  text: string,
  selection: string,
  latest: string,
  plan: string
): ConversationSkillDraft {
  const name =
    text
      .match(
        /(?:命名为|名称为|叫做|叫|named?\s*)[：:\s]*[「“"]?([^」”"\n，,。]+)[」”"]?/i
      )?.[1]
      ?.trim() || "";
  // Explicit content wins; an explicit current-flow reference beats a stale selection.
  const explicit =
    text.match(/(?:把|将)[「“"]([\s\S]+?)[」”"]\s*(?:保存|存为|存成)/)?.[1] ||
    text.match(/(?:内容|如下|下面(?:这段)?(?:内容)?)[：:]\s*([\s\S]+)$/)?.[1] ||
    text.match(/skill[^\n：:]*[：:]\s*\n?([\s\S]+)$/i)?.[1];
  if (explicit?.trim())
    return { name, content: explicit.trim(), source: "本次指定的内容" };
  if (
    /(?:当前|这个|这段|上面|刚才).*(?:流程|计划)|(?:流程|计划).*(?:保存|skill)|(?:current|this)\s+(?:workflow|plan|flow)/i.test(
      text
    )
  )
    return { name, content: plan, source: "当前执行计划" };
  if (selection.trim())
    return { name, content: selection.trim(), source: "对话中选中的内容" };
  if (
    /(?:上一段|上面|刚才|这段|这个).*(?:回答|回复|内容)|(?:回答|回复).*(?:保存|skill)/i.test(
      text
    )
  )
    return { name, content: latest, source: "最近一条 Agent 回复" };
  return {
    name,
    content: "",
    source: "请指定或粘贴要保存的内容，避免保存整段会话",
  };
}

export function SaveConversationSkill({
  draft,
  lang,
  onClose,
  onView,
}: {
  draft: ConversationSkillDraft | null;
  lang: "zh" | "en";
  onClose: () => void;
  onView: () => void;
}) {
  const { addUserResource, saveUserResourceVersion } = useProject();
  const generation = useRef(0);
  const [versionLabel, setVersionLabel] = useState("1.0.0");
  const [name, setName] = useState("");
  const [content, setContent] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [contentEditing, setContentEditing] = useState(false);
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  useEffect(() => {
    generation.current++;
    setVersionLabel(draft?.baseResource?.owner === "mine" ? suggestNextVersion(draft.baseResource) : "1.0.0");
    setName(draft?.name || "");
    setContent(draft?.content || "");
    setDescription(draft?.description || "");
    setError("");
    setSaving(false);
    setContentEditing(!draft?.content);
  }, [draft]);
  const field =
    "rounded-xl border border-slate-200 p-3 text-[13px] outline-none focus:border-[#848CFE]";
  return (
    <Dialog
      open={!!draft}
      onOpenChange={open => {
        if (!open && !saving) onClose();
      }}
    >
      <DialogContent className="flex max-h-[90vh] flex-col overflow-hidden rounded-2xl sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>
            {draft?.baseResource ? t("确认保存新版本", "Save new version") : draft?.flow
              ? t("将当前流程保存为 Skill", "Save current workflow as Skill")
              : t(
                  "将对话内容保存为 Skill",
                  "Save conversation content as Skill"
                )}
          </DialogTitle>
          <DialogDescription>
            {t(
              "确认保存内容，默认仅自己可用。保存定义不会启动或重跑任务。",
              "Review the content. Private by default. Saving does not start or rerun tasks."
            )}
          </DialogDescription>
        </DialogHeader>
        <p className="rounded-xl bg-[#F8FAFF] px-3 py-2 text-[12px] text-slate-500">
          {t("来源：", "Source: ")}
          {draft?.source}
        </p>
        <p className="text-[12px] text-[#161FAD]">{draft?.baseResource ? (draft.baseResource.owner === "mine" ? "v" + displaySkillVersion(draft.baseResource) + " → v" + versionLabel : t("保存为我的副本 v", "Save as my copy v") + versionLabel) : t("新建版本 v", "New version v") + versionLabel} · {t("旧版本与已添加的内容保持不变", "Existing versions remain unchanged")}</p>
        {(draft?.files?.length || draft?.baseResource?.sourcePackage || /```(?:python|py|javascript|js|typescript|ts|bash|sh)/i.test(draft?.content ?? "")) ? <p className="text-[12px] leading-6 text-slate-500">{t("已有脚本和配套文件随 Skill 包保存，无需再次生成。", "Existing scripts and supporting files are retained without regeneration.")}{draft?.files?.length ? "（" + draft.files.length + t(" 个文件）", " files)") : ""}</p> : null}
        {draft?.flow && (
          <div className="rounded-xl border border-slate-200 p-3 text-[12px] leading-6 text-slate-600">
            <p className="font-medium text-[#070261]">
              {draft.flow.title} · {draft.flow.stepCount} {t("个步骤", "steps")}
            </p>
            <p>
              {t(
                "保存当前流程定义与默认说明；本次输入文件、运行状态和历史结果不会一并保存；流程引用的已有脚本和配套文件随包保留。变化的输入在下次调用时提供。",
                "Saves the current definition and existing supporting scripts. Variable inputs, run status and past results are excluded."
              )}
            </p>
          </div>
        )}
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={async e => {
            e.preventDefault();
            if (saving) return;
            if (!name.trim() || !description.trim() || !content.trim()) {
              setError(
                t(
                  "请填写 Skill 名称、使用说明，并指定要保存的内容。",
                  "Specify a Skill name, usage description and content."
                )
              );
              return;
            }
            try {
              normalizeVersionLabel(versionLabel);
              if (draft?.baseResource?.owner === "mine" && compareVersionLabels(versionLabel, displaySkillVersion(draft.baseResource)) <= 0) throw new Error("新版本号需高于当前版本。");
            } catch (e) { setError((e as Error).message); return; }
            setSaving(true);
            const saveGeneration = generation.current;
            let sourceId: string | undefined;
            try {
              const bundle = await buildSkillPackage({ name: name.trim(), description: description.trim(), content: content.trim(), versionLabel: normalizeVersionLabel(versionLabel), sourcePackage: draft?.baseResource?.sourcePackage }, draft?.files ?? scriptFilesFromContent(content));
              if (saveGeneration !== generation.current) return;
              sourceId = crypto.randomUUID();
              await saveSkillSource(sourceId, bundle.file);
              if (saveGeneration !== generation.current) { await deleteSkillSource(sourceId); return; }
              const sourcePackage = { ...bundle.parsed.source, id: sourceId };
              const resource = draft?.baseResource
                ? saveUserResourceVersion(draft.baseResource, content.trim(), sourcePackage, draft.changeSummary ?? "通过对话修改", versionLabel)
                : addUserResource({ versionLabel: normalizeVersionLabel(versionLabel), kind: "tool", name: name.trim(), description: description.trim(), content: content.trim(), fileName: bundle.file.name, sourcePackage, category: "个人资源", owner: "mine", permission: "private", sharedWith: [], steps: draft?.flow?.stepCount });
              onClose();
              toast.success(
                t("已保存 Skill：", "Skill saved: ") + resource.name,
                {
                  action: {
                    label: t("查看我的资源", "View resources"),
                    onClick: onView,
                  },
                }
              );
            } catch {
              if (sourceId) { try { await deleteSkillSource(sourceId); } catch { /* Retry cleanup later. */ } }
              setError(
                t(
                  "保存失败或来源版本已变化，内容已保留；请重新查看版本后重试。",
                  "Save failed. Your content is retained."
                )
              );
              setSaving(false);
            }
          }}
        >
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-1">
            <label className="grid gap-2 text-[12px] text-slate-600">
              {t("Skill 名称", "Skill name")}
              <input
                aria-label={t("Skill 名称", "Skill name")}
                className={field}
                maxLength={100}
                readOnly={!!draft?.baseResource}
                value={name}
                onChange={e => {
                  setName(e.target.value);
                  setError("");
                }}
                placeholder={t(
                  "例如：抗体结构检查",
                  "e.g. Antibody structure check"
                )}
              />
            </label>
            <label className="grid gap-2 text-[12px] text-slate-600">
              {t("使用说明", "Usage description")}
              <input
                aria-label={t("使用说明", "Usage description")}
                aria-required="true"
                placeholder={t(
                  "什么情况下使用，能完成什么任务",
                  "When to use it and what it accomplishes"
                )}
                className={field}
                maxLength={300}
                readOnly={!!draft?.baseResource}
                value={description}
                onChange={e => setDescription(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-2 text-[12px] text-slate-600">{t("版本号", "Version")}<input aria-label={t("版本号", "Version")} value={versionLabel} onChange={e => { setVersionLabel(e.target.value); setError(""); }} maxLength={20} placeholder="1.0.0" className={field + " h-10"} /><span className="text-[11px] text-slate-400">{draft?.baseResource?.owner === "mine" ? t("新版本号需高于当前版本，不覆盖已保存版本。", "Use a higher version; saved versions remain unchanged.") : t("默认 1.0.0，可按自己的版本规则填写。", "Defaults to 1.0.0. You may choose your version.")}</span></label>
            <div className="grid gap-2 text-[12px] text-slate-600">
              {t("保存内容", "Content to save")}
              {!contentEditing && (
                <>
                  <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-[#F8FAFF] p-3 text-[12px] leading-6 text-slate-600">
                    {content}
                  </pre>
                  <p className="text-[11px] text-slate-400">{t("正文只读；需要调整时请返回对话说明修改要求。", "Read-only. Return to the conversation to request changes.")}</p>
                </>
              )}
              {contentEditing && (
                <textarea
                  aria-label={t("保存内容", "Content to save")}
                  className={field + " font-mono leading-6"}
                  rows={10}
                  value={content}
                  onChange={e => {
                    setContent(e.target.value);
                    setError("");
                  }}
                  placeholder={t(
                    "选择对话段落，或在这里粘贴需要复用的说明。",
                    "Select conversation text or paste reusable instructions here."
                  )}
                />
              )}
            </div>
          </div>
          {error && (
            <p role="alert" className="text-[12px] text-red-600">
              {error}
            </p>
          )}
          <div className="mt-4 flex shrink-0 justify-end gap-2 border-t border-slate-100 pt-4">
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
              {t("取消", "Cancel")}
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="bg-[#161FAD] hover:bg-[#070261]"
            >
              {draft?.baseResource ? t("保存新版本", "Save new version") : t("确认保存 Skill", "Save Skill")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
