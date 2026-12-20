import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Database, FlaskConical, Play, Plus, Trash2 } from "lucide-react";
import {
  api,
  fmtPct,
  timeAgo,
  type Agent,
  type Dataset,
  type DatasetDetail,
  type EvalTask,
} from "../api";
import {
  CopyBtn,
  Drawer,
  EmptyState,
  Modal,
  PageHead,
  Progress,
  StatusBadge,
  useToast,
} from "../components/ui";

export default function Evals() {
  const [tab, setTab] = useState<"tasks" | "datasets">("tasks");
  const [tasks, setTasks] = useState<EvalTask[] | null>(null);
  const [datasets, setDatasets] = useState<Dataset[] | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const nav = useNavigate();
  const toast = useToast();

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ agent_id: "", version_id: "", dataset_id: "" });
  const [agentVersions, setAgentVersions] = useState<{ id: string; version: string; label: string }[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [dsOpen, setDsOpen] = useState<string | null>(null);
  const [dsDetail, setDsDetail] = useState<DatasetDetail | null>(null);
  const [newCase, setNewCase] = useState({ input: "", expected: "" });

  const load = () => {
    api.evals().then((r) => setTasks(r.items));
    api.datasets().then((r) => setDatasets(r.items));
  };

  useEffect(() => {
    load();
    api.agents().then((r) => {
      setAgents(r.items);
      if (r.items[0]) setForm((f) => ({ ...f, agent_id: r.items[0].id }));
    });
  }, []);

  useEffect(() => {
    if (!form.agent_id) return;
    api.versions(form.agent_id).then((r) => {
      setAgentVersions(r.items.map((v: any) => ({ id: v.id, version: v.version, label: v.label })));
      const active = r.items.find((v: any) => v.is_active) ?? r.items[0];
      setForm((f) => ({ ...f, version_id: active?.id ?? "" }));
    });
  }, [form.agent_id]);

  useEffect(() => {
    if (dsOpen) api.dataset(dsOpen).then(setDsDetail);
    else setDsDetail(null);
  }, [dsOpen]);

  const openCreate = (datasetId?: string) => {
    setForm((f) => ({ ...f, dataset_id: datasetId ?? datasets?.[0]?.id ?? "" }));
    setCreateOpen(true);
  };

  const submit = async () => {
    if (!form.agent_id || !form.dataset_id) {
      toast("请选择 Agent 与数据集", "error");
      return;
    }
    setSubmitting(true);
    try {
      const task = await api.createEval(form);
      toast("评测完成，正在打开报告", "success");
      setCreateOpen(false);
      nav(`/evals/${task.id}`);
    } catch (e: any) {
      toast(e.message ?? "评测失败", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const addCase = async () => {
    if (!dsOpen || !newCase.input.trim()) return;
    await api.addCase(dsOpen, { input: newCase.input, expected: newCase.expected });
    setNewCase({ input: "", expected: "" });
    api.dataset(dsOpen).then(setDsDetail);
    load();
    toast("用例已添加", "success");
  };

  const removeCase = async (caseId: string) => {
    if (!dsOpen) return;
    await api.deleteCase(dsOpen, caseId);
    setDsOpen(dsOpen);
    api.dataset(dsOpen).then(setDsDetail);
    load();
  };

  const avgPass = tasks?.length ? tasks.reduce((s, t) => s + t.pass_rate, 0) / tasks.length : 0;
  const totalCases = datasets?.reduce((s, d) => s + d.case_count, 0) ?? 0;

  return (
    <div className="page">
      <PageHead
        title="评测中心"
        sub="用固定数据集回归 Prompt 版本，把「感觉还行」变成可量化的通过率"
        actions={
          <>
            <button className="btn" onClick={() => setTab("datasets")}>
              <Database size={14} /> 管理数据集
            </button>
            <button className="btn btn-primary" onClick={() => openCreate()}>
              <Play size={14} /> 发起评测
            </button>
          </>
        }
      />

      <div className="kpi-grid">
        <div className="kpi">
          <div className="kpi-top">累计评测任务</div>
          <div className="kpi-value">{tasks?.length ?? "—"}</div>
          <div className="kpi-foot">覆盖 {datasets?.length ?? 0} 个数据集</div>
        </div>
        <div className="kpi">
          <div className="kpi-top">平均通过率</div>
          <div className="kpi-value">{fmtPct(avgPass, 1)}</div>
          <div className="kpi-foot">通过阈值 45 分（规则打分）</div>
        </div>
        <div className="kpi">
          <div className="kpi-top">用例总数</div>
          <div className="kpi-value">{totalCases}</div>
          <div className="kpi-foot">人工标注标准答案</div>
        </div>
        <div className="kpi">
          <div className="kpi-top">最高通过率</div>
          <div className="kpi-value">{fmtPct(Math.max(0, ...(tasks ?? []).map((t) => t.pass_rate)), 0)}</div>
          <div className="kpi-foot">来自最新 Prompt 版本</div>
        </div>
      </div>

      <div className="tabs">
        <button className={`tab ${tab === "tasks" ? "active" : ""}`} onClick={() => setTab("tasks")}>
          评测任务<span className="count">{tasks?.length ?? 0}</span>
        </button>
        <button className={`tab ${tab === "datasets" ? "active" : ""}`} onClick={() => setTab("datasets")}>
          评测数据集<span className="count">{datasets?.length ?? 0}</span>
        </button>
      </div>

      {tab === "tasks" && (
        <div className="card">
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Agent / 版本</th>
                  <th>数据集</th>
                  <th style={{ width: 180 }}>通过率</th>
                  <th className="right">通过/总数</th>
                  <th className="right">平均分</th>
                  <th className="right">平均耗时</th>
                  <th>状态</th>
                  <th className="right">执行时间</th>
                </tr>
              </thead>
              <tbody>
                {(tasks ?? []).map((t) => (
                  <tr key={t.id} className="clickable" onClick={() => nav(`/evals/${t.id}`)}>
                    <td>
                      <div className="strong">{t.agent_name}</div>
                      <div className="text-sm muted">
                        <span className="badge badge-gray" style={{ padding: "0 6px" }}>
                          {t.version}
                        </span>
                      </div>
                    </td>
                    <td className="text-sm">{t.dataset_name}</td>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <Progress value={t.pass_rate} />
                        <span className="num strong" style={{ width: 42, textAlign: "right" }}>
                          {fmtPct(t.pass_rate, 0)}
                        </span>
                      </div>
                    </td>
                    <td className="right num">
                      {t.passed} / {t.total}
                    </td>
                    <td className="right num">{t.avg_score.toFixed(2)}</td>
                    <td className="right num">{t.avg_latency}ms</td>
                    <td>
                      <StatusBadge status={t.status} />
                    </td>
                    <td className="right text-sm muted">{timeAgo(t.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {tasks && tasks.length === 0 && <EmptyState text="还没有评测任务，点击右上角发起" />}
          </div>
        </div>
      )}

      {tab === "datasets" && (
        <div className="agent-grid">
          {(datasets ?? []).map((d) => (
            <div className="agent-card" key={d.id} onClick={() => setDsOpen(d.id)}>
              <div className="agent-card-top">
                <div className="agent-avatar" style={{ background: "linear-gradient(135deg,#34d399,#047857)" }}>
                  <Database size={17} />
                </div>
                <div style={{ flex: 1 }}>
                  <div className="agent-name">
                    {d.name}
                    <span className="badge badge-gray">{d.category}</span>
                  </div>
                  <div className="agent-desc">{d.description}</div>
                </div>
              </div>
              <div className="agent-stats">
                <div>
                  <div className="agent-stat-label">用例数</div>
                  <div className="agent-stat-value">{d.case_count}</div>
                </div>
                <div>
                  <div className="agent-stat-label">评测次数</div>
                  <div className="agent-stat-value">{d.eval_count}</div>
                </div>
                <div>
                  <div className="agent-stat-label">最佳通过率</div>
                  <div className="agent-stat-value">{fmtPct(d.best_pass_rate, 0)}</div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 12 }} onClick={(e) => e.stopPropagation()}>
                <button className="btn btn-sm" style={{ flex: 1 }} onClick={() => setDsOpen(d.id)}>
                  查看用例
                </button>
                <button className="btn btn-sm btn-subtle" style={{ flex: 1 }} onClick={() => openCreate(d.id)}>
                  <Play size={12} /> 用它评测
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={createOpen}
        title="发起评测"
        sub="将按顺序跑完数据集内所有用例，并生成可下钻的失败原因"
        onClose={() => setCreateOpen(false)}
        footer={
          <>
            <button className="btn" onClick={() => setCreateOpen(false)}>
              取消
            </button>
            <button className="btn btn-primary" onClick={submit} disabled={submitting}>
              <FlaskConical size={14} /> {submitting ? "评测中…" : "开始评测"}
            </button>
          </>
        }
      >
        <div className="field">
          <label className="label">
            被测 Agent<span className="req">*</span>
          </label>
          <select
            className="select"
            value={form.agent_id}
            onChange={(e) => setForm({ ...form, agent_id: e.target.value })}
          >
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}（{a.category}）
              </option>
            ))}
          </select>
        </div>
        <div className="row-2">
          <div className="field">
            <label className="label">Prompt 版本</label>
            <select
              className="select"
              value={form.version_id}
              onChange={(e) => setForm({ ...form, version_id: e.target.value })}
            >
              {agentVersions.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.version} · {v.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="label">数据集</label>
            <select
              className="select"
              value={form.dataset_id}
              onChange={(e) => setForm({ ...form, dataset_id: e.target.value })}
            >
              {(datasets ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}（{d.case_count} 条）
                </option>
              ))}
            </select>
          </div>
        </div>
        <div
          style={{
            background: "var(--panel-2)",
            border: "1px solid var(--line)",
            borderRadius: 10,
            padding: "10px 12px",
            fontSize: 12,
            color: "var(--muted)",
          }}
        >
          评测会真实调用内置推理引擎，产生的 Token 计入用量；评测结束后可在报告页逐条对比期望输出与实际输出。
        </div>
      </Modal>

      <Drawer
        open={!!dsOpen}
        onClose={() => setDsOpen(null)}
        title={dsDetail?.name ?? "数据集"}
        sub={dsDetail ? `${dsDetail.cases.length} 条用例 · ${dsDetail.category}` : ""}
        width={680}
      >
        {!dsDetail && <div className="skeleton" style={{ height: 240 }} />}
        {dsDetail && (
          <>
            <p className="text-sm muted" style={{ marginTop: 0 }}>
              {dsDetail.description}
            </p>
            <div className="section-title" style={{ marginTop: 18 }}>
              用例列表
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {dsDetail.cases.map((c, i) => (
                <div key={c.id} style={{ border: "1px solid var(--line)", borderRadius: 11, padding: "11px 13px" }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
                    <span className="rank-idx">{i + 1}</span>
                    <span className="badge badge-gray">{c.difficulty}</span>
                    {c.tags.map((t) => (
                      <span key={t} className="pill">
                        {t}
                      </span>
                    ))}
                    <button
                      className="icon-btn"
                      style={{ marginLeft: "auto", width: 26, height: 26 }}
                      onClick={() => removeCase(c.id)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 540, marginBottom: 5 }}>{c.input}</div>
                  <div className="text-sm muted" style={{ lineHeight: 1.6 }}>
                    期望：{c.expected}
                  </div>
                </div>
              ))}
            </div>

            <div className="section-title" style={{ marginTop: 22 }}>
              新增用例
            </div>
            <div className="field">
              <textarea
                className="textarea"
                rows={2}
                placeholder="输入问题 / 请求"
                value={newCase.input}
                onChange={(e) => setNewCase({ ...newCase, input: e.target.value })}
              />
            </div>
            <div className="field">
              <textarea
                className="textarea"
                rows={2}
                placeholder="期望的关键信息（用于规则打分）"
                value={newCase.expected}
                onChange={(e) => setNewCase({ ...newCase, expected: e.target.value })}
              />
            </div>
            <button className="btn btn-primary btn-block" onClick={addCase}>
              <Plus size={14} /> 添加到数据集
            </button>
          </>
        )}
      </Drawer>
    </div>
  );
}
