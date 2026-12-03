import { useMemo, useRef, useState } from "react";
import { GitBranch, Minus, Plus, Scan, AlertTriangle, Layers, ChevronRight, RotateCcw, UserRound } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type ExecutionAttempt = { label: string; status: string; detail: string };
export type ExecutionChild = { id: string; title: string; status: string; detail: string; attempts?: ExecutionAttempt[] };
export type ExecutionNode = { id: string; title: string; status: string; model: string; detail: string; start: string; end: string; onLog?: () => void; children?: ExecutionChild[]; checkpoint?: boolean };
export type ExecutionEdge = { from: string; to: string; dashed?: boolean };
export function layoutExecution(nodes: ExecutionNode[], edges: ExecutionEdge[]) {
  const ranks = new Map(nodes.map(node => [node.id, 0]));
  for (let pass = 0; pass < nodes.length; pass++) {
    let changed = false;
    for (const edge of edges) {
      if (!ranks.has(edge.from) || !ranks.has(edge.to)) continue;
      const next = ranks.get(edge.from)! + 1;
      if (next > ranks.get(edge.to)!) { ranks.set(edge.to, next); changed = true; }
    }
    if (!changed) break;
  }
  const groups = new Map<number, ExecutionNode[]>();
  nodes.forEach(node => { const rank = ranks.get(node.id)!; groups.set(rank, [...(groups.get(rank) ?? []), node]); });
  const columns = Math.max(1, ...Array.from(groups.values()).map(group => group.length));
  const positions = new Map<string, { x: number; y: number }>();
  groups.forEach((group, rank) => group.forEach((node, column) => positions.set(node.id, { x: 40 + ((columns - group.length) / 2 + column) * 350, y: 35 + rank * 195 })));
  return { positions, width: columns * 350 + 30, height: 70 + (Math.max(0, ...Array.from(ranks.values())) + 1) * 195 };
}
const stateInfo: Record<string, { zh: string; en: string; color: string }> = {
  done: { zh: "成功", en: "Success", color: "#10b981" }, running: { zh: "运行中", en: "Running", color: "#3b82f6" },
  failed: { zh: "失败", en: "Failed", color: "#ef4444" }, waiting: { zh: "等待中", en: "Waiting", color: "#94a3b8" },
  review: { zh: "待人工确认", en: "Awaiting review", color: "#d97706" },
};
const info = (status: string) => stateInfo[status] ?? stateInfo.waiting;
export function summarizeChildren(children: ExecutionChild[]) {
  return children.reduce<Record<string, number>>((counts, child) => ({ ...counts, [child.status]: (counts[child.status] ?? 0) + 1 }), {});
}
export function MonitorFlowGraph({ nodes, edges, lang, defaultOpen = false, title }: { nodes: ExecutionNode[]; edges: ExecutionEdge[]; lang: string; defaultOpen?: boolean; title?: string }) {
  const [open, setOpen] = useState(defaultOpen);
  const [selectedId, setSelectedId] = useState<string | null>(defaultOpen ? nodes.find(n => n.children?.length)?.id ?? null : null);
  const [childId, setChildId] = useState<string | null>(null);
  const [scale, setScale] = useState(1);
  const viewport = useRef<HTMLDivElement>(null);
  const layout = useMemo(() => layoutExecution(nodes, edges), [nodes, edges]);
  const selected = nodes.find(node => node.id === selectedId);
  const zh = lang === "zh";
  const fit = () => { const bounds = viewport.current?.getBoundingClientRect(); if (!bounds) return; setScale(Math.max(.2, Math.min(1, (bounds.width - 50) / layout.width, (bounds.height - 40) / layout.height))); viewport.current?.scrollTo(0, 0); };
  const countsView = (children: ExecutionChild[]) => <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">{Object.entries(summarizeChildren(children)).map(([status, count]) => <span key={status} style={{ color: info(status).color }}>{zh ? info(status).zh : info(status).en} {count}</span>)}</div>;
  return <>
    <button onClick={() => { setOpen(true); setSelectedId(nodes.find(n => n.children?.length)?.id ?? null); setChildId(null); setScale(1); }} className="inline-flex items-center gap-1.5 rounded-xl border border-blue-100 bg-white px-3 py-2 text-xs font-medium text-[#161FAD] hover:bg-blue-50"><GitBranch className="h-3.5 w-3.5" />{zh ? "树状视图" : "Graph view"}</button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex h-[90vh] w-[96vw] max-w-none flex-col gap-0 overflow-hidden rounded-3xl p-0 sm:max-w-[1500px]">
        <DialogHeader className="border-b border-slate-100 px-6 py-4"><DialogTitle className="text-[#070261]">{title ?? (zh ? "流程运行轨迹" : "Execution graph")}</DialogTitle><DialogDescription>{zh ? "流程从上向下执行，并行分支左右展开。任务组汇总展示，点击查看子任务与重试记录。" : "Follow the flow top to bottom. Parallel branches sit side by side. Select a group for subtasks and attempts."}</DialogDescription></DialogHeader>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-3">
          <div className="flex flex-wrap gap-4 text-xs text-slate-500">{Object.values(stateInfo).map(state => <span key={state.zh} className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: state.color }} />{zh ? state.zh : state.en}</span>)}</div>
          <div className="flex items-center gap-2"><button aria-label={zh ? "缩小" : "Zoom out"} onClick={() => setScale(s => Math.max(.2, s - .1))} className="rounded-lg border p-2"><Minus className="h-4 w-4" /></button><span className="w-12 text-center text-xs">{Math.round(scale * 100)}%</span><button aria-label={zh ? "放大" : "Zoom in"} onClick={() => setScale(s => Math.min(2, s + .1))} className="rounded-lg border p-2"><Plus className="h-4 w-4" /></button><button onClick={fit} className="flex items-center gap-1 rounded-lg border px-3 py-2 text-xs"><Scan className="h-4 w-4" />{zh ? "查看全貌" : "Fit"}</button></div>
        </div>
        <div className="flex min-h-0 flex-1 max-sm:flex-col">
          <div ref={viewport} className="min-h-0 min-w-0 flex-1 overflow-auto bg-[#f8faff]" style={{ backgroundImage: "radial-gradient(#dce3ef 1px,transparent 1px)", backgroundSize: "22px 22px" }}>
            <div className="flex min-w-full justify-center px-4" style={{ width: layout.width * scale + 32 }}>
              <div className="relative shrink-0" style={{ width: layout.width * scale, height: layout.height * scale }}>
                <div className="absolute origin-top-left" style={{ width: layout.width, height: layout.height, transform: `scale(${scale})` }}>
                  <svg width={layout.width} height={layout.height} className="absolute inset-0" aria-label={zh ? "步骤依赖连线" : "Dependencies"}><defs><marker id="monitor-edge-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8" fill="#a6b4ca" /></marker></defs>{edges.map((edge, index) => {
                    const from = layout.positions.get(edge.from), to = layout.positions.get(edge.to); if (!from || !to) return null;
                    const x = from.x + 150, y = from.y + 140, tx = to.x + 150, ty = to.y, midY = (y + ty) / 2;
                    return <path key={index} d={`M${x},${y} C${x},${midY} ${tx},${midY} ${tx},${ty}`} fill="none" stroke={info(nodes.find(n => n.id === edge.from)?.status ?? "waiting").color} strokeOpacity=".65" strokeWidth="2" strokeDasharray={edge.dashed ? "5 5" : undefined} markerEnd="url(#monitor-edge-arrow)" />;
                  })}</svg>
                  {nodes.map(node => {
                    const point = layout.positions.get(node.id)!; const state = info(node.status); const children = node.children ?? []; const selectedNode = selectedId === node.id;
                    return <button key={node.id} data-testid={`execution-node-${node.id}`} onClick={() => { setSelectedId(node.id); setChildId(null); }} className={`absolute flex h-[140px] w-[300px] flex-col rounded-2xl border bg-white p-4 text-left shadow-sm transition hover:shadow-md ${selectedNode ? "ring-4 ring-blue-100" : ""}`} style={{ left: point.x, top: point.y, borderColor: selectedNode ? "#4965db" : node.checkpoint ? "#f5d5a6" : "#dbe3ee" }}>
                      <span className="absolute -top-1 left-[146px] h-2 w-2 rounded-full border border-slate-300 bg-white" />
                      <div className="mb-2 flex items-center justify-between text-[10px] text-slate-400"><span className="flex items-center gap-1">{children.length ? <Layers className="h-3 w-3" /> : node.checkpoint ? <UserRound className="h-3 w-3" /> : <GitBranch className="h-3 w-3" />}{children.length ? (zh ? `任务组 · ${children.length} 个子任务` : `Group · ${children.length} subtasks`) : node.checkpoint ? (zh ? "人工检查点" : "Checkpoint") : (zh ? "流程步骤" : "Step")}</span>{children.length > 0 && <ChevronRight className="h-3.5 w-3.5" />}</div>
                      <p title={node.title} className="line-clamp-2 text-[13px] font-semibold leading-5 text-slate-700">{node.title}</p>
                      <div className="mt-auto space-y-2"><div className="flex items-center justify-between"><span className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: state.color }}><i className="h-1.5 w-1.5 rounded-full" style={{ background: state.color }} />{zh ? state.zh : state.en}</span>{node.status === "failed" && <AlertTriangle className="h-3.5 w-3.5 text-red-500" />}</div>{children.length > 0 && countsView(children)}</div>
                      <span className="absolute -bottom-1 left-[146px] h-2 w-2 rounded-full border border-slate-300 bg-white" />
                    </button>;
                  })}
                </div>
              </div>
            </div>
          </div>
          <aside className="w-[340px] shrink-0 overflow-auto border-l border-slate-100 bg-white p-5 max-sm:max-h-[35vh] max-sm:w-full max-sm:border-t">
            {selected ? <><p className="text-sm font-semibold leading-6 text-[#070261]">{selected.title}</p><p className="mt-2 text-xs" style={{ color: info(selected.status).color }}>{zh ? info(selected.status).zh : info(selected.status).en}</p><p className="mt-3 text-xs leading-6 text-slate-500">{selected.detail}</p>
              {selected.children?.length ? <><div className="mt-4 rounded-xl bg-slate-50 p-3">{countsView(selected.children)}</div><div className="mb-2 mt-5 flex items-center justify-between"><p className="text-xs font-semibold text-slate-700">{zh ? "子任务" : "Subtasks"} · {selected.children.length}</p><span className="text-[10px] text-slate-400">{zh ? "显示当前状态" : "Current status"}</span></div><div className="space-y-1.5">{selected.children.map(child => <div key={child.id}><button aria-expanded={childId === child.id} onClick={() => setChildId(childId === child.id ? null : child.id)} className={`flex w-full items-center justify-between gap-2 rounded-xl border p-3 text-left ${childId === child.id ? "border-blue-200 bg-blue-50" : "border-slate-100 hover:bg-slate-50"}`}><span className="min-w-0"><span className="block text-xs font-medium text-slate-700">{child.title}</span>{(child.attempts?.length ?? 0) > 1 && <span className="mt-1 flex items-center gap-1 text-[10px] text-slate-400"><RotateCcw className="h-2.5 w-2.5" />{zh ? `已重试 ${child.attempts!.length - 1} 次` : `${child.attempts!.length - 1} retries`}</span>}</span><span className="shrink-0 text-[10px]" style={{ color: info(child.status).color }}>{zh ? info(child.status).zh : info(child.status).en}</span></button>{childId === child.id && <section className="mt-1 rounded-xl border border-slate-200 p-3"><p className="text-xs font-semibold text-slate-700">{child.title}</p><p className="mt-2 text-[11px] leading-5 text-slate-500">{child.detail}</p>{child.attempts?.length ? <><p className="mb-2 mt-3 text-[11px] font-medium text-slate-600">{zh ? "执行记录" : "Attempts"}</p>{child.attempts.map((attempt, i) => <div key={i} className="mb-2 border-l-2 pl-3 text-[11px]" style={{ borderColor: info(attempt.status).color }}><p style={{ color: info(attempt.status).color }}>{attempt.label} · {zh ? info(attempt.status).zh : info(attempt.status).en}</p><p className="mt-1 leading-5 text-slate-400">{attempt.detail}</p></div>)}</> : null}</section>}</div>)}</div>
              </> : <dl className="mt-5 space-y-4 break-words text-xs"><div><dt className="text-slate-400">{zh ? "模型 / 工具" : "Model / tool"}</dt><dd className="mt-1 text-slate-700">{selected.model}</dd></div><div><dt className="text-slate-400">{zh ? "开始时间" : "Start"}</dt><dd className="mt-1">{selected.start}</dd></div><div><dt className="text-slate-400">{zh ? "结束时间" : "End"}</dt><dd className="mt-1">{selected.end}</dd></div></dl>}
              {selected.onLog && <button onClick={selected.onLog} className="mt-5 rounded-xl bg-[#161FAD] px-4 py-2 text-xs text-white">{zh ? "查看节点日志" : "View node log"}</button>}
            </> : <p className="text-xs leading-6 text-slate-400">{zh ? "点击节点，查看执行详情；点击任务组，查看子任务与重试记录。" : "Select a step or group to view execution details."}</p>}
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
