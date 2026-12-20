import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Plus, Search, Sparkles } from "lucide-react";
import { api, fmtLatency, fmtPct, timeAgo, type Agent } from "../api";
import { AgentAvatar, EmptyState, Modal, PageHead, StatusBadge, useToast } from "../components/ui";

const CATEGORIES = ["客服", "数据分析", "内容审核", "销售", "研发", "通用"];
const MODELS = [
  "doubao-pro-32k",
  "deepseek-v3",
  "qwen-max",
  "gpt-4o",
  "gpt-4o-mini",
  "claude-3-5-sonnet",
];
const FILTERS = [
  { key: "all", label: "全部" },
  { key: "online", label: "已上线" },
  { key: "draft", label: "草稿" },
  { key: "offline", label: "已下线" },
];

const TEMPLATE = `你是公司的业务助手，负责回答用户关于产品与订单的问题。

## 角色
- 语气专业、克制，先给结论再给依据
- 不确定时明确说明，不编造数据

## 工作流程
1. 识别用户意图并补齐必要信息
2. 需要外部数据时调用工具，不要凭记忆回答
3. 输出结构化结果，便于下游系统解析

## 约束
- 不输出与业务无关的内容
- 涉及金额与时效必须标注口径`;

export default function Agents() {
  const [agents, setAgents] = useState<Agent[] | null>(null);
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();

  const [form, setForm] = useState({
    name: "",
    description: "",
    category: "客服",
    owner: "林晓",
    model: "doubao-pro-32k",
    temperature: 0.7,
    max_tokens: 1024,
    system_prompt: TEMPLATE,
    tags: [] as string[],
  });

  useEffect(() => {
    api.agents().then((r) => setAgents(r.items));
  }, []);

  useEffect(() => {
    if (params.get("new") === "1") {
      setOpen(true);
      params.delete("new");
      setParams(params, { replace: true });
    }
  }, [params]);

  const list = useMemo(() => {
    if (!agents) return [];
    return agents.filter((a) => {
      const okStatus = filter === "all" || a.status === filter;
      const okQ =
        !q ||
        a.name.includes(q) ||
        a.description.includes(q) ||
        a.owner.includes(q) ||
        a.tags.some((t) => t.includes(q));
      return okStatus && okQ;
    });
  }, [agents, filter, q]);

  const submit = async () => {
    if (!form.name.trim()) {
      toast("请填写 Agent 名称", "error");
      return;
    }
    try {
      const created = await api.createAgent(form);
      toast("Agent 已创建，进入配置页", "success");
      setOpen(false);
      nav(`/agents/${created.id}`);
    } catch (e: any) {
      toast(e.message ?? "创建失败", "error");
    }
  };

  return (
    <div className="page">
      <PageHead
        title="Agent 管理"
        sub="统一管理 Agent 的模型配置、Prompt 版本与上下线状态"
        actions={
          <button className="btn btn-primary" onClick={() => setOpen(true)}>
            <Plus size={15} /> 新建 Agent
          </button>
        }
      />

      <div className="toolbar">
        <div className="chips">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              className={`chip ${filter === f.key ? "active" : ""}`}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
              {f.key === "all" && agents ? ` · ${agents.length}` : ""}
            </button>
          ))}
        </div>
        <div className="search" style={{ marginLeft: "auto", width: 250 }}>
          <Search size={14} />
          <input
            className="input"
            placeholder="搜索名称、负责人或标签"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </div>

      {!agents && (
        <div className="agent-grid">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton" style={{ height: 216 }} />
          ))}
        </div>
      )}

      {agents && list.length === 0 && (
        <div className="card">
          <EmptyState text="没有符合条件的 Agent" action={<button className="btn" onClick={() => { setFilter("all"); setQ(""); }}>重置筛选</button>} />
        </div>
      )}

      <div className="agent-grid">
        {list.map((a) => (
          <div key={a.id} className="agent-card" onClick={() => nav(`/agents/${a.id}`)}>
            <div className="agent-card-top">
              <AgentAvatar name={a.name} color={a.color} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="agent-name">
                  {a.name}
                  <StatusBadge status={a.status} />
                </div>
                <div className="agent-desc">{a.description}</div>
              </div>
            </div>

            <div className="agent-meta">
              <span className="badge badge-gray">{a.version}</span>
              <span>{a.model}</span>
              <span>·</span>
              <span>{a.owner}</span>
              <span style={{ marginLeft: "auto" }}>{timeAgo(a.updated_at)}更新</span>
            </div>

            <div className="agent-stats">
              <div>
                <div className="agent-stat-label">7 日调用</div>
                <div className="agent-stat-value">{a.stats.runs}</div>
              </div>
              <div>
                <div className="agent-stat-label">成功率</div>
                <div className="agent-stat-value">{fmtPct(a.stats.success_rate, 1)}</div>
              </div>
              <div>
                <div className="agent-stat-label">平均耗时</div>
                <div className="agent-stat-value">{fmtLatency(a.stats.avg_latency)}</div>
              </div>
            </div>

            {a.tools.length > 0 && (
              <div className="agent-tools">
                {a.tools.map((t) => (
                  <span className="tool-chip" key={t}>
                    {t}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <Modal
        open={open}
        title="新建 Agent"
        sub="创建后将自动生成 v1 基线版本，可先调试再上线"
        onClose={() => setOpen(false)}
        footer={
          <>
            <button className="btn" onClick={() => setOpen(false)}>
              取消
            </button>
            <button className="btn btn-primary" onClick={submit}>
              <Sparkles size={14} /> 创建并配置
            </button>
          </>
        }
      >
        <div className="field">
          <label className="label">
            名称<span className="req">*</span>
          </label>
          <input
            className="input"
            placeholder="例如：售后工单助手"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </div>
        <div className="field">
          <label className="label">一句话描述</label>
          <input
            className="input"
            placeholder="说明它解决什么问题、服务谁"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </div>
        <div className="row-3">
          <div className="field">
            <label className="label">业务类别</label>
            <select
              className="select"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="label">负责人</label>
            <input
              className="input"
              value={form.owner}
              onChange={(e) => setForm({ ...form, owner: e.target.value })}
            />
          </div>
          <div className="field">
            <label className="label">模型</label>
            <select
              className="select"
              value={form.model}
              onChange={(e) => setForm({ ...form, model: e.target.value })}
            >
              {MODELS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label className="label">系统提示词</label>
          <textarea
            className="textarea"
            rows={9}
            style={{ fontFamily: "var(--mono)", fontSize: 12 }}
            value={form.system_prompt}
            onChange={(e) => setForm({ ...form, system_prompt: e.target.value })}
          />
          <div className="hint">已预填通用模板，可直接修改。创建后每次修改都会生成新版本。</div>
        </div>
      </Modal>
    </div>
  );
}
