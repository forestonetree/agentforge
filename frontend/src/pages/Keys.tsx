import { useEffect, useState } from "react";
import { AlertTriangle, KeyRound, Plus, ShieldOff, Trash2 } from "lucide-react";
import { api, fmtNum, timeAgo, type Agent, type ApiKey } from "../api";
import { CopyBtn, EmptyState, Modal, PageHead, Progress, StatusBadge, useToast } from "../components/ui";

export default function Keys() {
  const [keys, setKeys] = useState<ApiKey[] | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<ApiKey | null>(null);
  const [form, setForm] = useState({ name: "", agent_id: "", monthly_quota: 1_000_000 });
  const toast = useToast();

  const load = () => api.keys().then((r) => setKeys(r.items));

  useEffect(() => {
    load();
    api.agents().then((r) => setAgents(r.items));
  }, []);

  const create = async () => {
    if (!form.name.trim()) {
      toast("请填写密钥名称", "error");
      return;
    }
    try {
      const key = await api.createKey({
        name: form.name,
        agent_id: form.agent_id || null,
        monthly_quota: form.monthly_quota,
      } as any);
      setCreated(key);
      setOpen(false);
      setForm({ name: "", agent_id: "", monthly_quota: 1_000_000 });
      load();
    } catch (e: any) {
      toast(e.message ?? "创建失败", "error");
    }
  };

  const revoke = async (k: ApiKey) => {
    await api.revokeKey(k.id);
    toast("密钥已吊销，调用将立即失效", "success");
    load();
  };

  const remove = async (k: ApiKey) => {
    await api.deleteKey(k.id);
    toast("密钥已删除", "success");
    load();
  };

  const active = keys?.filter((k) => k.status === "active") ?? [];
  const totalUsed = keys?.reduce((s, k) => s + k.used, 0) ?? 0;

  return (
    <div className="page">
      <PageHead
        title="API 密钥"
        sub="密钥用于服务端调用 Agent，按密钥统计用量与配额；泄露后请立即吊销"
        actions={
          <button className="btn btn-primary" onClick={() => setOpen(true)}>
            <Plus size={15} /> 创建密钥
          </button>
        }
      />

      <div className="kpi-grid">
        <div className="kpi">
          <div className="kpi-top">启用中的密钥</div>
          <div className="kpi-value">{active.length}</div>
          <div className="kpi-foot">共 {keys?.length ?? 0} 个（含已吊销）</div>
        </div>
        <div className="kpi">
          <div className="kpi-top">本月累计 Token</div>
          <div className="kpi-value">{fmtNum(totalUsed)}</div>
          <div className="kpi-foot">所有密钥合计</div>
        </div>
        <div className="kpi">
          <div className="kpi-top">配额使用率</div>
          <div className="kpi-value">
            {keys && keys.length
              ? ((totalUsed / keys.reduce((s, k) => s + k.monthly_quota, 0)) * 100).toFixed(1)
              : "0"}
            <small>%</small>
          </div>
          <div className="kpi-foot">按自然月重置</div>
        </div>
        <div className="kpi">
          <div className="kpi-top">最近调用</div>
          <div className="kpi-value" style={{ fontSize: 20 }}>
            {timeAgo(
              keys
                ?.map((k) => k.last_used_at)
                .filter(Boolean)
                .sort()
                .reverse()[0] as string
            )}
          </div>
          <div className="kpi-foot">所有密钥最后一次使用</div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h3 className="card-title">密钥列表</h3>
          <div className="spacer" />
          <span className="text-sm muted">列表中的密钥已脱敏，仅创建时展示一次</span>
        </div>
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>名称</th>
                <th>密钥</th>
                <th>绑定 Agent</th>
                <th style={{ width: 190 }}>本月用量</th>
                <th>状态</th>
                <th className="right">最近使用</th>
                <th className="right">操作</th>
              </tr>
            </thead>
            <tbody>
              {(keys ?? []).map((k) => (
                <tr key={k.id}>
                  <td>
                    <div className="strong">{k.name}</div>
                    <div className="text-sm muted">创建于 {timeAgo(k.created_at)}</div>
                  </td>
                  <td>
                    <span className="mono" style={{ color: "var(--text-2)" }}>
                      {k.token}
                    </span>
                  </td>
                  <td className="text-sm">{k.agent_name ?? <span className="muted">全部 Agent</span>}</td>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <Progress value={k.usage_rate} tone={k.usage_rate > 0.9 ? "red" : "green"} />
                      <span className="num text-sm" style={{ width: 34, textAlign: "right" }}>
                        {(k.usage_rate * 100).toFixed(0)}%
                      </span>
                    </div>
                    <div className="text-sm muted" style={{ marginTop: 3 }}>
                      {fmtNum(k.used)} / {fmtNum(k.monthly_quota)}
                    </div>
                  </td>
                  <td>
                    <StatusBadge status={k.status} />
                  </td>
                  <td className="right text-sm muted">{timeAgo(k.last_used_at)}</td>
                  <td className="right">
                    <div style={{ display: "flex", gap: 4, justifyContent: "flex-end" }}>
                      {k.status === "active" && (
                        <button className="btn btn-sm btn-ghost" onClick={() => revoke(k)}>
                          <ShieldOff size={12} /> 吊销
                        </button>
                      )}
                      <button className="icon-btn" onClick={() => remove(k)}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {keys && keys.length === 0 && <EmptyState text="还没有创建密钥" />}
        </div>
      </div>

      <div
        style={{
          marginTop: 16,
          display: "flex",
          gap: 9,
          alignItems: "flex-start",
          background: "#fffbeb",
          border: "1px solid #fde9b8",
          borderRadius: 11,
          padding: "11px 13px",
          fontSize: 12.5,
          color: "#8a5a08",
        }}
      >
        <AlertTriangle size={15} style={{ flex: "0 0 auto", marginTop: 1 }} />
        <div>
          请勿在前端代码或公开仓库中暴露密钥。生产环境建议按服务拆分密钥，并设置独立的月度配额，便于定位异常调用。
        </div>
      </div>

      <Modal
        open={open}
        title="创建 API 密钥"
        sub="创建后仅展示一次完整密钥，请立即保存到服务端环境变量"
        onClose={() => setOpen(false)}
        footer={
          <>
            <button className="btn" onClick={() => setOpen(false)}>
              取消
            </button>
            <button className="btn btn-primary" onClick={create}>
              <KeyRound size={14} /> 生成密钥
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
            placeholder="例如：生产环境 · 客服中台"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </div>
        <div className="row-2">
          <div className="field">
            <label className="label">绑定 Agent</label>
            <select
              className="select"
              value={form.agent_id}
              onChange={(e) => setForm({ ...form, agent_id: e.target.value })}
            >
              <option value="">全部 Agent（不推荐）</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="label">月度 Token 配额</label>
            <input
              className="input"
              type="number"
              value={form.monthly_quota}
              onChange={(e) => setForm({ ...form, monthly_quota: Number(e.target.value) })}
            />
          </div>
        </div>
      </Modal>

      <Modal
        open={!!created}
        title="密钥已生成"
        sub="关闭后将无法再次查看完整密钥"
        onClose={() => setCreated(null)}
        footer={
          <button className="btn btn-primary" onClick={() => setCreated(null)}>
            我已保存
          </button>
        }
      >
        <div className="field">
          <label className="label">API Key</label>
          <div
            className="code-block"
            style={{ display: "flex", alignItems: "center", gap: 10, justifyContent: "space-between" }}
          >
            <span style={{ wordBreak: "break-all" }}>{created?.token}</span>
          </div>
          <div style={{ marginTop: 8 }}>
            <CopyBtn text={created?.token ?? ""} label="复制完整密钥" />
          </div>
        </div>
        <div className="text-sm muted">
          调用方式：
          <div className="code-block light" style={{ marginTop: 6 }}>
            {`curl -X POST http://localhost:8000/api/agents/{agent_id}/debug \\
  -H "Authorization: Bearer {api_key}" \\
  -H "Content-Type: application/json" \\
  -d '{"input":"你好"}'`}
          </div>
        </div>
      </Modal>
    </div>
  );
}
