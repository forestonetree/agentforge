import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowDownRight,
  ArrowUpRight,
  Boxes,
  CircleGauge,
  FlaskConical,
  Plus,
  Timer,
  Zap,
} from "lucide-react";
import {
  api,
  fmtCost,
  fmtLatency,
  fmtNum,
  fmtPct,
  timeAgo,
  type Overview,
  type RunDetail,
} from "../api";
import { Donut, Sparkline, TrendChart } from "../components/charts";
import { AgentAvatar, PageHead, Progress, StatusBadge } from "../components/ui";
import RunDrawer from "../components/RunDrawer";

export default function Dashboard() {
  const [data, setData] = useState<Overview | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const nav = useNavigate();

  useEffect(() => {
    api.overview().then(setData);
  }, []);

  if (!data) {
    return (
      <div className="page">
        <div className="skeleton" style={{ height: 34, width: 240, marginBottom: 22 }} />
        <div className="kpi-grid">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton" style={{ height: 104 }} />
          ))}
        </div>
        <div className="skeleton" style={{ height: 300 }} />
      </div>
    );
  }

  const { cards, trend } = data;
  const last7 = trend.slice(7).reduce((s, d) => s + d.runs, 0);
  const prev7 = trend.slice(0, 7).reduce((s, d) => s + d.runs, 0);
  const delta = prev7 ? (last7 - prev7) / prev7 : 0;
  const today = new Date()
    .toLocaleDateString("zh-CN", {
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "long",
    })
    .replace("星期", " · 星期");
  return (
    <div className="page">
      <PageHead
        title="概览"
        sub={`${today} · ${cards.online} 个 Agent 在线运行，近 24 小时 ${cards.runs_24h} 次调用`}
        actions={
          <>
            <button className="btn" onClick={() => nav("/evals")}>
              <FlaskConical size={14} /> 发起评测
            </button>
            <button className="btn btn-primary" onClick={() => nav("/agents?new=1")}>
              <Plus size={15} /> 新建 Agent
            </button>
          </>
        }
      />

      <div className="kpi-grid">
        <div className="kpi">
          <div className="kpi-top">
            <span className="kpi-icon">
              <Zap size={13} />
            </span>
            近 7 日调用量
          </div>
          <div className="kpi-value">
            {fmtNum(cards.runs_7d)}
            <small>次</small>
          </div>
          <div className="kpi-foot">
            <span className={delta >= 0 ? "trend-up" : "trend-down"}>
              {delta >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
              {Math.abs(delta * 100).toFixed(1)}%
            </span>
            较前 7 日
            <span style={{ marginLeft: "auto" }}>
              <Sparkline values={trend.map((t) => t.runs)} />
            </span>
          </div>
        </div>

        <div className="kpi">
          <div className="kpi-top">
            <span className="kpi-icon" style={{ background: "var(--green-soft)", color: "var(--green)" }}>
              <CircleGauge size={13} />
            </span>
            调用成功率
          </div>
          <div className="kpi-value">{fmtPct(cards.success_rate)}</div>
          <div className="kpi-foot">
            <span className="trend-up">
              <ArrowUpRight size={12} />
              0.8%
            </span>
            近 7 日 · 失败 {cards.error_24h} 次 / 24h
          </div>
        </div>

        <div className="kpi">
          <div className="kpi-top">
            <span className="kpi-icon" style={{ background: "#fff4e5", color: "#b45309" }}>
              <Timer size={13} />
            </span>
            P95 延迟
          </div>
          <div className="kpi-value">
            {cards.p95_latency >= 1000 ? (cards.p95_latency / 1000).toFixed(2) : cards.p95_latency}
            <small>{cards.p95_latency >= 1000 ? "s" : "ms"}</small>
          </div>
          <div className="kpi-foot">
            <span className="trend-down">
              <ArrowDownRight size={12} />
              6.2%
            </span>
            近 7 日 · SLA 目标 3s
          </div>
        </div>

        <div className="kpi">
          <div className="kpi-top">
            <span className="kpi-icon" style={{ background: "#f4ecff", color: "#6d28d9" }}>
              <Boxes size={13} />
            </span>
            Agent 数量
          </div>
          <div className="kpi-value">
            {cards.agents}
            <small>个</small>
          </div>
          <div className="kpi-foot">
            <span className="trend-up">{cards.online} 在线</span>
            <span style={{ marginLeft: "auto" }}>评测通过 {fmtPct(cards.eval_pass_rate, 0)}</span>
          </div>
        </div>
      </div>

      <div className="grid-main">
        <div className="card">
          <div className="card-head">
            <div>
              <h3 className="card-title">调用趋势</h3>
              <p className="card-sub">近 14 天调用量与失败数</p>
            </div>
            <div className="spacer" />
            <div className="chart-legend">
              <span>
                <span className="legend-line" style={{ background: "#4f46e5" }} /> 调用量
              </span>
              <span>
                <span
                  className="legend-line"
                  style={{ background: "repeating-linear-gradient(90deg,#f04438 0 4px,transparent 4px 7px)" }}
                />{" "}
                失败
              </span>
            </div>
          </div>
          <div className="card-body">
            <TrendChart data={trend} />
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <div>
              <h3 className="card-title">模型分布</h3>
              <p className="card-sub">近 7 日调用占比</p>
            </div>
          </div>
          <div className="card-body">
            <Donut data={data.model_dist} centerLabel="调用" centerValue={fmtNum(cards.runs_7d)} />
            <div className="divider" />
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--muted)" }}>
              <span>7 日 Token</span>
              <b style={{ color: "var(--text)" }}>{fmtNum(cards.tokens_7d)}</b>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--muted)", marginTop: 6 }}>
              <span>7 日成本</span>
              <b style={{ color: "var(--text)" }}>{fmtCost(cards.cost_7d)}</b>
            </div>
          </div>
        </div>
      </div>

      <div className="grid-main">
        <div className="card">
          <div className="card-head">
            <div>
              <h3 className="card-title">Agent 运行表现</h3>
              <p className="card-sub">按近 7 日调用量排序</p>
            </div>
            <div className="spacer" />
            <span className="link text-sm" onClick={() => nav("/agents")}>
              查看全部
            </span>
          </div>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Agent</th>
                  <th className="right">调用</th>
                  <th style={{ width: 150 }}>成功率</th>
                  <th className="right">平均耗时</th>
                  <th className="right">评测通过</th>
                </tr>
              </thead>
              <tbody>
                {data.agents.map((a) => (
                  <tr key={a.id} className="clickable" onClick={() => nav(`/agents/${a.id}`)}>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                        <AgentAvatar name={a.name} color={a.color} size={28} radius={8} />
                        <div>
                          <div className="strong">{a.name}</div>
                          <div className="text-sm muted">{a.category}</div>
                        </div>
                      </div>
                    </td>
                    <td className="right num strong">{fmtNum(a.runs)}</td>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <Progress value={a.success_rate} />
                        <span className="num text-sm" style={{ width: 40, textAlign: "right" }}>
                          {fmtPct(a.success_rate, 0)}
                        </span>
                      </div>
                    </td>
                    <td className="right num">{fmtLatency(a.avg_latency)}</td>
                    <td className="right num">
                      {a.pass_rate === null ? <span className="muted">—</span> : fmtPct(a.pass_rate, 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <div>
              <h3 className="card-title">最新评测</h3>
              <p className="card-sub">版本上线前的质量闸门</p>
            </div>
          </div>
          <div className="card-body" style={{ paddingTop: 0 }}>
            {data.latest_evals.map((e) => (
              <div
                key={e.id}
                onClick={() => nav(`/evals/${e.id}`)}
                style={{ padding: "11px 0", borderBottom: "1px solid #f3f5f9", cursor: "pointer" }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="strong" style={{ fontSize: 13 }}>
                    {e.agent_name}
                  </span>
                  <span className="badge badge-blue">{e.version}</span>
                  <span style={{ marginLeft: "auto", fontSize: 12.5, fontWeight: 620 }}>
                    {fmtPct(e.pass_rate, 0)}
                  </span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
                  <Progress value={e.pass_rate} />
                </div>
                <div className="text-sm muted" style={{ marginTop: 4 }}>
                  {e.dataset} · {e.total} 条用例 · {timeAgo(e.created_at)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div>
            <h3 className="card-title">最近调用</h3>
            <p className="card-sub">实时请求流水，点击查看完整链路</p>
          </div>
          <div className="spacer" />
          <span className="link text-sm" onClick={() => nav("/logs")}>
            全部日志
          </span>
        </div>
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Agent</th>
                <th>输入摘要</th>
                <th>版本</th>
                <th>渠道</th>
                <th>状态</th>
                <th className="right">耗时</th>
                <th className="right">Tokens</th>
                <th className="right">时间</th>
              </tr>
            </thead>
            <tbody>
              {data.recent_runs.map((r) => (
                <tr key={r.id} className="clickable" onClick={() => setRunId(r.id)}>
                  <td className="strong">{r.agent_name}</td>
                  <td>
                    <div className="cell-clip" style={{ maxWidth: 320 }}>
                      {r.input}
                    </div>
                  </td>
                  <td>
                    <span className="badge badge-gray">{r.version}</span>
                  </td>
                  <td className="text-sm">{r.channel}</td>
                  <td>
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="right num">{fmtLatency(r.latency_ms)}</td>
                  <td className="right num">{fmtNum(r.tokens_in + r.tokens_out)}</td>
                  <td className="right text-sm muted">{timeAgo(r.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <RunDrawer runId={runId} onClose={() => setRunId(null)} />
    </div>
  );
}
