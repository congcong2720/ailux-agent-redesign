/*
Design reminder for this file:
- Build the product around three core screens: new task, running workspace, final results
- Preserve the Ailux blue system and restrained product feel from the UI specification
- Keep the shell stable: left task rail + center primary workspace + right plan/result side panel
- Prioritize clarity, traceability, and result consumption over decorative storytelling
- Language switching should feel native rather than layered on top; avoid mixed-language headings in a single mode
*/
import { useEffect, useMemo, useRef, useState } from "react";
import { CreateProjectView } from "@/components/CreateProjectView";
import { PdbViewer } from "@/components/PdbViewer";
import { ProjectPanel } from "@/components/ProjectPanel";
import { ProjectSwitcher } from "@/components/ProjectSwitcher";
import { AgentPreferencePanel, ResourcePanel, TEMPLATES } from "@/components/ResourcePanel";
import { TaskCancellation } from "@/components/TaskCancellation";
import { MonitorFlowGraph } from "@/components/MonitorFlowGraph";
import { ReportRating } from "@/components/ReportRating";
import { SidePanelEmptyState } from "@/components/SidePanelEmptyState";
import { StreamingAgentTurn, type StreamVariant } from "@/components/StreamingAgentTurn";
import { UserCenter } from "@/components/UserCenter";
import { MyResources, resourceContent } from "@/components/MyResources";
import { SaveConversationSkill, isSaveSkillRequest, conversationSkillDraft, type ConversationSkillDraft } from "@/components/SaveConversationSkill";
import { prepareSkillVersion, skillVersion, displaySkillVersion } from "@/lib/skillVersions";
import type { UserResource } from "@/contexts/ProjectContext";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useProject, type AgentPreference, type ProjectDataAsset, type ProjectDataFileType, type ProjectKnowledgeRecord, type ProjectLinkedDoc } from "@/contexts/ProjectContext";
import { demoPdbContent } from "@/lib/demoPdb";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpRight,
  AlertTriangle,
  AtSign,
  Bell,
  Bot,
  Brain,
  ChevronDown,
  CheckCircle2,
  CircleDashed,
  Clock3,
  Database,
  FileJson,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  Folder,
  FolderOpen,
  GitBranch,
  Link2,
  Globe2,
  History,
  LogOut,
  MoreHorizontal,
  PanelRightOpen,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  SendHorizonal,
  Sparkles,
  Trash2,
  Upload,
  UserCircle2,
  WandSparkles,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";

type Lang = "zh" | "en";
type ViewMode = "new" | "running" | "result";
type SideTab = "plan" | "results" | "reports" | "monitor";
type StepStatus = "done" | "running" | "waiting" | "failed";
type ResultType = "csv" | "docx" | "json" | "png" | "xlsx" | "pdb";
type ScenarioId = "dll3" | "a2ui" | "chat" | "stream";
type ScenarioKind = "workflow" | "chat" | "stream";
type DispatchScope = "run" | "conversation";
type DispatchStatusFilter = "all" | "running" | "error" | "done" | "queued";
type DispatchJobStatus = "queued" | "running" | "done" | "error";
type DemoCard = "plan-confirm" | "plan-preview" | "hitl-decision" | "recovery-action" | "results-summary";
type AgentDemoAction =
  | "confirm-run"
  | "adjust-params"
  | "continue-label"
  | "adjust-threshold"
  | "fix-retry"
  | "view-results"
  | "view-report"
  | "interpret-files"
  | "rerun-ml"
  | "explain-top-features";

type LocalizedText = {
  zh: string;
  en: string;
};

type PlanStep = {
  id: string;
  dependsOn?: string[];
  title: LocalizedText;
  waiting: LocalizedText;
  detail: LocalizedText;
  duration: string;
  status: StepStatus;
  summary: LocalizedText;
};

type ResultFile = {
  id: string;
  name: string;
  meta: LocalizedText;
  step: LocalizedText;
  type: ResultType;
};

type HistoryTask = {
  id: string;
  title: LocalizedText;
  runId?: string;
  status?: "queued" | "running" | "success" | "failed" | "cancelled";
  submittedAt?: string;
  submittedAtLabel?: LocalizedText;
  isDraft?: boolean;
};

type HistoryRunStatus = "Completed" | "Paused at HITL" | "Failed" | "Running";

type HistoryAttempt = {
  id: string;
  label: string;
  tone: "completed" | "failed" | "modified" | "resumed" | "running";
  detail: LocalizedText;
};

type HistoryPlanStep = {
  id: string;
  title: LocalizedText;
  description: LocalizedText;
  status: StepStatus;
  duration: string;
  toolName: string;
  inputs: string[];
  outputs: string[];
  attempts: HistoryAttempt[];
};

type HistoryRunItem = {
  id: string;
  title: LocalizedText;
  status: HistoryRunStatus;
  time: LocalizedText;
  startedAt: LocalizedText;
  completedAt: LocalizedText;
  summaryLine: LocalizedText;
  reason: LocalizedText;
  baseRun: LocalizedText;
  compareSummary: LocalizedText;
  compareItems: Array<{ label: LocalizedText; delta: string; detail: LocalizedText }>;
  planSteps: HistoryPlanStep[];
  files: Array<{ name: string; meta: LocalizedText }>;
  logs: Array<{ time: string; event: string; message: LocalizedText }>;
};

type ReportSection = {
  id: string;
  shortLabel: LocalizedText;
  title: LocalizedText;
  summary: LocalizedText;
  badge: string;
  tone: "brand" | "success" | "warning";
  items: Array<{ label: LocalizedText; value: string; detail: LocalizedText }>;
};

type RunReport = {
  id: string;
  runId: string;
  title: LocalizedText;
  fileName: string;
  generatedAt: LocalizedText;
  summary: LocalizedText;
  sections: ReportSection[];
};

type DispatchJob = {
  id: string;
  runId: string;
  runLabel: string;
  conversationId: string;
  planStepId: string;
  model: string;
  name: string;
  startedAt: string;
  endedAt?: string;
  duration: string;
  status: DispatchJobStatus;
  cpu: number;
  gpu: number;
  gpuModel: string;
  memory: number;
};

type RunningMessage = {
  role: "user" | "agent";
  content: LocalizedText;
  time: string;
  card?: DemoCard;
  timestamp?: LocalizedText;
  duration?: LocalizedText;
  rateable?: boolean;
  streamVariant?: StreamVariant;
};

type RecommendedPrompt = {
  id: ScenarioId;
  text: LocalizedText;
};

type DemoScenario = {
  id: ScenarioId;
  kind?: ScenarioKind;
  title: LocalizedText;
  messages: RunningMessage[];
  steps: PlanStep[];
  resultFiles: ResultFile[];
  reports: RunReport[];
};

const l = (zh: string, en: string): LocalizedText => ({ zh, en });
const pick = (lang: Lang, value: LocalizedText) => value[lang];

function renderRichText(text: string) {
  return text.split("\n").map((line, lineIndex) => (
    <span key={`line-${lineIndex}`}>
      {lineIndex > 0 ? <br /> : null}
      {line.split(/(\*\*[^*]+\*\*)/g).map((part, partIndex) =>
        part.startsWith("**") && part.endsWith("**") ? (
          <strong key={`part-${lineIndex}-${partIndex}`} className="font-semibold text-slate-800">
            {part.slice(2, -2)}
          </strong>
        ) : (
          <span key={`part-${lineIndex}-${partIndex}`}>{part}</span>
        ),
      )}
    </span>
  ));
}
const PRODUCT_ICON_URL = `${import.meta.env.BASE_URL}ailux-product-icon.png`;
const MODEL_RANKING_IMAGE_URL = "/manus-storage/ailux-model-ranking-user-final-v2_2de81eaf.png";
const FEATURE_SCATTER_IMAGE_URL = "/manus-storage/feature_scatter_relationship_2a6adde1.png";

function formatTaskRelativeTime(submittedAt: string | undefined, lang: Lang, fallback: LocalizedText | undefined) {
  if (!submittedAt) return pick(lang, fallback ?? l("", ""));

  const submittedTime = new Date(submittedAt).getTime();
  if (Number.isNaN(submittedTime)) return pick(lang, fallback ?? l("", ""));

  const diffMs = Date.now() - submittedTime;
  const absDiffMs = Math.max(0, diffMs);
  const minuteMs = 60 * 1000;
  const hourMs = 60 * minuteMs;
  const dayMs = 24 * hourMs;

  if (absDiffMs < minuteMs) return lang === "zh" ? "刚刚" : "now";
  if (absDiffMs < hourMs) {
    const minutes = Math.max(1, Math.floor(absDiffMs / minuteMs));
    return lang === "zh" ? `${minutes}分钟前` : `${minutes}m ago`;
  }
  if (absDiffMs < dayMs) {
    const hours = Math.max(1, Math.floor(absDiffMs / hourMs));
    return lang === "zh" ? `${hours}小时前` : `${hours}h ago`;
  }

  const days = Math.max(1, Math.floor(absDiffMs / dayMs));
  if (days === 1) return lang === "zh" ? "昨天" : "yesterday";
  return lang === "zh" ? `${days}天前` : `${days}d ago`;
}

const firstReplyIntro = l(
  "好的，我将基于输入的实验数据，围绕双表位抗体内化活性建立分析与建模流程。",
  "Understood. I will build an analysis and modeling workflow around biparatopic antibody internalization activity from the input experimental data.",
);

const firstReplyPlanTitle = l("分析计划", "Analysis plan");

const firstReplySections = [
  {
    title: l("数据摄取与准备", "Data intake and preparation"),
    body: l(
      "建立数据摄取上下文，整理实验数据、样本标签和建模所需输入，为后续分析准备标准化数据集。",
      "Establish the intake context, organize experimental data, sample labels, and model inputs, and prepare a standardized dataset for downstream analysis.",
    ),
  },
  {
    title: l("结构预测", "Structure prediction"),
    body: l(
      "关联源 PDB 文件，生成 Molstar 结构视图，为抗体结构相关特征分析提供结构证据。",
      "Link the source PDB file and generate a Molstar structure view to provide structural evidence for antibody-related feature analysis.",
    ),
  },
  {
    title: l("特征计算", "Feature calculation"),
    body: l(
      "计算与内化活性相关的候选特征，并生成可用于建模的特征矩阵。",
      "Compute candidate features related to internalization activity and assemble a feature matrix for modeling.",
    ),
  },
  {
    title: l("相关性分析与特征选择", "Correlation analysis and feature selection"),
    body: l(
      "分析特征与内化活性的关系，筛选关键特征，并输出重要性图和重要性表。",
      "Analyze the relationship between features and internalization activity, select key features, and output the importance plot and importance table.",
    ),
  },
  {
    title: l("预测模型评估", "Predictive model evaluation"),
    body: l(
      "训练并比较多个预测模型，评估模型表现，确认排名靠前的内化特征以及表现最佳的 AI 模型。",
      "Train and compare multiple predictive models, assess model performance, and identify the top-ranked internalization features and the best-performing AI model.",
    ),
  },
];

const historyTasks: HistoryTask[] = [
  { id: "draft", title: l("新任务", "New task"), submittedAtLabel: l("创建任务", "Create task"), isDraft: true },
  {
    id: "t1",
    title: l("内化预测建模工作流程", "Internalization Predictive Modeling Workflow"),
    runId: "run-20260626-dll3-003",
    status: "running",
    submittedAt: "2026-06-26T14:36:00",
    submittedAtLabel: l("06-26 14:36", "Jun 26 14:36"),
  },
  { id: "t2", title: l("DLL3 双抗预测Skill", "DLL3 bispecific prediction Skill"), runId: "run-20260626-dll3-002", status: "success", submittedAt: "2026-06-26T11:08:00", submittedAtLabel: l("06-26 11:08", "Jun 26 11:08") },
  { id: "t3", title: l("内吞特征关联分析", "Endocytosis feature analysis"), runId: "run-20260625-endo-009", status: "success", submittedAt: "2026-06-25T18:20:00", submittedAtLabel: l("昨天 18:20", "Yesterday 18:20") },
  { id: "t4", title: l("EGFR 抗体优化", "EGFR antibody optimization"), runId: "run-20260625-egfr-006", status: "failed", submittedAt: "2026-06-25T14:32:00", submittedAtLabel: l("昨天 14:32", "Yesterday 14:32") },
  { id: "t5", title: l("CDR 区域内吞影响评估", "CDR region impact assessment"), runId: "run-20260624-cdr-004", status: "success", submittedAt: "2026-06-24T09:18:00", submittedAtLabel: l("06-24 09:18", "Jun 24 09:18") },
  { id: "t6", title: l("抗体 MSA 结构预测", "Antibody MSA structure prediction"), runId: "run-20260623-msa-012", status: "queued", submittedAt: "2026-06-23T16:42:00", submittedAtLabel: l("06-23 16:42", "Jun 23 16:42") },
  { id: "t7", title: l("XMPNN 序列设计评估", "XMPNN sequence design review"), runId: "run-20260622-xmpnn-018", status: "cancelled", submittedAt: "2026-06-22T13:20:00", submittedAtLabel: l("06-22 13:20", "Jun 22 13:20") },
  { id: "t8", title: l("PD-L1 亲和力回归建模", "PD-L1 affinity regression modeling"), runId: "run-20260621-pdl1-005", status: "success", submittedAt: "2026-06-21T10:05:00", submittedAtLabel: l("06-21 10:05", "Jun 21 10:05") },
  { id: "t9", title: l("候选抗体稳定性预测", "Candidate antibody stability prediction"), runId: "run-20260620-stab-014", status: "success", submittedAt: "2026-06-20T15:10:00", submittedAtLabel: l("06-20 15:10", "Jun 20 15:10") },
  { id: "t10", title: l("免疫原性风险初筛", "Immunogenicity risk pre-screen"), runId: "run-20260619-immuno-008", status: "success", submittedAt: "2026-06-19T19:44:00", submittedAtLabel: l("06-19 19:44", "Jun 19 19:44") },
  { id: "t11", title: l("DLL3 序列去重与聚类", "DLL3 sequence deduplication and clustering"), runId: "run-20260618-dll3-017", status: "success", submittedAt: "2026-06-18T17:26:00", submittedAtLabel: l("06-18 17:26", "Jun 18 17:26") },
  { id: "t12", title: l("抗体表达可开发性评分", "Antibody developability scoring"), runId: "run-20260618-dev-011", status: "success", submittedAt: "2026-06-18T09:52:00", submittedAtLabel: l("06-18 09:52", "Jun 18 09:52") },
  { id: "t13", title: l("CDR 突变位点批量扫描", "CDR mutation site batch scan"), runId: "run-20260617-cdr-020", status: "running", submittedAt: "2026-06-17T20:14:00", submittedAtLabel: l("06-17 20:14", "Jun 17 20:14") },
  { id: "t14", title: l("抗体-抗原 docking 复核", "Antibody-antigen docking review"), runId: "run-20260617-dock-007", status: "success", submittedAt: "2026-06-17T15:38:00", submittedAtLabel: l("06-17 15:38", "Jun 17 15:38") },
  { id: "t15", title: l("亲和力热点残基分析", "Affinity hotspot residue analysis"), runId: "run-20260616-hotspot-013", status: "success", submittedAt: "2026-06-16T18:02:00", submittedAtLabel: l("06-16 18:02", "Jun 16 18:02") },
  { id: "t16", title: l("Fc 片段稳定性对比", "Fc fragment stability comparison"), runId: "run-20260616-fc-004", status: "failed", submittedAt: "2026-06-16T10:30:00", submittedAtLabel: l("06-16 10:30", "Jun 16 10:30") },
  { id: "t17", title: l("抗体结构批量质检", "Antibody structure batch QC"), runId: "run-20260615-qc-016", status: "success", submittedAt: "2026-06-15T16:45:00", submittedAtLabel: l("06-15 16:45", "Jun 15 16:45") },
  { id: "t18", title: l("人源化候选序列评估", "Humanized candidate sequence evaluation"), runId: "run-20260615-human-010", status: "success", submittedAt: "2026-06-15T11:24:00", submittedAtLabel: l("06-15 11:24", "Jun 15 11:24") },
  { id: "t19", title: l("双抗 linker 长度筛选", "Bispecific linker length screening"), runId: "run-20260614-linker-019", status: "queued", submittedAt: "2026-06-14T19:36:00", submittedAtLabel: l("06-14 19:36", "Jun 14 19:36") },
  { id: "t20", title: l("结合界面疏水性评估", "Binding interface hydrophobicity assessment"), runId: "run-20260614-interface-002", status: "success", submittedAt: "2026-06-14T08:58:00", submittedAtLabel: l("06-14 08:58", "Jun 14 08:58") },
  { id: "t21", title: l("抗体聚集风险预测", "Antibody aggregation risk prediction"), runId: "run-20260613-agg-021", status: "success", submittedAt: "2026-06-13T21:10:00", submittedAtLabel: l("06-13 21:10", "Jun 13 21:10") },
  { id: "t22", title: l("序列库相似性检索", "Sequence library similarity search"), runId: "run-20260613-search-015", status: "success", submittedAt: "2026-06-13T14:44:00", submittedAtLabel: l("06-13 14:44", "Jun 13 14:44") },
  { id: "t23", title: l("抗原表位覆盖分析", "Antigen epitope coverage analysis"), runId: "run-20260612-epitope-009", status: "success", submittedAt: "2026-06-12T18:28:00", submittedAtLabel: l("06-12 18:28", "Jun 12 18:28") },
  { id: "t24", title: l("变体序列结构回填", "Variant sequence structure backfill"), runId: "run-20260612-variant-006", status: "cancelled", submittedAt: "2026-06-12T09:16:00", submittedAtLabel: l("06-12 09:16", "Jun 12 09:16") },
  { id: "t25", title: l("抗体电荷分布计算", "Antibody charge distribution calculation"), runId: "run-20260611-charge-018", status: "success", submittedAt: "2026-06-11T17:55:00", submittedAtLabel: l("06-11 17:55", "Jun 11 17:55") },
  { id: "t26", title: l("脱酰胺风险位点识别", "Deamidation risk site detection"), runId: "run-20260611-deam-003", status: "success", submittedAt: "2026-06-11T13:08:00", submittedAtLabel: l("06-11 13:08", "Jun 11 13:08") },
  { id: "t27", title: l("糖基化位点风险评估", "Glycosylation site risk assessment"), runId: "run-20260610-glyco-022", status: "success", submittedAt: "2026-06-10T20:22:00", submittedAtLabel: l("06-10 20:22", "Jun 10 20:22") },
  { id: "t28", title: l("抗体候选分子排序", "Antibody candidate ranking"), runId: "run-20260610-rank-012", status: "success", submittedAt: "2026-06-10T15:40:00", submittedAtLabel: l("06-10 15:40", "Jun 10 15:40") },
  { id: "t29", title: l("项目数据质量巡检", "Project data quality inspection"), runId: "run-20260609-data-001", status: "success", submittedAt: "2026-06-09T11:12:00", submittedAtLabel: l("06-09 11:12", "Jun 09 11:12") },
  { id: "t30", title: l("周度候选抗体汇总报告", "Weekly candidate antibody summary report"), runId: "run-20260609-report-010", status: "success", submittedAt: "2026-06-09T08:30:00", submittedAtLabel: l("06-09 08:30", "Jun 09 08:30") },
];

const recommendedPrompts: RecommendedPrompt[] = [
  {
    id: "dll3",
    text: l(
      "使用 xtalfold3-fast 和 canonical PDB 模式预测已上传抗体 MSA 文件的 3D 结构，然后使用 xmpnn 针对每个目标结构设计 5 条新序列。随后使用 immunebuilder（type=mab）预测这些设计序列的结构。",
      "Predict the 3D structure of the uploaded antibody MSA file using xtalfold3-fast with canonical PDB mode, then use xmpnn to design 5 new sequences per target structure. After that, predict the structures of the designed sequences using immunebuilder (type=mab).",
    ),
  },
  {
    id: "a2ui",
    text: l(
      "给我一条 DLL3 双抗功能预测的固定分析流程，并说明每步输出",
      "Give me a fixed DLL3 bispecific analysis workflow and explain the output of each step.",
    ),
  },
  {
    id: "dll3",
    text: l("输入 PDB 与 CSV 后，帮我生成结构、特征和结果解释报告", "After I provide PDB and CSV files, generate a structure, feature, and result interpretation report."),
  },
  {
    id: "chat",
    text: l(
      "现在 agent 可以正常使用吗？为什么会出现 LLM quota insufficient？",
      "Is the agent available now? Why did I get an LLM quota insufficient error?",
    ),
  },
  {
    id: "stream",
    text: l(
      "换一个不依赖外部平台的 Skill，帮我做 7K3L 蛋白结构可视化",
      "Switch to a Skill that does not depend on an external platform and visualize the 7K3L protein structure.",
    ),
  },
];

const runningMessages: RunningMessage[] = [
  {
    role: "user",
    content: l(
      "基于输入的实验数据，分析与双表位抗体内化（内吞作用）相关的特征。设计并构建一个预测模型，对这种内化活性进行评分。",
      "Based on input experimental data, analyze the features correlated with biparatopic antibody internalization (endocytosis). Design and build a predictive model to score this internalization activity.",
    ),
    time: "18:29",
  },
  {
    role: "agent",
    content: l(
      "好的，我将基于输入的实验数据，围绕双表位抗体内化活性建立分析与建模流程。\n分析计划\n数据摄取与准备\n建立数据摄取上下文，整理实验数据、样本标签和建模所需输入，为后续分析准备标准化数据集。\n结构预测\n关联源 PDB 文件，生成 Molstar 结构视图，为抗体结构相关特征分析提供结构证据。\n特征计算\n计算与内化活性相关的候选特征，并生成可用于建模的特征矩阵。\n相关性分析与特征选择\n分析特征与内化活性的关系，筛选关键特征，并输出重要性图和重要性表。\n预测模型评估\n训练并比较多个预测模型，评估模型表现，确认排名靠前的内化特征以及表现最佳的 AI 模型。",
      "Understood. I will build an analysis and modeling workflow around biparatopic antibody internalization activity from the input experimental data.\nAnalysis plan\nData intake and preparation\nEstablish the intake context, organize experimental data, sample labels, and model inputs, and prepare a standardized dataset for downstream analysis.\nStructure prediction\nLink the source PDB file and generate a Molstar structure view to provide structural evidence for antibody-related feature analysis.\nFeature calculation\nCompute candidate features related to internalization activity and assemble a feature matrix for modeling.\nCorrelation analysis and feature selection\nAnalyze the relationship between features and internalization activity, select key features, and output the importance plot and importance table.\nPredictive model evaluation\nTrain and compare multiple predictive models, assess model performance, and identify the top-ranked internalization features and the best-performing AI model.",
    ),
    time: "18:29",
  },
];

const runningSteps: PlanStep[] = [
  {
    id: "step-1",
    title: l("数据摄取与准备", "Data Intake And Preparation"),
    waiting: l("等待工作流启动。", "Waiting for the workflow to start."),
    detail: l(
      "正在建立数据摄取上下文，并整理实验数据、样本标签与建模输入。",
      "Establishing the data-intake context and organizing experimental data, sample labels, and modeling inputs.",
    ),
    duration: "12s",
    status: "waiting",
    summary: l(
      "标准化数据集已准备完成，可用于后续结构分析与建模。",
      "The standardized dataset is ready for downstream structural analysis and modeling.",
    ),
  },
  {
    id: "step-2",
    title: l("结构预测", "Structure Prediction"),
    waiting: l("等待数据摄取与准备完成后启动。", "Waiting for data intake and preparation to finish."),
    detail: l(
      "正在关联源 PDB 文件并生成 Molstar 结构视图，为结构特征分析提供证据。",
      "Linking the source PDB file and generating a Molstar structure view to provide structural evidence.",
    ),
    duration: "26s",
    status: "waiting",
    summary: l(
      "结构预测已完成，结构源文件与结构视图均已可用。",
      "Structure prediction is complete, and both the source PDB file and structure view are available.",
    ),
  },
  {
    id: "step-3",
    title: l("特征计算", "Feature Calculation"),
    waiting: l("等待结构预测完成后启动。", "Waiting for structure prediction to finish."),
    detail: l(
      "正在计算与内化活性相关的候选特征，并生成用于建模的特征矩阵。",
      "Computing candidate features related to internalization activity and generating the modeling feature matrix.",
    ),
    duration: "31s",
    status: "waiting",
    summary: l(
      "特征矩阵已生成，关键输入特征可供后续相关性分析与模型训练使用。",
      "The feature matrix has been generated and is ready for downstream correlation analysis and model training.",
    ),
  },
  {
    id: "step-4",
    title: l("相关性分析与特征选择", "Correlation Analysis And Feature Selection"),
    waiting: l("等待特征计算完成后启动。", "Waiting for feature calculation to finish."),
    detail: l(
      "正在分析特征与内化活性的关系，并输出重要性图、重要性表与筛选结果。",
      "Analyzing the relationship between features and internalization activity, then exporting importance plots, tables, and selected features.",
    ),
    duration: "24s",
    status: "waiting",
    summary: l(
      "相关性分析与特征选择已完成，关键特征和重要性输出已准备就绪。",
      "Correlation analysis and feature selection are complete, with key features and importance outputs ready.",
    ),
  },
  {
    id: "step-5",
    title: l("预测模型评估", "Predictive Model Evaluation"),
    waiting: l("等待相关性分析与特征选择完成后启动。", "Waiting for correlation analysis and feature selection to finish."),
    detail: l(
      "正在训练并比较多个预测模型，汇总模型排名、相关指标与最终推荐配置。",
      "Training and comparing multiple predictive models, then consolidating rankings, key metrics, and the final recommended configuration.",
    ),
    duration: "22s",
    status: "waiting",
    summary: l(
      "预测模型评估已完成，已确认排名靠前的配置组合和表现最佳的 AI 模型。",
      "Predictive model evaluation is complete, and the top-ranked configurations and best-performing AI model have been identified.",
    ),
  },
];

const resultFiles: ResultFile[] = [
  {
    id: "structure-source",
    name: "DLL3_Mcb008_model_1.pdb",
    meta: l("结构源文件", "Structure source file"),
    step: l("步骤 2 · 结构预测", "Step 2 · Structure prediction"),
    type: "pdb",
  },
  {
    id: "interface-definition",
    name: "interface.csv",
    meta: l("接口定义文件", "Interface definition file"),
    step: l("步骤 2 · 结构预测", "Step 2 · Structure prediction"),
    type: "csv",
  },
  {
    id: "feature-importance-table",
    name: "physical_energy_combined_features.csv",
    meta: l("特征重要性表", "Feature-importance table"),
    step: l("步骤 3 · 特征计算", "Step 3 · Feature calculation"),
    type: "csv",
  },
  {
    id: "feature-importance-plot",
    name: "feature1_vs_experiment_label_corr_plot",
    meta: l("单特征相关性图", "Single-feature correlation plot"),
    step: l("步骤 4 · 相关性分析与特征选择", "Step 4 · Correlation analysis and feature selection"),
    type: "png",
  },
  {
    id: "hit-table-all-features",
    name: "top10_aug_regression_10nM_importance_analysis_result_all_features_importance.csv",
    meta: l("命中表全特征文件", "Hit-table all-features file"),
    step: l("步骤 4 · 相关性分析与特征选择", "Step 4 · Correlation analysis and feature selection"),
    type: "csv",
  },
  {
    id: "final-model-evaluation-table",
    name: "all_ml_evaluation_results_stage2.csv",
    meta: l("最终模型评估表", "Final model-evaluation table"),
    step: l("步骤 5 · 预测模型评估", "Step 5 · Predictive model evaluation"),
    type: "csv",
  },
  {
    id: "evaluation-plot",
    name: "regression_scatter.png",
    meta: l("评估图", "Evaluation plot"),
    step: l("步骤 5 · 预测模型评估", "Step 5 · Predictive model evaluation"),
    type: "png",
  },
  {
    id: "analysis-report-current",
    name: "analysis_report.docx",
    meta: l("最终报告文件", "Final report file"),
    step: l("步骤 5 · 预测模型评估", "Step 5 · Predictive model evaluation"),
    type: "docx",
  },
];

const reportSections: ReportSection[] = [
  {
    id: "binder-overview",
    shortLabel: l("Binder", "Binder"),
    title: l("四个结合域特征提取", "Feature extraction for four binders"),
    summary: l("本次分析覆盖 Mcb008、Msb028、ZG006-1、ZG006-2 四个 DLL3 binder。", "This analysis covers four DLL3 binders: Mcb008, Msb028, ZG006-1, and ZG006-2."),
    badge: "4 binders",
    tone: "brand",
    items: [
      { label: l("Mcb008", "Mcb008"), value: "140 features", detail: l("PDB：XF1_DLL3_Mcb008xi_000_SC_0.75.pdb，状态已完成。", "PDB XF1_DLL3_Mcb008xi_000_SC_0.75.pdb completed.") },
      { label: l("Msb028", "Msb028"), value: "140 features", detail: l("PDB：XF_res_DLL3_Msb028_001_SC_0.35.pdb，状态已完成。", "PDB XF_res_DLL3_Msb028_001_SC_0.35.pdb completed.") },
      { label: l("ZG006-1", "ZG006-1"), value: "140 features", detail: l("PDB：XF1_DLL3_ZG006-1_000_SC_0.82.pdb，状态已完成。", "PDB XF1_DLL3_ZG006-1_000_SC_0.82.pdb completed.") },
      { label: l("ZG006-2", "ZG006-2"), value: "140 features", detail: l("PDB：XF1_DLL3_ZG006-2_000_SC_0.84.pdb，状态已完成。", "PDB XF1_DLL3_ZG006-2_000_SC_0.84.pdb completed.") },
    ],
  },
  {
    id: "feature-sources",
    shortLabel: l("特征来源", "Sources"),
    title: l("特征类别与来源", "Feature categories and sources"),
    summary: l("每个 binder 的 140 维特征来自 Prodigy、Rosetta、表位和结合域维度。", "Each binder has 140 features from Prodigy, Rosetta, epitope, and binder dimensions."),
    badge: "140 / binder",
    tone: "success",
    items: [
      { label: l("Prodigy", "Prodigy"), value: "interface", detail: l("提取界面接触数、极性/非极性接触比例、结合自由能预测等特征。", "Extracts interface contacts, polarity ratio, and predicted binding free energy.") },
      { label: l("Rosetta", "Rosetta"), value: "energy", detail: l("提取总能量、界面能、范德华力、静电能和溶剂化能等能量学指标。", "Extracts total energy, interface energy, van der Waals, electrostatic, and solvation metrics.") },
      { label: l("表位 / 结合域", "Epitope / binder"), value: "epitope", detail: l("描述表位残基组成、面积、极性分布，以及 CDR/框架区相关特征。", "Describes epitope residue composition, area, polarity, and CDR/framework features.") },
    ],
  },
  {
    id: "model-quality",
    shortLabel: l("模型风险", "Risk"),
    title: l("模型表现与数据质量风险", "Model performance and data quality risk"),
    summary: l("当前数据在部分 fold 中出现 All train targets are equal，说明模型训练受样本量和标签分布限制。", "Some folds have all train targets equal, so model training is limited by sample size and label distribution."),
    badge: "limited",
    tone: "warning",
    items: [
      { label: l("直接现象", "Observation"), value: "constant targets", detail: l("部分交叉验证 fold 的训练标签完全相同，CatBoost 会报错。", "Several cross-validation folds have identical training labels, causing CatBoost errors.") },
      { label: l("影响范围", "Impact"), value: "metrics", detail: l("GBDT 和 LightGBM 可容错完成训练，但结果更多用于验证流程。", "GBDT and LightGBM can finish, but results should mainly validate the workflow.") },
      { label: l("展示原则", "Display rule"), value: "with warning", detail: l("前端应明确提示“模型受限”，避免把 模型指标误读成生产模型性能。", "The UI should clearly show model limitation warnings to prevent over-interpretation.") },
    ],
  },
];

const runReports: RunReport[] = [
  {
    id: "report-run-03",
    runId: "run-03",
    title: l("Run #3 · 双表位双抗内吞特征挖掘报告", "Run #3 · Biparatopic antibody internalization report"),
    fileName: "analysis_report.docx",
    generatedAt: l("今天 15:42", "Today 15:42"),
    summary: l("Top K 调整后的最终报告，包含模型限制提示、Top 12 候选排序和后续优化建议。", "Final report after Top K adjustment, including model limitation warning, Top 12 ranking, and next actions."),
    sections: reportSections,
  },
  {
    id: "report-run-02",
    runId: "run-02",
    title: l("Run #2 · cutoff 调整中间报告", "Run #2 · Cutoff adjustment interim report"),
    fileName: "analysis_report_run2.docx",
    generatedAt: l("今天 15:18", "Today 15:18"),
    summary: l("记录 10nM cutoff 重跑过程、HITL 暂停原因和可继续的模型配置。", "Documents the 10nM cutoff rerun, HITL pause reason, and resumable model config."),
    sections: reportSections.slice(0, 3),
  },
  {
    id: "report-run-01",
    runId: "run-01",
    title: l("Run #1 · 初始 Plan A 报告", "Run #1 · Initial Plan A report"),
    fileName: "analysis_report_v1.docx",
    generatedAt: l("今天 14:56", "Today 14:56"),
    summary: l("首次运行的基础结构特征与初版模型分析报告，用作后续轮次对比基线。", "Baseline structural feature and initial model analysis report for comparison with later runs."),
    sections: reportSections.slice(0, 2),
  },
];

const a2uiPlanSections = [
  {
    title: l("理解任务与校验输入", "Understand Task & Validate Inputs"),
    body: l(
      "抽取目标、输入数据、约束和预期产物，并校验 CSV、PDB 与实验字段。",
      "Extract objective, input data, constraints, and deliverables while validating CSV, PDB, and assay fields.",
    ),
    output: l("输入文件校验通过，识别 DLL3 双抗功能预测目标", "Input files validated, DLL3 bispecific prediction objective identified"),
  },
  {
    title: l("生成可确认执行 Plan", "Generate Confirmable Execution Plan"),
    body: l(
      "把任务拆成结构特征、模型排序、人工检查点、结果解释和Skill沉淀。",
      "Split the task into structural features, model ranking, human checkpoints, result explanation, and template capture.",
    ),
    output: l("含步骤、参数、文件要求和风险提示的确认式 Plan", "Confirmable plan with steps, parameters, file requirements, and risk notes"),
  },
  {
    title: l("计算结构与表位特征", "Compute Structural & Epitope Features"),
    body: l(
      "计算界面残基、空间距离、表位覆盖率和潜在冲突位点。",
      "Compute interface residues, spatial distances, epitope coverage, and potential conflict sites.",
    ),
    output: l("结构、能量、界面、表位四维可复用特征", "Structure, energy, interface, and epitope reusable features"),
  },
  {
    title: l("人工确认异常候选", "Human Review for Outlier Candidates"),
    body: l(
      "暂停流程并展示异常候选，等待用户决定继续、调参或排除。",
      "Pause the flow and present outlier candidates for continue, tuning, or exclusion.",
    ),
    output: l("用户决策记录，含 warning 标注或阈值调整", "User decision record with warning labels or threshold adjustments"),
  },
  {
    title: l("模型排序与失败恢复", "Model Ranking & Recovery"),
    body: l(
      "批量推理候选分子；字段缺失时只重跑当前步骤。",
      "Run batch candidate inference and rerun only the current step when fields are missing.",
    ),
    output: l("ranked_candidates.csv + 字段缺失自动恢复", "ranked_candidates.csv + automatic field recovery"),
  },
  {
    title: l("生成结果解释与Skill", "Generate Result Explanation & Template"),
    body: l(
      "输出报告、文件预览、Data 保存入口和可复用流程Skill。",
      "Generate report, file preview, Data save entry, and reusable workflow template.",
    ),
    output: l("analysis_report.docx + workflow_template.json", "analysis_report.docx + workflow_template.json"),
  },
];

const a2uiRunningMessages: RunningMessage[] = [
  {
    role: "user",
    content: l(
      "给我一条 DLL3 双抗功能预测的固定分析流程，并说明每步输出。",
      "Give me a fixed DLL3 bispecific analysis workflow and explain the output of each step.",
    ),
    time: "10:28",
  },
  {
    role: "agent",
    content: l(
      "好的，我已将任务拆解为 6 个步骤。请确认计划后开始运行。",
      "Understood. I have broken the task into 6 steps. Please confirm the plan to start.",
    ),
    time: "10:28",
    card: "plan-confirm",
  },
  {
    role: "agent",
    content: l(
      "已确认 Plan，开始运行。你可以在右侧 Run 面板查看总进度、当前步骤参数、日志摘要，也可以中止或触发人工检查点。",
      "Plan confirmed. Execution has started. You can inspect overall progress, current-step parameters, log summary, and pause or trigger human checkpoints in the right Run panel.",
    ),
    time: "10:29",
  },
  {
    role: "agent",
    content: l(
      "我发现 3 个候选分子结构评分高但实验读数偏低。为了避免黑盒排序，当前流程暂停，等待你确认继续、调参或排除候选。",
      "I found three candidates with high structural scores but low experimental readouts. To avoid black-box ranking, the flow is paused for your decision: continue, tune thresholds, or exclude candidates.",
    ),
    time: "10:31",
    card: "hitl-decision",
  },
  {
    role: "agent",
    content: l(
      "排序步骤出现字段缺失：ranked_candidates.csv 中 2 行缺少 mol_id。影响范围仅限 Step 5，可自动补齐并从当前步骤局部重跑。",
      "The ranking step found missing fields: 2 rows in ranked_candidates.csv lack mol_id. The impact is limited to Step 5, and the flow can auto-fill the field and rerun this step only.",
    ),
    time: "10:33",
    card: "recovery-action",
  },
  {
    role: "agent",
    content: l(
      "任务已完成。我把结果按步骤分组展示在右侧 Files，并生成了可解释报告、热图、排序表和可保存的流程Skill。",
      "The task is complete. I grouped results by step in Files and generated an explainable report, heatmap, ranking table, and reusable workflow template.",
    ),
    time: "10:36",
    card: "results-summary",
  },
];

