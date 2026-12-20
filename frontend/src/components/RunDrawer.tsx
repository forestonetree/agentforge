import { useEffect, useState } from "react";
import { AlertTriangle, Clock, Coins, Cpu, Hash, Waypoints } from "lucide-react";
import { api, fmtCost, fmtLatency, fmtNum, fmtTime, timeAgo, type RunDetail } from "../api";
import { CopyBtn, Drawer, SOURCE_LABEL, StatusBadge } from "./ui";

export default function RunDrawer({ runId, onClose }: { runId: string | null; onClose: () => void }) {
  const [run, setRun] = useState<RunDetail | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!runId) {
      setRun(null);
      return;
    }
    setLoading(true);
    api
      .run(runId)
      .then(setRun)
      .finally(() => setLoading(false));
  }, [runId]);

  return (
    <Drawer
      open={!!runId}
      onClose={onClose}
      title="调用详情"
      sub={run ? `${run.id} · ${timeAgo(run.created_at)}` : "加载中…"}
    >
      {loading && <div className="skeleton" style={{ height: 220 }} />}
      {run && (
        <>
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 16, flexWrap: "wrap" }}>
            <StatusBadge status={run.status} />
            <span className="badge badge-blue">{run.version}</span>
            <span className="badge badge-gray">{SOURCE_LABEL[run.source] ?? run.source}</span>
            <span className="badge badge-gray">{run.channel}</span>
            <span style={{ marginLeft: "auto" }}>
              <CopyBtn text={run.id} label="复制 Trace ID" />
            </span>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: 10,
              marginBottom: 18,
            }}
          >
            {[
              { icon: <Clock size={13} />, k: "耗时", v: fmtLatency(run.latency_ms) },
              {
                icon: <Hash size={13} />,
                k: "Tokens",
                v: `${fmtNum(run.tokens_in)} / ${fmtNum(run.tokens_out)}`,
              },
              { icon: <Coins size={13} />, k: "成本", v: fmtCost(run.cost) },
              { icon: <Cpu size={13} />, k: "模型", v: run.model },
              { icon: <Waypoints size={13} />, k: "Agent", v: run.agent_name ?? "—" },
              { icon: <Clock size={13} />, k: "时间", v: fmtTime(run.created_at).slice(5) },
            ].map((s) => (
              <div
                key={s.k}
                style={{
                  border: "1px solid var(--line)",
                  borderRadius: 10,
                  padding: "9px 11px",
                  background: "var(--panel-2)",
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    color: "var(--muted)",
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    marginBottom: 3,
                  }}
                >
                  {s.icon}
                  {s.k}
                </div>
                <div style={{ fontSize: 13, fontWeight: 580, overflow: "hidden", textOverflow: "ellipsis" }}>
                  {s.v}
                </div>
              </div>
            ))}
          </div>

          <div className="section-title">输入</div>
          <div className="prompt-box" style={{ marginBottom: 18, maxHeight: 160 }}>
            {run.input}
          </div>

          {run.error && (
            <div
              style={{
                background: "var(--red-soft)",
                border: "1px solid #f6d4d1",
                borderRadius: 10,
                padding: "11px 13px",
                marginBottom: 18,
                fontSize: 12.5,
                color: "#912018",
                display: "flex",
                gap: 8,
              }}
            >
              <AlertTriangle size={15} style={{ flex: "0 0 auto", marginTop: 1 }} />
              <div>
                <b>调用失败</b>
                <div style={{ marginTop: 2 }}>{run.error}</div>
              </div>
            </div>
          )}

          <div className="section-title">模型输出</div>
          {run.output ? (
            <div className="prompt-box" style={{ marginBottom: 20 }}>
              {run.output}
            </div>
          ) : (
            <div className="muted text-sm" style={{ marginBottom: 20 }}>
              本次调用未产生输出。
            </div>
          )}

          <div className="section-title">执行链路</div>
          <div className="trace">
            {run.trace.map((s, i) => (
              <div className="trace-item" key={i}>
                <span className={`trace-dot ${s.status === "error" ? "err" : "ok"}`} />
                <div className="trace-name">
                  {s.name}
                  <span style={{ color: "var(--muted)", fontWeight: 400, fontSize: 11.5 }}>
                    {s.latency_ms}ms
                  </span>
                </div>
                {s.detail && <div className="trace-detail">{s.detail}</div>}
              </div>
            ))}
          </div>
        </>
      )}
    </Drawer>
  );
}
