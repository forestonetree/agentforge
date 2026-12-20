import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2, ChevronDown, ChevronRight, RotateCcw, XCircle } from "lucide-react";
import { api, fmtPct, fmtTime, timeAgo, type EvalDetail as EvalDetailType } from "../api";
import { Progress, StatusBadge } from "../components/ui";

export default function EvalDetail() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const [data, setData] = useState<EvalDetailType | null>(null);
  const [filter, setFilter] = useState<"all" | "passed" | "failed">("all");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    api.eval(id).then((d) => {
      setData(d);
      const firstFail = d.results.find((r) => !r.passed);
      setOpen(firstFail?.id ?? d.results[0]?.id ?? null);
    });
  }, [id]);

  const results = useMemo(() => {
    if (!data) return [];
    if (filter === "passed") return data.results.filter((r) => r.passed);
    if (filter === "failed") return data.results.filter((r) => !r.passed);
    return data.results;
  }, [data, filter]);

  if (!data) {
    return (
      <div className="page">
        <div className="skeleton" style={{ height: 80, marginBottom: 16 }} />
        <div className="skeleton" style={{ height: 360 }} />
      </div>
    );
  }

  return (
    <div className="page">
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
        <button className="btn btn-sm btn-ghost" onClick={() => nav("/evals")}>
          <ArrowLeft size={14} /> 评测中心
        </button>
        <ChevronRight size={13} color="#c2c8d6" />
        <span className="text-sm muted">评测报告</span>
      </div>

      <div className="page-head">
        <div>
          <h1 className="page-title" style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {data.agent_name}
            <span className="badge badge-blue">{data.version}</span>
            <StatusBadge status={data.status} />
          </h1>
          <p className="page-sub">
            数据集「{data.dataset_name}」· {data.total} 条用例 · {fmtTime(data.created_at)} 执行 · 耗时{" "}
            <span className="mono">{(data.avg_latency * data.total / 1000).toFixed(1)}s</span>
          </p>
        </div>
        <div className="page-actions">
          <Link to={`/agents/${data.agent_id}?tab=versions`} className="btn">
            查看 Prompt 版本
          </Link>
          <button className="btn btn-primary" onClick={() => nav(`/agents/${data.agent_id}?tab=debug`)}>
            <RotateCcw size={14} /> 去调试台复现
          </button>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi">
          <div className="kpi-top">通过率</div>
          <div className="kpi-value" style={{ color: data.pass_rate >= 0.85 ? "var(--green)" : "var(--amber)" }}>
            {fmtPct(data.pass_rate, 1)}
          </div>
          <div className="kpi-foot">
            {data.passed} 条通过 / {data.total - data.passed} 条未通过
          </div>
        </div>
        <div className="kpi">
          <div className="kpi-top">平均得分</div>
          <div className="kpi-value">{data.avg_score.toFixed(2)}</div>
          <div className="kpi-foot">规则打分：覆盖率 70% + 重合度 30%</div>
        </div>
        <div className="kpi">
          <div className="kpi-top">平均耗时</div>
          <div className="kpi-value">
            {data.avg_latency}
            <small>ms</small>
          </div>
          <div className="kpi-foot">单条用例端到端</div>
        </div>
        <div className="kpi">
          <div className="kpi-top">执行规模</div>
          <div className="kpi-value">
            {data.total}
            <small>条</small>
          </div>
          <div className="kpi-foot">{timeAgo(data.created_at)}完成</div>
        </div>
      </div>

      <div className="toolbar">
        <div className="chips">
          {[
            { k: "all", label: `全部 ${data.total}` },
            { k: "passed", label: `通过 ${data.passed}` },
            { k: "failed", label: `未通过 ${data.total - data.passed}` },
          ].map((f) => (
            <button
              key={f.k}
              className={`chip ${filter === f.k ? "active" : ""}`}
              onClick={() => setFilter(f.k as any)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <span className="text-sm muted" style={{ marginLeft: "auto" }}>
          点击用例展开输入 / 期望 / 实际输出
        </span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
        {results.map((r, idx) => {
          const isOpen = open === r.id;
          return (
            <div key={r.id} className="card" style={{ overflow: "hidden" }}>
              <div
                onClick={() => setOpen(isOpen ? null : r.id)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 11,
                  padding: "12px 15px",
                  cursor: "pointer",
                  background: isOpen ? "var(--panel-2)" : "#fff",
                }}
              >
                {r.passed ? (
                  <CheckCircle2 size={17} color="#0e9f6e" style={{ flex: "0 0 auto" }} />
                ) : (
                  <XCircle size={17} color="#d92d20" style={{ flex: "0 0 auto" }} />
                )}
                <span className="rank-idx">{idx + 1}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="cell-clip strong" style={{ fontSize: 13, maxWidth: 720 }}>
                    {r.input}
                  </div>
                  <div className="text-sm muted" style={{ marginTop: 1 }}>
                    {r.latency_ms}ms · {r.tokens} tokens · 得分 {r.score.toFixed(2)}
                  </div>
                </div>
                <div style={{ width: 110, flex: "0 0 auto" }}>
                  <Progress value={r.score} tone={r.passed ? "green" : "red"} />
                </div>
                <span className={`badge ${r.passed ? "badge-green" : "badge-red"}`}>
                  {r.passed ? "通过" : "未通过"}
                </span>
                <ChevronDown
                  size={15}
                  color="#98a2b3"
                  style={{ transform: isOpen ? "rotate(180deg)" : "none", transition: "transform .18s" }}
                />
              </div>

              {isOpen && (
                <div style={{ padding: "4px 15px 16px", background: "var(--panel-2)" }}>
                  <div className="row-2" style={{ marginBottom: 12, alignItems: "start" }}>
                    <div>
                      <div className="section-title" style={{ fontSize: 12 }}>
                        期望输出（标注答案）
                      </div>
                      <div className="prompt-box" style={{ background: "#fff", maxHeight: 170 }}>
                        {r.expected}
                      </div>
                    </div>
                    <div>
                      <div className="section-title" style={{ fontSize: 12 }}>
                        实际输出
                      </div>
                      <div className="prompt-box" style={{ background: "#fff", maxHeight: 170 }}>
                        {r.output}
                      </div>
                    </div>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      gap: 8,
                      alignItems: "flex-start",
                      background: r.passed ? "var(--green-soft)" : "var(--red-soft)",
                      border: `1px solid ${r.passed ? "#c6ecdf" : "#f6d4d1"}`,
                      borderRadius: 10,
                      padding: "9px 12px",
                      fontSize: 12.5,
                      color: r.passed ? "#065f46" : "#912018",
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>判定依据</span>
                    <span>{r.reason}</span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