const a2uiRunningSteps: PlanStep[] = [
  {
    id: "a2ui-step-1",
    title: l("理解任务与校验输入", "Understand Task And Validate Inputs"),
    waiting: l("等待工作流启动。", "Waiting for the workflow to start."),
    detail: l("正在抽取目标、输入数据、约束和预期产物，并校验 CSV、PDB 与实验字段。", "Extracting objective, input data, constraints, and deliverables while validating CSV, PDB, and assay fields."),
    duration: "10s",
    status: "waiting",
    summary: l("输入文件和字段校验通过，已识别 DLL3 双抗功能预测目标。", "Input files and fields passed validation, and the DLL3 bispecific prediction objective was identified."),
  },
  {
    id: "a2ui-step-2",
    title: l("生成可确认执行 Plan", "Generate Confirmable Execution Plan"),
    waiting: l("等待输入校验完成后启动。", "Waiting for input validation to finish."),
    detail: l("正在把任务拆成结构特征、模型排序、人工检查点、结果解释和Skill沉淀。", "Splitting the task into structural features, model ranking, human checkpoints, result explanation, and template capture."),
    duration: "18s",
    status: "waiting",
    summary: l("确认式 Plan 已生成，包含步骤、参数、文件要求和风险提示。", "A confirmable plan is ready with steps, parameters, file requirements, and risk notes."),
  },
  {
    id: "a2ui-step-3",
    title: l("计算结构与表位特征", "Compute Structural And Epitope Features"),
    waiting: l("等待用户确认 Plan 后启动。", "Waiting for the user to confirm the plan."),
    detail: l("正在计算界面残基、空间距离、表位覆盖率和潜在冲突位点。", "Computing interface residues, spatial distances, epitope coverage, and potential conflict sites."),
    duration: "16s",
    status: "waiting",
    summary: l("结构、能量、界面和表位维度已形成可复用特征。", "Structure, energy, interface, and epitope dimensions are now reusable features."),
  },
  {
    id: "a2ui-step-4",
    title: l("人工确认异常候选", "Human Review For Outlier Candidates"),
    waiting: l("等待结构特征计算完成后启动。", "Waiting for structural feature calculation to finish."),
    detail: l("正在暂停流程并展示异常候选，等待用户决定继续、调参或排除。", "Pausing the flow and presenting outlier candidates for continue, tuning, or exclusion."),
    duration: "12s",
    status: "waiting",
    summary: l("人工检查点已完成，用户选择继续并保留 warning。", "Human checkpoint completed, and the user chose to continue with warning labels."),
  },
  {
    id: "a2ui-step-5",
    title: l("模型排序与失败恢复", "Model Ranking And Recovery"),
    waiting: l("等待人工确认完成后启动。", "Waiting for human review to finish."),
    detail: l("正在批量推理候选分子；字段缺失时只重跑当前步骤。", "Running batch candidate inference and rerunning only the current step when fields are missing."),
    duration: "14s",
    status: "waiting",
    summary: l("排序步骤已完成，字段缺失通过局部重跑恢复。", "Ranking is complete, and missing fields were recovered through a local rerun."),
  },
  {
    id: "a2ui-step-6",
    title: l("生成结果解释与Skill", "Generate Result Explanation And Template"),
    waiting: l("等待排序完成后启动。", "Waiting for ranking to finish."),
    detail: l("正在输出报告、文件预览、Data 保存入口和可复用流程Skill。", "Generating report, file preview, Data save entry, and reusable workflow template."),
    duration: "12s",
    status: "waiting",
    summary: l("结果摘要、图表、报告和Skill均已生成。", "Result summary, charts, report, and template have been generated."),
  },
];

const a2uiResultFiles: ResultFile[] = [
  {
    id: "a2ui-structure-features",
    name: "structure_features.parquet",
    meta: l("结构特征表", "Structural feature table"),
    step: l("步骤 3 · 计算结构与表位特征", "Step 3 · Compute structural and epitope features"),
    type: "csv",
  },
  {
    id: "a2ui-interface-heatmap",
    name: "interface_heatmap.png",
    meta: l("界面热图", "Interface heatmap"),
    step: l("步骤 3 · 计算结构与表位特征", "Step 3 · Compute structural and epitope features"),
    type: "png",
  },
  {
    id: "a2ui-ranked-candidates",
    name: "ranked_candidates.csv",
    meta: l("候选排序表", "Candidate ranking table"),
    step: l("步骤 5 · 模型排序与失败恢复", "Step 5 · Model ranking and recovery"),
    type: "csv",
  },
  {
    id: "a2ui-analysis-report",
    name: "analysis_report.docx",
    meta: l("可解释报告", "Explainable report"),
    step: l("步骤 6 · 生成结果解释与Skill", "Step 6 · Generate result explanation and template"),
    type: "docx",
  },
  {
    id: "a2ui-template-json",
    name: "workflow_template.json",
    meta: l("可复用流程Skill", "Reusable workflow template"),
    step: l("步骤 6 · 生成结果解释与Skill", "Step 6 · Generate result explanation and template"),
    type: "json",
  },
];

const a2uiReportSections: ReportSection[] = [
  {
    id: "overview",
    shortLabel: l("概况", "Overview"),
    title: l("项目概况", "Project overview"),
    summary: l("XAD017 第四轮计算数据，靶点为 DLL3，分析对象为 XF1 双表位双特异性抗体。", "XAD017 round-4 computation dataset targeting DLL3, focused on XF1 biparatopic bispecific antibodies."),
    badge: "XAD017 / DLL3",
    tone: "brand",
    items: [
      { label: l("抗体格式", "Antibody format"), value: "XF1", detail: l("双表位双特异性抗体。", "Biparatopic bispecific antibody.") },
      { label: l("结合域", "Binders"), value: "4", detail: l("Mcb008、Msb028、ZG006-1、ZG006-2。", "Mcb008, Msb028, ZG006-1, and ZG006-2.") },
      { label: l("特征来源", "Feature sources"), value: "Prodigy + Rosetta", detail: l("融合蛋白相互作用、能量学、表位和结合域特征。", "Combines protein interaction, energy, epitope, and binder-domain features.") },
    ],
  },
  {
    id: "execution",
    shortLabel: l("流程", "Flow"),
    title: l("执行流程：9/9 步骤全部成功", "Execution flow: 9/9 steps succeeded"),
    summary: l("工作空间检查、结构特征计算、双结合域组合和 ML 回归分析均成功完成。", "Workspace checks, structural feature computation, dual-binder feature combination, and ML regression all completed successfully."),
    badge: "9/9 success",
    tone: "success",
    items: [
      { label: l("特征计算", "Feature computation"), value: "completed", detail: l("Prodigy、Rosetta、表位/结合域特征计算完成。", "Prodigy, Rosetta, and epitope/binder features completed.") },
      { label: l("双结合域组合", "Dual-binder combination"), value: "completed", detail: l("两臂特征已合并为双表位双抗联合特征。", "Two-arm features were merged into biparatopic antibody feature vectors.") },
      { label: l("ML 回归分析", "ML regression"), value: "completed", detail: l("完成多模型 K-fold 交叉验证与特征重要性排序。", "Completed multi-model K-fold validation and feature-importance ranking.") },
    ],
  },
  {
    id: "binder-features",
    shortLabel: l("Binder", "Binder"),
    title: l("四个结合域的特征提取", "Feature extraction for four binders"),
    summary: l("每个 binder 提取 140 维结构特征，四个结合域均已完成。", "Each binder has 140 structural features extracted, and all four binders completed successfully."),
    badge: "4 × 140",
    tone: "success",
    items: [
      { label: l("Mcb008", "Mcb008"), value: "140", detail: l("XF1_DLL3_Mcb008xi_000_SC_0.75.pdb，状态成功。", "XF1_DLL3_Mcb008xi_000_SC_0.75.pdb succeeded.") },
      { label: l("Msb028", "Msb028"), value: "140", detail: l("XF_res_DLL3_Msb028_001_SC_0.35.pdb，状态成功。", "XF_res_DLL3_Msb028_001_SC_0.35.pdb succeeded.") },
      { label: l("ZG006-1", "ZG006-1"), value: "140", detail: l("XF1_DLL3_ZG006-1_000_SC_0.82.pdb，状态成功。", "XF1_DLL3_ZG006-1_000_SC_0.82.pdb succeeded.") },
      { label: l("ZG006-2", "ZG006-2"), value: "140", detail: l("XF1_DLL3_ZG006-2_000_SC_0.84.pdb，状态成功。", "XF1_DLL3_ZG006-2_000_SC_0.84.pdb succeeded.") },
    ],
  },
  {
    id: "feature-categories",
    shortLabel: l("特征", "Features"),
    title: l("特征类别：140 维 / binder", "Feature categories: 140 dimensions per binder"),
    summary: l("特征体系覆盖相互作用、能量学、表位和结合域结构信息。", "The feature system covers interaction, energy, epitope, and binder-domain structural information."),
    badge: "140 dims",
    tone: "brand",
    items: [
      { label: l("Prodigy", "Prodigy"), value: "interaction", detail: l("界面接触数、极性/非极性接触比、结合自由能预测等。", "Interface contacts, polar/non-polar contact ratio, predicted binding free energy, and more.") },
      { label: l("Rosetta", "Rosetta"), value: "energy", detail: l("总能量、界面能、范德华力、静电能、溶剂化能等。", "Total energy, interface energy, van der Waals, electrostatic, and solvation energies.") },
      { label: l("表位/结合域", "Epitope / binder"), value: "structure", detail: l("表位残基组成、表位面积、极性分布、CDR 区和框架区特征。", "Epitope residue composition, area, polarity distribution, CDR, and framework features.") },
    ],
  },
  {
    id: "ml-analysis",
    shortLabel: l("ML", "ML"),
    title: l("ML 回归分析结果", "ML regression analysis"),
    summary: l("系统完成 16 个实验配置组合，但当前数据存在 All train targets are equal 风险。", "The system completed 16 experiment configurations, with an All train targets are equal risk in the current dataset."),
    badge: "16 configs",
    tone: "warning",
    items: [
      { label: l("分析配置", "Config"), value: "4-fold K-fold", detail: l("OpenBox 贝叶斯优化 5 轮 / fold，模型包括 GBDT、LightGBM、CatBoost。", "OpenBox Bayesian optimization, 5 rounds per fold, with GBDT, LightGBM, and CatBoost.") },
      { label: l("实验维度", "Dimensions"), value: "1nM / 10nM", detail: l("覆盖 cutoff、特征集和 Stage1 / Stage2 训练阶段组合。", "Covers cutoff, feature set, and Stage1 / Stage2 combinations.") },
      { label: l("模型风险", "Risk"), value: "constant targets", detail: l("部分 fold 训练目标值全部相同，Spearman / Pearson 因常数输入无法稳定定义。", "Some folds have identical targets, so Spearman / Pearson cannot be stably defined.") },
    ],
  },
  {
    id: "findings",
    shortLabel: l("发现", "Findings"),
    title: l("关键发现与抗体设计启示", "Key findings and antibody-design implications"),
    summary: l("多层次特征体系已建立，可用于解释表位选择、结合模式和潜在内吞机制。", "A multi-level feature system has been established to explain epitope choice, binding mode, and potential internalization mechanisms."),
    badge: "insights",
    tone: "success",
    items: [
      { label: l("特征工程", "Feature engineering"), value: "multi-level", detail: l("从单臂结合特征到双表位组合特征均已构建成功。", "Built both single-arm binding features and biparatopic combination features.") },
      { label: l("表位选择", "Epitope choice"), value: "pairwise", detail: l("Mcb008+ZG006 与 Msb028+ZG006 等组合的结构差异可指导表位优化。", "Structural differences among Mcb008+ZG006 and Msb028+ZG006 can guide epitope optimization.") },
      { label: l("内吞机制", "Internalization"), value: "interface + distance", detail: l("内吞效率可能与界面互补性、表位距离等特征相关。", "Internalization efficiency may relate to interface complementarity and epitope distance.") },
    ],
  },
];

const a2uiRunReports: RunReport[] = [
  {
    id: "a2ui-report-run-01",
    runId: "a2ui-run-01",
    title: l("Run #1 · 双表位双抗内吞特征挖掘完整报告", "Run #1 · Complete biparatopic antibody internalization feature report"),
    fileName: "analysis_report.docx",
    generatedAt: l("今天 10:32", "Today 10:32"),
    summary: l("基于 XAD017 第四轮 DLL3 数据的完整分析报告，覆盖特征计算、ML 回归风险、关键发现和下一步建议。", "Complete report for XAD017 round-4 DLL3 data, covering feature computation, ML regression risks, findings, and next actions."),
    sections: a2uiReportSections,
  },
];

const chatMessages: RunningMessage[] = [
  {
    role: "user",
    content: l("现在agent可以正常使用吗？", "Is the agent available now?"),
    time: "10:46",
  },
  {
    role: "agent",
    content: l(
      "可以正常使用。\n\n我可以协助你进行 **structure prediction**、**antibody design**、**feature calculation** 和 **report generation** 等科研任务。直接描述目标，或上传数据后提问即可开始。",
      "Yes, it is available.\n\nI can help with **structure prediction**, **antibody design**, **feature calculation**, and **report generation**. Describe your goal, or upload data and ask a question to start.",
    ),
    time: "10:46",
    timestamp: l("9月3日 10:46", "Sep 3, 10:46"),
    duration: l("6秒", "6s"),
    rateable: true,
  },
  {
    role: "user",
    content: l("为什么会出现 LLM quota insufficient 的报错？", "Why did I get an LLM quota insufficient error?"),
    time: "10:47",
  },
  {
    role: "agent",
    content: l(
      "**常见原因可能是：**\n\n1. **平台 / 账号侧 LLM 调用额度**不足，或已达到本周期上限\n2. 当前选用的 **特定模型额度**已用尽\n3. 同时发起的任务触发了 **并发限制**\n\n**建议：**\n- 到用量页查看剩余额度和刷新时间\n- 等待额度刷新后再重试\n- 把完整报错日志发给我，我可以帮你判断是账号额度、模型额度还是并发问题",
      "**Common causes may include:**\n\n1. The **platform / account LLM quota** is exhausted or has hit the period cap\n2. The **specific model quota** currently selected is used up\n3. Concurrent tasks have hit a **rate limit**\n\n**Suggestions:**\n- Check remaining quota and refresh time on the usage page\n- Retry after the quota resets\n- Send me the full error log so I can tell whether this is account quota, model quota, or concurrency",
    ),
    time: "10:48",
    timestamp: l("9月3日 10:48", "Sep 3, 10:48"),
    duration: l("18秒", "18s"),
    rateable: true,
  },
  {
    role: "user",
    content: l("用量页在哪里看？", "Where can I check the usage page?"),
    time: "10:49",
  },
  {
    role: "agent",
    content: l(
      "打开右上角 **用户中心 → 用量**，可以看到本周期剩余额度、已用调用次数和刷新时间。",
      "Open **User Center → Usage** in the top right to see remaining quota, used calls, and the refresh time for this period.",
    ),
    time: "10:49",
    timestamp: l("9月3日 10:49", "Sep 3, 10:49"),
    duration: l("7秒", "7s"),
    rateable: true,
  },
  {
    role: "user",
    content: l("额度一般什么时候刷新？", "When does the quota usually refresh?"),
    time: "10:51",
  },
  {
    role: "agent",
    content: l(
      "账号侧额度通常按 **自然月** 刷新；单个模型额度可能按日或按任务批次重置。用量页里的刷新时间以平台配置为准。",
      "Account quota usually resets on a **calendar month**. A specific model quota may reset daily or per batch. Use the refresh time on the usage page as the source of truth.",
    ),
    time: "10:51",
    timestamp: l("9月3日 10:51", "Sep 3, 10:51"),
    duration: l("9秒", "9s"),
    rateable: true,
  },
  {
    role: "user",
    content: l("我把报错日志发你，帮我看下是哪种额度。", "I will send the error log. Can you tell which quota it is?"),
    time: "10:53",
  },
  {
    role: "agent",
    content: l(
      "从日志里的 `account_quota_exceeded` 看，这次是 **账号侧周期额度** 用尽，不是单个模型额度，也不是并发限制。等额度刷新后重试即可，不必换模型。",
      "The log shows `account_quota_exceeded`, so this is the **account period quota**, not a model-specific quota or a concurrency limit. Retry after it refreshes; you do not need to switch models.",
    ),
    time: "10:53",
    timestamp: l("9月3日 10:53", "Sep 3, 10:53"),
    duration: l("12秒", "12s"),
    rateable: true,
  },
];

const demoScenarios: Record<ScenarioId, DemoScenario> = {
  dll3: {
    id: "dll3",
    kind: "workflow",
    title: l("内化预测建模工作流程", "Internalization Predictive Modeling Workflow"),
    messages: runningMessages,
    steps: runningSteps,
    resultFiles,
    reports: runReports,
  },
  a2ui: {
    id: "a2ui",
    kind: "workflow",
    title: l("DLL3 双抗功能预测固定流程", "DLL3 Bispecific Fixed Prediction Workflow"),
    messages: a2uiRunningMessages,
    steps: a2uiRunningSteps,
    resultFiles: a2uiResultFiles,
    reports: a2uiRunReports,
  },
  chat: {
    id: "chat",
    kind: "chat",
    title: l("现在agent可以正常使用吗？", "Is the agent available now?"),
    messages: chatMessages,
    steps: [],
    resultFiles: [],
    reports: [],
  },
  stream: {
    id: "stream",
    kind: "stream",
    title: l("7K3L 本地结构可视化", "7K3L local structure visualization"),
    messages: [
      {
        role: "user",
        content: l(
          "换一个不依赖外部平台的 Skill，帮我做 7K3L 蛋白结构可视化",
          "Switch to a Skill that does not depend on an external platform and visualize the 7K3L protein structure.",
        ),
        time: "14:21",
      },
      {
        role: "agent",
        content: l("7K3L 本地结构可视化", "7K3L local structure visualization"),
        time: "14:21",
        timestamp: l("9月3日 14:21", "Sep 3, 14:21"),
        duration: l("18秒", "18s"),
        rateable: true,
        streamVariant: "log",
      },
      {
        role: "user",
        content: l(
          "结合口袋再标注一下配体，并解释为什么选这个视角",
          "Annotate the ligand in the pocket, and explain why you chose this viewpoint.",
        ),
        time: "14:23",
      },
      {
        role: "agent",
        content: l("7K3L 口袋配体注释", "7K3L pocket ligand annotation"),
        time: "14:24",
        timestamp: l("9月3日 14:24", "Sep 3, 14:24"),
        duration: l("16秒", "16s"),
        rateable: true,
        streamVariant: "steps",
      },
    ],
    steps: [],
    resultFiles: [],
    reports: [],
  },
};

const historyRunItems: HistoryRunItem[] = [
  {
    id: "run-03",
    title: l("Run #3 · DLL3 功能预测标准流程", "Run #3 · DLL3 functional prediction workflow"),
    status: "Completed",
    time: l("今天 15:42", "Today 15:42"),
    startedAt: l("今天 15:31:08", "Today 15:31:08"),
    completedAt: l("今天 15:42:03", "Today 15:42:03"),
    summaryLine: l("Completed · 6 steps · 3 inputs · 12 files", "Completed · 6 steps · 3 inputs · 12 files"),
    reason: l("基于 Run #2 调整 Top K=12 后重跑，并保留 HITL 决策记录。", "Reran from Run #2 with Top K=12 and kept the HITL decision trace."),
    baseRun: l("Run #2", "Run #2"),
    compareSummary: l("Run #3 只调整候选输出数量与结果解释策略，上游结构特征快照保持不变。", "Run #3 only changes the candidate count and result interpretation strategy. Upstream structural feature snapshots remain unchanged."),
    compareItems: [
      { label: l("Top K", "Top K"), delta: "8 → 12", detail: l("扩大候选输出范围，便于后续人工筛选。", "Expanded the candidate output range for downstream review.") },
      { label: l("模型提示", "Model warning"), delta: "off → on", detail: l("增加 constant target warning，避免误读模型性能。", "Added constant-target warnings to avoid over-reading model performance.") },
      { label: l("文件产物", "Artifacts"), delta: "+4 files", detail: l("新增 top12 排序表、结构化报告 JSON 和对比摘要。", "Added the top12 ranking table, structured report JSON, and comparison summary.") },
    ],
    planSteps: [
      {
        id: "step-01",
        title: l("数据校验", "Data validation"),
        description: l("校验输入 CSV、PDB 和 assay 标签字段，冻结输入文件快照。", "Validate CSV, PDB, and assay label fields, then freeze the input snapshot."),
        status: "done",
        duration: "1.8s",
        toolName: "agent_planner",
        inputs: ["candidates.csv", "dll3_complex.pdb", "assay.xlsx"],
        outputs: ["CSV schema valid", "4 binder PDB files found", "assay label column bound"],
        attempts: [{ id: "step-01-attempt-1", label: "Attempt 1", tone: "completed", detail: l("Completed: 输入文件、schema 与实验标签校验通过。", "Completed: input files, schema, and assay labels passed validation.") }],
      },
      {
        id: "step-02",
        title: l("结构预测", "Structure prediction"),
        description: l("根据确认后的 Plan 使用结构文件生成结合域分析上下文。", "Generate binder analysis context from the confirmed plan and structure files."),
        status: "done",
        duration: "2.4s",
        toolName: "strategist",
        inputs: ["dll3_complex.pdb", "binder_metadata_v2.csv"],
        outputs: ["DLL3 extracellular domain recognized", "Binder chain mapping completed", "SC confidence scores recorded"],
        attempts: [
          { id: "step-02-attempt-1", label: "Attempt 1", tone: "failed", detail: l("Failed: binder metadata 缺少 `epitope_region` 字段。", "Failed: binder metadata missed the `epitope_region` column.") },
          { id: "step-02-attempt-2", label: "Attempt 2", tone: "modified", detail: l("Replaced input file: 使用修正后的 binder_metadata_v2.csv 继续。", "Replaced input file: continued with corrected binder_metadata_v2.csv.") },
          { id: "step-02-attempt-3", label: "Attempt 3", tone: "completed", detail: l("Completed: 表位特征计算上下文生成成功。", "Completed: epitope feature context generated successfully.") },
        ],
      },
      {
        id: "step-03",
        title: l("特征计算", "Feature calculation"),
        description: l("提取 Prodigy、Rosetta、表位和结合域特征。", "Extract Prodigy, Rosetta, epitope, and binder features."),
        status: "done",
        duration: "8m 31s",
        toolName: "structure_feature_skill",
        inputs: ["Mcb008.pdb", "Msb028.pdb", "ZG006-1.pdb", "ZG006-2.pdb"],
        outputs: ["560 features generated", "Feature QC passed", "Rosetta cache resumed for ZG006-2"],
        attempts: [
          { id: "step-03-attempt-1", label: "Attempt 1", tone: "failed", detail: l("Failed: ZG006-2 的 Rosetta score cache 缺失。", "Failed: Rosetta score cache was missing for ZG006-2.") },
          { id: "step-03-attempt-2", label: "Attempt 2", tone: "resumed", detail: l("Resumed: 复用 Prodigy 输出，只补跑 Rosetta energy features。", "Resumed: reused Prodigy outputs and reran only Rosetta energy features.") },
          { id: "step-03-attempt-3", label: "Attempt 3", tone: "completed", detail: l("Completed: 4 个 binder 共 560 个单臂特征生成成功。", "Completed: generated 560 single-arm features for 4 binders.") },
        ],
      },
      {
        id: "step-04",
        title: l("候选排序", "Candidate ranking"),
        description: l("使用 1nM / 10nM cutoff 和多模型配置进行回归分析。", "Run regression analysis with 1nM / 10nM cutoffs and multiple model configs."),
        status: "done",
        duration: "2m 12s",
        toolName: "ranking_model",
        inputs: ["combined_features.csv", "assay.xlsx"],
        outputs: ["Top 12 candidate table generated", "Model limitation warning attached", "Ranking snapshot saved"],
        attempts: [
          { id: "step-04-attempt-1", label: "Attempt 1", tone: "modified", detail: l("topK=10：初版候选排序完成，但用户希望扩大候选范围。", "topK=10: initial ranking completed, then the user asked for a wider candidate range.") },
          { id: "step-04-attempt-2", label: "Attempt 2", tone: "completed", detail: l("topK=20 后收敛到 Top 12 输出，并保留模型受限 warning。", "After topK=20, converged to a Top 12 output and kept the model warning.") },
        ],
      },
      {
        id: "step-05",
        title: l("结果解释", "Result interpretation"),
        description: l("生成结构化指标卡、完整报告和可复用流程Skill。", "Generate a structured metric card, full report, and reusable workflow template."),
        status: "done",
        duration: "42s",
        toolName: "report_skill",
        inputs: ["ranked_candidates_top12.csv", "feature_importance.csv"],
        outputs: ["A2UI metric card generated", "analysis_report.docx uploaded", "Run snapshot saved"],
        attempts: [{ id: "step-05-attempt-1", label: "Attempt 1", tone: "completed", detail: l("Completed: 生成结构化指标卡、报告文件和 Run 快照。", "Completed: generated the metric card, report file, and run snapshot.") }],
      },
    ],
    files: [
      { name: "structure_features.parquet", meta: l("Step 3 · 特征计算", "Step 3 · Feature calculation") },
      { name: "prodigy_features.csv", meta: l("Step 3 · 特征计算", "Step 3 · Feature calculation") },
      { name: "ranked_candidates_top12.csv", meta: l("Step 5 · 结果解释", "Step 5 · Result interpretation") },
      { name: "analysis_report.docx", meta: l("Step 5 · 结果解释", "Step 5 · Result interpretation") },
    ],
    logs: [
      { time: "15:31:08", event: "planner_complete", message: l("Plan C generated from Run #2 with topK=12 and model warning enabled.", "Plan C generated from Run #2 with topK=12 and model warning enabled.") },
      { time: "15:36:42", event: "commander_step_complete", message: l("Feature calculation completed for 4 binders, 140 features per binder.", "Feature calculation completed for 4 binders, 140 features per binder.") },
      { time: "15:42:03", event: "result_file_uploaded", message: l("12 result files linked to Run #3 snapshot.", "12 result files linked to Run #3 snapshot.") },
    ],
  },
  {
    id: "run-02",
    title: l("Run #2 · 调整 cutoff 后重跑", "Run #2 · Rerun with adjusted cutoff"),
    status: "Paused at HITL",
    time: l("今天 15:18", "Today 15:18"),
    startedAt: l("今天 15:02:14", "Today 15:02:14"),
    completedAt: l("等待人工确认", "Waiting for HITL"),
    summaryLine: l("Paused at HITL · 4/6 steps · 3 inputs · 6 files", "Paused at HITL · 4/6 steps · 3 inputs · 6 files"),
    reason: l("用户追问 10nM cutoff 下是否更稳定，Agent 生成 Plan B 并在异常候选处暂停。", "The user asked whether 10nM cutoff is more stable. The agent generated Plan B and paused at anomalous candidates."),
    baseRun: l("Run #1", "Run #1"),
    compareSummary: l("Run #2 主要调整 affinity cutoff，尚未生成最终结果。", "Run #2 mainly adjusts the affinity cutoff and has not generated final results yet."),
    compareItems: [
      { label: l("Cutoff", "Cutoff"), delta: "1nM → 10nM", detail: l("放宽亲和力阈值，尝试缓解标签过少问题。", "Relaxed the affinity threshold to reduce sparse-label issues.") },
      { label: l("状态", "Status"), delta: "completed → paused", detail: l("在 HITL 节点暂停，等待用户确认。", "Paused at the HITL checkpoint for user confirmation.") },
    ],
    planSteps: [
      {
        id: "step-01",
        title: l("复用输入快照", "Reuse input snapshot"),
        description: l("继承 Run #1 的输入文件并冻结为 Run #2 输入快照。", "Inherit Run #1 inputs and freeze them as the Run #2 input snapshot."),
        status: "done",
        duration: "1.1s",
        toolName: "agent_planner",
        inputs: ["candidates.csv", "dll3_complex.pdb", "assay.xlsx"],
        outputs: ["Run #1 snapshot inherited", "cutoff changed to 10nM"],
        attempts: [{ id: "step-01-attempt-1", label: "Attempt 1", tone: "completed", detail: l("Completed: 输入快照已复用。", "Completed: input snapshot reused.") }],
      },
      {
        id: "step-02",
        title: l("重新生成模型配置", "Regenerate model config"),
        description: l("将 cutoff 调整为 10nM，并准备重跑模型排序。", "Adjust cutoff to 10nM and prepare the ranking rerun."),
        status: "done",
        duration: "2.0s",
        toolName: "strategist",
        inputs: ["Run #1 feature snapshot"],
        outputs: ["model_config_10nM.json", "HITL checkpoint generated"],
        attempts: [{ id: "step-02-attempt-1", label: "Attempt 1", tone: "completed", detail: l("Completed: Plan B 已生成。", "Completed: Plan B generated.") }],
      },
      {
        id: "step-03",
        title: l("等待人工确认", "Wait for human decision"),
        description: l("发现 3 个结构评分高但实验读数偏低的候选，等待用户决策。", "Found 3 candidates with high structure score but low assay readout, waiting for user decision."),
        status: "running",
        duration: "paused",
        toolName: "hitl_decision",
        inputs: ["model_config_10nM.json", "warning_candidates.json"],
        outputs: ["continue / exclude / adjust options"],
        attempts: [{ id: "step-03-attempt-1", label: "Attempt 1", tone: "running", detail: l("Running: 等待继续、排除或调参选择。", "Running: waiting for continue, exclude, or tune decision.") }],
      },
    ],
    files: [{ name: "model_config_10nM.json", meta: l("Step 2 · 模型配置", "Step 2 · Model config") }],
    logs: [
      { time: "15:12:40", event: "strategist_complete", message: l("Plan B generated with cutoff=10nM.", "Plan B generated with cutoff=10nM.") },
      { time: "15:18:09", event: "hitl_required", message: l("Three candidates require human decision before ranking continues.", "Three candidates require human decision before ranking continues.") },
    ],
  },
  {
    id: "run-01",
    title: l("Run #1 · 初始 Plan A", "Run #1 · Initial Plan A"),
    status: "Completed",
    time: l("今天 14:56", "Today 14:56"),
    startedAt: l("今天 14:48:12", "Today 14:48:12"),
    completedAt: l("今天 14:56:21", "Today 14:56:21"),
    summaryLine: l("Completed · 6 steps · 3 inputs · 8 files", "Completed · 6 steps · 3 inputs · 8 files"),
    reason: l("首次基于用户原始问题生成 Plan A，完成基础结构特征和初版模型分析。", "First generated Plan A from the original prompt and completed baseline structural features and model analysis."),
    baseRun: l("无", "None"),
    compareSummary: l("这是初始运行，没有上一版本可对比。", "This is the initial run, with no previous version to compare."),
    compareItems: [{ label: l("Baseline", "Baseline"), delta: "created", detail: l("建立首个不可变 Run 快照。", "Created the first immutable run snapshot.") }],
    planSteps: [
      {
        id: "step-01",
        title: l("初始数据校验", "Initial data validation"),
        description: l("读取用户上传数据并生成首版执行计划。", "Read uploaded data and generate the first execution plan."),
        status: "done",
        duration: "1.6s",
        toolName: "agent_planner",
        inputs: ["user prompt", "uploaded files"],
        outputs: ["Plan A generated", "input files validated"],
        attempts: [{ id: "step-01-attempt-1", label: "Attempt 1", tone: "completed", detail: l("Completed: Plan A 已生成。", "Completed: Plan A generated.") }],
      },
      {
        id: "step-02",
        title: l("基础特征计算", "Baseline feature calculation"),
        description: l("完成四个 binder 的单臂结构特征提取。", "Complete single-arm structural feature extraction for four binders."),
        status: "done",
        duration: "7m 48s",
        toolName: "structure_feature_skill",
        inputs: ["4 binder PDB files"],
        outputs: ["Prodigy features", "Rosetta features", "Epitope features"],
        attempts: [{ id: "step-02-attempt-1", label: "Attempt 1", tone: "completed", detail: l("Completed: 基础特征集已生成。", "Completed: baseline feature set generated.") }],
      },
      {
        id: "step-03",
        title: l("初版报告", "Initial report"),
        description: l("生成初版结果摘要，提示样本量限制。", "Generate the initial result summary and flag sample-size limitations."),
        status: "done",
        duration: "38s",
        toolName: "report_skill",
        inputs: ["feature matrix", "model outputs"],
        outputs: ["analysis_report_v1.docx", "markdown summary"],
        attempts: [{ id: "step-03-attempt-1", label: "Attempt 1", tone: "completed", detail: l("Completed: 初版报告已生成。", "Completed: initial report generated.") }],
      },
    ],
    files: [{ name: "analysis_report_v1.docx", meta: l("Step 3 · 初版报告", "Step 3 · Initial report") }],
    logs: [
      { time: "14:48:12", event: "planner_complete", message: l("Plan A generated from initial prompt.", "Plan A generated from initial prompt.") },
      { time: "14:56:21", event: "react_cycle_complete", message: l("Run #1 completed with baseline report.", "Run #1 completed with baseline report.") },
    ],
  },
];

const CURRENT_DISPATCH_RUN_ID = "run-03";
const CURRENT_CONVERSATION_ID = "conv-dll3-20260626";

const dispatchJobs: DispatchJob[] = [
  {
    id: "job-001",
    runId: CURRENT_DISPATCH_RUN_ID,
    runLabel: "Run #3",
    conversationId: CURRENT_CONVERSATION_ID,
    planStepId: "step-01",
    model: "agent_planner",
    name: "validate_inputs_and_freeze_snapshot",
    startedAt: "2026-06-26 14:36:02",
    endedAt: "2026-06-26 14:36:14",
    duration: "12s",
    status: "done",
    cpu: 2,
    gpu: 0,
    gpuModel: "-",
    memory: 16,
  },
  {
    id: "job-002",
    runId: CURRENT_DISPATCH_RUN_ID,
    runLabel: "Run #3",
    conversationId: CURRENT_CONVERSATION_ID,
    planStepId: "step-02",
    model: "StructureExtractor",
    name: "build_binder_context",
    startedAt: "2026-06-26 14:36:18",
    endedAt: "2026-06-26 14:36:48",
    duration: "30s",
    status: "done",
    cpu: 8,
    gpu: 0,
    gpuModel: "-",
    memory: 24,
  },
  {
    id: "job-003",
    runId: CURRENT_DISPATCH_RUN_ID,
    runLabel: "Run #3",
    conversationId: CURRENT_CONVERSATION_ID,
    planStepId: "step-03",
    model: "DockedPoses Filter B",
    name: "prodigy_features_[split]_Mcb008",
    startedAt: "2026-06-26 14:37:02",
    endedAt: "2026-06-26 14:38:01",
    duration: "59s",
    status: "done",
    cpu: 8,
    gpu: 0,
    gpuModel: "-",
    memory: 14,
  },
  {
    id: "job-004",
    runId: CURRENT_DISPATCH_RUN_ID,
    runLabel: "Run #3",
    conversationId: CURRENT_CONVERSATION_ID,
    planStepId: "step-03",
    model: "DockedPoses Filter B",
    name: "prodigy_features_[split]_Msb028",
    startedAt: "2026-06-26 14:37:04",
    endedAt: "2026-06-26 14:38:04",
    duration: "1m",
    status: "done",
    cpu: 8,
    gpu: 0,
    gpuModel: "-",
    memory: 14,
  },
  {
    id: "job-005",
    runId: CURRENT_DISPATCH_RUN_ID,
    runLabel: "Run #3",
    conversationId: CURRENT_CONVERSATION_ID,
    planStepId: "step-03",
    model: "DockedPoses Filter B",
    name: "prodigy_features_[split]_ZG006-1",
    startedAt: "2026-06-26 14:37:06",
    endedAt: "2026-06-26 14:38:10",
    duration: "1m 4s",
    status: "done",
    cpu: 8,
    gpu: 0,
    gpuModel: "-",
    memory: 14,
  },
  {
    id: "job-006",
    runId: CURRENT_DISPATCH_RUN_ID,
    runLabel: "Run #3",
    conversationId: CURRENT_CONVERSATION_ID,
    planStepId: "step-03",
    model: "DockedPoses Filter B",
    name: "rosetta_energy_[split]_ZG006-2",
    startedAt: "2026-06-26 14:37:08",
    endedAt: "2026-06-26 14:37:42",
    duration: "34s",
    status: "error",
    cpu: 16,
    gpu: 0,
    gpuModel: "-",
    memory: 32,
  },
  {
    id: "job-007",
    runId: CURRENT_DISPATCH_RUN_ID,
    runLabel: "Run #3",
    conversationId: CURRENT_CONVERSATION_ID,
    planStepId: "step-03",
    model: "Rosetta Feature Engine",
    name: "resume_rosetta_energy_ZG006-2",
    startedAt: "2026-06-26 14:38:28",
    endedAt: "2026-06-26 14:40:16",
    duration: "1m 48s",
    status: "done",
    cpu: 16,
    gpu: 0,
    gpuModel: "-",
    memory: 32,
  },
  {
    id: "job-008",
    runId: CURRENT_DISPATCH_RUN_ID,
    runLabel: "Run #3",
    conversationId: CURRENT_CONVERSATION_ID,
    planStepId: "step-04",
    model: "FeatureRank GBM",
    name: "feature_selection_topK20",
    startedAt: "2026-06-26 14:40:22",
    endedAt: "2026-06-26 14:42:10",
    duration: "1m 48s",
    status: "done",
    cpu: 4,
    gpu: 0,
    gpuModel: "-",
    memory: 16,
  },
  {
    id: "job-009",
    runId: CURRENT_DISPATCH_RUN_ID,
    runLabel: "Run #3",
    conversationId: CURRENT_CONVERSATION_ID,
    planStepId: "step-04",
    model: "LightGBM-Antibody",
    name: "train_model_fold_[split]_1",
    startedAt: "2026-06-26 14:42:18",
    duration: "running",
    status: "running",
    cpu: 8,
    gpu: 1,
    gpuModel: "A10",
    memory: 48,
  },
  {
    id: "job-010",
    runId: CURRENT_DISPATCH_RUN_ID,
    runLabel: "Run #3",
    conversationId: CURRENT_CONVERSATION_ID,
    planStepId: "step-04",
    model: "LightGBM-Antibody",
    name: "train_model_fold_[split]_2",
    startedAt: "2026-06-26 14:42:21",
    duration: "running",
    status: "running",
    cpu: 8,
    gpu: 1,
    gpuModel: "A10",
    memory: 48,
  },
  {
    id: "job-011",
    runId: CURRENT_DISPATCH_RUN_ID,
    runLabel: "Run #3",
    conversationId: CURRENT_CONVERSATION_ID,
    planStepId: "step-04",
    model: "CatBoost Regression",
    name: "train_model_fold_[split]_3",
    startedAt: "2026-06-26 14:42:24",
    duration: "queued",
    status: "queued",
    cpu: 8,
    gpu: 1,
    gpuModel: "A10",
    memory: 48,
  },
  {
    id: "job-012",
    runId: CURRENT_DISPATCH_RUN_ID,
    runLabel: "Run #3",
    conversationId: CURRENT_CONVERSATION_ID,
    planStepId: "step-05",
    model: "Ailux ReportSynth",
    name: "generate_final_report",
    startedAt: "2026-06-26 14:45:02",
    duration: "waiting",
    status: "queued",
    cpu: 2,
    gpu: 0,
    gpuModel: "-",
    memory: 16,
  },
  {
    id: "job-013",
    runId: "run-02",
    runLabel: "Run #2",
    conversationId: CURRENT_CONVERSATION_ID,
    planStepId: "step-02",
    model: "strategist",
    name: "regenerate_model_config_10nM",
    startedAt: "2026-06-26 15:12:40",
    endedAt: "2026-06-26 15:12:57",
    duration: "17s",
    status: "done",
    cpu: 2,
    gpu: 0,
    gpuModel: "-",
    memory: 16,
  },
  {
    id: "job-014",
    runId: "run-01",
    runLabel: "Run #1",
    conversationId: CURRENT_CONVERSATION_ID,
    planStepId: "step-02",
    model: "StructureExtractor",
    name: "baseline_feature_extraction",
    startedAt: "2026-06-26 14:49:02",
    endedAt: "2026-06-26 14:55:10",
    duration: "6m 8s",
    status: "done",
    cpu: 16,
    gpu: 0,
    gpuModel: "-",
    memory: 32,
  },
];

