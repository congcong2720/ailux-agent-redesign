import { useMemo, useRef, useState } from "react";
import { GitBranch, Minus, Plus, Scan, AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type ExecutionNode = { id: string; title: string; status: string; model: string; detail: string; start: string; end: string; onLog: () => void };
export type ExecutionEdge = { from: string; to: string; dashed?: boolean };
export function layoutExecution(nodes: ExecutionNode[], edges: ExecutionEdge[]) {
  const ranks = new Map(nodes.map(node => [node.id, 0]));
  // Relax a DAG's edges to place every dependency before its consumer.
  for (let pass = 0; pass < nodes.length; pass++) {
    let changed = false;
    for (const edge of edges) { if (!ranks.has(edge.from) || !ranks.has(edge.to)) continue; const next = ranks.get(edge.from)! + 1; if (next > ranks.get(edge.to)!) { ranks.set(edge.to, next); changed = true; } }
    if (!changed) break;
  }
  const groups = new Map<number, ExecutionNode[]>();
  nodes.forEach(node => { const rank = ranks.get(node.id)!; groups.set(rank, [...(groups.get(rank) ?? []), node]); });
  const maxRows = Math.max(1, ...Array.from(groups.values()).map(group => group.length));
  const positions = new Map<string, { x: number; y: number }>();
  groups.forEach((group, rank) => group.forEach((node, row) => positions.set(node.id, { x: 70 + rank * 300, y: 90 + ((maxRows - group.length) / 2 + row) * 150 })));
  return { positions, width: 140 + groups.size * 300, height: 180 + maxRows * 150 };
}
const stateInfo: Record<string, { zh: string; en: string; color: string }> = {
  done: { zh: "成功", en: "Success", color: "#10b981" }, running: { zh: "运行中", en: "Running", color: "#f59e0b" },
  failed: { zh: "失败", en: "Failed", color: "#ef4444" }, waiting: { zh: "等待中", en: "Waiting", color: "#94a3b8" },
};

export function MonitorFlowGraph({ nodes, edges, lang }: { nodes: ExecutionNode[]; edges: ExecutionEdge[]; lang: string }) {
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const layout = useMemo(() => layoutExecution(nodes, edges), [nodes, edges]);
  const selected = nodes.find(node => node.id === selectedId);
  const zh = lang === "zh";
  const info = (status: string) => stateInfo[status] ?? stateInfo.waiting;
  const fit = () => { const bounds = viewport.current?.getBoundingClientRect(); if (!bounds) return; const next = Math.min(1, (bounds.width - 50) / layout.width, (bounds.height - 50) / layout.height); setScale(next); setOffset({ x: (bounds.width - layout.width * next) / 2, y: (bounds.height - layout.height * next) / 2 }); };
  return <>
    <button onClick={() => { setOpen(true); setSelectedId(null); setScale(.8); setOffset({ x: 20, y: 20 }); }} className="inline-flex items-center gap-1.5 rounded-xl border border-blue-100 bg-white px-3 py-2 text-xs font-medium text-[#161FAD] hover:bg-blue-50"><GitBranch className="h-3.5 w-3.5" />{zh ? "树状视图" : "Graph view"}</button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex h-[90vh] w-[96vw] max-w-none flex-col overflow-hidden rounded-3xl p-0 sm:max-w-[1500px]">
        <DialogHeader className="border-b border-slate-100 px-6 py-4"><DialogTitle className="text-[#070261]">{zh ? "流程运行轨迹" : "Execution graph"}</DialogTitle><DialogDescription>{zh ? "连线表示步骤依赖，分支与汇合展示执行路径。拖动画布移动，点击节点查看详情。" : "Connections show dependencies, branches and merges. Drag to pan and select a node for details."}</DialogDescription></DialogHeader>
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-3">
          <div className="flex flex-wrap gap-4 text-xs text-slate-500">{Object.values(stateInfo).map(state => <span key={state.zh} className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: state.color }} />{zh ? state.zh : state.en}</span>)}</div>
          <div className="flex items-center gap-2"><button aria-label={zh ? "缩小" : "Zoom out"} onClick={() => setScale(s => Math.max(.2, s - .1))} className="rounded-lg border p-2"><Minus className="h-4 w-4" /></button><span className="w-12 text-center text-xs">{Math.round(scale * 100)}%</span><button aria-label={zh ? "放大" : "Zoom in"} onClick={() => setScale(s => Math.min(2, s + .1))} className="rounded-lg border p-2"><Plus className="h-4 w-4" /></button><button onClick={fit} className="flex items-center gap-1 rounded-lg border px-3 py-2 text-xs"><Scan className="h-4 w-4" />{zh ? "适应画布" : "Fit"}</button></div>
        </div>
        <div className="flex min-h-0 flex-1">
          <div ref={viewport} className="relative min-w-0 flex-1 touch-none overflow-hidden bg-[#f8faff]" style={{ backgroundImage: "radial-gradient(#cbd5e1 1px,transparent 1px)", backgroundSize: "20px 20px", cursor: "grab" }} onPointerDown={event => { if ((event.target as HTMLElement).closest("button")) return; drag.current = { x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y }; event.currentTarget.setPointerCapture(event.pointerId); }} onPointerMove={event => { if (drag.current) setOffset({ x: drag.current.ox + event.clientX - drag.current.x, y: drag.current.oy + event.clientY - drag.current.y }); }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
            <div className="absolute origin-top-left" style={{ width: layout.width, height: layout.height, transform: `translate(${offset.x}px,${offset.y}px) scale(${scale})` }}>
              <svg width={layout.width} height={layout.height} className="absolute inset-0" aria-label={zh ? "步骤依赖连线" : "Dependencies"}><defs><marker id="monitor-edge-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8" fill="#94a3b8" /></marker></defs>{edges.map((edge, index) => { const from = layout.positions.get(edge.from), to = layout.positions.get(edge.to); if (!from || !to) return null; const x = from.x + 230, y = from.y + 52, tx = to.x, ty = to.y + 52; return <path key={index} d={`M${x},${y} C${x + 45},${y} ${tx - 45},${ty} ${tx},${ty}`} fill="none" stroke={info(nodes.find(n => n.id === edge.from)?.status ?? "waiting").color} strokeWidth="2" strokeDasharray={edge.dashed ? "5 5" : undefined} markerEnd="url(#monitor-edge-arrow)" />; })}</svg>
              {nodes.map(node => { const point = layout.positions.get(node.id)!; const state = info(node.status); return <button key={node.id} onClick={() => setSelectedId(node.id)} className={`absolute h-[104px] w-[230px] rounded-xl border bg-white p-4 text-left shadow-sm transition hover:shadow-md ${selectedId === node.id ? "ring-4 ring-blue-100" : ""}`} style={{ left: point.x, top: point.y, borderColor: state.color }}><span className="absolute -left-1 top-12 h-2 w-2 rounded-full border bg-white" style={{ borderColor: state.color }} /><p title={node.title} className="line-clamp-2 text-xs font-semibold leading-5 text-slate-700">{node.title}</p><div className="mt-2 flex items-center justify-between"><span className="flex items-center gap-1.5 text-[11px]" style={{ color: state.color }}><i className="h-1.5 w-1.5 rounded-full" style={{ background: state.color }} />{zh ? state.zh : state.en}</span>{node.status === "failed" && <AlertTriangle className="h-3.5 w-3.5 text-red-500" />}</div><span className="absolute -right-1 top-12 h-2 w-2 rounded-full border bg-white" style={{ borderColor: state.color }} /></button>; })}
            </div>
          </div>
          <aside className="w-[280px] shrink-0 overflow-auto border-l border-slate-100 bg-white p-5 max-sm:w-[180px]">
            {selected ? <><p className="text-sm font-semibold leading-6 text-[#070261]">{selected.title}</p><p className="mt-3 text-xs" style={{ color: info(selected.status).color }}>{zh ? info(selected.status).zh : info(selected.status).en}</p><dl className="mt-5 space-y-4 break-words text-xs"><div><dt className="text-slate-400">{zh ? "模型 / 工具" : "Model / tool"}</dt><dd className="mt-1 text-slate-700">{selected.model}</dd></div><div><dt className="text-slate-400">{zh ? "开始时间" : "Start"}</dt><dd className="mt-1">{selected.start}</dd></div><div><dt className="text-slate-400">{zh ? "结束时间" : "End"}</dt><dd className="mt-1">{selected.end}</dd></div></dl><p className="mt-5 text-xs leading-6 text-slate-500">{selected.detail}</p><button onClick={selected.onLog} className="mt-5 rounded-xl bg-[#161FAD] px-4 py-2 text-xs text-white">{zh ? "查看节点日志" : "View node log"}</button></> : <p className="text-xs leading-6 text-slate-400">{zh ? "点击画布中的节点，查看状态、时间和日志。" : "Select a node to view status, timing and logs."}</p>}
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
