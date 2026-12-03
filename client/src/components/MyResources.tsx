import { useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  FolderOpen,
  GitBranch,
  LockKeyhole,
  MoreHorizontal,
  Pencil,
  Search,
  Share2,
  Trash2,
  Upload,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useProject, type UserResource } from "@/contexts/ProjectContext";
import { toast } from "sonner";
import { UploadSkillDialog } from "./UploadSkillDialog";
import { downloadSkillSource } from "@/lib/skillPackage";
import { declaredSkillTools, downloadSkillMarkdown } from "@/lib/skillFormat";

export function resourceContent(r: UserResource) {
  if (r.content) return r.content;
  return (
    "# " +
    r.name +
    "\n\n" +
    r.description +
    "\n\n" +
    (r.kind === "tool"
      ? "## 输入\n提供结构文件及分析参数。\n\n## 调用步骤\n1. 检查结构输入。\n2. 调用 Rosetta MCP 工具计算能量特征。\n3. 返回评分和日志，授权或工具不可用时说明原因。"
      : "## 流程步骤\n1. 检查输入结构与序列。\n2. 计算 PRODIGY 界面特征。\n3. 计算 Rosetta 能量特征。\n4. 合并特征。\n5. 进行模型预测。\n6. 整理结果与报告。") +
    "\n\n先展示执行计划并确认；HPC 提交前确认对应参数。"
  );
}
type Draft = {
  name: string;
  description: string;
  content: string;
  kind: UserResource["kind"];
  fileName?: string;
};
const empty = (): Draft => ({
  name: "",
  description: "",
  content: "",
  kind: "tool",
});
const field =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[13px] text-slate-800 outline-none focus:border-[#848CFE] focus:ring-2 focus:ring-[#161FAD]/5";

export function MyResources({
  lang,
  onCall,
}: {
  lang: "zh" | "en";
  onCall: (resource: UserResource) => void;
}) {
  const {
    userResources,
    addUserResource,
    updateUserResource,
    deleteUserResource,
    setMainView,
  } = useProject();
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<UserResource | null>(null);
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<Draft>(empty);
  const [original, setOriginal] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [deleting, setDeleting] = useState<UserResource | null>(null);
  const [sharing, setSharing] = useState<UserResource | null>(null);
  const [memberEmail, setMemberEmail] = useState("");
  const [shareError, setShareError] = useState("");
  const [discard, setDiscard] = useState(false);
  const generation = useRef(0);
  const mine = userResources;
  const filtered = mine.filter(r =>
    (r.name + " " + r.description)
      .toLowerCase()
      .includes(query.trim().toLowerCase())
  );
  const patch = (updates: Partial<Draft>) => {
    setDraft(d => ({ ...d, ...updates }));
    setError("");
  };
  const close = () => {
    generation.current++;
    setReading(false);
    setCreating(false);
    setSelected(null);
    setEditing(false);
    setError("");
    setDiscard(false);
  };
  const requestClose = () => {
    if ((creating || editing) && JSON.stringify(draft) !== original)
      setDiscard(true);
    else close();
  };
  const open = (r?: UserResource, edit = false) => {
    const d = r
      ? {
          name: r.name,
          description: r.description,
          content: resourceContent(r),
          kind: r.kind,
          fileName: r.fileName,
        }
      : empty();
    setDraft(d);
    setOriginal(JSON.stringify(d));
    setError("");
    setSelected(r ?? null);
    setEditing(edit);
    setCreating(!r);
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || reading) return;
    if (
      !draft.name.trim() ||
      !draft.description.trim() ||
      !draft.content.trim()
    ) {
      setError(
        t(
          "请填写名称、使用说明和内容。",
          "Name, usage description and content are required."
        )
      );
      return;
    }
    if (
      draft.name.trim().length > 100 ||
      draft.description.trim().length > 300
    ) {
      setError(
        t(
          "名称最多 100 字，使用说明最多 300 字。",
          "Name: 100 characters; usage description: 300 characters."
        )
      );
      return;
    }
    setBusy(true);
    try {
      const data = {
        name: draft.name.trim(),
        description: draft.description.trim(),
        content: draft.content.trim(),
        fileName: draft.fileName,
      };
      if (selected) updateUserResource(selected.id, data);
      else
        addUserResource({
          ...draft,
          ...data,
          category: "个人资源",
          owner: "mine",
          permission: "private",
          sharedWith: [],
        });
      close();
      toast.success(t("已保存到我的资源", "Saved to My Resources"));
    } catch {
      setError(
        t(
          "保存失败，浏览器存储可能已满或不可用。内容已保留。",
          "Storage is full or unavailable. Your input is retained."
        )
      );
    } finally {
      setBusy(false);
    }
  };
  const fields = (
    <>
      <label className="grid gap-2 text-[12px] font-medium text-slate-600">
        {t("名称", "Name")}{" "}
        <span className="sr-only">{t("必填", "required")}</span>
        <input
          maxLength={100}
          aria-label={t("名称", "Name")}
          aria-required="true"
          value={draft.name}
          onChange={e => patch({ name: e.target.value })}
          className={field}
          placeholder={t(
            "例如：Rosetta 能量特征计算",
            "e.g. Rosetta energy calculation"
          )}
        />
      </label>
      <label className="grid gap-2 text-[12px] font-medium text-slate-600">
        {t("使用说明", "Usage description")}
        <input
          maxLength={300}
          aria-label={t("使用说明", "Usage description")}
          aria-required="true"
          value={draft.description}
          onChange={e => patch({ description: e.target.value })}
          className={field}
          placeholder={t(
            "什么情况下使用，能完成什么任务",
            "When to use this Skill and what it accomplishes"
          )}
        />
      </label>
      <label className="grid gap-2 text-[12px] font-medium text-slate-600">
        {t("内容", "Content")}
        <textarea
          aria-label={t("内容", "Content")}
          aria-required="true"
          value={draft.content}
          onChange={e => patch({ content: e.target.value })}
          rows={creating ? 7 : 15}
          className={field + " resize-y font-mono leading-6"}
          placeholder={t(
            "## 输入\n需要用户提供什么\n\n## 执行说明\n操作步骤\n\n## 输出\n预期结果\n\n## 依赖工具\n- 工具名称（如有）",
            "## Inputs\nRequired inputs\n\n## Instructions\nSteps\n\n## Outputs\nExpected results\n\n## Dependencies\n- Tool name (if any)"
          )}
        />
      </label>
      <details className="text-[11px] leading-6 text-slate-400">
        <summary className="cursor-pointer text-[#161FAD]">
          {t("内容怎么写？", "Content guidelines")}
        </summary>
        <p>
          {t(
            "说明适用场景、输入、步骤和输出；依赖 MCP 工具时，用“## 依赖工具”列出名称。工具权限在调用时检查，保存成功不代表运行成功。",
            "Describe when to use it, inputs, steps and outputs. Declare MCP tools under Dependencies. Saving does not verify execution or permissions."
          )}
        </p>
      </details>
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-red-50 p-3 text-[12px] text-red-700"
        >
          {error}
        </p>
      )}
    </>
  );
  const call = (r: UserResource) => {
    close();
    onCall({ ...r, content: resourceContent(r) });
  };
  const currentSharing = userResources.find(r => r.id === sharing?.id);
  const saveMembers = (members: UserResource["sharedWith"]) => {
    if (!currentSharing) return;
    try {
      updateUserResource(currentSharing.id, {
        permission: members.length ? "shared" : "private",
        sharedWith: members.map(member => ({ ...member, role: "member" })),
      });
      setShareError("");
      toast.success(t("分享设置已保存", "Sharing saved"));
    } catch {
      setShareError(
        t(
          "保存失败，原有权限保持不变。",
          "Could not save. Existing access is unchanged."
        )
      );
    }
  };
  const setAudience = (permission: UserResource["permission"]) => {
    if (!currentSharing) return;
    try {
      updateUserResource(currentSharing.id, {
        permission,
        sharedWith:
          permission === "private"
            ? []
            : currentSharing.sharedWith.map(member => ({
                ...member,
                role: "member",
              })),
      });
      setShareError("");
    } catch {
      setShareError(
        t(
          "保存失败，原有权限保持不变。",
          "Could not save. Access is unchanged."
        )
      );
    }
  };
  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-[24px] border border-white/70 bg-white/90 shadow-[0_16px_40px_rgba(15,23,42,0.045)]">
      <header className="flex items-center gap-3 border-b border-slate-100 px-6 py-5">
        <button
          onClick={() => setMainView("workspace")}
          aria-label={t("返回工作区", "Back to workspace")}
          className="rounded-xl p-2 text-slate-400 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#161FAD]/8 text-[#161FAD]">
          <FolderOpen className="h-5 w-5" />
        </span>
        <div className="flex-1">
          <h1 className="text-[18px] font-semibold text-[#070261]">
            {t("我的资源", "My Resources")}
          </h1>
          <p className="mt-1 text-[12px] text-slate-500">
            {t(
              "保存常用工具说明和流程，在新会话中复用。",
              "Save tools and workflows to reuse in new conversations."
            )}
          </p>
        </div>
        <span className="hidden items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-[11px] text-slate-500 sm:flex">
          <LockKeyhole className="h-3 w-3" />
          {t("默认私有", "Private by default")}
        </span>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              aria-label={t("搜索我的资源", "Search my resources")}
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={t("搜索名称或用途", "Search name or purpose")}
              className={field + " pl-10"}
            />
          </div>
          <div className="flex gap-2">
            <Button
              className="rounded-xl bg-[#161FAD] text-[12px] hover:bg-[#070261]"
              onClick={() => open()}
            >
              <Upload className="h-4 w-4" />
              {t("上传 Skill", "Upload Skill")}
            </Button>
          </div>
        </div>
        <div className="overflow-hidden rounded-2xl border border-slate-200/80">
          <div className="grid grid-cols-[minmax(0,1fr)_70px_130px] gap-3 border-b border-slate-100 bg-[#F8FAFF] px-5 py-3 text-[11px] text-slate-500 md:grid-cols-[minmax(0,1fr)_90px_110px_140px]">
            <span>
              {t("名称与用途", "Name & purpose")}{" "}
              <span className="ml-2 text-slate-400">{filtered.length}</span>
            </span>
            <span>{t("使用范围", "Access")}</span>
            <span className="hidden md:block">{t("更新时间", "Updated")}</span>
            <span className="text-right">{t("操作", "Actions")}</span>
          </div>
          {filtered.map(r => (
            <div
              key={r.id}
              className="grid grid-cols-[minmax(0,1fr)_70px_130px] items-center gap-3 border-b border-slate-100 px-5 py-5 transition last:border-0 hover:bg-[#F8FAFF]/70 md:grid-cols-[minmax(0,1fr)_90px_110px_140px]"
            >
              <button
                className="flex min-w-0 items-center gap-3 text-left"
                onClick={() => open(r)}
              >
                <span
                  className={
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl " +
                    (r.kind === "tool"
                      ? "bg-[#161FAD]/8 text-[#161FAD]"
                      : "bg-violet-50 text-violet-600")
                  }
                >
                  {r.kind === "tool" ? (
                    <Zap className="h-4 w-4" />
                  ) : (
                    <GitBranch className="h-4 w-4" />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-semibold text-slate-800">
                    {r.name}
                  </span>
                  <span className="mt-1 block truncate text-[11px] text-slate-500">
                    {r.description || t("暂无用途说明", "No purpose added")}
                  </span>
                </span>
              </button>
              <span className="w-fit rounded-md border border-slate-200 px-2 py-1 text-[10px] text-slate-500">
                {r.permission === "public"
                  ? t("公开", "Public")
                  : r.owner !== "mine"
                    ? t("共享给我", "Shared")
                    : r.permission === "shared" && r.sharedWith.length
                      ? t("指定成员", "Members")
                      : t("私有", "Private")}
              </span>
              <span className="hidden text-[11px] text-slate-400 md:block">
                {r.updatedAt}
              </span>
              <div className="flex justify-end gap-1">
                <button
                  onClick={() => open(r)}
                  className="rounded-lg px-2 py-2 text-[12px] text-slate-500 hover:bg-slate-100"
                >
                  {t("查看", "View")}
                </button>
                <button
                  onClick={() => call(r)}
                  className="flex items-center gap-1 rounded-lg px-2 py-2 text-[12px] font-medium text-[#161FAD] hover:bg-[#161FAD]/5"
                >
                  {t("调用", "Use")}
                  <ArrowUpRight className="h-3 w-3" />
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      aria-label={t("更多操作 ", "More actions ") + r.name}
                      className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {r.owner === "mine" && (
                      <DropdownMenuItem
                        onClick={() => {
                          setSharing(r);
                          setMemberEmail("");
                          setShareError("");
                        }}
                      >
                        <Share2 className="h-4 w-4" />
                        {t("分享权限", "Sharing")}
                      </DropdownMenuItem>
                    )}
                    {r.owner !== "mine" && (
                      <DropdownMenuItem disabled>
                        {t(
                          "共享给我 · 仅查看和调用",
                          "Shared with me · View and use only"
                        )}
                      </DropdownMenuItem>
                    )}
                    {r.owner === "mine" && (
                      <DropdownMenuItem onClick={() => open(r, true)}>
                        <Pencil className="h-4 w-4" />
                        {t("编辑", "Edit")}
                      </DropdownMenuItem>
                    )}
                    {r.owner === "mine" && (
                      <DropdownMenuItem
                        onClick={() => {
                          setError("");
                          setDeleting(r);
                        }}
                        className="text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                        {t("删除", "Delete")}
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          ))}
          {!filtered.length && (
            <div className="flex flex-col items-center p-16 text-center">
              <FolderOpen className="mb-4 h-9 w-9 text-[#848CFE]" />
              <h2 className="text-[14px] font-semibold text-slate-700">
                {query
                  ? t("没有找到匹配资源", "No matching resources")
                  : t("保存你的第一个资源", "Save your first resource")}
              </h2>
              <p className="mt-2 text-[12px] text-slate-400">
                {query
                  ? t("换个关键词，或清空搜索。", "Try another keyword.")
                  : t(
                      "上传已有 Skill，或在会话中将当前流程保存为 Skill。",
                      "Upload a Skill, or save an existing workflow from its conversation."
                    )}
              </p>
              <Button
                variant="outline"
                className="mt-5 rounded-xl"
                onClick={() => (query ? setQuery("") : open())}
              >
                {query
                  ? t("清空搜索", "Clear search")
                  : t("上传 Skill", "Upload Skill")}
              </Button>
            </div>
          )}
        </div>
        <p className="mt-5 flex items-center gap-2 text-[11px] text-slate-400">
          <LockKeyhole className="h-3 w-3" />
          {t(
            "也可以在会话的流程区域或通过自然语言，将当前流程保存为 Skill。",
            "You can also save the current workflow as a Skill from its conversation or with a natural-language request."
          )}
        </p>
      </div>
      {creating && <UploadSkillDialog lang={lang} onClose={close} />}
      <Sheet
        open={!!selected}
        onOpenChange={v => {
          if (!v) requestClose();
        }}
      >
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-[580px]">
          <SheetHeader className="border-b border-slate-100 p-6">
            <SheetTitle className="text-[#070261]">
              {editing ? t("编辑资源", "Edit resource") : selected?.name}
            </SheetTitle>
            <SheetDescription>
              {selected?.permission === "public"
                ? t(
                    "公开 Skill · 所有人可查看和调用",
                    "Public Skill · Everyone can view and use"
                  )
                : selected?.owner !== "mine"
                  ? t(
                      "共享给我 · 仅查看和调用",
                      "Shared with me · View and use only"
                    )
                  : selected?.permission === "shared" &&
                      selected.sharedWith.length
                    ? t(
                        "分享给指定成员 · 更新内容用于后续调用",
                        "Selected members · Updates apply to future calls"
                      )
                    : t(
                        "仅自己可见 · 更新内容用于后续调用",
                        "Only you · Updates apply to future calls"
                      )}
            </SheetDescription>
          </SheetHeader>
          {editing ? (
            <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
              <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto p-6">
                {fields}
              </div>
              <footer className="flex justify-end gap-2 border-t border-slate-100 p-5">
                <Button type="button" variant="outline" onClick={requestClose}>
                  {t("取消", "Cancel")}
                </Button>
                <Button
                  type="submit"
                  disabled={busy || reading}
                  className="bg-[#161FAD] hover:bg-[#070261]"
                >
                  {t("保存修改", "Save changes")}
                </Button>
              </footer>
            </form>
          ) : (
            <>
              <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-6">
                <dl className="grid grid-cols-2 gap-4 text-[12px]">
                  <div>
                    <dt className="text-slate-400">{t("创建者", "Creator")}</dt>
                    <dd className="mt-1 text-slate-700">
                      {selected?.owner === "mine"
                        ? t("我", "Me")
                        : t("其他成员", "Another member")}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">
                      {t("更新时间", "Updated")}
                    </dt>
                    <dd className="mt-1 text-slate-700">
                      {selected?.updatedAt}
                    </dd>
                  </div>
                </dl>
                <div>
                  <h3 className="mb-2 text-[12px] font-medium text-slate-500">
                    {t("使用说明", "Usage description")}
                  </h3>
                  <p className="text-[13px] leading-6 text-slate-700">
                    {selected?.description ||
                      t("尚未补充使用说明", "Usage description not added")}
                  </p>
                </div>
                <div>
                  <h3 className="mb-2 text-[12px] font-medium text-slate-500">
                    {t("依赖工具", "Dependencies")}
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {selected &&
                      declaredSkillTools(resourceContent(selected)).map(
                        tool => (
                          <span
                            key={tool}
                            className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] text-slate-600"
                          >
                            {tool}
                          </span>
                        )
                      )}
                  </div>
                  <p className="mt-2 text-[11px] leading-5 text-slate-400">
                    {selected &&
                    declaredSkillTools(resourceContent(selected)).length
                      ? t(
                          "来自 Skill 内容声明；工具可用性和账号权限在调用时检查。",
                          "Declared by the Skill; availability and account permissions are checked when invoked."
                        )
                      : t(
                          "未声明工具依赖，调用前由 Agent 确认是否需要工具。",
                          "No tools declared. The Agent must determine whether tools are needed."
                        )}
                  </p>
                </div>
                <div>
                  <h3 className="mb-3 text-[12px] font-medium text-slate-500">
                    {t("内容", "Content")}
                  </h3>
                  <pre className="whitespace-pre-wrap break-words rounded-xl border border-slate-100 bg-[#F8FAFF] p-4 font-mono text-[12px] leading-7 text-slate-600">
                    {selected && resourceContent(selected)}
                  </pre>
                </div>
              </div>
              <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-100 p-5">
                {selected?.sourcePackage && (
                  <Button
                    variant="ghost"
                    onClick={() =>
                      void downloadSkillSource(selected.sourcePackage!).catch(
                        () =>
                          toast.error(
                            t(
                              "原始文件暂不可用，请重试。",
                              "Source file unavailable. Please retry."
                            )
                          )
                      )
                    }
                  >
                    {t("原始文件", "Source file")} ↓
                  </Button>
                )}
                {selected && (
                  <Button
                    variant="ghost"
                    className="mr-auto text-slate-500"
                    onClick={() =>
                      downloadSkillMarkdown({
                        name: selected.name,
                        description: selected.description,
                        content: resourceContent(selected),
                        frontmatter: selected.sourcePackage?.frontmatter,
                      })
                    }
                  >
                    SKILL.md ↓
                  </Button>
                )}
                {selected?.owner === "mine" && (
                  <Button variant="outline" onClick={() => setEditing(true)}>
                    <Pencil className="h-3.5 w-3.5" />
                    {t("编辑", "Edit")}
                  </Button>
                )}
                <Button
                  className="bg-[#161FAD] hover:bg-[#070261]"
                  onClick={() => selected && call(selected)}
                >
                  {t("在 Agent 中调用", "Use in Agent")}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </footer>
            </>
          )}
        </SheetContent>
      </Sheet>
      <Dialog
        open={!!deleting}
        onOpenChange={v => {
          if (!v) {
            setDeleting(null);
            setError("");
          }
        }}
      >
        <DialogContent className="rounded-2xl sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>{t("删除资源", "Delete resource")}</DialogTitle>
            <DialogDescription>
              {t(
                "删除「" +
                  deleting?.name +
                  "」后不能新调用。已开始的任务继续使用原内容。",
                "Future calls will be blocked. Started tasks keep their original content."
              )}
            </DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-[12px] text-red-600">
              {error}
            </p>
          )}
          <div className="mt-3 flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setDeleting(null);
                setError("");
              }}
            >
              {t("取消", "Cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                try {
                  if (deleting) deleteUserResource(deleting.id);
                  setDeleting(null);
                  setError("");
                  toast.success(t("资源已删除", "Deleted"));
                } catch {
                  setError(t("删除失败，请重试。", "Could not delete."));
                }
              }}
            >
              {t("删除", "Delete")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={discard} onOpenChange={setDiscard}>
        <DialogContent className="rounded-2xl sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>
              {t("放弃未保存的修改？", "Discard unsaved changes?")}
            </DialogTitle>
            <DialogDescription>
              {t(
                "关闭后，本次未保存的内容将丢失。",
                "Unsaved changes will be lost."
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDiscard(false)}>
              {t("继续编辑", "Keep editing")}
            </Button>
            <Button variant="destructive" onClick={close}>
              {t("放弃修改", "Discard")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!sharing}
        onOpenChange={open => {
          if (!open) setSharing(null);
        }}
      >
        <DialogContent className="rounded-2xl sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{t("Skill 分享权限", "Skill sharing")}</DialogTitle>
            <DialogDescription>
              {currentSharing?.name} ·{" "}
              {t(
                "接收者仅可查看和调用；不能编辑、删除或再次分享。",
                "Recipients can view and use, but cannot edit, delete or reshare."
              )}
            </DialogDescription>
          </DialogHeader>
          <p className="rounded-xl bg-[#F8FAFF] p-3 text-[12px] leading-6 text-slate-500">
            {t(
              "仅分享 Skill 内容，不分享连接器凭据、私有输入或历史输出。调用时使用接收者自己的工具授权。更新内容用于后续调用，运行中的任务保留原快照。",
              "Only Skill content is shared. Credentials and past data are excluded. Recipients use their own tool authorization; started tasks keep their snapshot."
            )}
          </p>
          <div
            className="grid grid-cols-3 gap-2"
            aria-label={t("分享范围", "Sharing scope")}
          >
            {(["private", "shared", "public"] as const).map(scope => (
              <button
                key={scope}
                aria-pressed={currentSharing?.permission === scope}
                onClick={() => setAudience(scope)}
                className={
                  "rounded-xl border px-2 py-3 text-[12px] " +
                  (currentSharing?.permission === scope
                    ? "border-[#848CFE] bg-[#161FAD]/5 text-[#161FAD]"
                    : "border-slate-200 text-slate-500")
                }
              >
                {scope === "private"
                  ? t("仅自己", "Only me")
                  : scope === "shared"
                    ? t("指定成员", "Members")
                    : t("所有人（公开）", "Everyone (public)")}
              </button>
            ))}
          </div>
          {currentSharing?.permission === "public" && (
            <p className="rounded-xl bg-amber-50 p-3 text-[12px] leading-6 text-amber-800">
              {t(
                "公开内容对所有平台用户可见、可调用。请确保 Skill 内容中不含密码、密钥或私有业务数据。只有创建者可以修改和删除。",
                "Public content is visible and reusable by all platform users. Keep secrets and private data out of the Skill. Only the creator may edit or delete."
              )}
            </p>
          )}
          {currentSharing?.permission === "private" && (
            <p className="py-3 text-[12px] text-slate-500">
              {t(
                "当前仅自己可用。选择指定成员或公开即可分享。",
                "Private. Choose members or public to share."
              )}
            </p>
          )}
          {currentSharing?.permission === "shared" && (
            <>
              <form
                className="flex gap-2"
                onSubmit={e => {
                  e.preventDefault();
                  const email = memberEmail.trim().toLowerCase();
                  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                    setShareError(
                      t("请输入有效的成员邮箱。", "Enter a valid email.")
                    );
                    return;
                  }
                  if (
                    currentSharing?.sharedWith.some(
                      member => member.email.toLowerCase() === email
                    )
                  ) {
                    setShareError(
                      t(
                        "该成员已在分享列表中。",
                        "This member already has access."
                      )
                    );
                    return;
                  }
                  saveMembers([
                    ...(currentSharing?.sharedWith ?? []),
                    { email, role: "member" },
                  ]);
                  setMemberEmail("");
                }}
              >
                <input
                  aria-label={t("成员邮箱", "Member email")}
                  value={memberEmail}
                  onChange={e => {
                    setMemberEmail(e.target.value);
                    setShareError("");
                  }}
                  placeholder={t(
                    "输入组织内成员邮箱",
                    "Organization member email"
                  )}
                  className={field}
                />
                <Button type="submit" className="shrink-0 bg-[#161FAD]">
                  {t("添加成员", "Add member")}
                </Button>
              </form>

              <div className="max-h-60 space-y-2 overflow-y-auto">
                {!currentSharing?.sharedWith.length && (
                  <p className="py-5 text-center text-[12px] text-slate-400">
                    {t(
                      "还没有添加成员，其他人暂不可用。",
                      "No recipients yet. Others cannot use this Skill."
                    )}
                  </p>
                )}
                {currentSharing?.sharedWith.map(member => (
                  <div
                    key={member.email}
                    className="flex items-center gap-3 rounded-xl border border-slate-100 p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] text-slate-700">
                        {member.email}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {t("查看和调用", "View and use")}
                      </p>
                    </div>
                    <button
                      aria-label={
                        t("撤销分享 ", "Revoke access ") + member.email
                      }
                      onClick={() =>
                        saveMembers(
                          currentSharing.sharedWith.filter(
                            item => item.email !== member.email
                          )
                        )
                      }
                      className="text-[12px] text-red-500"
                    >
                      {t("撤销", "Revoke")}
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
          {shareError && (
            <p role="alert" className="text-[12px] text-red-600">
              {shareError}
            </p>
          )}
          <p className="text-[11px] leading-5 text-slate-400">
            {t(
              "撤销分享或切回私有后，其他成员不能再发起新的访问和调用。",
              "Revoked members cannot start new access or calls."
            )}
          </p>
          <div className="flex justify-end">
            <Button variant="outline" onClick={() => setSharing(null)}>
              {t("完成", "Done")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