const datasetPreviewRows = [
  ["BsAb_001", "8.134", "16.298", "ScFv-Fc", "mid-stalk", "membrane-proximal"],
  ["BsAb_002", "3.797", "2.976", "IgG-like", "distal", "distal"],
  ["BsAb_003", "9.750", "30.048", "IgG-like", "mid-stalk", "membrane-proximal"],
  ["BsAb_004", "27.782", "1.819", "DVD-Ig", "mid-stalk", "mid-stalk"],
  ["BsAb_005", "3.384", "13.288", "Fab-Fc", "distal", "mid-stalk"],
  ["BsAb_006", "3.384", "66.053", "Fab-Fc", "mid-stalk", "distal"],
];

const statusStyles: Record<StepStatus, { icon: string }> = {
  done: {
    icon: "border-[rgba(23,36,216,0.12)] bg-[rgba(23,36,216,0.08)] text-[#161FAD]",
  },
  running: {
    icon: "border-[rgba(255,201,151,0.45)] bg-[rgba(255,201,151,0.2)] text-[#8a5216]",
  },
  waiting: {
    icon: "border-slate-200 bg-slate-100 text-slate-500",
  },
  failed: {
    icon: "border-[rgba(220,38,38,0.16)] bg-[rgba(220,38,38,0.1)] text-red-600",
  },
};

const taskStatusMeta: Record<NonNullable<HistoryTask["status"]>, { label: LocalizedText; className: string }> = {
  queued: {
    label: l("排队中", "Queued"),
    className: "bg-slate-100 text-slate-500",
  },
  running: {
    label: l("运行中", "Running"),
    className: "bg-amber-50 text-amber-700",
  },
  success: {
    label: l("成功", "Success"),
    className: "bg-emerald-50 text-emerald-700",
  },
  failed: {
    label: l("失败", "Failed"),
    className: "bg-red-50 text-red-600",
  },
  cancelled: {
    label: l("取消", "Cancelled"),
    className: "bg-slate-100 text-slate-500",
  },
};

const dispatchStatusMeta: Record<DispatchJobStatus, { label: LocalizedText; className: string }> = {
  queued: {
    label: l("queued", "queued"),
    className: "bg-slate-100 text-slate-500",
  },
  running: {
    label: l("running", "running"),
    className: "bg-amber-50 text-amber-700",
  },
  done: {
    label: l("done", "done"),
    className: "bg-emerald-50 text-emerald-700",
  },
  error: {
    label: l("error", "error"),
    className: "bg-red-50 text-red-600",
  },
};

function getDispatchSummary(jobs: DispatchJob[]) {
  return {
    total: jobs.length,
    running: jobs.filter((job) => job.status === "running").length,
    failed: jobs.filter((job) => job.status === "error").length,
  };
}

function formatDispatchSummary(lang: Lang, summary: ReturnType<typeof getDispatchSummary>) {
  if (summary.total === 0) return lang === "zh" ? "当前对话尚未提交调度任务" : "No dispatch jobs submitted in this conversation";
  return lang === "zh"
    ? `${summary.total} 个作业 · ${summary.running} 运行中 · ${summary.failed} 失败`
    : `${summary.total} jobs · ${summary.running} running · ${summary.failed} failed`;
}

function getDispatchJobsForScope(scope: DispatchScope) {
  if (scope === "run") return dispatchJobs.filter((job) => job.runId === CURRENT_DISPATCH_RUN_ID);
  return dispatchJobs.filter((job) => job.conversationId === CURRENT_CONVERSATION_ID);
}

const runningStepDurationsMs = [1400, 1500, 1600, 1700, 1800];

const createRuntimeSteps = (steps: PlanStep[]): PlanStep[] =>
  steps.map((step, index): PlanStep => ({
    ...step,
    status: index === 0 ? "running" : "waiting",
  }));

const copy = {
  zh: {
    platformSubtitle: "AILUX AGENT",
    newConversation: "新任务",
    tasksLabel: "任务列表",
    searchTasks: "搜索任务名称",
    noMatchedTasks: "没有匹配的任务",
    noMatchedTasksBody: "换个关键词试试，或清空搜索查看全部任务。",
    signedInRole: "已登录 · 项目成员",
    userCenter: "用户中心",
    myResources: "我的资源",
    agentPreferences: "Agent 偏好",
    networkDiagnostic: "网络检测工具",
    switchLanguage: "切换语言",
    switchLanguageHint: "切换到 English",
    logout: "退出登录",
    comingSoon: "该功能将在后续版本接入",
    switchedToEnglish: "已切换为 English 模式",
    switchedToChinese: "已切换为中文模式",
    naturalLanguageTask: "自然语言发起任务",
    newTaskTitle: "从目标描述开始，让 Agent 帮你完成模型、Skill 和执行流程的组织。",
    newTaskBody:
      "当前界面处于新任务工作态。中间区不展示旧任务内容，右侧也不会带入历史计划与结果。你可以直接输入研究目标，或先上传 CSV、PDB 等文件，再由 Agent 自动生成可追踪的执行路径。",
    recommendedTasks: "推荐任务",
    newTaskPlaceholder: "描述你的目标，或上传数据后提问…",
    uploadFile: "上传文件",
    resourceReference: "@ 资源",
    attachUploadTitle: "上传本地数据",
    attachUploadBody: "选择本地文件或文件夹，作为本轮 Agent 任务的新输入。",
    attachResourceTitle: "引用已有资源",
    attachResourceBody: "从项目数据或 Skill 中选择已有资源，作为本轮 Agent 任务的上下文。",
    localFiles: "本地文件",
    localFolder: "本地文件夹",
    projectData: "项目数据",
    globalData: "全局资源",
    publicData: "公共数据",
    skills: "Skill",
    templates: "流程 Skill",
    searchResources: "搜索资源",
    chooseFiles: "选择文件",
    chooseFolder: "选择文件夹",
    selectedInputs: "已选择输入",
    noProjectData: "当前项目暂无数据集",
    addToTask: "添加到任务",
    attachedContext: "已添加上下文数据",
    send: "发送",
    conversation: "聊天",
    runningTitle: "内化预测建模工作流程",
    runningPlaceholder: "继续向 Agent 追问，例如：请解释为什么共定位评分是最高贡献特征。",
    fileTabHint: "从右侧结果文件列表打开一个文件后，会在这里显示当前文件标签。",
    noOpenedFile:
      "当前未打开任何结果文件。请从最右侧结果文件列表选择需要查看的文件，系统会在此区域展示对应预览，同时左侧对话区保持可追问。",
    closeFile: "关闭",
    downloadFile: "下载文件",
    saveToProjectData: "保存到项目数据",
    save: "保存",
    savedToProjectData: "已保存到项目数据",
    alreadyInProjectData: "项目数据中已存在",
    tableFooter: "仅展示前 100 行。下载文件可查看完整数据。",
    modelSummary: "模型比较摘要",
    conclusion: "结论建议",
    conclusionBody:
      "请重点关注以下 4 项关键指标：\ntest_r2_mean：越高说明模型回归拟合效果越好\ntest_spearman_mean：越高说明模型对结果的排名预测越准确\ntest_mse_mean：越低说明模型的预测误差越小\ntest_pearson_mean：越高说明模型预测值与真实值的线性相关性越强",
    finalSummaryTitle: "最终总结",
    finalSummaryBody:
      "在 216 种模型组合（结构模型×表位×特征集×算法）中，测试皮尔逊相关性排名前 5 的均超过0.824，证实内化活性具有稳健的可预测性。",
    finalSummaryOutcome:
      "请根据决策场景选择配置。若追求最高预测准确率，优先选择 XtalFold Ultra + 科学家推荐表位 + 完整特征集 + Algorithm1（Pearson 0.854）。当你更看重排序一致性时——例如早期筛选中的命中优先级排序——可使用 XtalFold Standard + 代理选择的前10个表位 + 物理与能量特征 + 双特异性抗体特征 + Algorithm2（Spearman 0.949）；同时，该方案的特征占用也更精简。",
    workflowRunningLabel: "工作流运行中",
    workflowRunningFallback: "系统正在按计划推进分析步骤，完成后将在此处追加最终总结。",
    chartCaption: "示意图：关键特征贡献或相关性结果预览。",
    imageSummary: "图像结果摘要",
    imageSummaryBullets: [
      "靶点共定位评分在高内吞组中显著更高。",
      "KD 过高时内吞率显著下降，呈现负相关趋势。",
      "连接区柔性在中等区间时，模型表现更稳定。",
    ],
    plan: "计划",
    results: "结果",
    reports: "报告",
    monitor: "监控",
    monitorTitle: "任务监控",
    monitorBody: "运行过程中查看集群资源、执行日志和异常反馈。",
    monitorTaskCard: "任务状态",
    monitorTaskStatus: "运行状态",
    monitorSubmittedAt: "创建时间",
    monitorCompletedAt: "完成时间",
    monitorTaskStatusQueued: "排队中",
    monitorTaskStatusRunning: "运行中",
    monitorTaskStatusSuccess: "成功",
    monitorTaskStatusFailed: "失败",
    monitorTaskStatusCancelled: "取消",
    monitorQueue: "队列位置",
    monitorQueueValue: "优先队列 · 第 2 位",
    monitorCluster: "集群资源",
    monitorExecutionLogs: "执行日志",
    monitorClusterBody: "资源使用详情由集群平台提供，当前页面仅保留排查入口。",
    monitorOpenCluster: "打开集群监控",
    monitorCopyTaskId: "复制任务 ID",
    monitorTaskIdCopied: "任务 ID 已复制",
    monitorExecutionSummary: "最近事件",
    monitorExecutionLogSummary: "最近日志：任务执行事件已写入，可打开查看完整实时日志。",
    monitorLogDialogTitle: "执行日志",
    monitorLogDialogBody: "展示当前任务的实时日志；任务结束后保留为历史日志。",
    monitorViewExecutionLogs: "查看执行日志",
    monitorLogComingSoon: "日志详情将在后续接入",
    monitorFeedback: "反馈项目组排查",
    monitorFeedbackSent: "已生成反馈信息，可发送给项目组排查",
    history: "历史记录",
    waitingPlan: "等待生成计划",
    waitingPlanBody: "首条消息发送成功后，右侧会生成当前任务对应的步骤计划、进度条和每一步的执行摘要。当前新任务态不会展示旧任务数据。",
    overallProgress: "整体进度",
    emptyResults: "暂无结果文件",
    emptyResultsBody: "当任务启动后，系统会按步骤将数据集、图像、日志、JSON 汇总等文件增量写入当前任务的结果区，并支持按文件名搜索。",
    emptyPlanTitle: "暂无计划",
    emptyChatResultsTitle: "暂无结果",
    emptyReportsTitle: "暂无报告",
    emptyMonitorTitle: "暂无监控",
    currentRun: "当前 Run",
    currentRunLabel: "当前 Run · Run #3",
    currentRunHint: "默认展示最新一轮结果，旧轮次收起到下方文件夹。",
    previousRuns: "历史轮次",
    previousRunsHint: "同一会话内较早的结果轮次，展开后可快速找回半小时前的文件。",
    filesCount: "个文件",
    completedStatus: "已完成",
    openRunFiles: "展开文件",
    collapseRunFiles: "收起文件",
    finalReports: "最终报告",
    finalReportsHint: "每轮计划完成后生成的最终报告，可打开查看完整章节内容。",
    viewReport: "查看报告",
    reportReaderHint: "报告阅读提示",
    reportReaderBody: "结构特征计算已经完成；当前模型表现受 样本量和标签分布限制，不应过度解读模型指标。",
    exportSelected: "导出所选",
    searchFiles: "搜索文件",
    noMatchedResults: "没有匹配的结果文件，请尝试其他关键词。",
    selectFile: "选择",
    batchDownload: "批量下载",
    batchSave: "批量保存",
    saveBatchTitle: "保存至项目数据集",
    saveBatchBody: "将所选结果保存为一个文件夹，保存到当前项目数据集中，并记录来源任务信息。",
    saveBatchDescription: "描述",
    saveBatchDescriptionPlaceholder: "说明这批文件的用途或来源，例如：用于后续结构复核和特征建模。",
    confirmSaveBatch: "确认保存",
    selectedCount: "已选择",
    download: "下载",
    downloading: "已开始下载",
    downloadedFiles: "已下载",
    selectBeforeExport: "请先选择需要导出的文件",
    exportedFiles: "已导出",
    savedFilesToProject: "已保存到项目数据",
    sourceTask: "来源任务",
    sourceTaskId: "任务 ID",
    savedAt: "保存时间",
    exportedSuffix: "个文件",
    runHistoryTitle: "Run / Plan 版本历史",
    runHistoryBody: "当前任务内每次确认 Plan、重跑或 HITL 分支都会生成不可变 Run 快照。",
    historySnapshot: "快照详情",
    historyCompare: "对比变化",
    historySteps: "计划步骤",
    historyFiles: "关联文件",
    historyLogs: "关键日志",
    inputs: "输入",
    outputs: "输出",
    flowGraph: "流程图",
    flowGraphTitle: "执行流程图",
    flowGraphHint: "节点状态与右侧 Plan 保持同步，用于查看步骤依赖、执行线路和当前运行位置。",
    mermaidSource: "Mermaid 流程源",
    currentStep: "当前节点",
    statusDone: "已完成",
    statusRunning: "运行中",
    statusWaiting: "等待中",
  },
  en: {
    platformSubtitle: "AILUX AGENT",
    newConversation: "New task",
    tasksLabel: "Task list",
    searchTasks: "Search task name",
    noMatchedTasks: "No matching tasks",
    noMatchedTasksBody: "Try another keyword or clear search to view all tasks.",
    signedInRole: "Signed in · Project member",
    userCenter: "User center",
    myResources: "My resources",
    agentPreferences: "Agent preferences",
    networkDiagnostic: "Network diagnostics",
    switchLanguage: "Switch language",
    switchLanguageHint: "Switch to 中文",
    logout: "Log out",
    comingSoon: "This feature will be connected in a later version.",
    switchedToEnglish: "Switched to English mode",
    switchedToChinese: "Switched to Chinese mode",
    naturalLanguageTask: "Natural-language task kickoff",
    newTaskTitle: "Start from the goal, and let the agent organize models, tools, and execution flow for you.",
    newTaskBody:
      "The workspace is in a new-task state. The center column does not show previous conversations, and the right panel does not carry over historical plans or files. You can enter a research objective directly or upload CSV and PDB files first, then let the agent generate a traceable execution path.",
    recommendedTasks: "Suggested tasks",
    newTaskPlaceholder: "Describe your goal, or upload files and ask a question…",
    uploadFile: "Upload file",
    resourceReference: "@ Resources",
    attachUploadTitle: "Upload local data",
    attachUploadBody: "Choose local files or folders as new input for this agent task.",
    attachResourceTitle: "Reference existing resources",
    attachResourceBody: "Select existing project data, Skills, or Templates as context for this agent task.",
    localFiles: "Local files",
    localFolder: "Local folder",
    projectData: "Project data",
    globalData: "Global resources",
    publicData: "Public data",
    skills: "Skills",
    templates: "Templates",
    searchResources: "Search resources",
    chooseFiles: "Choose files",
    chooseFolder: "Choose folder",
    selectedInputs: "Selected inputs",
    noProjectData: "No datasets in the current project",
    addToTask: "Add to task",
    attachedContext: "Context data added",
    send: "Send",
    conversation: "Chat",
    runningTitle: "Internalization Predictive Modeling Workflow",
    runningPlaceholder: "Ask a follow-up, for example: explain why target colocalization is the top contributing feature.",
    fileTabHint: "When you open a file from the right-side results list, its tab will appear here.",
    noOpenedFile:
      "No result file is currently open. Choose a file from the right-side results list to preview it here while keeping the conversation available on the left.",
    closeFile: "Close",
    downloadFile: "Download file",
    saveToProjectData: "Save to project data",
    save: "Save",
    savedToProjectData: "Saved to project data",
    alreadyInProjectData: "Already exists in project data",
    tableFooter: "Showing the first 100 rows only. Download the file to inspect the full dataset.",
    modelSummary: "Model comparison summary",
    conclusion: "Recommendation",
    conclusionBody:
      "Please focus on these 4 key metrics:\ntest_r2_mean: higher values indicate better regression fit\ntest_spearman_mean: higher values indicate more accurate ranking predictions\ntest_mse_mean: lower values indicate smaller prediction errors\ntest_pearson_mean: higher values indicate a stronger linear correlation between predicted and true values",
    finalSummaryTitle: "Final summary",
    finalSummaryBody:
      "Across 216 model combinations (structure model × epitope × feature set × algorithm), the top 5 by test Pearson all score above 0.824, confirming that internalization activity is robustly predictable.",
    finalSummaryOutcome:
      "Choose configuration by decision context. For maximum prediction accuracy, prioritize XtalFold Ultra + Scientist-Recommended epitopes + full feature set + Algorithm1 (Pearson 0.854). When rank consistency matters more — e.g., hit-prioritization in early screening — use XtalFold Standard + Agent-Selected top10 epitopes + Physical & Energy features & bispecific Ab features + Algorithm2 (Spearman 0.949), which also offers a leaner feature footprint.",
    workflowRunningLabel: "Workflow running",
    workflowRunningFallback: "The system is advancing the plan step by step and will append the final summary here when all stages are complete.",
    chartCaption: "Illustration: preview of key feature contribution or correlation findings.",
    imageSummary: "Image result summary",
    imageSummaryBullets: [
      "Target colocalization is clearly higher in the high-endocytosis group.",
      "When KD becomes too large, endocytosis drops and shows a negative trend.",
      "Medium linker flexibility yields more stable model performance.",
    ],
    plan: "Plan",
    results: "Results",
    reports: "Reports",
    monitor: "Monitor",
    monitorTitle: "Task monitor",
    monitorBody: "Check cluster resources, execution logs, and exception feedback while the task runs.",
    monitorTaskCard: "Task status",
    monitorTaskStatus: "Status",
    monitorSubmittedAt: "Created",
    monitorCompletedAt: "Completed",
    monitorTaskStatusQueued: "Queued",
    monitorTaskStatusRunning: "Running",
    monitorTaskStatusSuccess: "Success",
    monitorTaskStatusFailed: "Failed",
    monitorTaskStatusCancelled: "Cancelled",
    monitorQueue: "Queue",
    monitorQueueValue: "Priority queue · #2",
    monitorCluster: "Cluster resources",
    monitorExecutionLogs: "Execution logs",
    monitorClusterBody: "Resource usage details are provided by the cluster platform. This panel keeps the troubleshooting entry only.",
    monitorOpenCluster: "Open cluster monitor",
    monitorCopyTaskId: "Copy task ID",
    monitorTaskIdCopied: "Task ID copied",
    monitorExecutionSummary: "Latest event",
    monitorExecutionLogSummary: "Latest log events are available. Open to inspect full live logs.",
    monitorLogDialogTitle: "Execution logs",
    monitorLogDialogBody: "Shows live logs for the current task. After completion, it remains available as historical logs.",
    monitorViewExecutionLogs: "View execution logs",
    monitorLogComingSoon: "Log details will be connected later",
    monitorFeedback: "Notify project team",
    monitorFeedbackSent: "Feedback package prepared for the project team",
    history: "History",
    waitingPlan: "Plan pending",
    waitingPlanBody:
      "After the first message is sent, the right panel will generate a step-by-step plan, progress indicator, and execution summaries. Historical task data stays hidden in the new-task state.",
    overallProgress: "Overall progress",
    emptyResults: "No result files yet",
    emptyResultsBody:
      "Once the task starts, datasets, charts, logs, and JSON summaries will be written incrementally into the current result area and remain searchable by filename.",
    emptyPlanTitle: "No plan yet",
    emptyChatResultsTitle: "No results yet",
    emptyReportsTitle: "No reports yet",
    emptyMonitorTitle: "No monitor yet",
    currentRun: "Current run",
    currentRunLabel: "Current run · Run #3",
    currentRunHint: "The latest run is shown by default, while older runs stay folded below.",
    previousRuns: "Previous runs",
    previousRunsHint: "Earlier result rounds in this conversation. Expand to retrieve files from the last half hour.",
    filesCount: "files",
    completedStatus: "Completed",
    openRunFiles: "Show files",
    collapseRunFiles: "Hide files",
    finalReports: "Final reports",
    finalReportsHint: "Final reports generated after each completed plan round. Open one to inspect full sections.",
    viewReport: "View report",
    reportReaderHint: "Report reading note",
    reportReaderBody: "Structural feature calculation is complete; model performance is limited by sample size and label distribution, so metrics should not be over-interpreted.",
    exportSelected: "Export selected",
    searchFiles: "Search files",
    noMatchedResults: "No result files match your query. Try another keyword.",
    selectFile: "Select",
    batchDownload: "Download",
    batchSave: "Save",
    saveBatchTitle: "Save to project data",
    saveBatchBody: "Save selected results as a folder in project data and record task provenance.",
    saveBatchDescription: "Description",
    saveBatchDescriptionPlaceholder: "Describe the purpose or source, e.g. for downstream structure review and feature modeling.",
    confirmSaveBatch: "Save",
    selectedCount: "Selected",
    download: "Download",
    downloading: "Started downloading",
    downloadedFiles: "Downloaded",
    selectBeforeExport: "Please select files to export first",
    exportedFiles: "Exported",
    savedFilesToProject: "Saved to project data",
    sourceTask: "Source task",
    sourceTaskId: "Task ID",
    savedAt: "Saved at",
    exportedSuffix: "files",
    runHistoryTitle: "Run / Plan version history",
    runHistoryBody: "Every confirmed plan, rerun, or HITL branch in the current task creates an immutable run snapshot.",
    historySnapshot: "Snapshot details",
    historyCompare: "Diff",
    historySteps: "Plan steps",
    historyFiles: "Files",
    historyLogs: "Key logs",
    inputs: "Inputs",
    outputs: "Outputs",
    flowGraph: "Flow",
    flowGraphTitle: "Execution flow",
    flowGraphHint: "Node status stays synced with the Plan, showing dependencies, route, and the current running step.",
    mermaidSource: "Mermaid source",
    currentStep: "Current node",
    statusDone: "Done",
    statusRunning: "Running",
    statusWaiting: "Waiting",
  },
} as const;

function ResultTypeIcon({ type }: { type: ResultType }) {
  if (type === "csv") return <Database className="h-4 w-4" />;
  if (type === "json") return <FileJson className="h-4 w-4" />;
  if (type === "xlsx") return <FileSpreadsheet className="h-4 w-4" />;
  if (type === "pdb") return <FlaskConical className="h-4 w-4" />;
  return <FileText className="h-4 w-4" />;
}

function getFilePayload(file: ResultFile, lang: Lang) {
  if (file.type === "pdb") {
    return {
      mime: "chemical/x-pdb;charset=utf-8",
      content: demoPdbContent,
    };
  }

  if (file.type === "csv") {
    return {
      mime: "text/csv;charset=utf-8",
      content: [
        ["sample_id", "KD_arm1_nM", "KD_arm2_nM", "antibody_format", "epitope_pos_A", "epitope_pos_B"].join(","),
        ...datasetPreviewRows.map((row) => row.join(",")),
      ].join("\n"),
    };
  }

  if (file.type === "json") {
    return {
      mime: "application/json;charset=utf-8",
      content: JSON.stringify(
        {
          best_model: "XGBoost",
          top_features: ["target_colocalization", "KD_arm1_nM", "linker_flexibility"],
          r2: 0.72,
          rmse: 0.106,
        },
        null,
        2,
      ),
    };
  }

  if (file.type === "xlsx") {
    return {
      mime: "text/plain;charset=utf-8",
      content: "Model\tR2\tRMSE\nXGBoost\t0.72\t0.106\nRandom Forest\t0.69\t0.118\nSVM\t0.64\t0.131",
    };
  }

  return {
    mime: "text/plain;charset=utf-8",
    content:
      lang === "zh"
        ? `${file.name}\n\n该图像暂不可下载，请稍后重试。`
        : `${file.name}\n\nThis prototype shows an illustrative image result. A real image download URL can be connected later.`,
  };
}

