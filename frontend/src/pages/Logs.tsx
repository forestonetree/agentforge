import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Download, RefreshCw, Search } from "lucide-react";
import {
  api,
  fmtCost,
  fmtLatency,
  fmtNum,
  fmtTime,
  timeAgo,
  type Agent,
  type RunDetail,
} from "../api";
import { EmptyState, PageHead, Pagination, SOURCE_LABEL, StatusBadge } from "../components/ui";
import RunDrawer from "../components/RunDrawer";

const PAGE_SIZE = 20;

export default function Logs() {
  const [params, setParams] = useSearchParams();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [rows, setRows] = useState<RunDetail[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [runId, setRunId] = useState<string | null>(null);

  const [agent, setAgent] = useState(params.get("agent") ?? "");
  const [status, setStatus] = useState("");
  const [source, setSource] = useState("");
  const [days, setDays] = useState("14");
  const [q, setQ] = useState(params.get("q") ?? "");

  const load = (p = page) => {
    setLoading(true);
    const query: Record<string, string | number> = { page: p, page_size: PAGE_SIZE, days };
    if (agent) query.agent_id = agent;
    if (status) query.status = status;
    if (source) query.source = source;
    if (q.trim()) query.q = q.trim();
    api
      .runs(query)
      .then((r) => {
        setRows(r.items);
        setTotal(r.total);
        setPage(r.page);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    api.agents().then((r) => setAgents(r.items));
  }, []);

  useEffect(() => {
    load(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agent, status, source, days]);

  useEffect(() => {
    const next: Record<string, string> = {};
    if (agent) next.agent = agent;
    if (q) next.q = q;
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agent, q]);

  const candidates = ["", ...agents.map((a) => a.id)];

  return (
    <div className="page">
      <PageHead
        title="调用日志"
        sub="全量请求流水，可按 Agent、状态与来源筛选，点击任意行查看完整链路"
        actions={
          <>
            <button className="btn" onClick={() => load(page)}>
              <RefreshCw size={14} /> 刷新
            </button>
            <button
              className="btn"
              onClick={() => {
                const header = "时间,Agent,版本,来源,渠道,状态,耗时(ms),输入Tokens,输出Tokens,成本,输入\n";
                const body = rows
                  .map((r) =>
                    [
                      fmtTime(r.created_at),
                      r.agent_name ?? "",
                      r.version,
                      r.source,
                      r.channel,
                      r.status,
                      r.latency_ms,
                      r.tokens_in,
                      r.tokens_out,
                      r.cost,
                      `"${r.input.replace(/"/g, '""')}"`,
                    ].join(",")
                  )
                  .join("\n");
                const blob = new Blob(["\ufeff" + header + body], { type: "text/csv;charset=utf-8" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `agentforge-runs-${Date.now()}.csv`;
                a.click();
                URL.revokeObjectURL(url);
              }}
            >
              <Download size={14} /> 导出 CSV
            </button>
          </>
        }
      />

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-body" style={{ padding: "14px 16px", display: "flex", gap: 10, flexWrap: "wrap" }}>
          <div className="search" style={{ flex: "1 1 220px", minWidth: 200 }}>
            <Search size={14} />
            <input
              className="input"
              placeholder="搜索输入或输出内容，回车触发"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && load(1)}
            />
          </div>
          <select className="select" style={{ width: 160 }} value={agent} onChange={(e) => setAgent(e.target.value)}>
            <option value="">全部 Agent</option>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <select className="select" style={{ width: 120 }} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">全部状态</option>
            <option value="success">成功</option>
            <option value="error">失败</option>
          </select>
          <select className="select" style={{ width: 130 }} value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">全部来源</option>
            <option value="api">API 调用</option>
            <option value="debug">调试台</option>
          </select>
          <select className="select" style={{ width: 120 }} value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="1">近 24 小时</option>
            <option value="7">近 7 天</option>
            <option value="14">近 14 天</option>
            <option value="30">近 30 天</option>
          </select>
          <button className="btn btn-primary" onClick={() => load(1)}>
            查询
          </button>
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th style={{ width: 132 }}>时间</th>
                <th>Agent</th>
                <th>输入摘要</th>
                <th>版本</th>
                <th>来源</th>
                <th>状态</th>
                <th className="right">耗时</th>
                <th className="right">Tokens</th>
                <th className="right">成本</th>
              </tr>
            </thead>
            <tbody>
              {loading &&
                [0, 1, 2, 3, 4].map((i) => (
                  <tr key={i}>
                    <td colSpan={9}>
                      <div className="skeleton" style={{ height: 18 }} />
                    </td>
                  </tr>
                ))}
              {!loading &&
                rows.map((r) => (
                  <tr key={r.id} className="clickable" onClick={() => setRunId(r.id)}>
                    <td className="text-sm muted" title={fmtTime(r.created_at)}>
                      {timeAgo(r.created_at)}
                    </td>
                    <td className="strong">{r.agent_name}</td>
                    <td>
                      <div className="cell-clip" style={{ maxWidth: 380 }}>
                        {r.input}
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-gray">{r.version}</span>
                    </td>
                    <td className="text-sm">{SOURCE_LABEL[r.source] ?? r.source}</td>
                    <td>
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="right num">{fmtLatency(r.latency_ms)}</td>
                    <td className="right num">{fmtNum(r.tokens_in + r.tokens_out)}</td>
                    <td className="right num">{fmtCost(r.cost)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {!loading && rows.length === 0 && <EmptyState text="没有符合条件的调用记录" />}
        {!loading && rows.length > 0 && (
          <Pagination page={page} total={total} pageSize={PAGE_SIZE} onChange={(p) => load(p)} />
        )}
      </div>

      <div className="text-sm muted" style={{ marginTop: 10 }}>
        当前筛选共 {total} 条记录
        {agent ? ` · Agent 已限定` : ""}
        {candidates.length ? "" : ""}
      </div>

      <RunDrawer runId={runId} onClose={() => setRunId(null)} />
    </div>
  );
}
