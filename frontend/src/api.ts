export type AgentStatus = "online" | "draft" | "offline";

export interface AgentStats {
  runs: number;
  success_rate: number;
  avg_latency: number;
  tokens: number;
  cost: number;
}

export interface Agent {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  owner: string;
  status: AgentStatus;
  model: string;
  temperature: number;
  max_tokens: number;
  system_prompt: string;
  tools: string[];
  tags: string[];
  color: string;
  created_at: string;
  updated_at: string;
  version: string;
  stats: AgentStats;
}

export interface PromptVersion {
  id: string;
  version: string;
  label: string;
  system_prompt: string;
  temperature: number;
  max_tokens: number;
  tools: string[];
  changelog: string;
  author: string;
  is_active: boolean;
  created_at: string;
}

export interface RunBrief {
  id: string;
  input: string;
  status: string;
  latency_ms: number;
  tokens_in: number;
  tokens_out: number;
  cost: number;
  source: string;
  channel: string;
  version: string;
  created_at: string;
}

export interface RunDetail extends RunBrief {
  agent_id: string;
  agent_name?: string;
  output: string;
  model: string;
  error?: string | null;
  trace: { name: string; type: string; latency_ms: number; detail?: string; status?: string }[];
}

export interface EvalTask {
  id: string;
  agent_id: string;
  agent_name: string;
  dataset_id: string;
  dataset_name: string;
  version: string;
  status: string;
  total: number;
  passed: number;
  pass_rate: number;
  avg_score: number;
  avg_latency: number;
  created_at: string;
  finished_at?: string | null;
}

export interface EvalResult {
  id: string;
  input: string;
  expected: string;
  output: string;
  passed: boolean;
  score: number;
  reason: string;
  latency_ms: number;
  tokens: number;
}

export interface EvalDetail extends EvalTask {
  results: EvalResult[];
}

export interface Dataset {
  id: string;
  name: string;
  description: string;
  category: string;
  case_count: number;
  eval_count: number;
  best_pass_rate: number;
  last_eval_at?: string | null;
  created_at: string;
}

export interface DatasetDetail {
  id: string;
  name: string;
  description: string;
  category: string;
  cases: { id: string; input: string; expected: string; difficulty: string; tags: string[] }[];
}

export interface ApiKey {
  id: string;
  name: string;
  token: string;
  agent_id: string | null;
  agent_name: string | null;
  status: string;
  monthly_quota: number;
  used: number;
  usage_rate: number;
  last_used_at: string | null;
  created_at: string;
}

export interface Overview {
  cards: {
    agents: number;
    online: number;
    runs_24h: number;
    runs_7d: number;
    success_rate: number;
    p95_latency: number;
    tokens_7d: number;
    cost_7d: number;
    eval_pass_rate: number;
    error_24h: number;
  };
  trend: { date: string; runs: number; errors: number; tokens: number; cost: number; success_rate: number }[];
  model_dist: { name: string; value: number }[];
  source_dist: { name: string; value: number }[];
  agents: {
    id: string;
    name: string;
    category: string;
    color: string;
    status: AgentStatus;
    runs: number;
    success_rate: number;
    avg_latency: number;
    pass_rate: number | null;
  }[];
  recent_runs: {
    id: string;
    agent_id: string;
    agent_name: string;
    input: string;
    status: string;
    latency_ms: number;
    tokens_in: number;
    tokens_out: number;
    cost: number;
    channel: string;
    version: string;
    created_at: string;
  }[];
  latest_evals: {
    id: string;
    agent_name: string;
    dataset: string;
    version: string;
    pass_rate: number;
    total: number;
    created_at: string;
  }[];
}

