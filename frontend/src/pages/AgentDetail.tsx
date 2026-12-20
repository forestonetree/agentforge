import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ChevronRight,
  CirclePlay,
  GitCompare,
  Layers,
  Play,
  Plus,
  Power,
  RotateCcw,
  Save,
  Sparkles,
  Wrench,
} from "lucide-react";
import {
  api,
  fmtCost,
  fmtLatency,
  fmtNum,
  fmtPct,
  fmtTime,
  timeAgo,
  type Agent,
  type PromptVersion,
  type RunBrief,
} from "../api";
import { AgentAvatar, CopyBtn, EmptyState, Modal, Progress, StatusBadge, useToast } from "../components/ui";
import RunDrawer from "../components/RunDrawer";

type Detail = Agent & {
  versions: PromptVersion[];
  recent_runs: RunBrief[];
  evals: { id: string; version: string; dataset: string; pass_rate: number; total: number; status: string; created_at: string }[];
};

const TABS = [
  { key: "overview", label: "概览" },
  { key: "versions", label: "Prompt 与版本" },
  { key: "debug", label: "调试台" },
  { key: "logs", label: "调用日志" },
];

export default function AgentDetail() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") ?? "overview";

  const [agent, setAgent] = useState<Detail | null>(null);
  const [runId, setRunId] = useState<string | null>(null);

  // 版本对比
  const [base, setBase] = useState("");
  const [target, setTarget] = useState("");
  const [diff, setDiff] = useState<any>(null);

  // 调试台
  const [input, setInput] = useState("我 11 月 28 号下的订单到现在还没发货，能帮我看看吗？订单号 202611280093");
  const [debugVersion, setDebugVersion] = useState("");
  const [temperature, setTemperature] = useState(0.4);
  const [maxTokens, setMaxTokens] = useState(1200);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<any>(null);

  // 新建版本
  const [versionModal, setVersionModal] = useState(false);
  const [vForm, setVForm] = useState({ label: "", changelog: "", system_prompt: "", temperature: 0.4, max_tokens: 1200 });

  const load = useCallback(() => {
    api.agent(id).then((data) => {
      setAgent(data);
      const active = data.versions.find((v) => v.is_active) ?? data.versions[0];
      if (active) {
        setDebugVersion((prev) => prev || active.id);
        setTemperature(active.temperature);
        setMaxTokens(active.max_tokens);
        setBase((prev) => prev || data.versions[data.versions.length - 1]?.id || active.id);
        setTarget((prev) => prev || active.id);
      }
    });
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (base && target && base !== target) {
      api.diff(id, base, target).then(setDiff).catch(() => setDiff(null));
    } else {
      setDiff(null);
    }
  }, [base, target, id]);

  const versions = agent?.versions ?? [];

  const toggleStatus = async () => {
    if (!agent) return;
    const next = agent.status === "online" ? "offline" : "online";
    await api.updateAgent(agent.id, { status: next });
    toast(next === "online" ? "已发布上线" : "已下线，API 调用将被拒绝", "success");
    load();
  };

  const run = async () => {
    if (!input.trim()) return;
    setRunning(true);
    setResult(null);
    try {
      const res = await api.debug(id, {
        input,
        version_id: debugVersion,
        temperature,
        max_tokens: maxTokens,
      });
      setResult(res);
      toast("运行完成", "success");
      load();
    } catch (e: any) {
      toast(e.message ?? "运行失败", "error");
    } finally {
      setRunning(false);
    }
  };

  const openVersionModal = (patch?: Partial<typeof vForm>) => {
    const active = versions.find((v) => v.id === debugVersion) ?? versions.find((v) => v.is_active);
    setVForm({
      label: "",
      changelog: "",
      system_prompt: active?.system_prompt ?? "",
      temperature,
      max_tokens: maxTokens,
      ...patch,
    });
    setVersionModal(true);
  };

  const createVersion = async () => {
    try {
      await api.createVersion(id, {
        ...vForm,
        tools: versions[0]?.tools ?? [],
        author: "林晓",
      });
      toast("新版本已创建，可在版本列表设为线上", "success");
      setVersionModal(false);
      load();
    } catch (e: any) {
      toast(e.message ?? "创建失败", "error");
    }
  };

  const activate = async (versionId: string) => {
    await api.activateVersion(id, versionId);
    toast("已切换线上版本，新请求立即生效", "success");
    load();
  };

  const activeVersion = useMemo(() => versions.find((v) => v.is_active), [versions]);

  if (!agent) {
    return (
      <div className="page">
        <div className="skeleton" style={{ height: 90, marginBottom: 16 }} />
        <div className="skeleton" style={{ height: 320 }} />
      </div>
    );
  }

  return (
    <div className="page">
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
        <button className="btn btn-sm btn-ghost" onClick={() => nav("/agents")}>
          <ArrowLeft size={14} /> Agent 列表
        </button>
        <ChevronRight size={13} color="#c2c8d6" />
        <span className="text-sm muted">{agent.category}</span>
      </div>

      <div className="page-head" style={{ marginBottom: 16 }}>
        <AgentAvatar name={agent.name} color={agent.color} size={52} radius={14} />
        <div style={{ minWidth: 0 }}>
          <h1 className="page-title" style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {agent.name}
            <StatusBadge status={agent.status} />
            <span className="badge badge-gray">{agent.version}</span>
          </h1>
          <p className="page-sub">{agent.description}</p>
          <div className="text-sm muted" style={{ marginTop: 6, display: "flex", gap: 14, flexWrap: "wrap" }}>
            <span>负责人 {agent.owner}</span>
            <span>模型 {agent.model}</span>
            <span>创建于 {fmtTime(agent.created_at).slice(0, 10)}</span>
            <span>更新于 {timeAgo(agent.updated_at)}</span>
          </div>
        </div>
        <div className="page-actions">
          <button className="btn" onClick={() => setParams({ tab: "debug" })}>
            <CirclePlay size={14} /> 调试
          </button>
          <button className="btn" onClick={() => openVersionModal()}>
            <Plus size={14} /> 新建版本
          </button>
          <button className={agent.status === "online" ? "btn btn-danger" : "btn btn-primary"} onClick={toggleStatus}>
            <Power size={14} /> {agent.status === "online" ? "下线" : "发布上线"}
          </button>
        </div>
      </div>

      <div className="kpi-grid">
        {[
          { k: "近 7 日调用", v: fmtNum(agent.stats.runs), extra: `${fmtPct(agent.stats.success_rate)} 成功` },
          { k: "平均耗时", v: fmtLatency(agent.stats.avg_latency), extra: "P95 见调用日志" },
          { k: "7 日 Token", v: fmtNum(agent.stats.tokens), extra: fmtCost(agent.stats.cost) + " 成本" },
          { k: "Prompt 版本", v: String(versions.length), extra: `线上 ${activeVersion?.version ?? "—"}` },
        ].map((s) => (
          <div className="kpi" key={s.k}>
            <div className="kpi-top">{s.k}</div>
            <div className="kpi-value" style={{ fontSize: 23 }}>
              {s.v}
            </div>
            <div className="kpi-foot">{s.extra}</div>
          </div>
        ))}
      </div>

      <div className="tabs">
        {TABS.map((t) => (
          <button
            key={t.key}
            className={`tab ${tab === t.key ? "active" : ""}`}
            onClick={() => setParams({ tab: t.key })}
          >
            {t.label}
            {t.key === "versions" && <span className="count">{versions.length}</span>}
            {t.key === "logs" && <span className="count">{agent.recent_runs.length}</span>}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="grid-main">
          <div>
            <div className="card" style={{ marginBottom: 16 }}>
              <div className="card-head">
                <div>
                  <h3 className="card-title">当前线上 Prompt</h3>
                  <p className="card-sub">
                    {activeVersion?.version} · {activeVersion?.label} · 温度 {activeVersion?.temperature}
                  </p>
                </div>
                <div className="spacer" />
                <CopyBtn text={activeVersion?.system_prompt ?? agent.system_prompt} />
              </div>
              <div className="card-body">
                <div className="prompt-box">{activeVersion?.system_prompt ?? agent.system_prompt}</div>
              </div>
            </div>

            <div className="card">
              <div className="card-head">
                <h3 className="card-title">最近调用</h3>
                <div className="spacer" />
                <span className="link text-sm" onClick={() => setParams({ tab: "logs" })}>
                  全部
                </span>
              </div>
              <div className="table-wrap">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>输入</th>
                      <th>版本</th>
                      <th>状态</th>
                      <th className="right">耗时</th>
                      <th className="right">时间</th>
                    </tr>
                  </thead>
                  <tbody>
                    {agent.recent_runs.slice(0, 6).map((r) => (
                      <tr key={r.id} className="clickable" onClick={() => setRunId(r.id)}>
                        <td>
                          <div className="cell-clip" style={{ maxWidth: 340 }}>
                            {r.input}
                          </div>
                        </td>
                        <td>
                          <span className="badge badge-gray">{r.version}</span>
                        </td>
                        <td>
                          <StatusBadge status={r.status} />
                        </td>
                        <td className="right num">{fmtLatency(r.latency_ms)}</td>
                        <td className="right text-sm muted">{timeAgo(r.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div>
            <div className="card" style={{ marginBottom: 16 }}>
              <div className="card-head">
                <h3 className="card-title">工具与标签</h3>
              </div>
              <div className="card-body">
                <div className="section-title" style={{ fontSize: 12, color: "var(--muted)" }}>
                  已挂载工具
                </div>
                <div className="tag-list" style={{ marginBottom: 14 }}>
                  {agent.tools.length ? (
                    agent.tools.map((t) => (
                      <span key={t} className="pill">
                        <Wrench size={10} style={{ marginRight: 4 }} />
                        {t}
                      </span>
                    ))
                  ) : (
                    <span className="muted text-sm">未挂载工具</span>
                  )}
                </div>
                <div className="section-title" style={{ fontSize: 12, color: "var(--muted)" }}>
                  标签
                </div>
                <div className="tag-list">
                  {agent.tags.map((t) => (
                    <span key={t} className="pill">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="card">
              <div className="card-head">
                <h3 className="card-title">评测记录</h3>
              </div>
              <div className="card-body" style={{ paddingTop: 0 }}>
                {agent.evals.length === 0 && <div className="muted text-sm">还没有跑过评测</div>}
                {agent.evals.map((e) => (
                  <div
                    key={e.id}
                    onClick={() => nav(`/evals/${e.id}`)}
                    style={{ padding: "10px 0", borderBottom: "1px solid #f3f5f9", cursor: "pointer" }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                      <span className="badge badge-blue">{e.version}</span>
                      <span className="text-sm strong">{e.dataset}</span>
                      <span style={{ marginLeft: "auto", fontSize: 12.5, fontWeight: 600 }}>
                        {fmtPct(e.pass_rate, 0)}
                      </span>
                    </div>
                    <div style={{ marginTop: 6 }}>
                      <Progress value={e.pass_rate} />
                    </div>
                    <div className="text-sm muted" style={{ marginTop: 4 }}>
                      {e.total} 条用例 · {timeAgo(e.created_at)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "versions" && (
        <div className="two-col">
          <div className="card sticky-side">
            <div className="card-head">
              <h3 className="card-title">版本历史</h3>
              <div className="spacer" />
              <button className="icon-btn" onClick={() => openVersionModal()}>
                <Plus size={16} />
              </button>
            </div>
            <div className="card-body" style={{ paddingTop: 0 }}>
              {versions.map((v) => (
                <div
                  key={v.id}
                  className={`version-item ${v.is_active ? "active" : ""}`}
                  onClick={() => setTarget(v.id)}
                >
                  <div className="vname">
                    {v.version}
                    {v.is_active && <span className="badge badge-green">线上</span>}
                  </div>
                  <div className="vmeta">{v.label}</div>
                  <div className="vmeta">
                    {v.author} · {timeAgo(v.created_at)}
                  </div>
                  {!v.is_active && (
                    <div
                      className="link text-sm"
                      style={{ marginTop: 5 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        activate(v.id);
                      }}
                    >
                      <RotateCcw size={11} style={{ marginRight: 3 }} />
                      设为线上
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-head" style={{ flexWrap: "wrap" }}>
              <div style={{ width: "100%", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <GitCompare size={15} color="var(--brand)" />
                <span className="card-title">Prompt 版本对比</span>
                <div style={{ marginLeft: "auto", display: "flex", gap: 6, alignItems: "center" }}>
                  <select className="select" style={{ width: 106, height: 30 }} value={base} onChange={(e) => setBase(e.target.value)}>
                    {versions.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.version}（基准）
                      </option>
                    ))}
                  </select>
                  <span className="muted">→</span>
                  <select className="select" style={{ width: 106, height: 30 }} value={target} onChange={(e) => setTarget(e.target.value)}>
                    {versions.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.version}（对比）
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
            <div className="card-body">
              {base === target && <EmptyState text="请选择两个不同的版本进行对比" />}
              {base !== target && !diff && <div className="skeleton" style={{ height: 260 }} />}
              {diff && (
                <>
                  <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 12, flexWrap: "wrap" }}>
                    <span className="badge badge-green">+{diff.added} 行</span>
                    {diff.removed > 0 && <span className="badge badge-red">-{diff.removed} 行</span>}
                    <span className="text-sm muted">
                      {diff.target.version} · {diff.target.label} — {diff.target.changelog}
                    </span>
                  </div>
                  <div className="prompt-box" style={{ padding: "10px 8px" }}>
                    {diff.lines.map((l: any, i: number) => (
                      <div key={i} className={`diff-line ${l.type === "add" ? "diff-add" : l.type === "del" ? "diff-del" : ""}`}>
                        <span className="sign">{l.type === "add" ? "+" : l.type === "del" ? "-" : ""}</span>
                        <span>{l.text || " "}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === "debug" && (
        <div className="grid-main" style={{ gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.15fr)" }}>
          <div className="card">
            <div className="card-head">
              <div>
                <h3 className="card-title">运行参数</h3>
                <p className="card-sub">调试运行会计入调用日志，不影响线上流量</p>
              </div>
            </div>
            <div className="card-body">
              <div className="field">
                <label className="label">使用版本</label>
                <select className="select" value={debugVersion} onChange={(e) => setDebugVersion(e.target.value)}>
                  {versions.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.version} · {v.label}
                      {v.is_active ? "（线上）" : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="row-2">
                <div className="field">
                  <label className="label">温度 {temperature.toFixed(2)}</label>
                  <input
                    type="range"
                    min={0}
                    max={1.2}
                    step={0.05}
                    value={temperature}
                    onChange={(e) => setTemperature(Number(e.target.value))}
                    style={{ width: "100%", accentColor: "#4f46e5" }}
                  />
                  <div className="hint">越低越稳定，客服类建议 0.2–0.5</div>
                </div>
                <div className="field">
                  <label className="label">最大输出 Tokens</label>
                  <input
                    className="input"
                    type="number"
                    value={maxTokens}
                    onChange={(e) => setMaxTokens(Number(e.target.value))}
                  />
                  <div className="hint">影响成本与截断风险</div>
                </div>
              </div>
              <div className="field">
                <label className="label">测试输入</label>
                <textarea className="textarea" rows={7} value={input} onChange={(e) => setInput(e.target.value)} />
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn btn-primary" style={{ flex: 1 }} onClick={run} disabled={running}>
                  <Play size={14} /> {running ? "推理中…" : "运行"}
                </button>
                <button className="btn" onClick={() => openVersionModal({ changelog: "调试台调参后保存" })}>
                  <Save size={14} /> 存为版本
                </button>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <div>
                <h3 className="card-title">输出结果</h3>
                <p className="card-sub">{result ? `${result.version} · ${result.model}` : "尚未运行"}</p>
              </div>
              <div className="spacer" />
              {result && <CopyBtn text={result.output} label="复制输出" />}
            </div>
            <div className="card-body">
              {!result && !running && (
                <EmptyState text="输入测试内容后点击运行，查看模型输出与执行链路" />
              )}
              {running && <div className="skeleton" style={{ height: 260 }} />}
              {result && !running && (
                <>
                  <div style={{ display: "flex", gap: 7, marginBottom: 12, flexWrap: "wrap" }}>
                    <span className="badge badge-green">{fmtLatency(result.latency_ms)}</span>
                    <span className="badge badge-blue">
                      {result.tokens_in} in / {result.tokens_out} out
                    </span>
                    <span className="badge badge-gray">{fmtCost(result.cost)}</span>
                    <span className="badge badge-violet">{result.trace.length} 步链路</span>
                  </div>
                  <div className="prompt-box" style={{ marginBottom: 18, maxHeight: 340 }}>
                    {result.output}
                  </div>
                  <div className="section-title">执行链路</div>
                  <div className="trace">
                    {result.trace.map((s: any, i: number) => (
                      <div className="trace-item" key={i}>
                        <span className="trace-dot ok" />
                        <div className="trace-name">
                          {s.name}
                          <span style={{ color: "var(--muted)", fontWeight: 400, fontSize: 11.5 }}>{s.latency_ms}ms</span>
                        </div>
                        <div className="trace-detail">{s.detail}</div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === "logs" && (
        <div className="card">
          <div className="card-head">
            <div>
              <h3 className="card-title">最近 {agent.recent_runs.length} 次调用</h3>
              <p className="card-sub">点击行查看完整输入输出与链路</p>
            </div>
            <div className="spacer" />
            <Link className="btn btn-sm" to={`/logs?agent=${agent.id}`}>
              在日志中筛选
            </Link>
          </div>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>输入摘要</th>
                  <th>版本</th>
                  <th>来源</th>
                  <th>渠道</th>
                  <th>状态</th>
                  <th className="right">耗时</th>
                  <th className="right">Tokens</th>
                  <th className="right">时间</th>
                </tr>
              </thead>
              <tbody>
                {agent.recent_runs.map((r) => (
                  <tr key={r.id} className="clickable" onClick={() => setRunId(r.id)}>
                    <td>
                      <div className="cell-clip" style={{ maxWidth: 380 }}>
                        {r.input}
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-gray">{r.version}</span>
                    </td>
                    <td className="text-sm">{r.source}</td>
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
      )}

      <Modal
        open={versionModal}
        title="新建 Prompt 版本"
        sub="保存后不会自动上线，确认评测通过再切换线上版本"
        onClose={() => setVersionModal(false)}
        footer={
          <>
            <button className="btn" onClick={() => setVersionModal(false)}>
              取消
            </button>
            <button className="btn btn-primary" onClick={createVersion}>
              <Layers size={14} /> 保存为 v{versions.length + 1}
            </button>
          </>
        }
      >
        <div className="row-2">
          <div className="field">
            <label className="label">版本名称</label>
            <input
              className="input"
              placeholder="例如：结构化输出优化"
              value={vForm.label}
              onChange={(e) => setVForm({ ...vForm, label: e.target.value })}
            />
          </div>
          <div className="field">
            <label className="label">温度</label>
            <input
              className="input"
              type="number"
              step={0.1}
              value={vForm.temperature}
              onChange={(e) => setVForm({ ...vForm, temperature: Number(e.target.value) })}
            />
          </div>
        </div>
        <div className="field">
          <label className="label">变更说明</label>
          <input
            className="input"
            placeholder="写清楚这次改了什么，便于回滚时判断"
            value={vForm.changelog}
            onChange={(e) => setVForm({ ...vForm, changelog: e.target.value })}
          />
        </div>
        <div className="field">
          <label className="label">系统提示词</label>
          <textarea
            className="textarea"
            rows={12}
            style={{ fontFamily: "var(--mono)", fontSize: 12 }}
            value={vForm.system_prompt}
            onChange={(e) => setVForm({ ...vForm, system_prompt: e.target.value })}
          />
        </div>
      </Modal>

      <RunDrawer runId={runId} onClose={() => setRunId(null)} />
    </div>
  );
}