function downloadResultFile(file: ResultFile, lang: Lang) {
  const payload = getFilePayload(file, lang);
  const blob = new Blob([payload.content], { type: payload.mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function getReportPayload(report: RunReport, lang: Lang) {
  return {
    mime: "text/plain;charset=utf-8",
    content: [
      pick(lang, report.title),
      "",
      pick(lang, report.summary),
      "",
      ...report.sections.flatMap((section) => [
        `## ${pick(lang, section.title)}`,
        pick(lang, section.summary),
        ...section.items.map((item) => `${pick(lang, item.label)}: ${item.value} - ${pick(lang, item.detail)}`),
        "",
      ]),
    ].join("\n"),
  };
}

function downloadReportFile(report: RunReport, lang: Lang) {
  const payload = getReportPayload(report, lang);
  const blob = new Blob([payload.content], { type: payload.mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = report.fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function resultTypeFromFileName(fileName: string): ResultType {
  const normalized = fileName.toLowerCase();
  if (normalized.endsWith(".pdb")) return "pdb";
  if (normalized.endsWith(".json")) return "json";
  if (normalized.endsWith(".png")) return "png";
  if (normalized.endsWith(".xlsx")) return "xlsx";
  if (normalized.endsWith(".docx")) return "docx";
  return "csv";
}

function resultFileFromHistoryFile(run: HistoryRunItem, file: HistoryRunItem["files"][number]): ResultFile {
  return {
    id: `${run.id}-${file.name}`,
    name: file.name,
    meta: file.meta,
    step: run.title,
    type: resultTypeFromFileName(file.name),
  };
}

function dataAssetTypeFromResult(type: ResultType): ProjectDataFileType {
  if (type === "docx") return "docx";
  return type;
}

function resultFileSize(file: ResultFile) {
  return file.type === "pdb" ? "2.4 MB" : file.type === "png" ? "320 KB" : file.type === "docx" ? "1.2 MB" : "128 KB";
}

function resultFolderSize(files: ResultFile[]) {
  const totalMb = files.reduce((sum, file) => {
    const size = resultFileSize(file);
    if (size.endsWith("MB")) return sum + Number.parseFloat(size);
    if (size.endsWith("KB")) return sum + Number.parseFloat(size) / 1024;
    return sum;
  }, 0);

  return totalMb >= 1 ? `${totalMb.toFixed(1)} MB` : `${Math.round(totalMb * 1024)} KB`;
}

function dataAssetFromResultFile(
  file: ResultFile,
  source?: {
    description?: string;
    sourceTaskName?: string;
    sourceTaskId?: string;
    savedAt?: string;
  },
): Omit<ProjectDataAsset, "id" | "source" | "updatedAt"> {
  return {
    name: file.name,
    type: dataAssetTypeFromResult(file.type),
    size: resultFileSize(file),
    description: source?.description,
    sourceTaskName: source?.sourceTaskName,
    sourceTaskId: source?.sourceTaskId,
    savedAt: source?.savedAt,
    tags: ["run-output"],
  };
}

function dataAssetFolderFromResultFiles(
  files: ResultFile[],
  lang: Lang,
  source: {
    folderName: string;
    description?: string;
    sourceTaskName?: string;
    sourceTaskId?: string;
    savedAt?: string;
  },
): Omit<ProjectDataAsset, "id" | "source" | "updatedAt"> {
  const filesByStep = files.reduce<Record<string, ResultFile[]>>((acc, file) => {
    const stepName = pick(lang, file.step);
    if (!acc[stepName]) acc[stepName] = [];
    acc[stepName].push(file);
    return acc;
  }, {});

  return {
    name: source.folderName,
    type: "folder",
    size: resultFolderSize(files),
    description: source.description,
    sourceTaskName: source.sourceTaskName,
    sourceTaskId: source.sourceTaskId,
    savedAt: source.savedAt,
    tags: ["run-output", "folder"],
    children: Object.entries(filesByStep).map(([stepName, stepFiles], stepIndex) => ({
      id: `${source.folderName}-step-${stepIndex}`,
      name: stepName,
      type: "folder",
      size: resultFolderSize(stepFiles),
      children: stepFiles.map((file, fileIndex) => ({
        id: `${file.id}-${fileIndex}`,
        name: file.name,
        type: dataAssetTypeFromResult(file.type),
        size: resultFileSize(file),
        description: pick(lang, file.meta),
      })),
    })),
  };
}

function dataAssetFromReport(report: RunReport): Omit<ProjectDataAsset, "id" | "source" | "updatedAt"> {
  return {
    name: report.fileName,
    type: "docx",
    size: "1.2 MB",
    tags: ["report", report.runId],
  };
}

type UserMenuAction = "profile" | "resources" | "preferences" | "connectors" | "notifications" | "network" | "language" | "logout";

function UserMenu({ lang, onAction }: { lang: Lang; onAction: (action: UserMenuAction) => void }) {
  const text = copy[lang];

  return (
    <div className="absolute bottom-[calc(100%+12px)] left-0 z-30 w-[218px] rounded-[20px] border border-slate-200 bg-white/96 p-2 shadow-[0_24px_60px_rgba(15,23,42,0.14)] backdrop-blur">
      <button
        onClick={() => onAction("profile")}
        className="flex w-full items-center gap-3 rounded-[14px] px-3 py-3 text-left text-[13px] font-medium text-slate-700 transition hover:bg-slate-50 hover:text-[#161FAD]"
      >
        <UserCircle2 className="h-4 w-4" />
        {text.userCenter}
      </button>

      <button
        onClick={() => onAction("resources")}
        className="flex w-full items-center gap-3 rounded-[14px] px-3 py-3 text-left text-[13px] font-medium text-slate-700 transition hover:bg-slate-50 hover:text-[#161FAD]"
      >
        <Database className="h-4 w-4" />
        {text.myResources}
      </button>

      <button
        onClick={() => onAction("preferences")}
        className="flex w-full items-center gap-3 rounded-[14px] px-3 py-3 text-left text-[13px] font-medium text-slate-700 transition hover:bg-slate-50 hover:text-[#161FAD]"
      >
        <Brain className="h-4 w-4" />
        {text.agentPreferences}
      </button>

      <button
        onClick={() => onAction("language")}
        className="flex w-full items-center gap-3 rounded-[14px] px-3 py-3 text-left text-[13px] font-medium text-slate-700 transition hover:bg-[rgba(23,36,216,0.06)] hover:text-[#161FAD]"
      >
        <Globe2 className="h-4 w-4" />
        <div>
          <p>{text.switchLanguage}</p>
          <p className="mt-0.5 text-[11px] font-normal text-slate-400">{text.switchLanguageHint}</p>
        </div>
      </button>
      <div className="my-1 h-px bg-slate-100" />
      <button
        onClick={() => onAction("logout")}
        className="flex w-full items-center justify-center gap-2 rounded-[14px] px-3 py-3 text-[13px] font-medium text-slate-500 transition hover:bg-slate-50 hover:text-slate-700"
      >
        <LogOut className="h-4 w-4" />
        {text.logout}
      </button>
    </div>
  );
}

type AttachedInput = {
  id: string;
  name: string;
  source: "local-file" | "local-folder" | "project-data" | "public-data" | "skill" | "template";
  meta: string;
};

const attachedSourceStyle: Record<AttachedInput["source"], string> = {
  "local-file": "border-blue-100 bg-blue-50 text-[#161FAD]",
  "local-folder": "border-blue-100 bg-blue-50 text-[#161FAD]",
  "project-data": "border-emerald-100 bg-emerald-50 text-emerald-700",
  "public-data": "border-amber-100 bg-amber-50 text-amber-700",
  skill: "border-violet-100 bg-violet-50 text-violet-700",
  template: "border-sky-100 bg-sky-50 text-sky-700",
};

function attachedSourceLabel(source: AttachedInput["source"], lang: Lang) {
  const zh: Record<AttachedInput["source"], string> = {
    "local-file": "文件",
    "local-folder": "文件夹",
    "project-data": "项目数据",
    "public-data": "公共数据",
    skill: "Skill",
    template: "流程 Skill",
  };
  const en: Record<AttachedInput["source"], string> = {
    "local-file": "File",
    "local-folder": "Folder",
    "project-data": "Project",
    "public-data": "Public",
    skill: "Skill",
    template: "Template",
  };
  return lang === "zh" ? zh[source] : en[source];
}

function AttachDataDialog({
  lang,
  open,
  projectData,
  variant,
  onAttach,
  onOpenChange,
}: {
  lang: Lang;
  open: boolean;
  projectData: ProjectDataAsset[];
  variant: "upload" | "resource";
  onAttach: (items: AttachedInput[]) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const text = copy[lang];
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<AttachedInput["source"]>(variant === "upload" ? "local-file" : "project-data");
  const [resourceQuery, setResourceQuery] = useState("");
  const [localFiles, setLocalFiles] = useState<AttachedInput[]>([]);
  const [localFolders, setLocalFolders] = useState<AttachedInput[]>([]);
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [selectedTemplateIds, setSelectedTemplateIds] = useState<string[]>([]);
  const normalizedResourceQuery = resourceQuery.trim().toLowerCase();
  const filteredProjectData = projectData.filter((asset) =>
    `${asset.name} ${asset.type} ${asset.tags?.join(" ") ?? ""}`.toLowerCase().includes(normalizedResourceQuery),
  );
  const filteredTemplates = TEMPLATES.filter((item) =>
    `${item.name} ${item.desc} ${item.category} ${item.type}`.toLowerCase().includes(normalizedResourceQuery),
  );

  const projectItems: AttachedInput[] = projectData
    .filter((asset) => selectedProjectIds.includes(asset.id))
    .map((asset) => ({
      id: `project-data-${asset.id}`,
      name: asset.name,
      source: "project-data",
      meta: `${asset.type.toUpperCase()} · ${asset.size}`,
    }));
  const templateItems: AttachedInput[] = TEMPLATES
    .filter((item) => selectedTemplateIds.includes(item.id))
    .map((item) => ({
      id: `template-${item.id}`,
      name: item.name,
      source: "template",
      meta: `${item.category} · ${item.steps} steps`,
    }));
  const selectedItems = variant === "upload" ? [...localFiles, ...localFolders] : [...projectItems, ...templateItems];

  const toggleSelected = (id: string, selectedIds: string[], setSelectedIds: (ids: string[]) => void) => {
    setSelectedIds(selectedIds.includes(id) ? selectedIds.filter((item) => item !== id) : [...selectedIds, id]);
  };

  const handleFolderClick = () => {
    const input = folderInputRef.current;
    if (!input) return;
    input.click();
  };

  const handleAttach = () => {
    if (selectedItems.length === 0) {
      toast.message(lang === "zh" ? "请先选择至少一个输入" : "Select at least one input first");
      return;
    }
    onAttach(selectedItems);
    onOpenChange(false);
  };

  const tabs: { id: AttachedInput["source"]; label: string }[] =
    variant === "upload"
      ? [
          { id: "local-file", label: lang === "zh" ? "本地上传" : "Local upload" },
        ]
      : [
          { id: "project-data", label: text.projectData },
          { id: "template", label: text.templates },
        ];
  const tabCount = (id: AttachedInput["source"]) => {
    if (id === "local-file") return localFiles.length + localFolders.length;
    if (id === "local-folder") return localFolders.length;
    if (id === "project-data") return filteredProjectData.length;
    return filteredTemplates.length;
  };
  const selectedTabCount = (id: AttachedInput["source"]) => {
    if (id === "local-file") return localFiles.length + localFolders.length;
    if (id === "local-folder") return localFolders.length;
    if (id === "project-data") return selectedProjectIds.length;
    return selectedTemplateIds.length;
  };
  const activeTabLabel = tabs.find((tab) => tab.id === activeTab)?.label ?? "";

  useEffect(() => {
    if (open) {
      setActiveTab(variant === "upload" ? "local-file" : "project-data");
    }
  }, [open, variant]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[min(780px,calc(100vh-40px))] overflow-hidden rounded-[24px] border-white/70 bg-white p-0 shadow-[0_24px_80px_rgba(15,23,42,0.18)] sm:max-w-[1080px]">
        <DialogHeader className="border-b border-slate-100 px-5 py-4">
          <DialogTitle className="text-[15px] font-semibold text-[#070261]">
            {variant === "upload" ? text.attachUploadTitle : text.attachResourceTitle}
          </DialogTitle>
          <p className="mt-1 text-[12px] leading-5 text-slate-500">
            {variant === "upload" ? text.attachUploadBody : text.attachResourceBody}
          </p>
        </DialogHeader>

        <div className="grid h-[640px] min-h-0 grid-cols-[220px_minmax(0,1fr)]">
          <aside className="flex min-h-0 flex-col border-r border-slate-100 bg-slate-50/70 p-3">
            <div className="mb-3 rounded-[14px] border border-slate-100 bg-white px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                {variant === "upload" ? (lang === "zh" ? "上传来源" : "Upload Sources") : (lang === "zh" ? "资源类型" : "Resource Types")}
              </p>
            </div>
            <div className="min-h-0 space-y-1 overflow-y-auto">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-[12px] font-medium transition ${
                    activeTab === tab.id ? "bg-white text-[#161FAD] shadow-sm ring-1 ring-[#161FAD]/10" : "text-slate-500 hover:bg-white/70 hover:text-slate-700"
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate">{tab.label}</span>
                  {selectedTabCount(tab.id) > 0 ? (
                    <span className="rounded-full bg-[#161FAD] px-1.5 py-0.5 text-[9px] font-semibold text-white">
                      {selectedTabCount(tab.id)}
                    </span>
                  ) : null}
                  <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-400">
                    {tabCount(tab.id)}
                  </span>
                </button>
              ))}
            </div>
          </aside>

          <div className="flex min-h-0 flex-col">
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 bg-white/90 px-5 py-3">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-slate-700">{activeTabLabel}</p>
              </div>
              {variant === "resource" ? (
                <div className="flex w-full max-w-[330px] items-center gap-2 rounded-[12px] border border-slate-200 bg-white px-3 py-2 shadow-sm">
                  <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <input
                    value={resourceQuery}
                    onChange={(event) => setResourceQuery(event.target.value)}
                    className="min-w-0 flex-1 bg-transparent text-[12px] text-slate-700 outline-none placeholder:text-slate-400"
                    placeholder={text.searchResources}
                  />
                </div>
              ) : null}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-5">

              {activeTab === "local-file" ? (
                <div className="space-y-4">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(event) => {
                      const files = Array.from(event.target.files ?? []);
                      setLocalFiles(
                        files.map((file, index) => ({
                          id: `local-file-${file.name}-${index}`,
                          name: file.name,
                          source: "local-file",
                          meta: `${Math.max(1, Math.round(file.size / 1024))} KB`,
                        })),
                      );
                      event.target.value = "";
                    }}
                  />
                  <input
                    ref={(node) => {
                      folderInputRef.current = node;
                      if (node) {
                        node.setAttribute("webkitdirectory", "");
                        node.setAttribute("directory", "");
                      }
                    }}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(event) => {
                      const files = Array.from(event.target.files ?? []);
                      const firstFile = files[0] as (File & { webkitRelativePath?: string }) | undefined;
                      const folderName = firstFile?.webkitRelativePath?.split("/")[0] || (lang === "zh" ? "本地文件夹" : "Local folder");
                      setLocalFolders(
                        files.length
                          ? [
                              {
                                id: `local-folder-${folderName}`,
                                name: folderName,
                                source: "local-folder",
                                meta: lang === "zh" ? `${files.length} 个文件` : `${files.length} files`,
                              },
                            ]
                          : [],
                      );
                      event.target.value = "";
                    }}
                  />
                  <div className="grid grid-cols-2 gap-4">
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="flex min-h-[180px] w-full flex-col items-center justify-center rounded-[18px] border border-dashed border-slate-200 bg-slate-50/70 px-5 py-10 text-center transition hover:border-[rgba(23,36,216,0.24)] hover:bg-[rgba(23,36,216,0.03)]"
                    >
                      <Upload className="mb-3 h-8 w-8 text-[#161FAD]" />
                      <span className="text-[13px] font-semibold text-slate-700">{text.chooseFiles}</span>
                      <span className="mt-1 text-[11px] text-slate-400">FASTA / PDB / CIF / A3M / CSV / XLSX</span>
                      {localFiles.length > 0 ? (
                        <span className="mt-3 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-[#161FAD]">
                          {lang === "zh" ? `已选择 ${localFiles.length} 个文件` : `${localFiles.length} files selected`}
                        </span>
                      ) : null}
                    </button>
                    <button
                      onClick={handleFolderClick}
                      className="flex min-h-[180px] w-full flex-col items-center justify-center rounded-[18px] border border-dashed border-slate-200 bg-slate-50/70 px-5 py-10 text-center transition hover:border-[rgba(23,36,216,0.24)] hover:bg-[rgba(23,36,216,0.03)]"
                    >
                      <FolderOpen className="mb-3 h-8 w-8 text-[#161FAD]" />
                      <span className="text-[13px] font-semibold text-slate-700">{text.chooseFolder}</span>
                      <span className="mt-1 text-[11px] text-slate-400">{lang === "zh" ? "用于批量输入数据目录" : "Use a data directory as batch input"}</span>
                      {localFolders.length > 0 ? (
                        <span className="mt-3 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-[#161FAD]">
                          {localFolders[0]?.meta}
                        </span>
                      ) : null}
                    </button>
                  </div>
                </div>
              ) : null}

              {activeTab === "project-data" ? (
                <div className="grid grid-cols-2 gap-2.5">
                  {filteredProjectData.length === 0 ? (
                    <div className="col-span-2 rounded-[18px] border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center text-[13px] text-slate-400">
                      {text.noProjectData}
                    </div>
                  ) : (
                    filteredProjectData.map((asset) => {
                      const sourceText = asset.sourceTaskName
                        ? `${lang === "zh" ? "来源任务" : "Source task"}：${asset.sourceTaskName}`
                        : asset.description || (asset.source === "uploaded" ? (lang === "zh" ? "本地上传数据" : "Uploaded data") : (lang === "zh" ? "Run 产物" : "Run output"));
                      return (
                        <button
                          key={asset.id}
                          onClick={() => toggleSelected(asset.id, selectedProjectIds, setSelectedProjectIds)}
                          className={`flex min-h-[92px] w-full items-start gap-3 rounded-[14px] border px-3 py-2.5 text-left transition hover:bg-white ${
                            selectedProjectIds.includes(asset.id) ? "border-[#161FAD]/20 bg-white shadow-sm" : "border-slate-100 bg-slate-50/80"
                          }`}
                        >
                          <Checkbox checked={selectedProjectIds.includes(asset.id)} className="mt-1" />
                          <Database className="mt-1 h-4 w-4 shrink-0 text-[#161FAD]" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[12px] font-semibold text-slate-800">{asset.name}</p>
                            <p className="mt-0.5 text-[10px] text-slate-400">{asset.type.toUpperCase()} · {asset.size}</p>
                            <p className="mt-1 line-clamp-1 text-[11px] text-slate-500">{sourceText}</p>
                            {asset.sourceTaskId ? (
                              <p className="mt-0.5 truncate font-mono text-[10px] text-slate-400">{asset.sourceTaskId}</p>
                            ) : null}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              ) : null}

              {activeTab === "template" ? (
                <div className="grid grid-cols-2 gap-2.5">
                  {filteredTemplates.length === 0 ? (
                    <div className="col-span-2 rounded-[18px] border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center text-[13px] text-slate-400">
                      {lang === "zh" ? "没有匹配的Skill" : "No matching Templates"}
                    </div>
                  ) : (
                    filteredTemplates.map((item) => (
                      <button
                        key={item.id}
                        onClick={() => toggleSelected(item.id, selectedTemplateIds, setSelectedTemplateIds)}
                        className={`flex min-h-[92px] w-full items-start gap-3 rounded-[14px] border px-3 py-2.5 text-left transition hover:bg-white ${
                          selectedTemplateIds.includes(item.id) ? "border-[#161FAD]/20 bg-white shadow-sm" : "border-slate-100 bg-slate-50/80"
                        }`}
                      >
                        <Checkbox checked={selectedTemplateIds.includes(item.id)} />
                        <PanelRightOpen className="mt-0.5 h-4 w-4 text-[#161FAD]" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12px] font-semibold text-slate-800">{item.name}</p>
                          <p className="mt-0.5 text-[10px] text-slate-400">{item.category} · {lang === "zh" ? `${item.steps} 步` : `${item.steps} steps`}</p>
                          <p className="mt-1 line-clamp-1 text-[11px] text-slate-500">{item.desc}</p>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              ) : null}
            </div>

            <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[11px] font-semibold text-slate-500">{text.selectedInputs} · {selectedItems.length}</p>
              </div>
              <div className="mb-4 flex max-h-[58px] min-h-7 flex-wrap gap-1.5 overflow-y-auto">
                {selectedItems.slice(0, 6).map((item) => (
                  <span key={item.id} className={`rounded-full border px-2 py-1 text-[10px] ${attachedSourceStyle[item.source]}`}>
                    {attachedSourceLabel(item.source, lang)} · {item.name}
                  </span>
                ))}
                {selectedItems.length > 6 ? (
                  <span className="rounded-full bg-slate-200 px-2 py-1 text-[10px] text-slate-500">+{selectedItems.length - 6}</span>
                ) : null}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => onOpenChange(false)}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[12px] font-medium text-slate-500 transition hover:text-slate-700"
                >
                  {lang === "zh" ? "取消" : "Cancel"}
                </button>
                <button
                  onClick={handleAttach}
                  className="rounded-xl bg-[#161FAD] px-3.5 py-2 text-[12px] font-semibold text-white transition hover:bg-[#1724D8] active:scale-[0.97]"
                >
                  {text.addToTask}
                </button>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AttachedContextChips({ items, lang, onRemove }: { items: AttachedInput[]; lang: Lang; onRemove: (id: string) => void }) {
  if (items.length === 0) return null;

  return (
    <div className="mt-2 flex flex-wrap gap-1.5 border-t border-slate-200 pt-2">
      {items.slice(0, 6).map((item) => (
        <span key={item.id} className={`group inline-flex max-w-[260px] items-center gap-1.5 rounded-full border py-1 pl-2 pr-1 text-[10px] ${attachedSourceStyle[item.source]}`}>
          <span className="shrink-0 font-medium">{attachedSourceLabel(item.source, lang)}</span>
          <span className="truncate text-slate-600">{item.name}</span>
          <button
            onClick={() => onRemove(item.id)}
            className="ml-0.5 rounded-full p-0.5 text-slate-400 transition hover:bg-white/70 hover:text-slate-700"
            aria-label={lang === "zh" ? `移除 ${item.name}` : `Remove ${item.name}`}
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      {items.length > 6 ? (
        <span className="rounded-full bg-slate-200 px-2 py-1 text-[10px] text-slate-500">+{items.length - 6}</span>
      ) : null}
    </div>
  );
}

function Sidebar({
  activeView,
  lang,
  userMenuOpen,
  onNewConversation,
  onOpenTask,
  onToggleUserMenu,
  onUserMenuAction,
  collapsed = false,
}: {
  activeView: ViewMode;
  lang: Lang;
  userMenuOpen: boolean;
  onNewConversation: () => void;
  onOpenTask: (task: HistoryTask) => void;
  onToggleUserMenu: () => void;
  onUserMenuAction: (action: UserMenuAction) => void;
  collapsed?: boolean;
}) {
  const text = copy[lang];
  const { mainView, setMainView, setResourceTab } = useProject();
  const [taskSearchQuery, setTaskSearchQuery] = useState("");
  const [hiddenTaskIds, setHiddenTaskIds] = useState<string[]>([]);
  const [taskTitleOverrides, setTaskTitleOverrides] = useState<Record<string, string>>({});
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingTaskTitle, setEditingTaskTitle] = useState("");
  const [openTaskMenuId, setOpenTaskMenuId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState("t1");
  const [taskSearchExpanded, setTaskSearchExpanded] = useState(false);
  const [taskListScrolled, setTaskListScrolled] = useState(false);
  const renameCanceledRef = useRef(false);
  const taskListScrollTopRef = useRef(0);
  const normalizedTaskQuery = taskSearchQuery.trim().toLowerCase();
  const showTaskSearch = taskSearchExpanded || Boolean(normalizedTaskQuery);
  const baseTaskItems = useMemo(
    () =>
      historyTasks
        .filter((task) => !task.isDraft)
        .sort((a, b) => (b.submittedAt ?? "").localeCompare(a.submittedAt ?? "")),
    [],
  );
  const taskItems = useMemo(
    () =>
      baseTaskItems
        .filter((task) => !hiddenTaskIds.includes(task.id))
        .map((task) => (taskTitleOverrides[task.id] ? { ...task, title: l(taskTitleOverrides[task.id], taskTitleOverrides[task.id]) } : task)),
    [baseTaskItems, hiddenTaskIds, taskTitleOverrides],
  );
  const filteredTaskItems = useMemo(() => {
    if (!normalizedTaskQuery) return taskItems;
    return taskItems.filter((task) => pick(lang, task.title).toLowerCase().includes(normalizedTaskQuery));
  }, [lang, normalizedTaskQuery, taskItems]);
  const startRenameTask = (task: HistoryTask) => {
    renameCanceledRef.current = false;
    setEditingTaskId(task.id);
    setEditingTaskTitle(pick(lang, task.title));
    setOpenTaskMenuId(null);
  };
  const saveRenamedTask = () => {
    if (!editingTaskId) return;
    if (renameCanceledRef.current) {
      renameCanceledRef.current = false;
      setEditingTaskId(null);
      setEditingTaskTitle("");
      return;
    }
    const nextTitle = editingTaskTitle.trim();
    if (nextTitle) {
      setTaskTitleOverrides((current) => ({ ...current, [editingTaskId]: nextTitle }));
    }
    setEditingTaskId(null);
    setEditingTaskTitle("");
  };
  const openTask = (task: HistoryTask) => {
    setSelectedTaskId(task.id);
    setOpenTaskMenuId(null);
    onOpenTask(task);
  };
  const handleTaskListScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const nextScrollTop = event.currentTarget.scrollTop;
    taskListScrollTopRef.current = nextScrollTop;

    if (nextScrollTop <= 1) {
      setTaskListScrolled(false);
    }
  };
  const handleTaskListWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (event.deltaY > 8) {
      setTaskListScrolled(true);
      return;
    }

    if (event.deltaY < -8 && event.currentTarget.scrollTop <= 1) {
      setTaskListScrolled(false);
    }
  };

  if (collapsed) {
    return (
      <aside className="flex h-full min-h-0 flex-col items-center rounded-[24px] border border-white/70 bg-white/84 p-3 shadow-[0_16px_40px_rgba(15,23,42,0.045)] backdrop-blur">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-[18px] bg-white shadow-[0_10px_22px_rgba(22,31,173,0.18)]">
          <img src={PRODUCT_ICON_URL} alt="Ailux Agent" className="h-12 w-12 rounded-[18px]" />
        </div>

        <button
          onClick={onNewConversation}
          className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:border-[rgba(23,36,216,0.18)] hover:bg-white hover:text-[#161FAD]"
          aria-label={text.newConversation}
        >
          <Plus className="h-4 w-4" />
        </button>

        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-100 bg-slate-50/80 text-slate-400">
          <PanelRightOpen className="h-4 w-4" />
        </div>

        <div className="flex flex-1 flex-col items-center gap-2">
          {taskItems.map((task) => {
              const active = activeView !== "new" && task.id === selectedTaskId;
              const taskTitle = pick(lang, task.title);
              return (
                <button
                  key={task.id}
                  onClick={() => openTask(task)}
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl border text-[11px] font-semibold transition ${
                    active
                      ? "border-[rgba(23,36,216,0.12)] bg-[linear-gradient(180deg,rgba(23,36,216,0.08),rgba(132,140,254,0.08))] text-[#161FAD] shadow-[0_12px_28px_rgba(23,36,216,0.08)]"
                      : "border-transparent bg-slate-50/80 text-slate-500 hover:border-slate-200 hover:bg-white"
                  }`}
                  aria-label={taskTitle}
                >
                  {taskTitle.slice(0, 2)}
                </button>
              );
            })}
        </div>

        <div className="relative mt-4">
          <button
            onClick={onToggleUserMenu}
            className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-100 bg-slate-50/90 text-slate-400 transition hover:border-slate-200 hover:bg-white hover:text-[#161FAD]"
            aria-label={text.userCenter}
          >
            <UserCircle2 className="h-5 w-5" />
          </button>
          {userMenuOpen ? <UserMenu lang={lang} onAction={onUserMenuAction} /> : null}
        </div>
      </aside>
    );
  }

  return (
    <aside className="flex h-full min-h-0 flex-col rounded-[24px] border border-white/70 bg-white/84 p-4 shadow-[0_16px_40px_rgba(15,23,42,0.045)] backdrop-blur">
      {/* Global header: Ailux Agent branding */}
      <div className={`overflow-hidden transition-all duration-300 ${
        taskListScrolled ? "max-h-0 opacity-0" : "max-h-[230px] opacity-100"
      }`}>
        <div className="mb-4 flex items-center gap-3 px-1 py-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white shadow-[0_10px_22px_rgba(22,31,173,0.18)]">
            <img src={PRODUCT_ICON_URL} alt="Ailux Agent" className="h-10 w-10 rounded-2xl" />
          </div>
          <div>
            <p className="text-[15px] font-semibold uppercase tracking-[0.08em] text-[#070261]">{text.platformSubtitle}</p>
          </div>
        </div>

        {/* Global resources */}
        <button
          onClick={() => {
            setResourceTab("data");
            setMainView("resource");
          }}
          className={`mb-3 flex w-full items-center gap-3 rounded-[18px] border px-3.5 py-3 text-left transition active:scale-[0.98] ${
            mainView === "resource"
              ? "border-[rgba(23,36,216,0.14)] bg-[linear-gradient(180deg,rgba(23,36,216,0.07),rgba(132,140,254,0.07))] text-[#161FAD] shadow-[0_12px_28px_rgba(22,31,173,0.08)]"
              : "border-slate-100 bg-slate-50/80 text-slate-700 hover:border-[rgba(23,36,216,0.12)] hover:bg-[rgba(23,36,216,0.04)] hover:text-[#161FAD]"
          }`}
        >
          <Database className="h-4 w-4" />
          <div>
            <p className="text-[13px] font-semibold">{lang === "zh" ? "全局资源" : "Global resources"}</p>
            <p className="mt-0.5 text-[11px] opacity-70">{lang === "zh" ? "数据 · Skill" : "Data · Skills · Templates"}</p>
          </div>
        </button>

        <div className="mb-4">
          <p className="mb-2 px-1 text-[11px] uppercase tracking-[0.18em] text-slate-400">{lang === "zh" ? "项目" : "Projects"}</p>
          <ProjectSwitcher lang={lang} />
        </div>
      </div>

      <button
        onClick={onNewConversation}
        className={`mb-3 flex w-full items-center gap-2 rounded-[18px] border px-3.5 py-3 text-left text-[13px] font-medium transition ${
          activeView === "new"
            ? "border-[rgba(23,36,216,0.12)] bg-[linear-gradient(180deg,rgba(23,36,216,0.08),rgba(132,140,254,0.08))] text-[#161FAD] shadow-[0_12px_28px_rgba(23,36,216,0.08)]"
            : "border-transparent bg-slate-50 text-slate-700 hover:border-slate-200 hover:bg-white"
        }`}
      >
        <Plus className="h-4 w-4" />
        {text.newConversation}
      </button>

      {/* Tasks section */}
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-[13px] font-semibold text-slate-500">{text.tasksLabel}</h2>
        <button
          onClick={() => setTaskSearchExpanded((current) => !current)}
          className={`flex h-7 w-7 items-center justify-center rounded-xl transition ${
            showTaskSearch
              ? "bg-[rgba(23,36,216,0.08)] text-[#161FAD]"
              : "text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          }`}
          aria-label={text.searchTasks}
        >
          <Search className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className={`overflow-hidden transition-all duration-200 ${
        showTaskSearch ? "mb-2 max-h-12 opacity-100" : "mb-0 max-h-0 opacity-0"
      }`}>
        <div className="flex items-center gap-2 rounded-[14px] border border-slate-200 bg-white px-3 py-2 shadow-sm">
          <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <input
            value={taskSearchQuery}
            onChange={(event) => setTaskSearchQuery(event.target.value)}
            onBlur={() => {
              if (!taskSearchQuery.trim()) setTaskSearchExpanded(false);
            }}
            autoFocus={showTaskSearch}
            className="min-w-0 flex-1 bg-transparent text-[12px] text-slate-700 outline-none placeholder:text-slate-400"
            placeholder={text.searchTasks}
          />
          {taskSearchQuery ? (
            <button
              onClick={() => {
                setTaskSearchQuery("");
                setTaskSearchExpanded(false);
              }}
              className="flex h-5 w-5 items-center justify-center rounded-lg text-slate-300 transition hover:bg-slate-100 hover:text-slate-500"
              aria-label={lang === "zh" ? "清空搜索" : "Clear search"}
            >
              <X className="h-3 w-3" />
            </button>
          ) : null}
        </div>
      </div>

      <div
        onScroll={handleTaskListScroll}
        onWheel={handleTaskListWheel}
        className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1 [scrollbar-color:rgba(148,163,184,0.45)_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-300/70 [&::-webkit-scrollbar-track]:bg-transparent"
      >
        {taskItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-[18px] border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center">
            <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-slate-100">
              <PanelRightOpen className="h-4 w-4 text-slate-400" />
            </div>
            <p className="text-[12px] font-medium text-slate-500">{lang === "zh" ? "暂无任务" : "No tasks yet"}</p>
            <p className="mt-1 text-[11px] text-slate-400">{lang === "zh" ? "新建对话后任务将显示在这里" : "Tasks will appear here"}</p>
          </div>
        ) : filteredTaskItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-[18px] border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center">
            <Search className="mb-2 h-5 w-5 text-slate-300" />
            <p className="text-[12px] font-medium text-slate-500">{text.noMatchedTasks}</p>
            <p className="mt-1 text-[11px] leading-5 text-slate-400">{text.noMatchedTasksBody}</p>
          </div>
        ) : (
          <>
            {filteredTaskItems.map((task) => {
              const active = activeView !== "new" && task.id === selectedTaskId;
              const isEditing = editingTaskId === task.id;
              return (
                <div
                  key={task.id}
                  className={`group relative w-full rounded-[14px] border px-3 py-2.5 text-left transition duration-150 active:scale-[0.98] ${
                    active
                      ? "border-[rgba(23,36,216,0.12)] bg-[linear-gradient(180deg,rgba(23,36,216,0.08),rgba(132,140,254,0.08))] shadow-[0_12px_28px_rgba(23,36,216,0.08)]"
                      : "border-transparent bg-slate-50/80 hover:border-slate-200 hover:bg-white hover:shadow-[0_4px_12px_rgba(15,23,42,0.05)]"
                  }`}
                >
                  {isEditing ? (
                    <input
                      value={editingTaskTitle}
                      autoFocus
                      onBlur={saveRenamedTask}
                      onChange={(event) => setEditingTaskTitle(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") saveRenamedTask();
                        if (event.key === "Escape") {
                          renameCanceledRef.current = true;
                          setEditingTaskId(null);
                          setEditingTaskTitle("");
                        }
                      }}
                      className="w-full rounded-lg border border-[rgba(23,36,216,0.18)] bg-white px-2 py-1 text-[12px] font-medium text-slate-700 outline-none"
                    />
                  ) : (
                    <>
                      <button onClick={() => openTask(task)} className="block w-full pr-16 text-left">
                        <p className={`truncate text-[12px] transition-colors ${
                          active ? "font-semibold text-[#070261]" : "font-medium text-slate-700 group-hover:text-[#070261]"
                        }`}>
                          {pick(lang, task.title)}
                        </p>
                      </button>
                      <span className="pointer-events-none absolute right-9 top-1/2 -translate-y-1/2 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-medium text-slate-400 opacity-0 shadow-sm ring-1 ring-slate-100 transition group-hover:opacity-100">
                        {formatTaskRelativeTime(task.submittedAt, lang, task.submittedAtLabel)}
                      </span>
                      <button
                        onClick={(event) => {
                          event.stopPropagation();
                          setOpenTaskMenuId((current) => (current === task.id ? null : task.id));
                        }}
                        className={`absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-lg text-slate-300 transition hover:bg-slate-100 hover:text-slate-600 ${
                          openTaskMenuId === task.id ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                        }`}
                        aria-label={lang === "zh" ? "任务操作" : "Task actions"}
                      >
                        <MoreHorizontal className="h-3.5 w-3.5" />
                      </button>
                      {openTaskMenuId === task.id ? (
                        <div className="absolute right-1 top-[calc(100%-2px)] z-20 w-28 rounded-xl border border-slate-200 bg-white p-1 shadow-[0_16px_34px_rgba(15,23,42,0.14)]">
                          <button
                            onClick={(event) => {
                              event.stopPropagation();
                              startRenameTask(task);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] text-slate-600 transition hover:bg-slate-50 hover:text-[#161FAD]"
                          >
                            <Pencil className="h-3 w-3" />
                            {lang === "zh" ? "重命名" : "Rename"}
                          </button>
                          <button
                            onClick={(event) => {
                              event.stopPropagation();
                              setHiddenTaskIds((current) => [...current, task.id]);
                              setOpenTaskMenuId(null);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] text-red-500 transition hover:bg-red-50"
                          >
                            <Trash2 className="h-3 w-3" />
                            {lang === "zh" ? "删除" : "Delete"}
                          </button>
                        </div>
                      ) : null}
                    </>
                  )}
                </div>
              );
            })}
          </>
        )}
      </div>

      {/* User menu */}
      <div className="relative mt-4">
        <button
          onClick={onToggleUserMenu}
          className="flex w-full items-center gap-3 rounded-[18px] border border-slate-100 bg-slate-50/90 px-3 py-3 text-left transition hover:border-slate-200 hover:bg-white active:scale-[0.98]"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#161FAD_0%,#848CFE_100%)] text-[13px] font-bold text-white shadow-[0_4px_10px_rgba(22,31,173,0.22)]">
            C
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-medium text-slate-700">Chen Lab</p>
            <p className="truncate text-[11px] text-slate-400">{text.signedInRole}</p>
          </div>
        </button>
        {userMenuOpen ? <UserMenu lang={lang} onAction={onUserMenuAction} /> : null}
      </div>
    </aside>
  );
}

function NewTaskWorkspace({
  attachedInputs,
  canReadLinkedDocs,
  effectivePreferences,
  ignoredPreferenceCount,
  lang,
  linkedDocs,
  adoptedDocIds,
  prompt,
  relevantKnowledgeRecords,
  onAdoptLinkedDoc,
  onOpenResourceDialog,
  onOpenUploadDialog,
  onIgnoreKnowledgeRecord,
  onIgnoreLinkedDoc,
  onIgnorePreference,
  onPromptChange,
  onPromptPick,
  onRemoveAttachedInput,
  onStart,
}: {
  attachedInputs: AttachedInput[];
  canReadLinkedDocs: boolean;
  effectivePreferences: AgentPreference[];
  ignoredPreferenceCount: number;
  lang: Lang;
  linkedDocs: ProjectLinkedDoc[];
  adoptedDocIds: string[];
  prompt: string;
  relevantKnowledgeRecords: ProjectKnowledgeRecord[];
  onAdoptLinkedDoc: (id: string) => void;
  onOpenResourceDialog: () => void;
  onOpenUploadDialog: () => void;
  onIgnoreKnowledgeRecord: (id: string) => void;
  onIgnoreLinkedDoc: (id: string) => void;
  onIgnorePreference: (id: string) => void;
  onPromptChange: (value: string) => void;
  onPromptPick: (prompt: RecommendedPrompt) => void;
  onRemoveAttachedInput: (id: string) => void;
  onStart: () => void;
}) {
  const text = copy[lang];
  const projectPreferenceCount = effectivePreferences.filter((preference) => preference.scope === "project").length;
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [knowledgeOpen, setKnowledgeOpen] = useState(false);
  const [documentsOpen, setDocumentsOpen] = useState(false);
  const visibleKnowledgeRecords = relevantKnowledgeRecords.slice(0, 1);
  const visibleLinkedDocs = linkedDocs.slice(0, 3);

  return (
    <section className="flex h-full min-h-0 flex-col rounded-[24px] border border-white/70 bg-white/84 shadow-[0_16px_40px_rgba(15,23,42,0.045)] backdrop-blur">
      <div className="flex min-h-0 flex-1 flex-col justify-between px-6 py-6">
        <div>
          <div className="rounded-[24px] border border-[rgba(23,36,216,0.08)] bg-[linear-gradient(180deg,rgba(248,250,255,0.98)_0%,rgba(236,241,255,0.95)_100%)] p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-[rgba(23,36,216,0.08)] px-3 py-1 text-[11px] font-medium text-[#161FAD]">
              <WandSparkles className="h-3.5 w-3.5" />
              {text.naturalLanguageTask}
            </div>
            <h3 className="text-[22px] font-semibold tracking-tight text-[#070261]">{text.newTaskTitle}</h3>
            <p className="mt-3 max-w-[720px] text-[13px] leading-6 text-slate-600">{text.newTaskBody}</p>
          </div>

          <div className="mt-6">
            <div className="mb-3 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#161FAD]" />
              <p className="text-[13px] font-medium text-slate-700">{text.recommendedTasks}</p>
            </div>
            <div className="space-y-3">
              {recommendedPrompts.map((item) => (
                <button
                  key={`${item.id}-${pick(lang, item.text)}`}
                  onClick={() => onPromptPick(item)}
                  className="group flex w-full items-start justify-between gap-3 rounded-[18px] border border-slate-100 bg-slate-50/80 px-4 py-4 text-left transition duration-150 hover:border-[rgba(23,36,216,0.14)] hover:bg-white hover:shadow-[0_4px_14px_rgba(22,31,173,0.07)] active:scale-[0.99]"
                >
                  <div>
                    <p className="text-[13px] font-medium text-slate-700">{pick(lang, item.text)}</p>
                  </div>
                  <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-300 transition-colors group-hover:text-[#161FAD]" />
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 rounded-[18px] border border-slate-200 bg-slate-50/90 p-3">
          {(preferencesOpen || knowledgeOpen || documentsOpen) ? (
            <div className="mb-3 grid gap-2 rounded-[14px] border border-blue-100 bg-blue-50/60 px-3 py-2">
              {preferencesOpen ? (
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Brain className="h-3.5 w-3.5 text-[#161FAD]" />
                      <p className="text-[12px] font-semibold text-[#070261]">
                        {lang === "zh" ? "Agent 偏好" : "Agent preferences"}
                      </p>
                      <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-medium text-[#161FAD]">{effectivePreferences.length}</span>
                    </div>
                    <button onClick={() => setPreferencesOpen(false)} className="text-[11px] font-medium text-[#161FAD]">
                      {lang === "zh" ? "收起" : "Collapse"}
                    </button>
                  </div>
                  <p className="mb-2 text-[11px] leading-5 text-blue-800">
                    {lang === "zh"
                      ? `${projectPreferenceCount} 条项目偏好会覆盖冲突的通用偏好。${ignoredPreferenceCount > 0 ? `已排除 ${ignoredPreferenceCount} 条。` : ""}`
                      : `${effectivePreferences.length} active preferences will be used. Project preferences override conflicts.`}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {effectivePreferences.slice(0, 4).map((preference) => (
                      <span key={preference.id} className="inline-flex items-center gap-1 rounded-full border border-blue-100 bg-white/80 px-2.5 py-1 text-[10px] font-medium text-[#161FAD]">
                        {preference.scope === "project" ? (lang === "zh" ? "项目" : "Project") : (lang === "zh" ? "通用" : "General")} · {preference.title}
                        <button
                          type="button"
                          onClick={() => onIgnorePreference(preference.id)}
                          className="ml-0.5 rounded-full p-0.5 text-blue-300 transition hover:bg-blue-50 hover:text-[#161FAD]"
                          aria-label={lang === "zh" ? "本次不使用该偏好" : "Do not use this preference this time"}
                          title={lang === "zh" ? "本次不使用" : "Do not use this time"}
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              {knowledgeOpen && visibleKnowledgeRecords.length > 0 ? (
                <div className={preferencesOpen ? "border-t border-blue-100/70 pt-2" : ""}>
                  {visibleKnowledgeRecords.map((record) => {
                    return (
                      <div key={record.id}>
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <FileText className="h-3.5 w-3.5 text-[#161FAD]" />
                            <p className="text-[12px] font-semibold text-[#070261]">
                              {lang === "zh" ? "项目知识库建议" : "Project knowledge"}
                            </p>
                            <span className="rounded-full bg-white/80 px-2 py-0.5 font-mono text-[10px] text-slate-500">{record.runId}</span>
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-600">
                              {lang === "zh" ? "已自动引用" : "Auto-used"}
                            </span>
                          </div>
                          <button onClick={() => setKnowledgeOpen(false)} className="text-[11px] font-medium text-[#161FAD]">
                            {lang === "zh" ? "收起" : "Collapse"}
                          </button>
                        </div>
                        <p className="text-[11px] leading-5 text-blue-900">
                          {lang === "zh" ? `建议参考：${record.findings[0]}` : `Consider: ${record.findings[0]}`}
                        </p>
                        <div className="mt-2 flex items-center gap-2">
                          <button
                            onClick={() => onIgnoreKnowledgeRecord(record.id)}
                            className="rounded-xl border border-blue-100 bg-white/80 px-3 py-1.5 text-[12px] font-medium text-blue-700 transition hover:bg-white"
                          >
                            {lang === "zh" ? "本次不用" : "Do not use this time"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {documentsOpen && visibleLinkedDocs.length > 0 ? (
                <div className={preferencesOpen || knowledgeOpen ? "border-t border-blue-100/70 pt-2" : ""}>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Link2 className="h-3.5 w-3.5 text-[#161FAD]" />
                      <p className="text-[12px] font-semibold text-[#070261]">
                        {lang === "zh" ? "项目文档" : "Project documents"}
                      </p>
                      <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-medium text-[#161FAD]">{visibleLinkedDocs.length}</span>
                    </div>
                    <button onClick={() => setDocumentsOpen(false)} className="text-[11px] font-medium text-[#161FAD]">
                      {lang === "zh" ? "收起" : "Collapse"}
                    </button>
                  </div>
                  <p className="mb-2 text-[11px] leading-5 text-blue-800">
                    {lang === "zh"
                      ? "飞书仍是原文。采纳后才按需拉取大纲或指定章节，不会默认塞入全文。"
                      : "Feishu remains the source. Adopt first, then fetch the outline or specified section on demand."}
                  </p>
                  <div className="space-y-2">
                    {visibleLinkedDocs.map((doc) => {
                      const adopted = adoptedDocIds.includes(doc.id);
                      return (
                        <div key={doc.id} className="rounded-xl bg-white/80 px-3 py-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-[12px] font-medium text-slate-700">{doc.title}</p>
                              <p className="mt-0.5 text-[10px] text-slate-400">
                                {doc.scope === "section"
                                  ? (lang === "zh" ? `指定章节：${doc.sectionTitle}` : `Section: ${doc.sectionTitle}`)
                                  : (lang === "zh" ? "整篇 · 先拉大纲" : "Full doc · outline first")}
                              </p>
                            </div>
                            {adopted ? (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-600">
                                {canReadLinkedDocs ? (lang === "zh" ? "已采纳" : "Adopted") : (lang === "zh" ? "无权注入" : "Blocked")}
                              </span>
                            ) : null}
                          </div>
                          {!canReadLinkedDocs ? (
                            <p className="mt-1 text-[10px] leading-4 text-amber-700">
                              {lang === "zh" ? "当前账号对该飞书文档无读权限，任务不会注入正文。" : "Current account cannot read this Feishu doc. It will not be injected."}
                            </p>
                          ) : null}
                          <div className="mt-2 flex items-center gap-2">
                            {adopted ? (
                              <button
                                onClick={() => onIgnoreLinkedDoc(doc.id)}
                                className="rounded-xl border border-blue-100 bg-white px-2.5 py-1 text-[11px] font-medium text-blue-700"
                              >
                                {lang === "zh" ? "本次不用" : "Do not use"}
                              </button>
                            ) : (
                              <button
                                onClick={() => onAdoptLinkedDoc(doc.id)}
                                className="rounded-xl bg-[#161FAD] px-2.5 py-1 text-[11px] font-medium text-white"
                              >
                                {lang === "zh" ? "采纳" : "Adopt"}
                              </button>
                            )}
                            <a href={doc.url} target="_blank" rel="noreferrer" className="text-[11px] font-medium text-[#161FAD]">
                              {lang === "zh" ? "打开原文" : "Open source"}
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
          <textarea
            value={prompt}
            onChange={(event) => onPromptChange(event.target.value)}
            className="min-h-[52px] w-full resize-none border-0 bg-transparent text-[13px] leading-6 outline-none placeholder:text-slate-400"
            placeholder={text.newTaskPlaceholder}
          />
          <AttachedContextChips items={attachedInputs} lang={lang} onRemove={onRemoveAttachedInput} />
          <div className="mt-2 flex items-center justify-between gap-3 border-t border-slate-200 pt-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={onOpenUploadDialog}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-[rgba(23,36,216,0.18)] hover:text-[#161FAD]"
                title={text.uploadFile}
              >
                <Upload className="h-4 w-4" />
              </button>
              <button
                onClick={onOpenResourceDialog}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-[rgba(23,36,216,0.18)] hover:text-[#161FAD]"
                title={text.resourceReference}
              >
                <AtSign className="h-4 w-4" />
              </button>
              <button
                onClick={() => setPreferencesOpen((current) => !current)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-medium transition ${
                  preferencesOpen ? "border-blue-100 bg-blue-50 text-[#161FAD]" : "border-slate-200 bg-white text-slate-500 hover:border-[rgba(23,36,216,0.18)] hover:text-[#161FAD]"
                }`}
                title={lang === "zh" ? "Agent 偏好" : "Agent preferences"}
              >
                <Brain className="h-3.5 w-3.5" />
                {lang === "zh" ? "偏好" : "Prefs"}
                <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] text-slate-500">{effectivePreferences.length}</span>
              </button>
              {visibleKnowledgeRecords.length > 0 ? (
                <button
                  onClick={() => setKnowledgeOpen((current) => !current)}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-medium transition ${
                    knowledgeOpen ? "border-blue-100 bg-blue-50 text-[#161FAD]" : "border-slate-200 bg-white text-slate-500 hover:border-[rgba(23,36,216,0.18)] hover:text-[#161FAD]"
                  }`}
                  title={lang === "zh" ? "项目知识库建议" : "Project knowledge"}
                >
                  <FileText className="h-3.5 w-3.5" />
                  {lang === "zh" ? "知识库" : "Knowledge"}
                  <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] text-emerald-600">{lang === "zh" ? "已启用" : "On"}</span>
                  <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] text-slate-500">{visibleKnowledgeRecords.length}</span>
                </button>
              ) : null}
              {visibleLinkedDocs.length > 0 ? (
                <button
                  onClick={() => setDocumentsOpen((current) => !current)}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-medium transition ${
                    documentsOpen ? "border-blue-100 bg-blue-50 text-[#161FAD]" : "border-slate-200 bg-white text-slate-500 hover:border-[rgba(23,36,216,0.18)] hover:text-[#161FAD]"
                  }`}
                  title={lang === "zh" ? "项目文档" : "Project documents"}
                >
                  <Link2 className="h-3.5 w-3.5" />
                  {lang === "zh" ? "文档" : "Docs"}
                  <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] text-slate-500">{visibleLinkedDocs.length}</span>
                </button>
              ) : null}
            </div>
            <Button
              onClick={onStart}
              disabled={!prompt.trim()}
              className="h-9 rounded-xl bg-[#161FAD] px-4 text-[13px] text-white shadow-[0_10px_24px_rgba(22,31,173,0.18)] hover:bg-[#1724D8] disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {text.send}
              <SendHorizonal className="ml-2 h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

function AgentDemoCard({
  card,
  lang,
  onAction,
  parametersOpen,
  planConfirmed,
  thresholdApplied,
  recoveryFixed,
  existingResultsViewed,
}: {
  card: DemoCard;
  lang: Lang;
  onAction: (action: AgentDemoAction) => void;
  parametersOpen: boolean;
  planConfirmed: boolean;
  thresholdApplied: boolean;
  recoveryFixed: boolean;
  existingResultsViewed: boolean;
}) {
  if (card === "plan-preview") {
    return (
      <div className="mt-3 rounded-[18px] border border-slate-200/90 bg-[linear-gradient(180deg,rgba(248,250,255,0.98),rgba(255,255,255,1))] px-4 py-4 shadow-[0_8px_24px_rgba(15,23,42,0.035)]">
        <div className="mb-3 flex items-center gap-2">
          <span className="text-[12px] font-semibold tracking-[0.02em] text-[#161FAD]">
            {lang === "zh" ? "分析计划" : "Analysis Plan"}
          </span>
          <span className="rounded-full bg-[rgba(22,31,173,0.07)] px-2 py-0.5 text-[10px] font-medium text-[#161FAD]">
            {lang === "zh" ? "6 步骤" : "6 steps"}
          </span>
        </div>
        <div className="space-y-3">
          {a2uiPlanSections.map((section, idx) => (
            <div key={idx} className="flex items-start gap-3">
              <span className="mt-[1px] inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[rgba(23,36,216,0.08)] text-[10px] font-bold text-[#161FAD]">
                {idx + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-semibold text-[#0B1454]">{pick(lang, section.title)}</p>
                <p className="mt-0.5 text-[11px] leading-[1.6] text-slate-500">{pick(lang, section.body)}</p>
                <p className="mt-1 flex items-center gap-1 text-[10px] text-slate-400">
                  <svg className="h-3 w-3 shrink-0 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4" />
                  </svg>
                  <span>{lang === "zh" ? "输出：" : "Output: "}{pick(lang, section.output)}</span>
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (card === "plan-confirm") {
    return (
      <div className="mt-3 overflow-hidden rounded-[16px] border border-[rgba(23,36,216,0.12)] bg-white shadow-[0_4px_16px_rgba(22,31,173,0.06)]">
        {/* Plan steps — compact list */}
        <div className="px-4 pt-4 pb-3">
          <div className="mb-2.5 flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#161FAD]">
              {lang === "zh" ? "分析计划" : "Analysis Plan"}
            </span>
            <span className="rounded-full bg-[rgba(22,31,173,0.07)] px-2 py-0.5 text-[10px] font-medium text-[#161FAD]">
              {lang === "zh" ? "6 步" : "6 steps"}
            </span>
          </div>
          <div className="space-y-1.5">
            {a2uiPlanSections.map((section, idx) => (
              <div key={idx} className="flex items-center gap-2.5">
                <span className="inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-[rgba(23,36,216,0.08)] text-[9px] font-bold text-[#161FAD]">
                  {idx + 1}
                </span>
                <span className="text-[12px] font-medium text-slate-700">{pick(lang, section.title)}</span>
              </div>
            ))}
          </div>
        </div>
        {/* Divider */}
        <div className="mx-4 border-t border-[rgba(23,36,216,0.08)]" />
        {/* Action row */}
        <div className="flex items-center gap-2 px-4 py-3">
          <button
            onClick={() => onAction("confirm-run")}
            className={`rounded-lg px-4 py-2 text-[12px] font-semibold text-white transition active:scale-[0.97] ${
              planConfirmed
                ? "bg-emerald-500 shadow-[0_4px_12px_rgba(16,185,129,0.25)]"
                : "bg-[#161FAD] shadow-[0_4px_14px_rgba(22,31,173,0.22)] hover:bg-[#1724D8]"
            }`}
          >
            {planConfirmed ? (lang === "zh" ? "已确认，运行中" : "Confirmed, running") : lang === "zh" ? "确认运行" : "Confirm run"}
          </button>
          <button
            onClick={() => onAction("adjust-params")}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[12px] font-medium text-slate-600 transition hover:border-[rgba(23,36,216,0.2)] hover:bg-white hover:text-[#161FAD]"
          >
            {lang === "zh" ? "调整参数" : "Adjust parameters"}
          </button>
        </div>
        {parametersOpen ? (
          <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-3">
            <p className="mb-2 text-[11px] font-semibold text-slate-600">{lang === "zh" ? "参数调整" : "Parameters"}</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                [lang === "zh" ? "候选 Top K" : "Candidate Top K", "12"],
                [lang === "zh" ? "异常阈值" : "Outlier threshold", "10 nM"],
                [lang === "zh" ? "风险提示" : "Risk note", lang === "zh" ? "开启" : "On"],
              ].map(([label, value]) => (
                <label key={label} className="rounded-lg border border-slate-100 bg-white px-3 py-2">
                  <span className="block text-[10px] text-slate-400">{label}</span>
                  <input value={value} readOnly className="mt-1 w-full border-0 bg-transparent text-[12px] font-semibold text-slate-800 outline-none" />
                </label>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  if (card === "hitl-decision") {
    return (
      <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
        <p className="text-sm font-semibold text-amber-900">{lang === "zh" ? "人工检查点" : "Human checkpoint"}</p>
        <p className="mt-1 text-xs leading-5 text-amber-800">
          {lang === "zh"
            ? "异常候选：DLL3-BiAb-087、091、102。建议继续运行并加 warning，或调整阈值后重跑。"
            : "Outliers: DLL3-BiAb-087, 091, 102. Continue with warning labels, or adjust thresholds and rerun."}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button onClick={() => onAction("continue-label")} className="rounded-md bg-amber-500 px-3 py-2 text-xs font-medium text-white">{lang === "zh" ? "继续并打标" : "Continue with label"}</button>
          <button onClick={() => onAction("adjust-threshold")} className="rounded-md border border-amber-200 bg-white px-3 py-2 text-xs font-medium text-amber-800">{lang === "zh" ? "调整阈值" : "Adjust threshold"}</button>
        </div>
        {thresholdApplied ? (
          <div className="mt-3 rounded-lg border border-amber-200 bg-white/80 px-3 py-2 text-[11px] leading-5 text-amber-800">
            {lang === "zh" ? "已将异常阈值从 10 nM 调整为 15 nM，并继续后续排序步骤。" : "Threshold adjusted from 10 nM to 15 nM, then ranking continues."}
          </div>
        ) : null}
      </div>
    );
  }

  if (card === "recovery-action") {
    return (
      <div className="mt-3 rounded-xl border border-red-200 bg-red-50/70 p-4">
        <p className="text-sm font-semibold text-red-700">{lang === "zh" ? "失败恢复建议" : "Recovery suggestion"}</p>
        <p className="mt-1 text-xs leading-5 text-red-700">
          {lang === "zh"
            ? "影响范围仅为排序步骤。可自动补齐 mol_id，并从 step-05 局部重跑。"
            : "The impact is limited to ranking. Auto-fill mol_id and rerun from step-05 only."}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button onClick={() => onAction("fix-retry")} className="rounded-md bg-red-600 px-3 py-2 text-xs font-medium text-white">
            {recoveryFixed ? (lang === "zh" ? "已修复并重跑" : "Fixed and retried") : lang === "zh" ? "修复并重试" : "Fix and retry"}
          </button>
          <button onClick={() => onAction("view-results")} className="rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700">{lang === "zh" ? "查看已有结果" : "View current results"}</button>
        </div>
        {existingResultsViewed || recoveryFixed ? (
          <div className="mt-3 rounded-lg border border-red-100 bg-white/80 px-3 py-2 text-[11px] leading-5 text-red-700">
            {recoveryFixed
              ? lang === "zh"
                ? "已补齐 mol_id，并从 Step 5 局部重跑；右侧结果区会保留已有文件。"
                : "mol_id has been filled and Step 5 was rerun locally; existing files remain in Results."
              : lang === "zh"
                ? "已切换到右侧结果区，先查看当前已生成文件。"
                : "Switched to Results so current generated files can be reviewed first."}
          </div>
        ) : null}
      </div>
    );
  }

  // ── Results-generated card ──────────────────────────────────────────────
  const statusItems = [
    {
      label: lang === "zh" ? "模型状态" : "Model state",
      value: lang === "zh" ? "常数目标" : "constant_targets",
      code: "constant_targets",
      tone: "warning" as const,
      description:
        lang === "zh"
          ? "部分 fold 训练标签全相同，CatBoost 报错，指标需要降权解读。"
          : "Some folds have constant targets; CatBoost errors — metrics should be down-weighted.",
    },
    {
      label: lang === "zh" ? "指标可信度" : "Metric validity",
      value: lang === "zh" ? "部分有效" : "partial",
      code: "partial",
      tone: "warning" as const,
      description:
        lang === "zh"
          ? "GBDT/LightGBM 可容错完成，但 Spearman/Pearson 在常数输入下无法稳定定义。"
          : "GBDT/LightGBM can finish, but Spearman/Pearson are unstable under constant inputs.",
    },
    {
      label: lang === "zh" ? "特征工程" : "Feature engineering",
      value: lang === "zh" ? "已完成" : "completed",
      code: "completed",
      tone: "success" as const,
      description:
        lang === "zh"
          ? "单臂结合特征和双表位组合特征已形成可复用特征框架。"
          : "Single-arm and biparatopic combination features form a reusable feature framework.",
    },
  ];

  const nextStepItems = [
    {
      action: "interpret-files" as const,
      idx: 1,
      label: lang === "zh" ? "读取并解读结果文件" : "Read and interpret result files",
      detail:
        lang === "zh"
          ? "解析 feature_filtering_result.csv 和 importance_analysis_result.csv。"
          : "Parse feature_filtering_result.csv and importance_analysis_result.csv.",
    },
    {
      action: "rerun-ml" as const,
      idx: 2,
      label: lang === "zh" ? "重新运行 ML 回归分析" : "Rerun ML regression",
      detail: lang === "zh" ? "基于筛选后的精简特征集重新训练。" : "Retrain on the filtered compact feature set.",
    },
    {
      action: "explain-top-features" as const,
      idx: 3,
      label: lang === "zh" ? "解读 Top 重要特征" : "Explain top features",
      detail: lang === "zh" ? "分析 Top 特征与内吞机制的关联。" : "Analyze how top features relate to internalization.",
    },
  ];

  return (
    <div className="mt-3 space-y-3">
      {/* ── Header status banner ── */}
      <div className="flex items-center gap-3 rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50 to-white px-4 py-3.5 shadow-[0_2px_8px_rgba(16,185,129,0.08)]">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500 shadow-[0_4px_12px_rgba(16,185,129,0.3)]">
          <svg className="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-slate-900">{lang === "zh" ? "Results 已生成" : "Results generated"}</p>
          <p className="mt-0.5 text-[11px] leading-4 text-slate-500">
            {lang === "zh"
              ? "包含结构特征、热图、排序表和完整报告。结果可预览、下载，并继续进入报告详情。"
              : "Includes structural features, heatmap, ranking table, and complete report."}
          </p>
        </div>
      </div>

      {/* ── Metrics card ── */}
      <div className="rounded-2xl border border-slate-200/80 bg-white shadow-[0_4px_16px_rgba(15,23,42,0.06)]">
        {/* Card header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <p className="text-[13px] font-semibold text-[#070261]">
              {lang === "zh" ? "双表位内吞特征报告指标卡" : "Biparatopic Internalization Report"}
            </p>
            <p className="mt-0.5 text-[11px] leading-5 text-slate-400">
              {lang === "zh"
                ? "关键判断摘要 · 先看结论再进详情"
                : "Key judgments summary · scan conclusions before full detail"}
            </p>
          </div>
          <span className="mt-0.5 shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-semibold tracking-wide text-amber-700">
            {lang === "zh" ? "模型受限" : "LIMITED"}
          </span>
        </div>

        {/* Metrics row */}
        <div className="grid grid-cols-3 divide-x divide-slate-100 px-1 py-1">
          {[
            { label: lang === "zh" ? "执行成功" : "Steps passed", value: "9/9", hint: lang === "zh" ? "全部步骤完成" : "All steps done", color: "text-emerald-600" },
            { label: lang === "zh" ? "实验配置" : "Configs", value: "16", hint: "cutoff × features × stages", color: "text-[#161FAD]" },
            { label: lang === "zh" ? "特征总量" : "Features", value: "560", hint: "4 binders × 140", color: "text-slate-800" },
          ].map((m) => (
            <div key={m.label} className="flex flex-col items-center py-4">
              <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">{m.label}</p>
              <p className={`mt-1.5 text-[26px] font-bold leading-none tabular-nums ${m.color}`}>{m.value}</p>
              <p className="mt-1.5 text-center text-[10px] leading-4 text-slate-400">{m.hint}</p>
            </div>
          ))}
        </div>

        {/* Status rows */}
        <div className="space-y-0 border-t border-slate-100">
          {statusItems.map((item, i) => (
            <div
              key={item.label}
              className={`flex items-start gap-0 ${
                i < statusItems.length - 1 ? "border-b border-slate-100" : ""
              }`}
            >
              {/* Left color bar */}
              <div className={`w-1 self-stretch rounded-l-none ${
                item.tone === "warning" ? "bg-amber-400" : "bg-emerald-400"
              }`} />
              <div className="flex min-w-0 flex-1 items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-semibold text-slate-800">{item.label}</p>
                  <p className="mt-1 text-[11px] leading-[1.6] text-slate-500">{item.description}</p>
                </div>
                <span
                  className={`mt-0.5 shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-medium ${
                    item.tone === "warning"
                      ? "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
                      : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                  }`}
                >
                  {item.code}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* CTA */}
        <div className="border-t border-slate-100 px-5 py-4">
          <button
            onClick={() => onAction("view-report")}
            className="inline-flex items-center gap-2 rounded-xl bg-[#161FAD] px-5 py-2.5 text-[12px] font-semibold text-white shadow-[0_4px_14px_rgba(22,31,173,0.25)] transition duration-150 hover:bg-[#1724D8] hover:shadow-[0_6px_18px_rgba(22,31,173,0.32)] active:scale-[0.97]"
          >
            {lang === "zh" ? "查看完整报告" : "View full report"}
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>

      {/* ── Recommended next steps ── */}
      <div className="rounded-2xl border border-slate-200/80 bg-white shadow-[0_4px_16px_rgba(15,23,42,0.06)]">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div>
            <p className="text-[12px] font-semibold text-[#070261]">{lang === "zh" ? "推荐下一步" : "Recommended next steps"}</p>
            <p className="mt-0.5 text-[10px] text-slate-400">
              {lang === "zh" ? "点击后直接进入下一轮 Agent 任务" : "Click to continue into the next agent task"}
            </p>
          </div>
          <span className="rounded-full border border-[rgba(22,31,173,0.15)] bg-[rgba(22,31,173,0.05)] px-2.5 py-1 text-[10px] font-semibold text-[#161FAD]">
            {lang === "zh" ? "可操作" : "ACTIONABLE"}
          </span>
        </div>
        <div className="divide-y divide-slate-100">
          {nextStepItems.map((item) => (
            <button
              key={item.action}
              onClick={() => onAction(item.action)}
              className="group flex w-full items-start gap-3.5 px-5 py-3.5 text-left transition duration-150 hover:bg-slate-50 active:bg-slate-100"
            >
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[rgba(22,31,173,0.08)] text-[10px] font-bold text-[#161FAD] transition group-hover:bg-[#161FAD] group-hover:text-white">
                {item.idx}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-semibold text-slate-800 transition group-hover:text-[#161FAD]">{item.label}</p>
                <p className="mt-0.5 text-[11px] leading-4 text-slate-400">{item.detail}</p>
              </div>
              <svg className="mt-1 h-4 w-4 shrink-0 text-slate-300 transition group-hover:text-[#161FAD]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function UsedContextSummary({
  blockedLinkedDocs,
  effectivePreferences,
  ignoredKnowledgeRecords,
  ignoredLinkedDocs,
  ignoredPreferences,
  lang,
  usedKnowledgeRecords,
  usedLinkedDocs,
}: {
  blockedLinkedDocs: ProjectLinkedDoc[];
  effectivePreferences: AgentPreference[];
  ignoredKnowledgeRecords: ProjectKnowledgeRecord[];
  ignoredLinkedDocs: ProjectLinkedDoc[];
  ignoredPreferences: AgentPreference[];
  lang: Lang;
  usedKnowledgeRecords: ProjectKnowledgeRecord[];
  usedLinkedDocs: ProjectLinkedDoc[];
}) {
  const [open, setOpen] = useState(false);
  const usedCount = effectivePreferences.length + usedKnowledgeRecords.length + usedLinkedDocs.length;
  const ignoredCount = ignoredPreferences.length + ignoredKnowledgeRecords.length + ignoredLinkedDocs.length + blockedLinkedDocs.length;

  if (usedCount + ignoredCount === 0) return null;

  return (
    <div className="rounded-[16px] border border-slate-200 bg-slate-50/80">
      <button
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left"
      >
        <div className="flex min-w-0 items-center gap-2">
          <Brain className="h-3.5 w-3.5 shrink-0 text-[#161FAD]" />
          <span className="text-[12px] font-semibold text-[#070261]">
            {lang === "zh" ? "本次使用的上下文" : "Context used this run"}
          </span>
          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-slate-500">
            {lang === "zh" ? `${usedCount} 条使用` : `${usedCount} used`}
          </span>
          {ignoredCount > 0 ? (
            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-slate-400">
              {lang === "zh" ? `${ignoredCount} 条本次不用` : `${ignoredCount} ignored`}
            </span>
          ) : null}
        </div>
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
        <div className="space-y-3 border-t border-slate-200 px-3 py-3">
          {effectivePreferences.length > 0 ? (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold text-slate-500">{lang === "zh" ? "Agent 偏好" : "Agent preferences"}</p>
              <div className="flex flex-wrap gap-1.5">
                {effectivePreferences.map((preference) => (
                  <span key={preference.id} className="rounded-full border border-blue-100 bg-white px-2.5 py-1 text-[10px] font-medium text-[#161FAD]">
                    {preference.scope === "project" ? (lang === "zh" ? "项目" : "Project") : (lang === "zh" ? "通用" : "General")} · {preference.title}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {usedKnowledgeRecords.length > 0 ? (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold text-slate-500">{lang === "zh" ? "项目知识库" : "Project knowledge"}</p>
              <div className="space-y-1.5">
                {usedKnowledgeRecords.map((record) => (
                  <div key={record.id} className="rounded-xl bg-white px-2.5 py-2 text-[11px] leading-5 text-slate-600">
                    <span className="mr-1 font-mono text-[10px] text-slate-400">{record.runId}</span>
                    {record.findings[0]}
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {usedLinkedDocs.length > 0 ? (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold text-slate-500">{lang === "zh" ? "项目文档" : "Project documents"}</p>
              <div className="space-y-1.5">
                {usedLinkedDocs.map((doc) => (
                  <a
                    key={doc.id}
                    href={doc.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block rounded-xl bg-white px-2.5 py-2 text-[11px] leading-5 text-[#161FAD]"
                  >
                    {doc.title}
                    {doc.scope === "section" && doc.sectionTitle ? ` · ${doc.sectionTitle}` : ""}
                  </a>
                ))}
              </div>
            </div>
          ) : null}

          {ignoredCount > 0 ? (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold text-slate-500">{lang === "zh" ? "本次不用" : "Not used this time"}</p>
              <div className="flex flex-wrap gap-1.5">
                {ignoredPreferences.map((preference) => (
                  <span key={preference.id} className="rounded-full bg-white px-2.5 py-1 text-[10px] font-medium text-slate-400">
                    {preference.title}
                  </span>
                ))}
                {ignoredKnowledgeRecords.map((record) => (
                  <span key={record.id} className="rounded-full bg-white px-2.5 py-1 text-[10px] font-medium text-slate-400">
                    {lang === "zh" ? "知识库" : "Knowledge"} · {record.runId}
                  </span>
                ))}
                {ignoredLinkedDocs.map((doc) => (
                  <span key={doc.id} className="rounded-full bg-white px-2.5 py-1 text-[10px] font-medium text-slate-400">
                    {lang === "zh" ? "文档" : "Doc"} · {doc.title}
                  </span>
                ))}
                {blockedLinkedDocs.map((doc) => (
                  <span key={doc.id} className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-medium text-amber-700">
                    {lang === "zh" ? "无权限未注入" : "Blocked"} · {doc.title}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function RunningWorkspace({
  attachedInputs,
  blockedLinkedDocs,
  effectivePreferences,
  ignoredKnowledgeRecords,
  ignoredLinkedDocs,
  ignoredPreferences,
  lang,
  title,
  messages,
  reports,
  prompt,
  onDownloadReport,
  onSend,
  onSaveContent,
  onSelectContent,
  onOpenResourceDialog,
  onOpenUploadDialog,
  onPromptChange,
  onRemoveAttachedInput,
  onSaveReportToProject,
  onContinueRun,
  onViewResults,
  steps,
  usedKnowledgeRecords,
  usedLinkedDocs,
  workflowCompleted,
  compact = false,
  kind = "workflow",
}: {
  attachedInputs: AttachedInput[];
  blockedLinkedDocs: ProjectLinkedDoc[];
  effectivePreferences: AgentPreference[];
  ignoredKnowledgeRecords: ProjectKnowledgeRecord[];
  ignoredLinkedDocs: ProjectLinkedDoc[];
  ignoredPreferences: AgentPreference[];
  lang: Lang;
  title: LocalizedText;
  messages: RunningMessage[];
  reports: RunReport[];
  prompt: string;
  onDownloadReport: (report: RunReport) => void;
  onSend: (latest: string) => void;
  onSaveContent: (content: string) => void;
  onSelectContent: (content: string) => void;
  onOpenResourceDialog: () => void;
  onOpenUploadDialog: () => void;
  onPromptChange: (value: string) => void;
  onRemoveAttachedInput: (id: string) => void;
  onSaveReportToProject: (report: RunReport) => void;
  onContinueRun: () => void;
  onViewResults: () => void;
  steps: PlanStep[];
  usedKnowledgeRecords: ProjectKnowledgeRecord[];
  usedLinkedDocs: ProjectLinkedDoc[];
  workflowCompleted: boolean;
  compact?: boolean;
  kind?: ScenarioKind;
}) {
  const text = copy[lang];
  const currentRunningStep = steps.find((step) => step.status === "running");
  const [parametersOpen, setParametersOpen] = useState(false);
  const [planConfirmed, setPlanConfirmed] = useState(false);
  const [thresholdApplied, setThresholdApplied] = useState(false);
  const [recoveryFixed, setRecoveryFixed] = useState(false);
  const [existingResultsViewed, setExistingResultsViewed] = useState(false);
  const [selectedReport, setSelectedReport] = useState<RunReport | null>(null);
  const [expandedReasoningKeys, setExpandedReasoningKeys] = useState<string[]>([]);
  const [taskNotificationsMuted, setTaskNotificationsMuted] = useState(false);
  const [activeJumpIndex, setActiveJumpIndex] = useState(0);
  const [streamFollowUpReady, setStreamFollowUpReady] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const messageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const visibleMessages = useMemo(
    () => (kind === "stream" && !streamFollowUpReady ? messages.slice(0, 2) : messages),
    [kind, messages, streamFollowUpReady],
  );

  useEffect(() => {
    setParametersOpen(false);
    setPlanConfirmed(false);
    setThresholdApplied(false);
    setRecoveryFixed(false);
    setExistingResultsViewed(false);
    setSelectedReport(null);
    setExpandedReasoningKeys([]);
    setTaskNotificationsMuted(false);
    setActiveJumpIndex(0);
    setStreamFollowUpReady(false);
  }, [messages]);

  useEffect(() => {
    const root = scrollRef.current;
    if (!root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((left, right) => right.intersectionRatio - left.intersectionRatio);
        const index = Number(visible[0]?.target.getAttribute("data-msg-index"));
        if (!Number.isNaN(index)) {
          setActiveJumpIndex(index);
        }
      },
      { root, threshold: [0.3, 0.6, 0.9] },
    );

    messageRefs.current.forEach((node) => {
      if (node) observer.observe(node);
    });

    return () => observer.disconnect();
  }, [visibleMessages]);

  const jumpToMessage = (index: number) => {
    setActiveJumpIndex(index);
    messageRefs.current[index]?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const toggleReasoning = (key: string) => {
    setExpandedReasoningKeys((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
  };

  const initialReasoningSteps = [
    l("用户目标为预测双抗内化活性，任务类型归类为结构特征驱动的回归建模。", "The user goal is internalization prediction, classified as structure-feature-driven regression modeling."),
    l("检测到输入包含 PDB 与 CSV，优先安排结构解析、特征计算和特征矩阵构建。", "PDB and CSV inputs were detected, so structure parsing, feature calculation, and matrix construction are prioritized."),
    l("结合项目偏好与历史知识库记录，优先保留 CDR_hydrophobicity 并弱化低贡献特征。", "Project preferences and knowledge records suggest keeping CDR_hydrophobicity and downweighting low-contribution features."),
  ];
  const finalReasoningSteps = [
    l("已汇总各步骤输出文件、模型评估指标和特征重要性结果。", "Outputs, model metrics, and feature importance results were consolidated across steps."),
    l("GBM 在当前数据集上表现更稳定，因此被放在推荐配置前列。", "GBM performed more stably on this dataset, so it is ranked high in the recommended configurations."),
    l("根据项目知识库规则，关键结论将沉淀为项目知识记录，供后续任务检索。", "Key conclusions will be saved as project knowledge records for future retrieval."),
  ];

  const renderReasoningBlock = (key: string, steps: LocalizedText[]) => {
    const expanded = expandedReasoningKeys.includes(key);
    return (
      <div className="mb-3 rounded-[16px] border border-blue-100 bg-blue-50/70">
        <button
          onClick={() => toggleReasoning(key)}
          className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left"
        >
          <span className="text-[12px] font-semibold text-[#161FAD]">{lang === "zh" ? "查看推理过程" : "View reasoning"}</span>
          <ChevronDown className={`h-3.5 w-3.5 text-[#161FAD] transition ${expanded ? "rotate-180" : ""}`} />
        </button>
        {expanded ? (
          <ol className="space-y-2 border-t border-blue-100/70 px-3 py-3">
            {steps.map((step, index) => (
              <li key={`${key}-${index}`} className="flex gap-2 text-[12px] leading-5 text-blue-900">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[10px] font-semibold text-[#161FAD]">
                  {index + 1}
                </span>
                <span>{pick(lang, step)}</span>
              </li>
            ))}
          </ol>
        ) : null}
      </div>
    );
  };

  const handleAgentDemoAction = (action: AgentDemoAction) => {
    if (action === "confirm-run") {
      setPlanConfirmed(true);
      onContinueRun();
      return;
    }

    if (action === "adjust-params") {
      setParametersOpen((current) => !current);
      return;
    }

    if (action === "continue-label") {
      setThresholdApplied(false);
      onContinueRun();
      return;
    }

    if (action === "adjust-threshold") {
      setThresholdApplied(true);
      onContinueRun();
      return;
    }

    if (action === "fix-retry") {
      setRecoveryFixed(true);
      onContinueRun();
      return;
    }

    if (action === "view-results") {
      setExistingResultsViewed(true);
      onViewResults();
      return;
    }

    if (action === "interpret-files") {
      onPromptChange(
        lang === "zh"
          ? "请读取并解读 feature_filtering_result.csv 和 importance_analysis_result.csv，告诉我哪些特征最重要、哪些应该剔除。"
          : "Please read and interpret feature_filtering_result.csv and importance_analysis_result.csv, and tell me which features matter most and which should be removed.",
      );
      onViewResults();
      return;
    }

    if (action === "rerun-ml") {
      onPromptChange(
        lang === "zh"
          ? "请基于筛选后的精简特征集，重新运行 ML 回归分析。"
          : "Please rerun ML regression analysis on the filtered compact feature set.",
      );
      onContinueRun();
      return;
    }

    if (action === "explain-top-features") {
      onPromptChange(
        lang === "zh"
          ? "请对 Top 重要特征进行生物学意义解读，并分析它们与内吞机制的关联。"
          : "Please explain the biological meaning of the top features and how they relate to internalization.",
      );
      return;
    }

    setSelectedReport(reports[0] ?? null);
  };

  return (
    <section className="flex h-full min-h-0 flex-col rounded-[24px] border border-white/70 bg-white/84 shadow-[0_16px_40px_rgba(15,23,42,0.045)] backdrop-blur">
      <div className={`border-b border-slate-200/80 ${compact ? "px-4 py-4" : "px-6 py-5"}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-semibold text-[#070261]">{pick(lang, title)}</h2>
            {taskNotificationsMuted ? (
              <p className="mt-1 text-[11px] text-slate-400">
                {lang === "zh" ? "本任务的人工确认、失败、完成提醒已关闭。" : "HITL, failure, and completion notifications are muted for this task."}
              </p>
            ) : null}
          </div>
          <button
            onClick={() => setTaskNotificationsMuted((current) => !current)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition ${
              taskNotificationsMuted
                ? "border-slate-200 bg-slate-100 text-slate-500 hover:bg-slate-200"
                : "border-blue-100 bg-blue-50 text-[#161FAD] hover:bg-blue-100"
            }`}
            title={
              taskNotificationsMuted
                ? lang === "zh" ? "开启当前任务通知" : "Enable notifications for this task"
                : lang === "zh" ? "关闭当前任务全部通知" : "Mute all notifications for this task"
            }
          >
            <Bell className="h-3.5 w-3.5" />
            {taskNotificationsMuted ? (lang === "zh" ? "已勿扰" : "Muted") : (lang === "zh" ? "本任务勿扰" : "Mute task")}
          </button>
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
      <div
        ref={scrollRef}
        onMouseUp={() => {
          const selection = window.getSelection();
          if (selection?.anchorNode && scrollRef.current?.contains(selection.anchorNode) && selection.toString().trim()) onSelectContent(selection.toString());
        }}
        className={`h-full overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden ${
          compact ? "px-4 py-4 pr-10" : "px-6 py-6 pr-12"
        }`}
      >
        <div className="space-y-4 pb-1">
          {kind === "chat" || kind === "stream"
            ? visibleMessages.map((message, index) => {
                const isUser = message.role === "user";
                return (
                  <div
                    key={`${message.role}-${index}`}
                    id={`conversation-msg-${index}`}
                    data-msg-index={index}
                    ref={(node) => {
                      messageRefs.current[index] = node;
                    }}
                    className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                  >
                    {isUser ? (
                      <div className="max-w-[72%] rounded-2xl bg-[#E8F1FF] px-4 py-3 text-[13px] leading-6 text-slate-800">
                        {pick(lang, message.content)}
                      </div>
                    ) : kind === "stream" ? (
                      <StreamingAgentTurn
                        lang={lang}
                        scrollRef={scrollRef}
                        variant={message.streamVariant ?? "log"}
                        onComplete={index === 1 ? () => setStreamFollowUpReady(true) : undefined}
                      />
                    ) : (
                      <div className="group w-full max-w-[760px]">
                        <div className="mb-2 flex items-center gap-2">
                          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[linear-gradient(135deg,#161FAD_0%,#848CFE_100%)] text-white">
                            <Bot className="h-3.5 w-3.5" />
                          </div>
                          <span className="text-[13px] font-semibold text-[#161FAD]">Ailux Agent</span>
                        </div>
                        <div className="pl-8 text-[13px] leading-7 text-slate-700">
                          {renderRichText(pick(lang, message.content))}
                        </div>
                        {message.rateable ? (
                          <div className="pl-8">
                            <ReportRating
                              lang={lang}
                              variant="chat"
                              dimensionSet="chat"
                              targetId={`chat-reply-${index}`}
                              timestamp={message.timestamp ? pick(lang, message.timestamp) : message.time}
                              duration={message.duration ? pick(lang, message.duration) : lang === "zh" ? "数秒" : "a few seconds"}
                              copyText={pick(lang, message.content)}
                            />
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>
                );
              })
            : messages.map((message, index) => {
            const isUser = message.role === "user";
            return (
              <div
                key={`${message.role}-${index}`}
                id={`conversation-msg-${index}`}
                data-msg-index={index}
                ref={(node) => {
                  messageRefs.current[index] = node;
                }}
                className={`flex ${isUser ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[72%] rounded-[22px] border px-4 py-4 text-[13px] leading-6 shadow-[0_10px_28px_rgba(15,23,42,0.04)] ${
                    isUser
                      ? "border-[rgba(23,36,216,0.12)] bg-[linear-gradient(135deg,#161FAD_0%,#2C36F4_100%)] text-white"
                      : "border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  {!isUser ? (
                    <div className="mb-2 flex items-center gap-2">
                      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#161FAD_0%,#848CFE_100%)] text-white shadow-[0_3px_8px_rgba(22,31,173,0.2)]">
                        <Bot className="h-3.5 w-3.5" />
                      </div>
                      <span className="text-[11px] font-semibold text-[#161FAD]">Ailux Agent</span>
                    </div>
                  ) : null}
                  {!isUser && index === 1 ? renderReasoningBlock("initial-plan", initialReasoningSteps) : null}
                  {!isUser && index === 1 && !message.card && messages[1]?.card !== "plan-confirm" ? (
                    <div className="rounded-[18px] border border-slate-200/90 bg-[linear-gradient(180deg,rgba(248,250,255,0.96),rgba(255,255,255,0.98))] px-4 py-3.5 shadow-[0_8px_24px_rgba(15,23,42,0.035)]">
                      <p className="text-[13px] font-semibold leading-6 text-[#0B1454]">{pick(lang, firstReplyIntro)}</p>
                      <div className="mt-3 space-y-2.5 text-[12px] leading-5 text-slate-700">
                        <p className="text-[12px] font-semibold tracking-[0.02em] text-[#161FAD]">{pick(lang, firstReplyPlanTitle)}</p>
                        {firstReplySections.map((section, sectionIndex) => (
                          <div key={`${pick(lang, section.title)}-${sectionIndex}`} className="flex items-start gap-2.5">
                            <span className="mt-[2px] inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[rgba(23,36,216,0.08)] text-[10px] font-bold text-[#161FAD]">
                              {sectionIndex + 1}
                            </span>
                            <p className="min-w-0 text-[12px] leading-5 text-slate-600">
                              <span className="mr-1.5 font-semibold text-[#0B1454]">{pick(lang, section.title)}</span>
                              <span>{pick(lang, section.body)}</span>
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="whitespace-pre-line">{pick(lang, message.content)}</p>
                  )}
                  {!isUser && message.card ? (
                    <AgentDemoCard
                      card={message.card}
                      lang={lang}
                      onAction={handleAgentDemoAction}
                      parametersOpen={parametersOpen}
                      planConfirmed={planConfirmed}
                      thresholdApplied={thresholdApplied}
                      recoveryFixed={recoveryFixed}
                      existingResultsViewed={existingResultsViewed}
                    />
                  ) : null}
                  <p className={`mt-3 text-[10px] ${isUser ? "text-white/75" : "text-slate-400"}`}>{message.time}</p>
                  {!isUser && <button onClick={() => onSaveContent(pick(lang, message.content))} className="mt-2 flex items-center gap-1.5 text-[11px] text-[#161FAD] hover:underline"><Save className="h-3 w-3" />{lang === "zh" ? "保存为 Skill" : "Save as Skill"}</button>}
                  {!isUser && index === 1 && !message.card && !workflowCompleted && messages[1]?.card !== "plan-confirm" ? (
                    <div className="mt-3 rounded-[16px] border border-[rgba(255,201,151,0.38)] bg-[rgba(255,201,151,0.16)] px-3 py-2.5 text-[#8a5216]">
                      <div className="flex items-start gap-2">
                        <CircleDashed className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />
                        <div>
                          <p className="text-[11px] font-semibold">{text.workflowRunningLabel}</p>
                          <p className="mt-1 text-[11px] leading-5 text-[#8a5216]">
                            {currentRunningStep
                              ? `${pick(lang, currentRunningStep.title)} · ${pick(lang, currentRunningStep.detail)}`
                              : text.workflowRunningFallback}
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}

          {workflowCompleted && kind !== "chat" && kind !== "stream" ? (
            <div className="flex justify-start">
              <article className="group w-full max-w-[980px] rounded-[24px] border border-slate-200 bg-white px-4 py-4 text-slate-700 shadow-[0_14px_34px_rgba(15,23,42,0.06)] sm:px-5">
                <div className="mb-2 flex items-center gap-2">
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#161FAD_0%,#848CFE_100%)] text-white shadow-[0_3px_8px_rgba(22,31,173,0.2)]">
                    <Bot className="h-3.5 w-3.5" />
                  </div>
                  <span className="text-[11px] font-semibold text-[#161FAD]">Ailux Agent</span>
                </div>
                {renderReasoningBlock("final-summary", finalReasoningSteps)}
                <p className="text-[14px] font-semibold text-[#070261]">{text.finalSummaryTitle}</p>
                <p className="mt-3 text-[13px] leading-6 text-slate-700">{text.finalSummaryBody}</p>
                <img
                  src={MODEL_RANKING_IMAGE_URL}
                  alt={lang === "zh" ? "模型排名表格" : "Model ranking table"}
                  className="mt-4 block h-auto w-full rounded-[16px]"
                />
                <p className="mt-4 text-[13px] leading-6 text-slate-600">{text.finalSummaryOutcome}</p>
                <button
                  onClick={() => setSelectedReport(reports[0] ?? null)}
                  className="mt-4 rounded-xl bg-[#161FAD] px-3.5 py-2 text-[12px] font-medium text-white transition hover:bg-[#1724D8]"
                >
                  {lang === "zh" ? "查看最终报告详情" : "View final report"}
                </button>
                <ReportRating
                  lang={lang}
                  targetId={`final-summary-${reports[0]?.id ?? "default"}`}
                  timestamp={lang === "zh" ? "6月26日 18:31" : "Jun 26, 18:31"}
                  duration={lang === "zh" ? "1分55秒" : "1m 55s"}
                  copyText={[text.finalSummaryTitle, text.finalSummaryBody, text.finalSummaryOutcome].join("\n\n")}
                />
              </article>
            </div>
          ) : null}

          {kind === "chat" || kind === "stream" ? null : (
            <UsedContextSummary
              blockedLinkedDocs={blockedLinkedDocs}
              effectivePreferences={effectivePreferences}
              ignoredKnowledgeRecords={ignoredKnowledgeRecords}
              ignoredLinkedDocs={ignoredLinkedDocs}
              ignoredPreferences={ignoredPreferences}
              lang={lang}
              usedKnowledgeRecords={usedKnowledgeRecords}
              usedLinkedDocs={usedLinkedDocs}
            />
          )}
        </div>
      </div>
      <div className="absolute right-4 top-1/2 z-20 flex -translate-y-1/2 flex-col items-end gap-0.5">
        {visibleMessages.map((message, index) => {
          const active = index === activeJumpIndex;
          const preview = pick(lang, message.content).replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
          return (
            <button
              key={`jump-bar-${index}`}
              type="button"
              data-testid={`jump-bar-${index}`}
              onClick={() => jumpToMessage(index)}
              aria-label={lang === "zh" ? `跳转到：${preview}` : `Jump to: ${preview}`}
              title={preview}
              className="group flex items-center justify-end py-1"
            >
              <span
                className={`block h-[2px] rounded-full transition-all ${
                  active ? "w-5 bg-slate-800" : "w-2.5 bg-slate-300 group-hover:w-4 group-hover:bg-slate-500"
                }`}
              />
            </button>
          );
        })}
      </div>
      </div>
      <div className={`shrink-0 border-t border-slate-100 bg-white/90 ${compact ? "px-4 py-3" : "px-6 py-3"}`}>
        <div className="rounded-[18px] border border-slate-200 bg-slate-50/90 px-3 py-2.5">
          <textarea
            value={prompt}
            onChange={(event) => onPromptChange(event.target.value)}
            className="min-h-[40px] w-full resize-none border-0 bg-transparent text-[13px] leading-5 outline-none placeholder:text-slate-400"
            placeholder={text.runningPlaceholder}
          />
          <AttachedContextChips items={attachedInputs} lang={lang} onRemove={onRemoveAttachedInput} />
          <div className="mt-2 flex items-center justify-between gap-3 border-t border-slate-200 pt-2">
            <div className="flex items-center gap-1.5 text-slate-500">
              <button
                onClick={onOpenUploadDialog}
                className="rounded-xl p-1.5 transition hover:bg-white hover:text-[#161FAD]"
                title={text.uploadFile}
              >
                <Upload className="h-4 w-4" />
              </button>
              <button
                onClick={onOpenResourceDialog}
                className="rounded-xl p-1.5 transition hover:bg-white hover:text-[#161FAD]"
                title={text.resourceReference}
              >
                <AtSign className="h-4 w-4" />
              </button>
            </div>
            <Button disabled={!prompt.trim()} onClick={() => onSend(pick(lang, [...visibleMessages].reverse().find(message => message.role !== "user")?.content ?? l("", "")))} className="h-8 rounded-xl bg-[#161FAD] px-3.5 text-[12px] text-white hover:bg-[#1724D8]">
              {text.send}
              <SendHorizonal className="ml-1.5 h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>
      <ReportDrawer
        lang={lang}
        report={selectedReport}
        onDownloadReport={onDownloadReport}
        onOpenChange={(open) => !open && setSelectedReport(null)}
        onSaveReportToProject={onSaveReportToProject}
      />
    </section>
  );
}

function FilePreviewDrawer({
  lang,
  file,
  onOpenChange,
  onDownloadFile,
  onSaveFileToProject,
}: {
  lang: Lang;
  file: ResultFile | null;
  onOpenChange: (open: boolean) => void;
  onDownloadFile: (file: ResultFile) => void;
  onSaveFileToProject: (file: ResultFile) => void;
}) {
  const text = copy[lang];
  const selectedFile = file;

  return (
    <Sheet open={Boolean(selectedFile)} onOpenChange={onOpenChange}>
      <SheetContent side="right" showOverlay={false} className="w-[min(760px,92vw)] gap-0 overflow-hidden border-l border-slate-200 bg-[#f8faff] p-0 sm:max-w-none">
        {selectedFile ? (
          <>
            <SheetHeader className="border-b border-slate-200 bg-white/92 px-5 py-5">
              <div className="flex items-start justify-between gap-4 pr-8">
                <div className="min-w-0">
                  <SheetTitle className="truncate text-[17px] font-semibold text-[#070261]">{selectedFile.name}</SheetTitle>
                  <SheetDescription className="mt-1 text-[12px] leading-5 text-slate-500">
                    {pick(lang, selectedFile.step)} · {pick(lang, selectedFile.meta)}
                  </SheetDescription>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button
                    variant="outline"
                    onClick={() => onSaveFileToProject(selectedFile)}
                    className="h-8 rounded-xl border-slate-200 bg-white px-3 text-[12px] text-slate-600 hover:bg-slate-50"
                  >
                    <Save className="mr-1.5 h-4 w-4" />
                    {text.save}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => onDownloadFile(selectedFile)}
                    className="h-8 rounded-xl border-slate-200 bg-white px-3 text-[12px] text-slate-600 hover:bg-slate-50"
                  >
                    <ArrowDownToLine className="mr-1.5 h-4 w-4" />
                    {text.downloadFile}
                  </Button>
                </div>
              </div>
            </SheetHeader>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
              <>
                {selectedFile.type === "pdb" ? (
                  <PdbViewer lang={lang} pdbText={demoPdbContent} />
                ) : selectedFile.id === "feature-importance-plot" ? (
                  <div className="space-y-4">
                    <div className="rounded-[18px] border border-slate-200 bg-[linear-gradient(180deg,rgba(248,250,255,0.98),rgba(236,241,255,0.95))] p-4">
                      <p className="text-[12px] font-medium text-slate-700">{lang === "zh" ? "结果说明" : "Result description"}</p>
                      <p className="mt-3 text-[12px] leading-6 text-slate-600">
                        {lang === "zh"
                          ? "这是单个feature和实验特征之间的关系散点图。"
                          : "This scatter plot shows the relationship between a single feature and the experimental feature."}
                      </p>
                    </div>
                    <div className="overflow-hidden rounded-[18px] border border-slate-200 bg-white p-3">
                      <img
                        src={FEATURE_SCATTER_IMAGE_URL}
                        alt={lang === "zh" ? "单个特征与实验特征关系散点图" : "Scatter plot of a single feature against experimental measurements"}
                        className="h-auto w-full rounded-[12px] object-contain"
                      />
                    </div>
                  </div>
                ) : selectedFile.type === "csv" ? (
                  <div className="overflow-hidden rounded-[18px] border border-slate-200">
                    <div className="overflow-x-auto">
                      <table className="min-w-full border-collapse text-left text-[12px]">
                        <thead>
                          <tr className="bg-slate-50 text-slate-500">
                            {["sample_id", "KD_arm1_nM", "KD_arm2_nM", "antibody_format", "epitope_pos_A", "epitope_pos_B"].map((head) => (
                              <th key={head} className="border-b border-slate-200 px-3 py-2.5 font-medium">
                                {head}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {datasetPreviewRows.map((row, index) => (
                            <tr key={`${row[0]}-${index}`} className="even:bg-slate-50/60">
                              {row.map((cell) => (
                                <td key={`${row[0]}-${cell}`} className="border-b border-slate-100 px-3 py-2.5 text-slate-700">
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="bg-slate-50/70 px-3 py-2 text-[11px] text-slate-400">{text.tableFooter}</div>
                  </div>
                ) : selectedFile.type === "json" ? (
                  <div className="rounded-[18px] border border-slate-200 bg-[#0f172a] p-4 font-mono text-[12px] leading-6 text-slate-200">
                    <p>{`{`}</p>
                    <p className="pl-4">"best_model": "XGBoost",</p>
                    <p className="pl-4">"top_features": ["target_colocalization", "KD_arm1_nM", "linker_flexibility"],</p>
                    <p className="pl-4">"r2": 0.72,</p>
                    <p className="pl-4">"rmse": 0.106</p>
                    <p>{`}`}</p>
                  </div>
                ) : selectedFile.type === "xlsx" ? (
                  <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
                    <div className="rounded-[18px] border border-slate-200 bg-slate-50/80 p-4">
                      <p className="text-[12px] font-medium text-slate-700">{text.modelSummary}</p>
                      <div className="mt-4 space-y-3">
                        {[
                          ["XGBoost", "R² 0.72", "RMSE 0.106"],
                          ["Random Forest", "R² 0.69", "RMSE 0.118"],
                          ["SVM", "R² 0.64", "RMSE 0.131"],
                        ].map(([name, score, error]) => (
                          <div key={name} className="flex items-center justify-between rounded-[16px] border border-slate-100 bg-white px-3 py-3">
                            <p className="text-[12px] font-medium text-slate-700">{name}</p>
                            <div className="text-right">
                              <p className="text-[11px] text-slate-500">{score}</p>
                              <p className="text-[11px] text-slate-400">{error}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="rounded-[18px] border border-slate-200 bg-[linear-gradient(180deg,rgba(248,250,255,0.98),rgba(236,241,255,0.95))] p-4">
                      <p className="text-[12px] font-medium text-slate-700">{text.conclusion}</p>
                      <p className="mt-3 text-[12px] leading-6 text-slate-600">{text.conclusionBody}</p>
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
                    <div className="rounded-[18px] border border-slate-200 bg-[linear-gradient(180deg,rgba(244,247,255,1)_0%,rgba(255,255,255,1)_100%)] p-5">
                      <div className="flex items-end gap-3">
                        {[48, 78, 66, 92, 57, 86].map((height, index) => (
                          <div key={`${height}-${index}`} className="flex flex-1 flex-col items-center gap-2">
                            <div
                              className="w-full rounded-t-[12px] bg-[linear-gradient(180deg,#161FAD_0%,#848CFE_100%)]"
                              style={{ height }}
                            />
                            <span className="text-[10px] text-slate-400">F{index + 1}</span>
                          </div>
                        ))}
                      </div>
                      <p className="mt-4 text-[11px] text-slate-400">{text.chartCaption}</p>
                    </div>
                    <div className="rounded-[18px] border border-slate-200 bg-slate-50/80 p-4">
                      <p className="text-[12px] font-medium text-slate-700">{text.imageSummary}</p>
                      <ul className="mt-3 space-y-3 text-[12px] leading-6 text-slate-600">
                        {text.imageSummaryBullets.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </>
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function historyStepIconClass(status: StepStatus) {
  if (status === "done") return "border-[rgba(23,36,216,0.12)] bg-[rgba(23,36,216,0.08)] text-[#161FAD]";
  if (status === "running") return "border-[rgba(255,201,151,0.45)] bg-[rgba(255,201,151,0.2)] text-[#8a5216]";
  if (status === "failed") return "border-red-200 bg-red-50 text-red-600";
  return "border-slate-200 bg-slate-100 text-slate-500";
}

function attemptToneClass(tone: HistoryAttempt["tone"]) {
  if (tone === "completed") return "bg-emerald-50 text-emerald-700";
  if (tone === "failed") return "bg-red-50 text-red-600";
  if (tone === "modified") return "bg-[rgba(23,36,216,0.08)] text-[#161FAD]";
  if (tone === "resumed") return "bg-amber-50 text-amber-700";
  return "bg-[rgba(255,201,151,0.2)] text-[#8a5216]";
}

function reportBadgeClass(tone: ReportSection["tone"]) {
  if (tone === "success") return "bg-emerald-50 text-emerald-700";
  if (tone === "warning") return "bg-amber-50 text-amber-700";
  return "bg-[rgba(23,36,216,0.08)] text-[#161FAD]";
}

function ReportDrawer({
  lang,
  onDownloadReport,
  onOpenChange,
  onSaveReportToProject,
  report,
}: {
  lang: Lang;
  onDownloadReport: (report: RunReport) => void;
  onOpenChange: (open: boolean) => void;
  onSaveReportToProject: (report: RunReport) => void;
  report: RunReport | null;
}) {
  const text = copy[lang];

  return (
    <Sheet open={Boolean(report)} onOpenChange={onOpenChange}>
      <SheetContent side="right" showOverlay={false} className="w-[min(960px,96vw)] gap-0 overflow-hidden border-l border-slate-200 bg-[#f8faff] p-0 sm:max-w-none">
        {report ? (
          <>
            <SheetHeader className="border-b border-slate-200 bg-white/92 px-5 py-5">
              <div className="flex items-start justify-between gap-4 pr-8">
                <div className="min-w-0">
                  <SheetTitle className="text-[17px] font-semibold text-[#070261]">{pick(lang, report.title)}</SheetTitle>
                  <SheetDescription className="text-[12px] leading-5 text-slate-500">
                    {report.fileName} · {pick(lang, report.generatedAt)}
                  </SheetDescription>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button
                    variant="outline"
                    onClick={() => onSaveReportToProject(report)}
                    className="h-8 rounded-xl border-slate-200 bg-white px-3 text-[12px] text-slate-600 hover:bg-slate-50"
                  >
                    <Save className="mr-1.5 h-4 w-4" />
                    {text.save}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => onDownloadReport(report)}
                    className="h-8 rounded-xl border-slate-200 bg-white px-3 text-[12px] text-slate-600 hover:bg-slate-50"
                  >
                    <ArrowDownToLine className="mr-1.5 h-4 w-4" />
                    {text.download}
                  </Button>
                </div>
              </div>
            </SheetHeader>

            <div className="flex min-h-0 flex-1 gap-4 overflow-hidden px-5 py-5">
              <aside className="hidden w-[150px] shrink-0 border-r border-slate-100 pr-3 md:block">
                <div className="sticky top-0 space-y-1">
                  {report.sections.map((section) => (
                    <a
                      key={section.id}
                      href={`#${report.id}-${section.id}`}
                      className="block rounded-xl px-3 py-2 text-left text-[12px] font-medium text-slate-500 transition hover:bg-slate-50 hover:text-[#161FAD]"
                    >
                      {pick(lang, section.shortLabel)}
                    </a>
                  ))}
                </div>
              </aside>

              <div className="min-w-0 flex-1 overflow-y-auto pr-1">
                <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-amber-900">{text.reportReaderHint}</p>
                      <p className="mt-1 text-xs leading-5 text-amber-800">{text.reportReaderBody}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-amber-700">
                      {lang === "zh" ? "模型受限" : "Limited"}
                    </span>
                  </div>
                </div>

                <div className="space-y-4">
                  {report.sections.map((section) => (
                    <section
                      key={section.id}
                      id={`${report.id}-${section.id}`}
                      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_8px_24px_rgba(15,23,42,0.035)]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{pick(lang, section.title)}</p>
                          <p className="mt-1 text-xs leading-5 text-slate-500">{pick(lang, section.summary)}</p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${reportBadgeClass(section.tone)}`}>
                          {section.badge}
                        </span>
                      </div>

                      <div className="mt-4 grid gap-3">
                        {section.items.map((item) => (
                          <div key={`${section.id}-${pick(lang, item.label)}`} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-medium text-slate-700">{pick(lang, item.label)}</span>
                              <code className="rounded bg-white px-1.5 py-0.5 text-[10px] text-slate-500">{item.value}</code>
                            </div>
                            <p className="mt-1 text-xs leading-5 text-slate-600">{pick(lang, item.detail)}</p>
                          </div>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              </div>
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function ReportsPanelContent({
  lang,
  onDownloadReport,
  onSaveReportToProject,
  reports,
}: {
  lang: Lang;
  onDownloadReport: (report: RunReport) => void;
  onSaveReportToProject: (report: RunReport) => void;
  reports: RunReport[];
}) {
  const text = copy[lang];
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const selectedReport = reports.find((report) => report.id === selectedReportId) ?? null;

  return (
    <>
      <div className="space-y-3">
        {reports.map((report) => (
          <div
            key={report.id}
            className="group flex items-start gap-3 rounded-[18px] border border-slate-100 bg-slate-50/90 px-3 py-3 text-left transition hover:border-[rgba(23,36,216,0.14)] hover:bg-white"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[rgba(23,36,216,0.08)] text-[#161FAD]">
              <FileText className="h-4 w-4" />
            </div>
            <button onClick={() => setSelectedReportId(report.id)} className="min-w-0 flex-1 text-left">
              <p className="truncate text-[13px] font-semibold text-slate-800">{pick(lang, report.title)}</p>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">{report.fileName}</p>
              <p className="mt-2 text-[11px] leading-5 text-slate-500">{pick(lang, report.summary)}</p>
              <span className="mt-2 inline-flex rounded-xl px-2 py-1 text-[11px] font-medium text-[#161FAD] transition group-hover:bg-[rgba(23,36,216,0.06)]">
                {text.viewReport}
              </span>
            </button>
            <div className="flex shrink-0 gap-1 opacity-0 transition group-hover:opacity-100">
              <button
                onClick={() => onDownloadReport(report)}
                className="rounded-xl p-2 text-slate-400 transition hover:bg-white hover:text-[#161FAD]"
                aria-label={`${text.download} ${report.fileName}`}
              >
                <ArrowDownToLine className="h-4 w-4" />
              </button>
              <button
                onClick={() => onSaveReportToProject(report)}
                className="rounded-xl p-2 text-slate-400 transition hover:bg-white hover:text-[#161FAD]"
                aria-label={`${text.saveToProjectData} ${report.fileName}`}
              >
                <Save className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <ReportDrawer
        lang={lang}
        report={selectedReport}
        onDownloadReport={onDownloadReport}
        onOpenChange={(open) => !open && setSelectedReportId(null)}
        onSaveReportToProject={onSaveReportToProject}
      />
    </>
  );
}

function HistoryRunDetail({
  expandedStepId,
  lang,
  run,
  setExpandedStepId,
}: {
  expandedStepId: string;
  lang: Lang;
  run: HistoryRunItem;
  setExpandedStepId: (id: string) => void;
}) {
  const text = copy[lang];
  const report = runReports.find((item) => item.runId === run.id) ?? null;
  const [activeDetailTab, setActiveDetailTab] = useState<"plan" | "files" | "monitor" | "report">("plan");

  return (
    <div className="space-y-3">
      <div className="inline-flex rounded-2xl border border-slate-200 bg-slate-50 p-1">
        {[
          { id: "plan" as const, label: "Plan" },
          { id: "files" as const, label: "Files" },
          { id: "report" as const, label: "Report" },
          { id: "monitor" as const, label: "Monitor" },
        ].map((tab) => {
          const active = activeDetailTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveDetailTab(tab.id)}
              className={`rounded-xl px-3.5 py-2 text-[12px] font-medium transition ${
                active ? "bg-white text-[#161FAD] shadow-[0_6px_16px_rgba(15,23,42,0.06)]" : "text-slate-500 hover:text-slate-700"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeDetailTab === "plan" ? (
        <div className="rounded-[20px] border border-slate-100 bg-white p-3.5 shadow-[0_10px_28px_rgba(15,23,42,0.04)]">
          <div>
          <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-slate-400">{text.historySteps}</p>
          <div className="space-y-2.5">
            {run.planSteps.map((step) => {
              const expanded = expandedStepId === step.id;
              return (
                <article key={step.id} className="rounded-[18px] border border-slate-100 bg-slate-50/90 p-3">
                  <button onClick={() => setExpandedStepId(expanded ? "" : step.id)} className="flex w-full items-start gap-3 text-left">
                    <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${historyStepIconClass(step.status)}`}>
                      {step.status === "done" ? <CheckCircle2 className="h-4 w-4" /> : <CircleDashed className="h-4 w-4" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-[12px] font-semibold text-slate-800">{pick(lang, step.title)}</p>
                        <span className="text-[10px] text-slate-400">{step.duration}</span>
                      </div>
                      <p className="mt-1 text-[11px] leading-5 text-slate-500">{pick(lang, step.description)}</p>
                    </div>
                    <ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-slate-400 transition ${expanded ? "rotate-180" : ""}`} />
                  </button>

                  {expanded ? (
                    <div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
                      <div className="flex items-center justify-between gap-2">
                        <code className="rounded bg-white px-2 py-1 text-[10px] text-slate-500">{step.toolName}</code>
                        <span className="rounded-full bg-white px-2 py-1 text-[10px] text-slate-500">{step.attempts.length} attempts</span>
                      </div>
                      <div className="grid gap-2">
                        <div className="rounded-[14px] bg-white px-3 py-2">
                          <p className="text-[11px] font-semibold text-slate-700">{text.inputs}</p>
                          <p className="mt-1 text-[11px] leading-5 text-slate-500">{step.inputs.join(" · ")}</p>
                        </div>
                        <div className="rounded-[14px] bg-white px-3 py-2">
                          <p className="text-[11px] font-semibold text-slate-700">{text.outputs}</p>
                          <p className="mt-1 text-[11px] leading-5 text-slate-500">{step.outputs.join(" · ")}</p>
                        </div>
                      </div>
                      <div className="space-y-2">
                        {step.attempts.map((attempt) => (
                          <div key={attempt.id} className="rounded-[14px] border border-slate-100 bg-white px-3 py-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-medium text-slate-700">{attempt.label}</span>
                              <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${attemptToneClass(attempt.tone)}`}>{attempt.tone}</span>
                            </div>
                            <p className="mt-1 text-[11px] leading-4 text-slate-500">{pick(lang, attempt.detail)}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
          </div>

          <div className="mt-4">
            <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-slate-400">{text.historyLogs}</p>
            <div className="space-y-2">
              {run.logs.map((log) => (
                <div key={`${log.time}-${log.event}`} className="rounded-[14px] bg-slate-50/90 px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-medium text-slate-600">{log.event}</span>
                    <span className="text-[10px] text-slate-400">{log.time}</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-4 text-slate-500">{pick(lang, log.message)}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : activeDetailTab === "files" ? (
        <div className="rounded-[20px] border border-slate-100 bg-white p-3.5 shadow-[0_10px_28px_rgba(15,23,42,0.04)]">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-[13px] font-semibold text-[#070261]">{text.historyFiles}</p>
              <p className="mt-1 text-[11px] text-slate-400">
                {run.files.length} {text.filesCount}
              </p>
            </div>
          </div>
          <div className="space-y-2">
            {run.files.map((file) => (
              <div key={file.name} className="flex items-center gap-3 rounded-[16px] border border-slate-100 bg-slate-50/90 px-3 py-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[rgba(23,36,216,0.08)] text-[#161FAD]">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[12px] font-medium text-slate-800">{file.name}</p>
                  <p className="mt-0.5 text-[10px] text-slate-400">{pick(lang, file.meta)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : activeDetailTab === "monitor" ? (
        <div className="rounded-[20px] border border-slate-100 bg-white p-3.5 shadow-[0_10px_28px_rgba(15,23,42,0.04)]">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-[13px] font-semibold text-[#070261]">{text.monitorTitle}</p>
              <p className="mt-1 text-[11px] text-slate-400">{run.id}</p>
            </div>
            <span className="rounded-full bg-slate-50 px-2.5 py-1 text-[10px] font-medium text-slate-500">{run.status}</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-[14px] bg-slate-50/90 px-3 py-2.5">
              <p className="text-[11px] text-slate-400">{text.monitorSubmittedAt}</p>
              <p className="mt-1 text-[12px] font-medium text-slate-700">{pick(lang, run.startedAt)}</p>
            </div>
            <div className="rounded-[14px] bg-slate-50/90 px-3 py-2.5">
              <p className="text-[11px] text-slate-400">{text.monitorCompletedAt}</p>
              <p className="mt-1 text-[12px] font-medium text-slate-700">{pick(lang, run.completedAt)}</p>
            </div>
          </div>
          <div className="mt-3 space-y-2">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-slate-400">{text.historyLogs}</p>
            {run.logs.map((log) => (
              <div key={`${log.time}-${log.event}`} className="rounded-[14px] border border-slate-100 bg-slate-50/90 px-3 py-2.5">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[10px] text-slate-500">{log.event}</span>
                  <span className="font-mono text-[10px] text-slate-400">{log.time}</span>
                </div>
                <p className="text-[11px] leading-5 text-slate-600">{pick(lang, log.message)}</p>
              </div>
            ))}
          </div>
          <div className="mt-3 rounded-[16px] bg-slate-950 px-3 py-3">
            <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">{lang === "zh" ? "原始日志预览" : "Raw log preview"}</p>
            <pre className="max-h-[180px] overflow-y-auto whitespace-pre-wrap break-words font-mono text-[10px] leading-5 text-slate-100">{run.logs.map((log) => `${log.time} [${log.event}] ${pick(lang, log.message)}`).join("\n")}</pre>
          </div>
        </div>
      ) : (
        <div className="rounded-[20px] border border-slate-100 bg-white p-3.5 shadow-[0_10px_28px_rgba(15,23,42,0.04)]">
          {report ? (
            <div className="space-y-3">
              <div className="rounded-[18px] border border-slate-100 bg-slate-50/90 px-3.5 py-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[rgba(23,36,216,0.08)] text-[#161FAD]">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-[#070261]">{pick(lang, report.title)}</p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-400">{report.fileName}</p>
                    <p className="mt-2 text-[11px] leading-5 text-slate-500">{pick(lang, report.summary)}</p>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                {report.sections.map((section) => (
                  <section key={section.id} className="rounded-[16px] border border-slate-100 bg-slate-50/70 px-3.5 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[12px] font-semibold text-slate-800">{pick(lang, section.title)}</p>
                        <p className="mt-1 text-[11px] leading-5 text-slate-500">{pick(lang, section.summary)}</p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${reportBadgeClass(section.tone)}`}>
                        {section.badge}
                      </span>
                    </div>
                  </section>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-[18px] border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center text-[13px] text-slate-400">
              {lang === "zh" ? "当前快照暂无报告" : "No report for this snapshot"}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function HistoryPanelContent({ lang }: { lang: Lang }) {
  const text = copy[lang];
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [expandedStepId, setExpandedStepId] = useState(historyRunItems[0]?.planSteps[0]?.id ?? "");
  const selectedRun = historyRunItems.find((run) => run.id === selectedRunId) ?? null;

  const handleOpenRun = (run: HistoryRunItem) => {
    setSelectedRunId(run.id);
    setExpandedStepId(run.planSteps[0]?.id ?? "");
  };

  return (
    <>
      <div className="space-y-3">
        {historyRunItems.map((run) => (
          <button
            key={run.id}
            onClick={() => handleOpenRun(run)}
            className="w-full rounded-[18px] border border-slate-100 bg-slate-50/90 p-3.5 text-left transition hover:border-[rgba(23,36,216,0.14)] hover:bg-white hover:shadow-[0_10px_28px_rgba(23,36,216,0.06)]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-slate-800">{pick(lang, run.title)}</p>
              </div>
            </div>
            <p className="mt-2 text-[11px] leading-5 text-slate-500">{pick(lang, run.reason)}</p>
            <div className="mt-3 flex items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1 text-slate-400">
                <Clock3 className="h-3.5 w-3.5" />
                {pick(lang, run.time)}
              </span>
              <span className="font-medium text-[#161FAD]">{lang === "zh" ? "查看快照 →" : "View snapshot →"}</span>
            </div>
          </button>
        ))}
      </div>

      <Sheet open={Boolean(selectedRun)} onOpenChange={(open) => !open && setSelectedRunId(null)}>
        <SheetContent side="right" showOverlay={false} className="w-[min(760px,92vw)] gap-0 overflow-hidden border-l border-slate-200 bg-[#f8faff] p-0 sm:max-w-none">
          {selectedRun ? (
            <>
              <SheetHeader className="border-b border-slate-200 bg-white/90 px-5 py-5">
                <SheetTitle className="pr-8 text-[17px] font-semibold text-[#070261]">{pick(lang, selectedRun.title)}</SheetTitle>
                <SheetDescription className="text-[12px] text-slate-500">
                  {pick(lang, selectedRun.time)}
                </SheetDescription>
              </SheetHeader>
              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
                <HistoryRunDetail key={selectedRun.id} expandedStepId={expandedStepId} lang={lang} run={selectedRun} setExpandedStepId={setExpandedStepId} />
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  );
}

function flowNodeClass(status: StepStatus) {
  if (status === "done") return "border-emerald-300 bg-emerald-50/90 shadow-[0_8px_18px_rgba(16,185,129,0.08)]";
  if (status === "running") return "border-[#161FAD]/35 bg-[rgba(23,36,216,0.08)] shadow-[0_14px_30px_rgba(23,36,216,0.16)]";
  return "border-slate-200 bg-white/92 shadow-[0_8px_18px_rgba(15,23,42,0.035)]";
}

function flowEdgeColor(status: StepStatus) {
  if (status === "done") return "#34d399";
  if (status === "running") return "#161FAD";
  return "#cbd5e1";
}

function flowStatusLabel(status: StepStatus, text: typeof copy.zh | typeof copy.en) {
  if (status === "done") return text.statusDone;
  if (status === "running") return text.statusRunning;
  return text.statusWaiting;
}

function getFlowDisplayStatus(steps: PlanStep[], index: number): StepStatus {
  const allWaiting = steps.length > 0 && steps.every((step) => step.status === "waiting");
  if (!allWaiting) return steps[index]?.status === "failed" ? "waiting" : steps[index]?.status ?? "waiting";
  if (index === 0) return "done";
  if (index === 1) return "running";
  return "waiting";
}

type FlowNodePosition = {
  left: number;
  top: number;
};

const FLOW_NODE_WIDTH = 258;
const FLOW_NODE_HEIGHT = 86;
const FLOW_CANVAS_WIDTH = 560;
const FLOW_NODE_TITLES = [
  "step-01: PRODIGY 特征计算 - 提取抗体-抗原界面相互作用特征",
  "step-02: Rosetta 特征计算 - 提取结构打分与能量特征",
  "step-03: 表位-结合物特征计算 - 提取表位上下文描述符",
  "step-04: 双抗组合特征生成 - 将两个单抗臂的特征合并为双特异性抗体特征",
  "step-05: 特征相关性分析 - 筛选冗余特征并指导模型选择",
  "step-06: ML 回归建模 - 训练与评估双抗内吞功能预测模型",
];

function getFlowNodePositions(stepCount: number): FlowNodePosition[] {
  const center = 151;
  const leftBranch = 56;
  const verticalGap = 124;

  return Array.from({ length: stepCount }, (_, index) => {
    if (stepCount >= 5 && index === 3) {
      return { left: leftBranch, top: 34 + index * verticalGap };
    }

    return { left: center, top: 34 + index * verticalGap };
  });
}

function getFlowEdges(stepCount: number) {
  const sequentialEdges = Array.from({ length: Math.max(stepCount - 1, 0) }, (_, index) => ({
    from: index,
    to: index + 1,
    dashed: false,
  }));

  if (stepCount < 5) return sequentialEdges;

  return [
    ...sequentialEdges,
    { from: 2, to: 4, dashed: true },
    ...(stepCount > 5 ? [{ from: 2, to: 5, dashed: true }] : []),
  ];
}

function buildFlowPath(from: FlowNodePosition, to: FlowNodePosition) {
  const startX = from.left + FLOW_NODE_WIDTH / 2;
  const startY = from.top + FLOW_NODE_HEIGHT;
  const endX = to.left + FLOW_NODE_WIDTH / 2;
  const endY = to.top;
  const midY = startY + Math.max((endY - startY) / 2, 28);

  return `M ${startX} ${startY} C ${startX} ${midY}, ${endX} ${midY}, ${endX} ${endY}`;
}

function WorkflowFlowDrawer({
  lang,
  onOpenChange,
  open,
  steps,
  onSaveSkill,
}: {
  lang: Lang;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  steps: PlanStep[];
  onSaveSkill: () => void;
}) {
  const text = copy[lang];
  const runningStepId = steps.find((step) => step.status === "running")?.id;
  const nodePositions = getFlowNodePositions(steps.length);
  const flowEdges = getFlowEdges(steps.length);
  const canvasHeight = (nodePositions.at(-1)?.top ?? 34) + FLOW_NODE_HEIGHT + 48;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" showOverlay={false} className="w-[min(720px,96vw)] gap-0 overflow-hidden border-l border-slate-200 bg-[#f8faff] p-0 sm:max-w-none">
        <SheetHeader className="border-b border-slate-200 bg-white/92 px-5 py-5">
          <SheetTitle className="flex items-center gap-2 text-[17px] font-semibold text-[#070261]">
            <GitBranch className="h-4 w-4 text-[#161FAD]" />
            {text.flowGraphTitle}
          </SheetTitle>
          <button onClick={() => { onOpenChange(false); onSaveSkill(); }} className="mt-2 flex w-fit items-center gap-1.5 rounded-lg border border-[#161FAD]/15 bg-white px-3 py-2 text-[12px] text-[#161FAD]"><Save className="h-3.5 w-3.5" />{lang === "zh" ? "保存为 Skill" : "Save as Skill"}</button>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          <div className="overflow-x-auto rounded-[24px] border border-slate-200 bg-[linear-gradient(180deg,#ffffff_0%,#f2f6ff_100%)] px-4 py-5">
            <div
              className="relative mx-auto"
              style={{ width: FLOW_CANVAS_WIDTH, height: canvasHeight }}
            >
              <div
                className="absolute inset-0 opacity-[0.35]"
                style={{
                  backgroundImage:
                    "linear-gradient(rgba(148,163,184,0.22) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.22) 1px, transparent 1px)",
                  backgroundSize: "20px 20px",
                }}
              />

              <svg className="absolute inset-0 z-10" width={FLOW_CANVAS_WIDTH} height={canvasHeight} viewBox={`0 0 ${FLOW_CANVAS_WIDTH} ${canvasHeight}`}>
                <defs>
                  <marker id="flow-arrow" markerHeight="8" markerWidth="8" orient="auto" refX="7" refY="4">
                    <path d="M 0 0 L 8 4 L 0 8 z" fill="#64748b" />
                  </marker>
                </defs>
                {flowEdges.map((edge) => {
                  const from = nodePositions[edge.from];
                  const to = nodePositions[edge.to];
                  if (!from || !to) return null;
                  const status = getFlowDisplayStatus(steps, edge.from);
                  return (
                    <path
                      key={`${edge.from}-${edge.to}-${edge.dashed ? "dashed" : "solid"}`}
                      d={buildFlowPath(from, to)}
                      fill="none"
                      markerEnd="url(#flow-arrow)"
                      stroke={flowEdgeColor(status)}
                      strokeDasharray={edge.dashed ? "4 5" : undefined}
                      strokeLinecap="round"
                      strokeWidth={edge.dashed ? 1.3 : 1.6}
                    />
                  );
                })}
              </svg>

              {steps.map((step, index) => {
                const position = nodePositions[index];
                const displayStatus = getFlowDisplayStatus(steps, index);
                const isRunning = step.id === runningStepId || displayStatus === "running";
                const statusLabel = flowStatusLabel(displayStatus, text);
                return (
                  <article
                    key={step.id}
                    className={`absolute z-20 rounded-[12px] border px-5 py-4 text-center transition ${flowNodeClass(displayStatus)} ${
                      isRunning ? "ring-4 ring-[rgba(23,36,216,0.08)]" : ""
                    }`}
                    style={{ left: position.left, top: position.top, width: FLOW_NODE_WIDTH, minHeight: FLOW_NODE_HEIGHT }}
                  >
                    <p className="line-clamp-2 text-[12px] font-semibold leading-[1.65] text-slate-800">
                      {FLOW_NODE_TITLES[index] ?? `${step.id}: ${pick(lang, step.title)}`}
                    </p>
                    <div className="mt-2.5 flex items-center justify-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: flowEdgeColor(displayStatus) }} />
                        {statusLabel}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function getStepLogTitle(step: PlanStep, lang: Lang) {
  if (step.status === "running") return lang === "zh" ? "实时日志" : "Live logs";
  if (step.status === "failed") return lang === "zh" ? "异常日志" : "Error logs";
  if (step.status === "done") return lang === "zh" ? "结果日志" : "Result logs";
  return lang === "zh" ? "节点日志" : "Step logs";
}

function buildStepLogText(step: PlanStep, lang: Lang) {
  const stepName = pick(lang, step.title);
  const message = step.status === "done" ? pick(lang, step.summary) : step.status === "running" ? pick(lang, step.detail) : pick(lang, step.waiting);
  const stepKey = step.id.replace(/[^a-zA-Z0-9-]/g, "_");

  if (step.status === "waiting") {
    return `2026-07-01 11:10:49.764017 [INFO] STEP(${stepKey}): ${stepName} registered, status=WAITING.
2026-07-01 11:10:49.764021 [INFO] STEP(${stepKey}): Waiting for upstream dependency.
2026-07-01 11:10:49.764025 [INFO] STEP(${stepKey}): ${message}`;
  }

  if (step.status === "failed") {
    return `2026-07-01 11:26:21.600029 [ERROR] STEP(${stepKey}): ${stepName} status=FAILED.
2026-07-01 11:26:21.599941 [ERROR] STEP(${stepKey}): Job.run() return code is not 0.
2026-07-01 11:26:21.599885 [ERROR] STEP(${stepKey}): ${message}
2026-07-01 11:26:21.599765 [INFO] STEP(${stepKey}): Failure package generated for project-team triage.`;
  }

  if (step.status === "running") {
    return `2026-07-01 11:22:31.217138 [INFO] STEP(${stepKey}): ${stepName} status=RUNNING.
2026-07-01 11:22:33.096825 [INFO] STEP(${stepKey}): ${message}
2026-07-01 11:22:45.210395 [INFO] STEP(${stepKey}): Streaming live logs ...
2026-07-01 11:23:10.539006 [INFO] STEP(${stepKey}): Resource heartbeat received, queue=priority, gpu=1.`;
  }

  return `2026-07-01 11:26:17.786537 [INFO] STEP(${stepKey}): ${stepName} output archived.
2026-07-01 11:26:20.539006 [INFO] STEP(${stepKey}): ${message}
2026-07-01 11:26:21.026030 [INFO] STEP(${stepKey}): Result files archived to ./saveto/results.
2026-07-01 11:26:21.287585 [INFO] STEP(${stepKey}): Step now status=SUCCESS. Cost: ${step.duration}.`;
}

function formatMonitorTime(date: Date, lang: Lang) {
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  const hour = `${date.getHours()}`.padStart(2, "0");
  const minute = `${date.getMinutes()}`.padStart(2, "0");
  const second = `${date.getSeconds()}`.padStart(2, "0");
  if (lang === "zh") return `${month}-${day} ${hour}:${minute}:${second}`;
  return `Jun ${day} ${hour}:${minute}:${second}`;
}

function getStepTiming(step: PlanStep, index: number, lang: Lang) {
  if (step.status === "waiting") {
    return { start: "-", end: "-" };
  }

  const start = new Date(2026, 5, 26, 14, 36 + index * 2, 2 + index * 8);
  const durationSeconds = Number.parseInt(step.duration, 10) || 0;
  const end = new Date(start.getTime() + durationSeconds * 1000);

  return {
    start: formatMonitorTime(start, lang),
    end: step.status === "done" || step.status === "failed" ? formatMonitorTime(end, lang) : "-",
  };
}

const stepExecutionModels: LocalizedText[] = [
  l("Ailux BioFM-7B Internalization", "Ailux BioFM-7B Internalization"),
  l("StructureFold-Multimer v3.2", "StructureFold-Multimer v3.2"),
  l("Rosetta-X FeatureMiner", "Rosetta-X FeatureMiner"),
  l("Ailux FeatureRank GBM", "Ailux FeatureRank GBM"),
  l("LightGBM-Antibody Regressor", "LightGBM-Antibody Regressor"),
  l("Ailux ReportSynth v1.8", "Ailux ReportSynth v1.8"),
];

function getStepExecutionMeta(step: PlanStep, index: number, lang: Lang) {
  const timing = getStepTiming(step, index, lang);
  const handleSeed = step.id.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(-6).padStart(6, "0");

  return {
    ...timing,
    modelName: pick(lang, stepExecutionModels[index % stepExecutionModels.length]),
    handleId: `hdl-${handleSeed}-${String(index + 1).padStart(3, "0")}`,
  };
}

function StepLogDialog({
  lang,
  step,
  stepIndex,
  open,
  onOpenChange,
}: {
  lang: Lang;
  step: PlanStep | null;
  stepIndex: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!step) return null;

  const meta = getStepExecutionMeta(step, stepIndex, lang);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(760px,88vh)] max-h-[88vh] flex-col overflow-hidden rounded-[24px] border-white/70 bg-white p-0 shadow-[0_24px_80px_rgba(15,23,42,0.18)] sm:max-w-[980px]">
        <DialogHeader className="border-b border-slate-100 px-5 py-4">
          <DialogTitle className="text-[15px] font-semibold text-[#070261]">{pick(lang, step.title)}</DialogTitle>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col p-5">
          <div className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-[14px] border border-slate-100 bg-white px-3 py-2">
              <p className="text-[11px] text-slate-400">{lang === "zh" ? "开始时间" : "Start time"}</p>
              <p className="mt-1 text-[12px] font-semibold text-slate-700">{meta.start}</p>
            </div>
            <div className="rounded-[14px] border border-slate-100 bg-white px-3 py-2">
              <p className="text-[11px] text-slate-400">{lang === "zh" ? "结束时间" : "End time"}</p>
              <p className="mt-1 text-[12px] font-semibold text-slate-700">{meta.end}</p>
            </div>
            <div className="rounded-[14px] border border-slate-100 bg-white px-3 py-2">
              <p className="text-[11px] text-slate-400">{lang === "zh" ? "模型名称" : "Model"}</p>
              <p className="mt-1 truncate text-[12px] font-semibold text-slate-700" title={meta.modelName}>{meta.modelName}</p>
            </div>
            <div className="rounded-[14px] border border-slate-100 bg-white px-3 py-2">
              <p className="text-[11px] text-slate-400">{lang === "zh" ? "Handle 号" : "Handle"}</p>
              <p className="mt-1 truncate font-mono text-[12px] font-semibold text-slate-700" title={meta.handleId}>{meta.handleId}</p>
            </div>
          </div>
          <p className="mb-2 text-[12px] font-semibold text-slate-700">{getStepLogTitle(step, lang)}</p>
          <pre className="min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap break-words rounded-[18px] bg-slate-950 px-4 py-4 font-mono text-[10px] leading-5 text-slate-100">{buildStepLogText(step, lang)}</pre>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function MonitorPanelContent({
  lang,
  steps,
  onOpenDispatchMonitor,
}: {
  lang: Lang;
  steps: PlanStep[];
  onOpenDispatchMonitor: (status?: DispatchStatusFilter, scope?: DispatchScope) => void;
}) {
  const text = copy[lang];
  const [selectedStepLog, setSelectedStepLog] = useState<{ step: PlanStep; index: number } | null>(null);
  const doneCount = steps.filter((step) => step.status === "done").length;
  const runningStep = steps.find((step) => step.status === "running");
  const failedStep = steps.find((step) => step.status === "failed");
  const completed = steps.length > 0 && doneCount === steps.length;
  const taskId = "run-20260626-dll3-003";
  const taskStatusKey: NonNullable<HistoryTask["status"]> = failedStep
    ? "failed"
    : completed
      ? "success"
      : runningStep
        ? "running"
        : "queued";
  const taskStatusLabel: Record<NonNullable<HistoryTask["status"]>, string> = {
    queued: text.monitorTaskStatusQueued,
    running: text.monitorTaskStatusRunning,
    success: text.monitorTaskStatusSuccess,
    failed: text.monitorTaskStatusFailed,
    cancelled: text.monitorTaskStatusCancelled,
  };
  const taskStatusClass = taskStatusMeta[taskStatusKey].className;
  const handleCopyTaskId = () => {
    void navigator.clipboard?.writeText(taskId);
    toast.success(text.monitorTaskIdCopied);
  };

  return (
    <div className="space-y-4">
      <TaskCancellation lang={lang} />

      <div className="rounded-[18px] border border-[#e8edfc] bg-white px-4 py-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-[13px] font-semibold text-slate-700">{lang === "zh" ? "节点日志" : "Step logs"}</p>
          <div className="flex items-center gap-3 text-[11px] text-[#5266b2]"><span>{doneCount}/{steps.length}</span><button onClick={() => toast.success(lang === "zh" ? "节点状态已刷新" : "Node states refreshed")} className="inline-flex items-center gap-1"><RefreshCw className="h-3.5 w-3.5" />{lang === "zh" ? "刷新" : "Refresh"}</button></div>
        </div>
        <div className="mb-3">
          <MonitorFlowGraph lang={lang}
            nodes={steps.map((step, index) => ({ id: step.id, title: pick(lang, step.title), status: step.status, model: getStepExecutionMeta(step, index, lang).modelName, detail: pick(lang, step.detail), ...getStepTiming(step, index, lang), onLog: () => setSelectedStepLog({ step, index }) }))}
            edges={steps.some(step => step.dependsOn !== undefined)
              ? steps.flatMap(step => (step.dependsOn ?? []).map(from => ({ from, to: step.id })))
              : getFlowEdges(steps.length).map(edge => ({ from: steps[edge.from].id, to: steps[edge.to].id, dashed: edge.dashed }))}
          />
        </div>
        <div className="space-y-2">
          {steps.map((step, index) => {
            const style = statusStyles[step.status];
            const iconDone = step.status === "done";
            const timing = getStepTiming(step, index, lang);
            return (
              <div key={step.id} className="rounded-[14px] bg-[#f5f8fc] px-3 py-3">
                <div className="flex items-center gap-3">
                  <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${style.icon}`}>
                    {iconDone ? <CheckCircle2 className="h-3.5 w-3.5" /> : <CircleDashed className="h-3.5 w-3.5" />}
                  </div>
                  <p className="min-w-0 flex-1 truncate text-[12px] font-medium text-slate-700">{["moe", "prodigy", "rosetta", "PAL", "PAL", "PAL"][index % 6]}</p>
                  <button
                    onClick={() => setSelectedStepLog({ step, index })}
                    title={lang === "zh" ? "查看节点详情" : "View step details"}
                    aria-label={lang === "zh" ? "查看节点详情" : "View step details"}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition hover:border-[rgba(23,36,216,0.18)] hover:text-[#161FAD]"
                  >
                    <FileText className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 pl-10 text-[12px]">
                  <div className="rounded-xl bg-white px-2.5 py-1.5">
                    <p className="text-slate-400">{lang === "zh" ? "开始时间" : "Start"}</p>
                    <p className="mt-0.5 whitespace-nowrap font-medium text-slate-600">{timing.start}</p>
                  </div>
                  <div className="rounded-xl bg-white px-2.5 py-1.5">
                    <p className="text-slate-400">{lang === "zh" ? "结束时间" : "End"}</p>
                    <p className="mt-0.5 whitespace-nowrap font-medium text-slate-600">{timing.end}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <StepLogDialog
        lang={lang}
        step={selectedStepLog?.step ?? null}
        stepIndex={selectedStepLog?.index ?? 0}
        open={Boolean(selectedStepLog)}
        onOpenChange={(open) => !open && setSelectedStepLog(null)}
      />

      {failedStep ? (
        <div className="rounded-[18px] border border-red-100 bg-red-50 px-4 py-4">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 text-red-500" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-red-700">{lang === "zh" ? "发现异常" : "Exception detected"}</p>
              <p className="mt-1 text-[12px] leading-5 text-red-600">{pick(lang, failedStep.detail)}</p>
              <button
                onClick={() => toast.success(text.monitorFeedbackSent)}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-[12px] font-medium text-red-600 transition hover:bg-red-100"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {text.monitorFeedback}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function DispatchMonitorPage({
  lang,
  scope,
  statusFilter,
  taskTitle,
  onBack,
  onScopeChange,
  onStatusFilterChange,
}: {
  lang: Lang;
  scope: DispatchScope;
  statusFilter: DispatchStatusFilter;
  taskTitle: LocalizedText;
  onBack: () => void;
  onScopeChange: (scope: DispatchScope) => void;
  onStatusFilterChange: (status: DispatchStatusFilter) => void;
}) {
  const [query, setQuery] = useState("");
  const scopedJobs = getDispatchJobsForScope(scope);
  const summary = getDispatchSummary(scopedJobs);
  const normalizedQuery = query.trim().toLowerCase();
  const visibleJobs = scopedJobs.filter((job) => {
    const statusMatch = statusFilter === "all" || job.status === statusFilter;
    const queryMatch =
      !normalizedQuery ||
      `${job.model} ${job.name} ${job.runLabel} ${job.status} ${job.gpuModel}`.toLowerCase().includes(normalizedQuery);
    return statusMatch && queryMatch;
  });

  return (
    <section className="flex h-full min-h-0 flex-col rounded-[24px] border border-white/70 bg-white/90 shadow-[0_16px_40px_rgba(15,23,42,0.045)] backdrop-blur">
      <div className="shrink-0 border-b border-slate-100 px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <button
              onClick={onBack}
              className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-500 transition hover:border-[rgba(23,36,216,0.18)] hover:text-[#161FAD]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {lang === "zh" ? "返回工作台" : "Back to workspace"}
            </button>
            <p className="text-[18px] font-semibold text-[#070261]">{lang === "zh" ? "调度任务监控" : "Dispatch job monitor"}</p>
            <p className="mt-1 text-[12px] leading-5 text-slate-500">
              {lang === "zh" ? "来自 Ailux Agent" : "From Ailux Agent"} · {pick(lang, taskTitle)} · Run #3
            </p>
          </div>
          <div className="rounded-[18px] border border-blue-100 bg-blue-50/60 px-4 py-3 text-right">
            <p className="text-[11px] font-medium text-blue-700">{lang === "zh" ? "当前过滤结果" : "Current filter"}</p>
            <p className="mt-1 text-[13px] font-semibold text-[#161FAD]">{formatDispatchSummary(lang, summary)}</p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-2xl border border-slate-200 bg-slate-50 p-1">
            {[
              { id: "run" as DispatchScope, label: lang === "zh" ? "本轮 Run" : "This run" },
              { id: "conversation" as DispatchScope, label: lang === "zh" ? "整个对话" : "Conversation" },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => onScopeChange(item.id)}
                className={`rounded-xl px-3 py-1.5 text-[12px] font-medium transition ${
                  scope === item.id ? "bg-white text-[#161FAD] shadow-[0_6px_16px_rgba(15,23,42,0.06)]" : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(event) => onStatusFilterChange(event.target.value as DispatchStatusFilter)}
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-[12px] text-slate-600 outline-none transition focus:border-[rgba(23,36,216,0.35)]"
            >
              <option value="all">{lang === "zh" ? "全部状态" : "All status"}</option>
              <option value="running">{lang === "zh" ? "运行中" : "Running"}</option>
              <option value="error">{lang === "zh" ? "失败" : "Error"}</option>
              <option value="done">{lang === "zh" ? "完成" : "Done"}</option>
              <option value="queued">{lang === "zh" ? "排队中" : "Queued"}</option>
            </select>
            <label className="flex h-9 min-w-[220px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-slate-400 transition focus-within:border-[rgba(23,36,216,0.35)]">
              <Search className="h-3.5 w-3.5" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={lang === "zh" ? "搜索模型或作业名称" : "Search model or job"}
                className="min-w-0 flex-1 bg-transparent text-[12px] text-slate-700 outline-none placeholder:text-slate-300"
              />
            </label>
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto px-5 py-4">
        {visibleJobs.length === 0 ? (
          <div className="rounded-[20px] border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
            <p className="text-[14px] font-semibold text-slate-700">
              {scopedJobs.length === 0
                ? lang === "zh" ? "当前对话尚未提交调度任务" : "No dispatch jobs submitted in this conversation"
                : lang === "zh" ? "没有匹配的调度作业" : "No matching dispatch jobs"}
            </p>
            <p className="mt-2 text-[12px] text-slate-400">{lang === "zh" ? "调整状态或搜索条件后再试。" : "Try another status or search term."}</p>
          </div>
        ) : (
          <div className="min-w-[980px] overflow-hidden rounded-[20px] border border-slate-200 bg-white">
            <div className="grid grid-cols-[70px_160px_minmax(180px,1fr)_180px_80px_82px_82px_120px_96px_90px] border-b border-slate-100 bg-slate-50/80 px-4 py-3 text-[11px] font-semibold text-slate-400">
              <span>#</span>
              <span>{lang === "zh" ? "模型" : "Model"}</span>
              <span>{lang === "zh" ? "名称" : "Name"}</span>
              <span>{lang === "zh" ? "开始 / 结束时间" : "Start / end"}</span>
              <span>{lang === "zh" ? "运行时间" : "Duration"}</span>
              <span>{lang === "zh" ? "状态" : "Status"}</span>
              <span>CPU</span>
              <span>GPU</span>
              <span>Memory</span>
              <span>{lang === "zh" ? "操作" : "Actions"}</span>
            </div>
            {visibleJobs.map((job, index) => (
              <div
                key={job.id}
                className={`grid grid-cols-[70px_160px_minmax(180px,1fr)_180px_80px_82px_82px_120px_96px_90px] items-center px-4 py-3 text-[12px] ${
                  index !== 0 ? "border-t border-slate-100" : ""
                } ${job.status === "error" ? "bg-red-50/35" : index % 2 ? "bg-slate-50/45" : "bg-white"}`}
              >
                <span className="font-mono text-[11px] text-slate-400">{index + 1}</span>
                <span className="truncate text-slate-600" title={job.model}>{job.model}</span>
                <span className="truncate font-medium text-slate-700" title={job.name}>{job.name}</span>
                <span className="text-[11px] leading-4 text-slate-500">
                  {job.startedAt}
                  <br />
                  {job.endedAt ?? "-"}
                </span>
                <span className="text-slate-500">{job.duration}</span>
                <span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${dispatchStatusMeta[job.status].className}`}>
                    {pick(lang, dispatchStatusMeta[job.status].label)}
                  </span>
                </span>
                <span className="text-slate-500">{job.cpu}</span>
                <span className="text-slate-500">{job.gpu}{job.gpuModel !== "-" ? ` · ${job.gpuModel}` : ""}</span>
                <span className="text-slate-500">{job.memory} GB</span>
                <span className="flex items-center gap-1.5 text-[#161FAD]">
                  <button
                    onClick={() => toast.message(lang === "zh" ? `打开日志：${job.name}` : `Open logs: ${job.name}`)}
                    className="rounded-lg p-1.5 transition hover:bg-blue-50"
                    title={lang === "zh" ? "日志" : "Logs"}
                  >
                    <FileText className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => toast.message(lang === "zh" ? `打开详情：${job.id}` : `Open detail: ${job.id}`)}
                    className="rounded-lg p-1.5 transition hover:bg-blue-50"
                    title={lang === "zh" ? "详情" : "Detail"}
                  >
                    <PanelRightOpen className="h-3.5 w-3.5" />
                  </button>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function SidePanel({
  lang,
  view,
  sideTab,
  effectivePreferences,
  steps,
  resultFiles,
  reports,
  selectedFileId,
  selectedFileIds,
  searchQuery,
  onSearchQueryChange,
  onSideTabChange,
  onSelectFile,
  onToggleFile,
  onToggleFiles,
  onDownloadFile,
  onDownloadReport,
  onDownloadFiles,
  onSaveFileToProject,
  onSaveFilesToProject,
  onSaveReportToProject,
  onOpenDispatchMonitor,
  onSaveCurrentFlow,
}: {
  lang: Lang;
  view: ViewMode;
  sideTab: SideTab;
  effectivePreferences: AgentPreference[];
  steps: PlanStep[];
  resultFiles: ResultFile[];
  reports: RunReport[];
  selectedFileId: string;
  selectedFileIds: string[];
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onSideTabChange: (tab: SideTab) => void;
  onSelectFile: (id: string) => void;
  onToggleFile: (id: string) => void;
  onToggleFiles: (ids: string[], checked: boolean) => void;
  onDownloadFile: (file: ResultFile) => void;
  onDownloadReport: (report: RunReport) => void;
  onDownloadFiles: (files: ResultFile[]) => void;
  onSaveFileToProject: (file: ResultFile) => void;
  onSaveFilesToProject: (files: ResultFile[]) => void;
  onSaveReportToProject: (report: RunReport) => void;
  onOpenDispatchMonitor: (status?: DispatchStatusFilter, scope?: DispatchScope) => void;
  onSaveCurrentFlow: () => void;
}) {
  const text = copy[lang];
  const showEmpty = view === "new";
  const planEmpty = showEmpty || steps.length === 0;
  const resultsEmpty = showEmpty || resultFiles.length === 0;
  const reportsEmpty = showEmpty || reports.length === 0;
  const monitorEmpty = showEmpty || steps.length === 0;
  const hideHistory = planEmpty && resultsEmpty && reportsEmpty;
  const projectPreferenceCount = effectivePreferences.filter((preference) => preference.scope === "project").length;
  const [flowOpen, setFlowOpen] = useState(false);
  const [planPreferencesOpen, setPlanPreferencesOpen] = useState(false);
  const [expandedPreviousRunIds, setExpandedPreviousRunIds] = useState<string[]>([]);
  const [selectedStepLog, setSelectedStepLog] = useState<{ step: PlanStep; index: number } | null>(null);
  const progressPercent = useMemo(() => {
    const doneCount = steps.filter((step) => step.status === "done").length;
    const hasRunning = steps.some((step) => step.status === "running");
    return Math.round(((doneCount + (hasRunning ? 0.55 : 0)) / steps.length) * 100);
  }, [steps]);

  const filteredFiles = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    if (!keyword) return resultFiles;
    return resultFiles.filter((file) => `${file.name} ${pick(lang, file.step)}`.toLowerCase().includes(keyword));
  }, [lang, resultFiles, searchQuery]);

  const groupedFiles = useMemo(() => {
    return filteredFiles.reduce<Record<string, ResultFile[]>>((acc, file) => {
      const key = pick(lang, file.step);
      if (!acc[key]) acc[key] = [];
      acc[key].push(file);
      return acc;
    }, {});
  }, [filteredFiles, lang]);

  const previousRunItems = historyRunItems.slice(1);
  const filteredPreviousRunItems = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    if (!keyword) return previousRunItems;
    return previousRunItems.filter((run) => {
      const runText = `${pick(lang, run.title)} ${pick(lang, run.reason)} ${run.files
        .map((file) => `${file.name} ${pick(lang, file.meta)}`)
        .join(" ")}`.toLowerCase();
      return runText.includes(keyword);
    });
  }, [lang, previousRunItems, searchQuery]);

  const selectableFiles = useMemo(
    () => [
      ...resultFiles,
      ...previousRunItems.flatMap((run) => run.files.map((file) => resultFileFromHistoryFile(run, file))),
    ],
    [previousRunItems, resultFiles],
  );
  const selectedFiles = useMemo(
    () => selectableFiles.filter((file) => selectedFileIds.includes(file.id)),
    [selectableFiles, selectedFileIds],
  );
  const currentRunSelected = resultFiles.length > 0 && resultFiles.every((file) => selectedFileIds.includes(file.id));

  const hasResultMatches = Object.entries(groupedFiles).length > 0 || filteredPreviousRunItems.length > 0;

  const togglePreviousRun = (runId: string) => {
    setExpandedPreviousRunIds((current) => (current.includes(runId) ? current.filter((id) => id !== runId) : [...current, runId]));
  };

  const handleToggleFileGroup = (files: ResultFile[]) => {
    const ids = files.map((file) => file.id);
    const allSelected = ids.every((id) => selectedFileIds.includes(id));
    onToggleFiles(ids, !allSelected);
  };

  return (
    <aside className="flex h-full min-h-0 flex-col rounded-[24px] border border-white/70 bg-white/84 shadow-[0_16px_40px_rgba(15,23,42,0.045)] backdrop-blur">
      <div className="border-b border-slate-200/80 px-4 py-4">
        <div className="inline-flex rounded-2xl border border-slate-200 bg-slate-50 p-1">
          {[
            { id: "plan" as SideTab, label: text.plan },
            { id: "results" as SideTab, label: text.results },
            { id: "reports" as SideTab, label: text.reports },
            { id: "monitor" as SideTab, label: text.monitor },
          ].map((tab) => {
            const active = sideTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onSideTabChange(tab.id)}
                className={`rounded-xl px-3 py-2 text-[12px] font-medium transition ${
                  active ? "bg-white text-[#161FAD] shadow-[0_6px_16px_rgba(15,23,42,0.06)]" : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {sideTab === "plan" ? (
          planEmpty ? (
            <SidePanelEmptyState kind="plan" title={text.emptyPlanTitle} />
          ) : (
            <div>
              <div className="mb-4 pt-1">
                <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>{text.overallProgress}</span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setFlowOpen(true)}
                      className="inline-flex items-center gap-1 rounded-full border border-[rgba(23,36,216,0.12)] bg-white px-2 py-1 text-[10px] font-semibold text-[#161FAD] transition hover:bg-[rgba(23,36,216,0.06)] active:scale-[0.97]"
                    >
                      <GitBranch className="h-3 w-3" />
                      {text.flowGraph}
                    </button>
                    <button
                      onClick={onSaveCurrentFlow}
                      aria-label={lang === "zh" ? "将当前流程保存为 Skill" : "Save current workflow as Skill"}
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-100 bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700 transition hover:bg-emerald-100 active:scale-[0.97]"
                    >
                      <Save className="h-3 w-3" />
                      {lang === "zh" ? "保存为 Skill" : "Save as Skill"}
                    </button>
                  </div>
                </div>
                <div className="h-2 rounded-full bg-slate-100">
                  <div
                    className="h-2 rounded-full bg-[linear-gradient(90deg,#161FAD_0%,#848CFE_68%,#FFC997_100%)]"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
              <div className="mb-4 rounded-[16px] border border-blue-100 bg-blue-50/60">
                <button
                  onClick={() => setPlanPreferencesOpen((current) => !current)}
                  className="flex w-full items-center justify-between gap-2 px-3 py-3 text-left"
                >
                  <div className="flex items-center gap-2">
                    <Brain className="h-3.5 w-3.5 text-[#161FAD]" />
                    <div>
                      <p className="text-[12px] font-semibold text-[#070261]">
                        {lang === "zh" ? "Plan 偏好引用来源" : "Preference sources"}
                      </p>
                      <p className="mt-0.5 text-[10px] leading-4 text-blue-800">
                        {lang === "zh"
                          ? `已应用 ${effectivePreferences.length} 条偏好，项目偏好优先。`
                          : `${effectivePreferences.length} preferences applied. Project preferences take priority.`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-medium text-[#161FAD]">
                      {effectivePreferences.length}
                    </span>
                    <ChevronDown className={`h-3.5 w-3.5 text-[#161FAD] transition ${planPreferencesOpen ? "rotate-180" : ""}`} />
                  </div>
                </button>
                {planPreferencesOpen ? (
                  <div className="space-y-1.5 border-t border-blue-100/70 px-3 pb-3 pt-2">
                    {effectivePreferences.slice(0, 3).map((preference) => (
                      <div key={preference.id} className="flex items-center justify-between gap-2 rounded-xl bg-white/80 px-2.5 py-1.5 text-[11px]">
                        <span className="min-w-0 truncate text-slate-700">{preference.title}</span>
                        <span className="shrink-0 rounded-full bg-slate-50 px-2 py-0.5 text-[10px] text-slate-500">
                          {preference.scope === "project" ? (lang === "zh" ? "项目" : "Project") : (lang === "zh" ? "通用" : "General")}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
              <WorkflowFlowDrawer lang={lang} open={flowOpen} steps={steps} onOpenChange={setFlowOpen} onSaveSkill={onSaveCurrentFlow} />

              <div className="space-y-3">
                {steps.map((step, index) => {
                  const style = statusStyles[step.status];
                  const iconDone = step.status === "done";
                  const message =
                    step.status === "done"
                      ? pick(lang, step.summary)
                      : step.status === "running"
                        ? pick(lang, step.detail)
                        : pick(lang, step.waiting);
                  const messageTone =
                    step.status === "running"
                      ? "text-[#8a5216]"
                      : step.status === "done"
                        ? "text-slate-500"
                        : "text-slate-400";
                  return (
                    <article key={step.id} className="group rounded-[18px] border border-slate-100 bg-slate-50/90 p-3.5">
                      <div className="flex items-start gap-3">
                        <div className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${style.icon}`}>
                          {iconDone ? <CheckCircle2 className="h-4 w-4" /> : <CircleDashed className="h-4 w-4" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-3">
                            <p className="truncate text-[13px] font-semibold text-slate-800">{pick(lang, step.title)}</p>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                onClick={() => setSelectedStepLog({ step, index })}
                                title={lang === "zh" ? "查看节点详情" : "View step details"}
                                aria-label={lang === "zh" ? "查看节点详情" : "View step details"}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 opacity-0 transition hover:border-[rgba(23,36,216,0.18)] hover:text-[#161FAD] group-hover:opacity-100"
                              >
                                <FileText className="h-3.5 w-3.5" />
                              </button>
                              <span className="text-[11px] text-slate-400">{step.duration}</span>
                            </div>
                          </div>
                          <p className={`mt-1 text-[11px] leading-5 ${messageTone}`}>{message}</p>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
              <StepLogDialog
                lang={lang}
                step={selectedStepLog?.step ?? null}
                stepIndex={selectedStepLog?.index ?? 0}
                open={Boolean(selectedStepLog)}
                onOpenChange={(open) => !open && setSelectedStepLog(null)}
              />

            </div>
          )
        ) : sideTab === "reports" ? (
          reportsEmpty ? (
            <SidePanelEmptyState kind="reports" title={text.emptyReportsTitle} />
          ) : (
            <ReportsPanelContent
              lang={lang}
              reports={reports}
              onDownloadReport={onDownloadReport}
              onSaveReportToProject={onSaveReportToProject}
            />
          )
        ) : sideTab === "monitor" ? (
          monitorEmpty ? (
            <SidePanelEmptyState kind="monitor" title={text.emptyMonitorTitle} />
          ) : (
            <MonitorPanelContent
              lang={lang}
              steps={steps}
              onOpenDispatchMonitor={onOpenDispatchMonitor}
            />
          )
        ) : resultsEmpty ? (
          <SidePanelEmptyState kind="results" title={text.emptyChatResultsTitle} />
        ) : (
          <div>
            <div className="mb-4 rounded-[18px] border border-slate-200 bg-slate-50/90 px-3 py-2.5">
              <div className="flex items-center gap-2 text-slate-400">
                <Search className="h-4 w-4" />
                <input
                  value={searchQuery}
                  onChange={(event) => onSearchQueryChange(event.target.value)}
                  className="w-full border-0 bg-transparent text-[13px] outline-none placeholder:text-slate-400"
                  placeholder={text.searchFiles}
                />
                {selectedFileIds.length > 0 ? (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="rounded-full bg-white px-2 py-1 text-[10px] font-medium text-slate-500">
                      {text.selectedCount} {selectedFileIds.length}
                    </span>
                    <button
                      onClick={() => onDownloadFiles(selectedFiles)}
                      className="inline-flex h-8 items-center gap-1 rounded-xl bg-[#161FAD] px-2.5 text-[11px] font-medium text-white transition hover:bg-[#1724D8]"
                    >
                      <ArrowDownToLine className="h-3.5 w-3.5" />
                      {text.batchDownload}
                    </button>
                    <button
                      onClick={() => onSaveFilesToProject(selectedFiles)}
                      className="inline-flex h-8 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-600 transition hover:border-[rgba(23,36,216,0.18)] hover:text-[#161FAD]"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {text.batchSave}
                    </button>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="space-y-4">
              {!hasResultMatches ? (
                <div className="rounded-[18px] border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-[12px] leading-6 text-slate-500">
                  {text.noMatchedResults}
                </div>
              ) : (
                <>
                  {Object.entries(groupedFiles).length > 0 ? (
                    <div className="rounded-[20px] border border-slate-100 bg-white p-3.5 shadow-[0_10px_28px_rgba(15,23,42,0.035)]">
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <button
                            onClick={() => handleToggleFileGroup(resultFiles)}
                            className={`group relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border transition ${
                              currentRunSelected
                                ? "border-[#161FAD]/20 bg-[#161FAD] text-white"
                                : "border-[rgba(23,36,216,0.12)] bg-[rgba(23,36,216,0.06)] text-[#161FAD] hover:bg-[#161FAD] hover:text-white"
                            }`}
                            title={currentRunSelected ? (lang === "zh" ? "取消全选当前 Run" : "Deselect current Run") : (lang === "zh" ? "全选当前 Run" : "Select current Run")}
                            aria-label={currentRunSelected ? (lang === "zh" ? "取消全选当前 Run" : "Deselect current Run") : (lang === "zh" ? "全选当前 Run" : "Select current Run")}
                          >
                            {currentRunSelected ? <CheckCircle2 className="h-4 w-4" /> : <FolderOpen className="h-4 w-4 group-hover:hidden" />}
                            {!currentRunSelected ? <CheckCircle2 className="hidden h-4 w-4 group-hover:block" /> : null}
                          </button>
                          <div className="min-w-0">
                            <p className="text-[12px] font-semibold text-[#070261]">{text.currentRun}</p>
                            <p className="text-[10px] text-slate-400">{resultFiles.length} {text.filesCount}</p>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-4">
                        {Object.entries(groupedFiles).map(([group, files]) => {
                          const groupSelected = files.length > 0 && files.every((file) => selectedFileIds.includes(file.id));
                          return (
                          <div key={group} className="group/step">
                            <div className="mb-2 flex items-center gap-2">
                              <Checkbox
                                checked={groupSelected}
                                onCheckedChange={() => handleToggleFileGroup(files)}
                                className={`transition ${groupSelected ? "opacity-100" : "opacity-0 group-hover/step:opacity-100"}`}
                                aria-label={`${text.selectFile} ${group}`}
                              />
                              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-slate-400">{group}</p>
                            </div>
                            <div className="space-y-2.5">
                              {files.map((file) => {
                                const active = selectedFileId === file.id;
                                const checked = selectedFileIds.includes(file.id);
                                return (
                                  <div
                                    key={file.id}
                                    className={`group flex items-start gap-3 rounded-[18px] border px-3 py-3 transition ${
                                      active
                                        ? "border-[rgba(23,36,216,0.14)] bg-[rgba(23,36,216,0.05)]"
                                        : "border-slate-100 bg-slate-50/90 hover:border-[rgba(23,36,216,0.14)] hover:bg-white"
                                    }`}
                                  >
                                    <Checkbox
                                      checked={checked}
                                      onCheckedChange={() => onToggleFile(file.id)}
                                      className={`mt-2 transition ${checked ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
                                      aria-label={`${text.selectFile} ${file.name}`}
                                    />
                                    <button onClick={() => onSelectFile(file.id)} className="flex min-w-0 flex-1 items-start gap-3 text-left">
                                      <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[rgba(23,36,216,0.08)] text-[#161FAD]">
                                        <ResultTypeIcon type={file.type} />
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <p className="truncate text-[13px] font-medium text-slate-800">{file.name}</p>
                                        <p className="mt-0.5 text-[10px] text-slate-400">{pick(lang, file.meta)}</p>
                                      </div>
                                    </button>
                                    <div className="flex shrink-0 gap-1 opacity-0 transition group-hover:opacity-100">
                                      <button
                                        onClick={() => onDownloadFile(file)}
                                        className="rounded-xl p-2 text-slate-400 transition hover:bg-white hover:text-[#161FAD]"
                                        aria-label={`${text.download} ${file.name}`}
                                      >
                                        <ArrowDownToLine className="h-4 w-4" />
                                      </button>
                                      <button
                                        onClick={() => onSaveFileToProject(file)}
                                        className="rounded-xl p-2 text-slate-400 transition hover:bg-white hover:text-[#161FAD]"
                                        aria-label={`${text.saveToProjectData} ${file.name}`}
                                      >
                                        <Save className="h-4 w-4" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {filteredPreviousRunItems.map((run) => {
                    const runExpanded = expandedPreviousRunIds.includes(run.id);
                    const runLabel = run.id.replace("run-", "Run #");
                    const runFiles = run.files.map((file) => resultFileFromHistoryFile(run, file));
                    const runSelected = runFiles.length > 0 && runFiles.every((file) => selectedFileIds.includes(file.id));
                    return (
                      <div key={run.id} className="rounded-[20px] border border-slate-100 bg-white p-3.5 shadow-[0_10px_28px_rgba(15,23,42,0.035)]">
                        <div className="flex w-full items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <button
                              onClick={() => handleToggleFileGroup(runFiles)}
                              className={`group relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border transition ${
                                runSelected
                                  ? "border-[#161FAD]/20 bg-[#161FAD] text-white"
                                  : "border-[rgba(23,36,216,0.12)] bg-[rgba(23,36,216,0.06)] text-[#161FAD] hover:bg-[#161FAD] hover:text-white"
                              }`}
                              title={runSelected ? (lang === "zh" ? `取消全选 ${runLabel}` : `Deselect ${runLabel}`) : (lang === "zh" ? `全选 ${runLabel}` : `Select ${runLabel}`)}
                              aria-label={runSelected ? (lang === "zh" ? `取消全选 ${runLabel}` : `Deselect ${runLabel}`) : (lang === "zh" ? `全选 ${runLabel}` : `Select ${runLabel}`)}
                            >
                              {runSelected ? <CheckCircle2 className="h-4 w-4" /> : runExpanded ? <FolderOpen className="h-4 w-4 group-hover:hidden" /> : <Folder className="h-4 w-4 group-hover:hidden" />}
                              {!runSelected ? <CheckCircle2 className="hidden h-4 w-4 group-hover:block" /> : null}
                            </button>
                            <button onClick={() => togglePreviousRun(run.id)} className="truncate text-left text-[13px] font-semibold text-[#070261]">
                              {runLabel}
                            </button>
                          </div>
                          <button onClick={() => togglePreviousRun(run.id)}>
                            <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition ${runExpanded ? "rotate-180" : ""}`} />
                          </button>
                        </div>

                        {runExpanded ? (
                          <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                            {runFiles.map((historyFile) => {
                              return (
                                <div key={historyFile.id} className="group flex items-center gap-3 rounded-[16px] border border-slate-100 bg-slate-50/90 px-3 py-2.5">
                                  <Checkbox
                                    checked={selectedFileIds.includes(historyFile.id)}
                                    onCheckedChange={() => onToggleFile(historyFile.id)}
                                    className={`transition ${selectedFileIds.includes(historyFile.id) ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
                                    aria-label={`${text.selectFile} ${historyFile.name}`}
                                  />
                                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[rgba(23,36,216,0.08)] text-[#161FAD]">
                                    <ResultTypeIcon type={historyFile.type} />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-[12px] font-medium text-slate-800">{historyFile.name}</p>
                                    <p className="mt-0.5 text-[10px] text-slate-400">{pick(lang, historyFile.meta)}</p>
                                  </div>
                                  <div className="flex shrink-0 gap-1 opacity-0 transition group-hover:opacity-100">
                                    <button
                                      onClick={() => onDownloadFile(historyFile)}
                                      className="rounded-xl p-2 text-slate-400 transition hover:bg-white hover:text-[#161FAD]"
                                      aria-label={`${text.download} ${historyFile.name}`}
                                    >
                                      <ArrowDownToLine className="h-4 w-4" />
                                    </button>
                                    <button
                                      onClick={() => onSaveFileToProject(historyFile)}
                                      className="rounded-xl p-2 text-slate-400 transition hover:bg-white hover:text-[#161FAD]"
                                      aria-label={`${text.saveToProjectData} ${historyFile.name}`}
                                    >
                                      <Save className="h-4 w-4" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {!hideHistory ? (
        <button
          onClick={() => onOpenDispatchMonitor("all", "conversation")}
          className="flex h-[52px] w-full shrink-0 items-center justify-between gap-3 border-t border-slate-200/80 bg-white/86 px-4 text-left transition hover:bg-slate-50/80"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <History className="h-4 w-4 shrink-0 text-[#161FAD]" />
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[#070261]">{text.history}</p>
              <p className="truncate text-[11px] text-slate-400">
                {lang === "zh" ? "查看整个对话的 HPC 任务" : "View HPC jobs for this conversation"}
              </p>
            </div>
          </div>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400" />
        </button>
      ) : null}
    </aside>
  );
}

export default function Home() {
  const { activeProject, addProjectDataAsset, addUserResource, agentPreferences, currentUserCanReadDocs, feishuConnected, mainView, setMainView, setResourceTab } = useProject();
  const [lang, setLang] = useState<Lang>("zh");
  const [activeView, setActiveView] = useState<ViewMode>("new");
  const [activeScenarioId, setActiveScenarioId] = useState<ScenarioId>("dll3");
  const [sideTab, setSideTab] = useState<SideTab>("plan");
  const [composerValue, setComposerValue] = useState("");
  const [revisionBase, setRevisionBase] = useState<UserResource | null>(null);
  const [selectedResource, setSelectedResource] = useState<UserResource | null>(null);
  const [resourcePreviewRequest, setResourcePreviewRequest] = useState("");
  const [selectedConversationContent, setSelectedConversationContent] = useState("");
  const [pendingConversationSkill, setPendingConversationSkill] = useState<ConversationSkillDraft | null>(null);
  useEffect(() => {
    if (mainView === "my-resources") window.history.replaceState(null, "", window.location.pathname + window.location.search + "#my-resources");
    else if (window.location.hash === "#my-resources") window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }, [mainView]);
  const [selectedFileId, setSelectedFileId] = useState<string>("");
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [userCenterTab, setUserCenterTab] = useState<"profile" | "notifications" | "usage" | "connectors">("profile");
  const [attachDialogVariant, setAttachDialogVariant] = useState<"upload" | "resource" | null>(null);
  const [attachedInputs, setAttachedInputs] = useState<AttachedInput[]>([]);
  const [pendingSaveFiles, setPendingSaveFiles] = useState<ResultFile[]>([]);
  const [saveDescription, setSaveDescription] = useState("");
  const [saveFolderName, setSaveFolderName] = useState("");
  const [ignoredPreferenceIds, setIgnoredPreferenceIds] = useState<string[]>([]);
  const [ignoredKnowledgeIds, setIgnoredKnowledgeIds] = useState<string[]>([]);
  const [adoptedDocIds, setAdoptedDocIds] = useState<string[]>([]);
  const [ignoredDocIds, setIgnoredDocIds] = useState<string[]>([]);
  const activeScenario = demoScenarios[activeScenarioId];
  const currentTaskId = "run-20260626-dll3-003";
  const [runtimeSteps, setRuntimeSteps] = useState<PlanStep[]>(() =>
    demoScenarios.dll3.steps.map((step): PlanStep => ({ ...step, status: "waiting" })),
  );
  const [workflowCompleted, setWorkflowCompleted] = useState(false);
  const menuBoundaryRef = useRef<HTMLDivElement | null>(null);
  const workflowTimerRef = useRef<number | null>(null);
  const text = copy[lang];
  const effectiveAgentPreferences = useMemo(
    () => agentPreferences.filter((preference) => preference.status === "active" && (preference.scope === "global" || preference.projectId === activeProject.id)),
    [activeProject.id, agentPreferences],
  );
  const activeAgentPreferences = useMemo(
    () => effectiveAgentPreferences.filter((preference) => !ignoredPreferenceIds.includes(preference.id)),
    [effectiveAgentPreferences, ignoredPreferenceIds],
  );
  const ignoredAgentPreferences = useMemo(
    () => effectiveAgentPreferences.filter((preference) => ignoredPreferenceIds.includes(preference.id)),
    [effectiveAgentPreferences, ignoredPreferenceIds],
  );
  const activeKnowledgeRecords = useMemo(
    () => activeProject.knowledge.filter((record) => !ignoredKnowledgeIds.includes(record.id)).slice(0, 1),
    [activeProject.knowledge, ignoredKnowledgeIds],
  );
  const ignoredKnowledgeRecords = useMemo(
    () => activeProject.knowledge.filter((record) => ignoredKnowledgeIds.includes(record.id)),
    [activeProject.knowledge, ignoredKnowledgeIds],
  );
  const usedLinkedDocs = useMemo(
    () => activeProject.linkedDocs.filter((doc) => adoptedDocIds.includes(doc.id) && feishuConnected && currentUserCanReadDocs),
    [activeProject.linkedDocs, adoptedDocIds, currentUserCanReadDocs, feishuConnected],
  );
  const blockedLinkedDocs = useMemo(
    () => activeProject.linkedDocs.filter((doc) => adoptedDocIds.includes(doc.id) && (!feishuConnected || !currentUserCanReadDocs)),
    [activeProject.linkedDocs, adoptedDocIds, currentUserCanReadDocs, feishuConnected],
  );
  const ignoredLinkedDocs = useMemo(
    () => activeProject.linkedDocs.filter((doc) => ignoredDocIds.includes(doc.id)),
    [activeProject.linkedDocs, ignoredDocIds],
  );

  useEffect(() => {
    const stored = window.localStorage.getItem("ailux-agent-lang");
    if (stored === "zh" || stored === "en") {
      setLang(stored);
    }
  }, []);

  useEffect(() => {
    window.localStorage.setItem("ailux-agent-lang", lang);
  }, [lang]);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (!menuBoundaryRef.current?.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  useEffect(() => {
    if (activeView === "new" || workflowCompleted) {
      if (workflowTimerRef.current) {
        window.clearTimeout(workflowTimerRef.current);
        workflowTimerRef.current = null;
      }
      return;
    }

    const currentStepIndex = runtimeSteps.findIndex((step) => step.status === "running");
    if (currentStepIndex === -1) return;

    workflowTimerRef.current = window.setTimeout(() => {
      const isLastStep = currentStepIndex === runtimeSteps.length - 1;
      setRuntimeSteps((current) =>
        current.map((step, index) => {
          if (index < currentStepIndex) return { ...step, status: "done" };
          if (index === currentStepIndex) return { ...step, status: "done" };
          if (!isLastStep && index === currentStepIndex + 1) return { ...step, status: "running" };
          return { ...step, status: step.status === "done" ? "done" : "waiting" };
        }),
      );

      if (isLastStep) {
        setWorkflowCompleted(true);
      }
    }, runningStepDurationsMs[currentStepIndex] ?? 1500);

    return () => {
      if (workflowTimerRef.current) {
        window.clearTimeout(workflowTimerRef.current);
        workflowTimerRef.current = null;
      }
    };
  }, [activeView, runtimeSteps, workflowCompleted]);

  const selectedFile = activeScenario.resultFiles.find((file) => file.id === selectedFileId) ?? null;

  const handlePromptPick = (prompt: RecommendedPrompt) => {
    const scenario = demoScenarios[prompt.id];
    setActiveScenarioId(prompt.id);
    setRuntimeSteps(scenario.steps.map((step): PlanStep => ({ ...step, status: "waiting" })));
    setWorkflowCompleted(false);
    setSelectedFileId("");
    setSelectedFileIds([]);
    setSearchQuery("");
    setSideTab("plan");
    setComposerValue(pick(lang, prompt.text));
    setAttachedInputs([]);
    setIgnoredPreferenceIds([]);
    setIgnoredKnowledgeIds([]);
    setAdoptedDocIds([]);
    setIgnoredDocIds([]);
  };

  const currentFlowDraft = (): ConversationSkillDraft | null => {
    if (activeView === "new" || !runtimeSteps.length) return null;
    const title = pick(lang, activeScenario.title);
    const instructions = runtimeSteps.map((step, index) => {
      const instruction = pick(lang, step.detail).replace(/^正在/, "").replace(/^Currently\s+|^Running\s+/i, "");
      return (index + 1) + ". " + pick(lang, step.title) + "\n   " + instruction;
    }).join("\n\n");
    const content = lang === "zh"
      ? "## 适用场景\n复用「" + title + "」的步骤定义。\n\n## 输入\n- {{input_files}}：本次输入文件，由调用者重新提供。\n- {{task_requirements}}：本次任务目标、约束及参数要求。\n\n## 执行步骤\n" + instructions + "\n\n## 参数与确认\n沿用流程定义中的默认设置。每次变化的文件、路径及参数由调用者提供；缺失时先询问。先确认本次计划，涉及 HPC 的步骤在提交前确认具体参数。\n\n## 输出\n按上述步骤产出本次结果与执行记录，不复用历史运行结果。\n\n## 工具依赖\n按当前步骤所引用的平台工具，在调用时核对工具标识、可用性和调用者授权；缺失时明确提示，不静默替换。"
      : "## Purpose\nReuse the steps of “" + title + "”.\n\n## Inputs\n- {{input_files}}: new files supplied by the caller.\n- {{task_requirements}}: current goals, constraints and parameters.\n\n## Steps\n" + instructions + "\n\n## Parameters and confirmation\nUse declared defaults. Request variable inputs and missing parameters from the caller. Confirm the plan and HPC parameters before submission.\n\n## Outputs\nProduce new results and execution records; do not reuse past results.\n\n## Tool dependencies\nResolve the tools referenced by these steps and check caller permissions before invocation. Report missing tools without silent substitutions.";
    return { name: title.replace(/工作流程$|流程$/, "") + (lang === "zh" ? " Skill" : " Skill"), description: lang === "zh" ? "复用「" + title + "」的 " + runtimeSteps.length + " 个步骤，调用时提供新的输入与任务要求。" : "Reuse " + runtimeSteps.length + " steps from “" + title + "” with new inputs.", content, source: lang === "zh" ? "当前会话的流程定义" : "Current conversation workflow", flow: { title, stepCount: runtimeSteps.length } };
  };
  const handleSaveCurrentFlow = () => {
    const draft = currentFlowDraft();
    if (!draft) { toast.message(lang === "zh" ? "当前会话没有可保存的流程。" : "No workflow is available in this conversation."); return; }
    setPendingConversationSkill(draft);
  };
  const handleConversationSend = (latest = "") => {
    if (isSaveSkillRequest(composerValue)) {
      const plan = runtimeSteps.map((step, index) => (index + 1) + ". " + pick(lang, step.title) + "\n" + pick(lang, step.detail)).join("\n\n");
      const parsed = conversationSkillDraft(composerValue, selectedConversationContent, latest, activeView === "new" ? "" : plan);
      if (parsed.source === "当前执行计划") {
        const flowDraft = currentFlowDraft();
        if (!flowDraft) { toast.message(lang === "zh" ? "当前会话没有可保存的流程，请先打开已有流程。" : "Open an existing workflow before saving it."); return true; }
        setPendingConversationSkill({ ...flowDraft, name: parsed.name || flowDraft.name });
      } else setPendingConversationSkill(parsed);
      return true;
    }
    return false;
  };
  const handleStart = () => {
    if (revisionBase) {
      if (!composerValue.trim()) return;
      const prepared = prepareSkillVersion(composerValue, revisionBase);
      if (prepared) setPendingConversationSkill({ ...prepared, baseResource: revisionBase, source: revisionBase.name + " · v" + skillVersion(revisionBase), changeSummary: composerValue });
      else toast.message(lang === "zh" ? "暂时无法整理修改内容，修改要求已保留。可提供“新内容：”后的完整内容再确认保存。" : "Unable to generate changes. Your request is retained; provide explicit new content to save.");
      return;
    }
    if (handleConversationSend(resourcePreviewRequest ? selectedResource?.content : "")) return;
    if (selectedResource) {
      if (!composerValue.trim()) return;
      setResourcePreviewRequest(composerValue);
      setComposerValue("");
      return;
    }
    const isLiteConversation = activeScenario.kind === "chat" || activeScenario.kind === "stream";
    setRuntimeSteps(
      isLiteConversation
        ? []
        : activeScenarioId === "a2ui"
          ? activeScenario.steps.map((step): PlanStep => ({ ...step, status: "waiting" }))
          : createRuntimeSteps(activeScenario.steps),
    );
    setWorkflowCompleted(isLiteConversation);
    setMainView("workspace");
    setActiveView("running");
    setSideTab("plan");
    setComposerValue("");
  };

  const handleContinueRun = () => {
    setWorkflowCompleted(false);
    setRuntimeSteps((current) => {
      if (current.some((step) => step.status === "running") || current.every((step) => step.status === "done")) {
        return current;
      }

      const nextIndex = current.findIndex((step) => step.status === "waiting" || step.status === "failed");
      if (nextIndex === -1) return current;

      return current.map((step, index) => (index === nextIndex ? { ...step, status: "running" } : step));
    });
  };

  const handleViewCurrentResults = () => {
    setMainView("workspace");
    setActiveView("result");
    setSideTab("results");
  };

  const handleOpenDispatchMonitor = (status: DispatchStatusFilter = "all", scope: DispatchScope = "run") => {
    const basePath = import.meta.env.BASE_URL === "/" ? "" : import.meta.env.BASE_URL.replace(/\/$/, "");
    const url = `${window.location.origin}${basePath}/dispatch-monitor/?scope=${scope}&status=${status}`;
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleNewConversation = () => {
    setRevisionBase(null);
    setSelectedConversationContent("");
    setSelectedResource(null);
    setResourcePreviewRequest("");
    if (workflowTimerRef.current) {
      window.clearTimeout(workflowTimerRef.current);
      workflowTimerRef.current = null;
    }
    setActiveScenarioId("dll3");
    setRuntimeSteps(demoScenarios.dll3.steps.map((step): PlanStep => ({ ...step, status: "waiting" })));
    setWorkflowCompleted(false);
    setMainView("workspace");
    setActiveView("new");
    setSideTab("plan");
    setComposerValue("");
    setSelectedFileId("");
    setSelectedFileIds([]);
    setSearchQuery("");
    setUserMenuOpen(false);
    setAttachedInputs([]);
    setIgnoredPreferenceIds([]);
    setIgnoredKnowledgeIds([]);
    setAdoptedDocIds([]);
    setIgnoredDocIds([]);
  };

  const handleAttachInputs = (items: AttachedInput[]) => {
    setAttachedInputs((current) => {
      const next = [...current];
      items.forEach((item) => {
        const index = next.findIndex((existing) => existing.id === item.id);
        if (index >= 0) {
          next[index] = item;
        } else {
          next.push(item);
        }
      });
      return next;
    });
    toast.success(`${text.attachedContext}: ${items.length}`);
  };

  const handleRemoveAttachedInput = (id: string) => {
    setAttachedInputs((current) => current.filter((item) => item.id !== id));
  };

  const handleSelectFile = (id: string) => {
    setSelectedFileId(id);
    setSideTab("results");
    setActiveView("result");
  };

  const handleToggleFile = (id: string) => {
    setSelectedFileIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  };

  const handleToggleFiles = (ids: string[], checked: boolean) => {
    setSelectedFileIds((current) => {
      if (checked) {
        return Array.from(new Set([...current, ...ids]));
      }

      return current.filter((id) => !ids.includes(id));
    });
  };

  const handleDownloadFile = (file: ResultFile) => {
    downloadResultFile(file, lang);
    toast.success(`${text.downloading} ${file.name}`);
  };

  const handleDownloadReport = (report: RunReport) => {
    downloadReportFile(report, lang);
    toast.success(`${text.downloading} ${report.fileName}`);
  };

  const handleDownloadFiles = (files: ResultFile[]) => {
    if (files.length === 0) {
      toast.message(text.selectBeforeExport);
      return;
    }

    files.forEach((file, index) => {
      window.setTimeout(() => downloadResultFile(file, lang), index * 120);
    });
    toast.success(`${text.downloadedFiles} ${files.length} ${text.exportedSuffix}`);
  };

  const showSaveResultToast = (result: "created" | "existing", fileName: string) => {
    if (result === "existing") {
      toast.message(`${text.alreadyInProjectData}: ${fileName}`);
      return;
    }

    toast.success(`${text.savedToProjectData}: ${fileName}`);
  };

  const buildResultSourceInfo = (description?: string) => ({
    description,
    sourceTaskName: pick(lang, activeScenario.title),
    sourceTaskId: currentTaskId,
    savedAt: new Date().toLocaleString(lang === "zh" ? "zh-CN" : "en-US", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }),
  });

  const handleSaveFileToProject = (file: ResultFile) => {
    const result = addProjectDataAsset(activeProject.id, dataAssetFromResultFile(file, buildResultSourceInfo()));
    showSaveResultToast(result, file.name);
  };

  const handleSaveReportToProject = (report: RunReport) => {
    const result = addProjectDataAsset(activeProject.id, dataAssetFromReport(report));
    showSaveResultToast(result, report.fileName);
  };

  const buildRunFolderName = (suffix?: string) => {
    const taskName = pick(lang, activeScenario.title).replace(/[\\/:*?"<>|]/g, " ").trim();
    return suffix ? `${currentTaskId}_${suffix}` : `${currentTaskId}_result_${taskName}`;
  };

  const openBatchSaveDialog = (files: ResultFile[], folderName?: string) => {
    if (files.length === 0) {
      toast.message(text.selectBeforeExport);
      return;
    }

    setPendingSaveFiles(files);
    setSaveFolderName(folderName ?? buildRunFolderName(lang === "zh" ? "selected_results" : "selected_results"));
    setSaveDescription(
      lang === "zh"
        ? `由任务「${pick(lang, activeScenario.title)}」生成，按结果文件夹保存到项目数据用于后续复用。`
        : `Generated by "${pick(lang, activeScenario.title)}" and saved as a result folder for downstream reuse.`,
    );
  };

  const handleConfirmSaveFilesToProject = () => {
    if (pendingSaveFiles.length === 0) return;
    const folderName = saveFolderName.trim() || buildRunFolderName();

    const result = addProjectDataAsset(
      activeProject.id,
      dataAssetFolderFromResultFiles(pendingSaveFiles, lang, {
        ...buildResultSourceInfo(saveDescription.trim()),
        folderName,
      }),
    );

    setPendingSaveFiles([]);
    setSaveDescription("");
    setSaveFolderName("");

    if (result === "existing") {
      toast.message(`${text.alreadyInProjectData}: ${folderName}`);
      return;
    }

    toast.success(`${text.savedToProjectData}: ${folderName}`);
  };

  const handleUserMenuAction = (action: UserMenuAction) => {
    if (action === "language") {
      const nextLang: Lang = lang === "zh" ? "en" : "zh";
      setLang(nextLang);
      setUserMenuOpen(false);
      toast.success(nextLang === "en" ? copy.zh.switchedToEnglish : copy.en.switchedToChinese);
      return;
    }

    if (action === "profile") {
      setUserCenterTab("profile");
      setMainView("user-center");
      setUserMenuOpen(false);
      return;
    }

    if (action === "connectors") {
      setUserCenterTab("connectors");
      setMainView("user-center");
      setUserMenuOpen(false);
      return;
    }

    if (action === "notifications") {
      setUserCenterTab("notifications");
      setMainView("user-center");
      setUserMenuOpen(false);
      return;
    }

    if (action === "resources") {
      setResourceTab("skill");
      setMainView("my-resources");
      setUserMenuOpen(false);
      return;
    }

    if (action === "preferences") {
      setMainView("agent-preferences");
      setUserMenuOpen(false);
      return;
    }

    setUserMenuOpen(false);
    toast.message(text.comingSoon);
  };

  return (
    <div className="h-screen overflow-hidden bg-[linear-gradient(180deg,#f8faff_0%,#eef3ff_100%)] text-slate-900">
      <div className="mx-auto flex h-full max-w-[1680px] flex-col p-4 lg:p-5">
        <div
          ref={menuBoundaryRef}
          className={`grid min-h-0 flex-1 gap-4 ${
            mainView !== "workspace" || activeView === "new" || activeScenario.kind === "stream"
              ? "xl:grid-cols-[260px_minmax(0,1fr)]"
              : activeView === "result"
                ? "xl:grid-cols-[88px_minmax(0,1fr)_360px]"
                : "xl:grid-cols-[260px_minmax(0,1fr)_360px]"
          }`}
        >
          <Sidebar
            activeView={activeView}
            lang={lang}
            userMenuOpen={userMenuOpen}
            onNewConversation={() => { setMainView("workspace"); handleNewConversation(); }}
            onOpenTask={() => handleViewCurrentResults()}
            onToggleUserMenu={() => setUserMenuOpen((current) => !current)}
            onUserMenuAction={handleUserMenuAction}
            collapsed={mainView === "workspace" && activeView === "result"}
          />

          {mainView === "project-detail" ? (
            <ProjectPanel lang={lang} />
          ) : mainView === "resource" ? (
            <ResourcePanel lang={lang} />
          ) : mainView === "my-resources" ? (
            <MyResources lang={lang} onModify={(resource, instruction) => {
              handleNewConversation(); setRevisionBase(resource); setSelectedResource({ ...resource }); setComposerValue(instruction);
            }} onCall={(resource) => {
              handleNewConversation();
              setRevisionBase(null);
              setSelectedResource({ ...resource, content: resourceContent(resource) });
              setComposerValue(lang === "zh" ? "请使用「" + resource.name + "」完成本次任务。\n\n本次输入与要求：" : "Use “" + resource.name + "” for this task.\n\nInputs and requirements:");
            }} />
          ) : mainView === "agent-preferences" ? (
            <AgentPreferencePanel lang={lang} />
          ) : mainView === "create-project" ? (
            <CreateProjectView lang={lang} />
          ) : mainView === "user-center" ? (
            <UserCenter initialTab={userCenterTab} lang={lang} />
          ) : activeView === "new" ? (
            <div className="flex h-full min-h-0 flex-col gap-3">
            {selectedResource && <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-[#848CFE]/30 bg-white/90 px-5 py-3">
              <Zap className="h-4 w-4 text-[#161FAD]" />
              <div className="min-w-0 flex-1"><p className="truncate text-[12px] font-semibold text-[#070261]">{lang === "zh" ? "已选择资源：" : "Selected resource: "}{selectedResource.name} · v{displaySkillVersion(selectedResource)}</p><p className="mt-1 text-[11px] text-slate-400">{lang === "zh" ? (revisionBase ? "正在修改内容 · 保存后生成独立新版本" : "已载入固定版本 · 补充本次输入后发送") : (revisionBase ? "Revising content · Save as a separate version" : "Pinned version loaded · Add inputs before sending")}</p></div>
              <button aria-label={lang === "zh" ? "移除所选资源" : "Remove selected resource"} onClick={() => { setSelectedResource(null); setRevisionBase(null); setResourcePreviewRequest(""); setComposerValue(""); }} className="rounded-lg p-2 text-slate-400 hover:bg-slate-50"><X className="h-4 w-4" /></button>
            </div>}
            {selectedResource && resourcePreviewRequest && <div className="max-h-[45vh] shrink-0 space-y-3 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5">
              <p className="whitespace-pre-wrap text-[13px] leading-6 text-slate-700">{resourcePreviewRequest}</p>
              <div className="rounded-xl bg-[#F8FAFF] p-4"><p className="text-[12px] font-semibold text-[#161FAD]">{lang === "zh" ? "Agent · 执行状态" : "Agent · Execution status"}</p><p className="mt-2 text-[12px] leading-6 text-slate-600">{lang === "zh" ? "暂时无法开始执行。所选 Skill 与本次输入已保留，请稍后重试。尚未提交计算任务。" : "Execution could not start. Your Skill and inputs are retained. Please retry later. No compute job was submitted."}</p><details className="mt-3 text-[12px] text-slate-500"><summary className="cursor-pointer">{lang === "zh" ? "查看本次载入的资源内容" : "View loaded resource content"}</summary><pre className="mt-3 whitespace-pre-wrap break-words font-mono text-[11px] leading-6">{selectedResource.content}</pre></details></div>
            </div>}
            <div className="min-h-0 flex-1">
            <NewTaskWorkspace
              attachedInputs={attachedInputs}
              adoptedDocIds={adoptedDocIds}
              canReadLinkedDocs={feishuConnected && currentUserCanReadDocs}
              effectivePreferences={activeAgentPreferences}
              ignoredPreferenceCount={ignoredAgentPreferences.length}
              lang={lang}
              linkedDocs={activeProject.linkedDocs}
              prompt={composerValue}
              relevantKnowledgeRecords={activeKnowledgeRecords}
              onAdoptLinkedDoc={(id) => {
                setAdoptedDocIds((current) => Array.from(new Set([...current, id])));
                setIgnoredDocIds((current) => current.filter((item) => item !== id));
              }}
              onOpenResourceDialog={() => setAttachDialogVariant("resource")}
              onOpenUploadDialog={() => setAttachDialogVariant("upload")}
              onIgnoreKnowledgeRecord={(id) => setIgnoredKnowledgeIds((current) => Array.from(new Set([...current, id])))}
              onIgnoreLinkedDoc={(id) => {
                setIgnoredDocIds((current) => Array.from(new Set([...current, id])));
                setAdoptedDocIds((current) => current.filter((item) => item !== id));
              }}
              onIgnorePreference={(id) => setIgnoredPreferenceIds((current) => Array.from(new Set([...current, id])))}
              onPromptChange={setComposerValue}
              onPromptPick={handlePromptPick}
              onRemoveAttachedInput={handleRemoveAttachedInput}
              onStart={handleStart}
            />
            </div>
            </div>
          ) : (
            <RunningWorkspace
              attachedInputs={attachedInputs}
              blockedLinkedDocs={blockedLinkedDocs}
              effectivePreferences={activeAgentPreferences}
              ignoredKnowledgeRecords={ignoredKnowledgeRecords}
              ignoredLinkedDocs={ignoredLinkedDocs}
              ignoredPreferences={ignoredAgentPreferences}
              lang={lang}
              title={activeScenario.title}
              messages={activeScenario.messages}
              reports={activeScenario.reports}
              prompt={composerValue}
              onDownloadReport={handleDownloadReport}
              onSend={(latest) => { if (!handleConversationSend(latest)) toast.message(lang === "zh" ? "暂时无法处理本次请求，输入已保留，请稍后重试。" : "Unable to process this request. Your input is retained; please retry later."); }}
              onSaveContent={(content) => setPendingConversationSkill({ name: "", content, source: "所选 Agent 回复" })}
              onSelectContent={setSelectedConversationContent}
              onOpenResourceDialog={() => setAttachDialogVariant("resource")}
              onOpenUploadDialog={() => setAttachDialogVariant("upload")}
              onPromptChange={setComposerValue}
              onRemoveAttachedInput={handleRemoveAttachedInput}
              onSaveReportToProject={handleSaveReportToProject}
              onContinueRun={handleContinueRun}
              onViewResults={handleViewCurrentResults}
              steps={runtimeSteps}
              usedKnowledgeRecords={activeKnowledgeRecords}
              usedLinkedDocs={usedLinkedDocs}
              workflowCompleted={workflowCompleted}
              compact={activeView === "result"}
              kind={activeScenario.kind}
            />
          )}

          {mainView === "workspace" && activeView !== "new" && activeScenario.kind !== "stream" ? (
            <SidePanel
              lang={lang}
              view={activeView}
              sideTab={sideTab}
              effectivePreferences={activeAgentPreferences}
              steps={runtimeSteps}
              resultFiles={activeScenario.resultFiles}
              reports={activeScenario.reports}
              selectedFileId={selectedFileId}
              selectedFileIds={selectedFileIds}
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              onSideTabChange={setSideTab}
              onSelectFile={handleSelectFile}
              onToggleFile={handleToggleFile}
              onToggleFiles={handleToggleFiles}
              onDownloadFile={handleDownloadFile}
              onDownloadReport={handleDownloadReport}
              onDownloadFiles={handleDownloadFiles}
              onSaveFileToProject={handleSaveFileToProject}
              onSaveFilesToProject={openBatchSaveDialog}
              onSaveReportToProject={handleSaveReportToProject}
              onOpenDispatchMonitor={handleOpenDispatchMonitor}
              onSaveCurrentFlow={handleSaveCurrentFlow}
            />
          ) : null}
        </div>
        <FilePreviewDrawer
          lang={lang}
          file={selectedFile}
          onOpenChange={(open) => {
            if (!open) setSelectedFileId("");
          }}
          onDownloadFile={handleDownloadFile}
          onSaveFileToProject={handleSaveFileToProject}
        />
        <AttachDataDialog
          lang={lang}
          open={attachDialogVariant !== null}
          projectData={activeProject.data}
          variant={attachDialogVariant ?? "upload"}
          onAttach={handleAttachInputs}
          onOpenChange={(open) => {
            if (!open) setAttachDialogVariant(null);
          }}
        />
        <Dialog open={pendingSaveFiles.length > 0} onOpenChange={(open) => {
          if (!open) {
            setPendingSaveFiles([]);
            setSaveDescription("");
            setSaveFolderName("");
          }
        }}>
          <DialogContent className="rounded-[24px] border-white/70 bg-white p-0 shadow-[0_24px_80px_rgba(15,23,42,0.18)] sm:max-w-[520px]">
            <DialogHeader className="border-b border-slate-100 px-5 py-4">
              <DialogTitle className="text-[15px] font-semibold text-[#070261]">{text.saveBatchTitle}</DialogTitle>
              <p className="mt-1 text-[12px] leading-5 text-slate-500">{text.saveBatchBody}</p>
            </DialogHeader>
            <div className="grid gap-4 px-5 py-5">
              <div className="rounded-[16px] border border-slate-100 bg-slate-50/80 px-3 py-2.5">
                <p className="text-[11px] text-slate-400">{text.selectedCount} {pendingSaveFiles.length}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {pendingSaveFiles.slice(0, 4).map((file) => (
                    <span key={file.id} className="max-w-[210px] truncate rounded-full bg-white px-2 py-1 text-[11px] text-slate-600">
                      {file.name}
                    </span>
                  ))}
                  {pendingSaveFiles.length > 4 ? (
                    <span className="rounded-full bg-white px-2 py-1 text-[11px] text-slate-400">+{pendingSaveFiles.length - 4}</span>
                  ) : null}
                </div>
              </div>
              <label className="grid gap-1.5">
                <span className="text-[11px] font-medium text-slate-500">{lang === "zh" ? "文件夹名称" : "Folder name"}</span>
                <input
                  value={saveFolderName}
                  onChange={(event) => setSaveFolderName(event.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 outline-none transition placeholder:text-slate-300 focus:border-[rgba(23,36,216,0.3)]"
                  placeholder={buildRunFolderName()}
                />
              </label>
              <label className="grid gap-1.5">
                <span className="text-[11px] font-medium text-slate-500">{text.saveBatchDescription}</span>
                <textarea
                  value={saveDescription}
                  onChange={(event) => setSaveDescription(event.target.value)}
                  rows={4}
                  className="resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] leading-6 text-slate-700 outline-none transition placeholder:text-slate-300 focus:border-[rgba(23,36,216,0.3)]"
                  placeholder={text.saveBatchDescriptionPlaceholder}
                />
              </label>
              <div className="rounded-[14px] bg-blue-50/70 px-3 py-2 text-[11px] leading-5 text-[#161FAD]">
                {text.sourceTask}: {pick(lang, activeScenario.title)} · {text.sourceTaskId}: {currentTaskId}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => {
                    setPendingSaveFiles([]);
                    setSaveDescription("");
                    setSaveFolderName("");
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-[12px] font-medium text-slate-500 transition hover:text-slate-700"
                >
                  {lang === "zh" ? "取消" : "Cancel"}
                </button>
                <button
                  onClick={handleConfirmSaveFilesToProject}
                  className="rounded-xl bg-[#161FAD] px-4 py-2 text-[12px] font-semibold text-white transition hover:bg-[#111996] active:scale-[0.97]"
                >
                  {text.confirmSaveBatch}
                </button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
      <SaveConversationSkill draft={pendingConversationSkill} lang={lang} onClose={() => setPendingConversationSkill(null)} onView={() => setMainView("my-resources")} />
    </div>
  );
}