async function req<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    let message = `请求失败（${res.status}）`;
    try {
      const body = await res.json();
      if (body.detail) message = typeof body.detail === "string" ? body.detail : "参数校验失败";
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

const body = (data: unknown) => JSON.stringify(data);

export const api = {
  overview: () => req<Overview>("/api/overview"),

  agents: () => req<{ items: Agent[] }>("/api/agents"),
  agent: (id: string) =>
    req<Agent & { versions: PromptVersion[]; recent_runs: RunBrief[]; evals: any[] }>(`/api/agents/${id}`),
  createAgent: (data: Record<string, unknown>) =>
    req<Agent>("/api/agents", { method: "POST", body: body(data) }),
  updateAgent: (id: string, data: Record<string, unknown>) =>
    req<Agent>(`/api/agents/${id}`, { method: "PATCH", body: body(data) }),
  deleteAgent: (id: string) => req<{ ok: boolean }>(`/api/agents/${id}`, { method: "DELETE" }),

  versions: (id: string) => req<{ items: PromptVersion[] }>(`/api/agents/${id}/versions`),
  createVersion: (id: string, data: Record<string, unknown>) =>
    req<PromptVersion>(`/api/agents/${id}/versions`, { method: "POST", body: body(data) }),
  activateVersion: (id: string, versionId: string) =>
    req<{ ok: boolean }>(`/api/agents/${id}/versions/${versionId}/activate`, { method: "POST" }),
  diff: (id: string, base: string, target: string) =>
    req<any>(`/api/agents/${id}/versions/diff?base=${base}&target=${target}`),

  debug: (id: string, data: Record<string, unknown>) =>
    req<any>(`/api/agents/${id}/debug`, { method: "POST", body: body(data) }),

  runs: (params: Record<string, string | number>) => {
    const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
    return req<{ total: number; page: number; page_size: number; items: RunDetail[] }>(`/api/runs?${qs}`);
  },
  run: (id: string) => req<RunDetail>(`/api/runs/${id}`),

  datasets: () => req<{ items: Dataset[] }>("/api/datasets"),
  dataset: (id: string) => req<DatasetDetail>(`/api/datasets/${id}`),
  createDataset: (data: Record<string, unknown>) =>
    req<Dataset>("/api/datasets", { method: "POST", body: body(data) }),
  addCase: (id: string, data: Record<string, unknown>) =>
    req<any>(`/api/datasets/${id}/cases`, { method: "POST", body: body(data) }),
  deleteCase: (id: string, caseId: string) =>
    req<any>(`/api/datasets/${id}/cases/${caseId}`, { method: "DELETE" }),

  evals: () => req<{ items: EvalTask[] }>("/api/evals"),
  eval: (id: string) => req<EvalDetail>(`/api/evals/${id}`),
  createEval: (data: Record<string, unknown>) =>
    req<EvalTask>("/api/evals", { method: "POST", body: body(data) }),

  keys: () => req<{ items: ApiKey[] }>("/api/keys"),
  createKey: (data: Record<string, unknown>) =>
    req<ApiKey>("/api/keys", { method: "POST", body: body(data) }),
  revokeKey: (id: string) => req<{ ok: boolean }>(`/api/keys/${id}/revoke`, { method: "POST" }),
  deleteKey: (id: string) => req<{ ok: boolean }>(`/api/keys/${id}`, { method: "DELETE" }),
};

export const fmtNum = (n: number) => {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(2) + "M";
  if (n >= 10_000) return (n / 1000).toFixed(1) + "k";
  return n.toLocaleString("zh-CN");
};

export const fmtPct = (n: number, digits = 1) => (n * 100).toFixed(digits) + "%";

export const fmtCost = (n: number) => {
  if (!n) return "$0.000";
  if (n < 0.01) return "$" + n.toFixed(4);
  return "$" + n.toFixed(2);
};

export const fmtLatency = (ms: number) => (ms >= 1000 ? (ms / 1000).toFixed(2) + "s" : ms + "ms");

export const timeAgo = (iso?: string | null) => {
  if (!iso) return "—";
  const t = new Date(iso).getTime();
  const diff = Date.now() - t;
  const min = Math.floor(diff / 60000);
  if (min < 1) return "刚刚";
  if (min < 60) return `${min} 分钟前`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} 小时前`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} 天前`;
  return new Date(iso).toLocaleDateString("zh-CN");
};

export const fmtTime = (iso?: string | null) => {
  if (!iso) return "—";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};
