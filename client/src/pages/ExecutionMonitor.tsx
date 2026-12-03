import { MonitorFlowGraph, type ExecutionNode, type ExecutionEdge, type ExecutionChild } from "@/components/MonitorFlowGraph";
import { ArrowLeft, GitBranch } from "lucide-react";

const children: ExecutionChild[] = Array.from({ length: 10 }, (_, i) => ({
  id: `scan-${i + 1}`, title: `残基扫描 ${String(i + 1).padStart(2, "0")} · ${["A:31", "A:33", "A:50", "A:52", "A:54", "A:56", "A:98", "A:100", "A:102", "A:104"][i]}`,
  status: i < 7 ? "done" : i < 9 ? "running" : "failed",
  detail: i === 9 ? "moe-residue.scan 执行失败：计算资源不足。该子任务尚未完成，不影响已完成任务的结果保留。" : i < 7 ? "moe-residue.scan 已完成，残基能量与评分结果已保存。" : "moe-residue.scan 正在计算残基能量与评分。",
  attempts: i === 5 ? [{ label: "第 1 次执行", status: "failed", detail: "计算节点连接中断。" }, { label: "第 2 次执行", status: "done", detail: "重试成功，当前采用本次结果。" }] : undefined,
}));
const node = (id: string, title: string, status: string, detail: string, extra: Partial<ExecutionNode> = {}): ExecutionNode => ({ id, title, status, detail, model: "—", start: status === "waiting" ? "—" : "12-03 10:20", end: status === "done" ? "12-03 10:24" : "—", ...extra });
const nodes: ExecutionNode[] = [
  node("input", "校验结构与分析范围", "done", "已完成抗体与抗原结构校验，确定本次分析范围。"),
  node("structure", "结构与界面特征计算", "done", "计算结构打分、界面面积与相互作用特征。", { model: "Rosetta / PRODIGY" }),
  node("scan", "残基扫描", "running", "Skill 按 10 个残基拆分为并行子任务。主流程合并显示当前进度，重试记录保留在对应子任务中。", { model: "moe-residue.scan", children }),
  node("merge", "汇总评分与候选结果", "waiting", "等待结构特征与全部残基扫描结果完成后汇总。"),
  node("review", "确认候选与筛选阈值", "waiting", "结果就绪后需要人工确认候选范围与筛选阈值，通过后进入报告生成。", { checkpoint: true }),
  node("report", "生成亲和力分析报告", "waiting", "汇总筛选结果、评分依据及结果文件。"),
];
const edges: ExecutionEdge[] = [{ from: "input", to: "structure" }, { from: "input", to: "scan" }, { from: "structure", to: "merge" }, { from: "scan", to: "merge" }, { from: "merge", to: "review" }, { from: "review", to: "report" }];
export default function ExecutionMonitor() {
  return <main className="min-h-screen bg-[#f8faff] p-8"><a href={import.meta.env.BASE_URL} className="inline-flex items-center gap-2 text-sm text-slate-500"><ArrowLeft className="h-4 w-4" />返回工作台</a><div className="mx-auto mt-16 max-w-3xl rounded-3xl border border-slate-100 bg-white p-8"><GitBranch className="h-8 w-8 text-[#161FAD]" /><h1 className="mt-4 text-xl font-semibold text-[#070261]">亲和力分析 · 运行监控</h1><p className="mb-6 mt-3 text-sm leading-7 text-slate-500">结构特征计算与残基扫描并行执行，完成后汇总结果并进入人工检查点。</p><MonitorFlowGraph nodes={nodes} edges={edges} lang="zh" defaultOpen title="亲和力分析 · 流程运行轨迹" /></div></main>;
}
