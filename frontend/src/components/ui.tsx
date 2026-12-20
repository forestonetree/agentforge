import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Check, Copy, Inbox, X } from "lucide-react";

/* ---------------- Toast ---------------- */
type ToastKind = "success" | "error" | "info";
interface ToastItem {
  id: number;
  msg: string;
  kind: ToastKind;
}
const ToastCtx = createContext<(msg: string, kind?: ToastKind) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((msg: string, kind: ToastKind = "info") => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev, { id, msg, kind }]);
    setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 3200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toast-wrap">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.kind === "success" ? <Check size={15} /> : null}
            <span>{t.msg}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------------- 状态 ---------------- */
const STATUS_MAP: Record<string, { text: string; cls: string; dot: string }> = {
  online: { text: "已上线", cls: "badge-green", dot: "dot-green" },
  draft: { text: "草稿", cls: "badge-amber", dot: "dot-amber" },
  offline: { text: "已下线", cls: "badge-gray", dot: "dot-gray" },
  success: { text: "成功", cls: "badge-green", dot: "dot-green" },
  error: { text: "失败", cls: "badge-red", dot: "dot-red" },
  done: { text: "已完成", cls: "badge-green", dot: "dot-green" },
  running: { text: "运行中", cls: "badge-blue", dot: "dot-blue" },
  active: { text: "启用中", cls: "badge-green", dot: "dot-green" },
  revoked: { text: "已吊销", cls: "badge-gray", dot: "dot-gray" },
};

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS_MAP[status] ?? { text: status, cls: "badge-gray", dot: "dot-gray" };
  return (
    <span className={`badge ${s.cls}`}>
      <span className={`dot ${s.dot}`} />
      {s.text}
    </span>
  );
}

export const SOURCE_LABEL: Record<string, string> = {
  api: "API 调用",
  debug: "调试台",
  eval: "评测",
  playground: "调试台",
};

export const AGENT_COLORS: Record<string, string> = {
  indigo: "linear-gradient(135deg,#6366f1,#4338ca)",
  cyan: "linear-gradient(135deg,#22d3ee,#0e7490)",
  amber: "linear-gradient(135deg,#fbbf24,#b45309)",
  rose: "linear-gradient(135deg,#fb7185,#be123c)",
  violet: "linear-gradient(135deg,#a78bfa,#6d28d9)",
  green: "linear-gradient(135deg,#34d399,#047857)",
};

export function AgentAvatar({
  name,
  color = "indigo",
  size = 38,
  radius = 11,
}: {
  name: string;
  color?: string;
  size?: number;
  radius?: number;
}) {
  return (
    <div
      className="agent-avatar"
      style={{
        background: AGENT_COLORS[color] ?? AGENT_COLORS.indigo,
        width: size,
        height: size,
        borderRadius: radius,
        fontSize: size * 0.4,
      }}
    >
      {name.slice(0, 1)}
    </div>
  );
}

/* ---------------- 进度 ---------------- */
export function Progress({ value, tone }: { value: number; tone?: "green" | "amber" | "red" }) {
  const auto = value >= 0.9 ? "green" : value >= 0.7 ? undefined : "red";
  return (
    <div className={`progress ${tone ?? auto ?? ""}`}>
      <div style={{ width: `${Math.max(2, Math.min(100, value * 100))}%` }} />
    </div>
  );
}

/* ---------------- 弹窗 ---------------- */
export function Modal({
  open,
  title,
  sub,
  onClose,
  children,
  footer,
  width,
}: {
  open: boolean;
  title: string;
  sub?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    if (open) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="modal" style={width ? { width: `min(${width}px, 94vw)` } : undefined}>
        <div className="modal-head">
          <div style={{ display: "flex", alignItems: "flex-start" }}>
            <div>
              <h3 className="modal-title">{title}</h3>
              {sub && <p className="modal-sub">{sub}</p>}
            </div>
            <button className="icon-btn" style={{ marginLeft: "auto" }} onClick={onClose}>
              <X size={16} />
            </button>
          </div>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </>
  );
}

export function Drawer({
  open,
  title,
  sub,
  onClose,
  children,
  width,
}: {
  open: boolean;
  title: ReactNode;
  sub?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  width?: number;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    if (open) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="drawer" style={width ? { width: `min(${width}px, 96vw)` } : undefined}>
        <div className="drawer-head">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 640 }}>{title}</div>
            {sub && <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>{sub}</div>}
          </div>
          <button className="icon-btn" onClick={onClose}>
            <X size={17} />
          </button>
        </div>
        <div className="drawer-body">{children}</div>
      </div>
    </>
  );
}

/* ---------------- 其他 ---------------- */
export function EmptyState({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <Inbox size={30} strokeWidth={1.5} />
      <div>{text}</div>
      {action && <div style={{ marginTop: 12 }}>{action}</div>}
    </div>
  );
}

export function CopyBtn({ text, label }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  const toast = useToast();
  return (
    <button
      className="btn btn-sm btn-ghost"
      onClick={(e) => {
        e.stopPropagation();
        navigator.clipboard?.writeText(text).then(
          () => {
            setDone(true);
            toast("已复制到剪贴板", "success");
            setTimeout(() => setDone(false), 1600);
          },
          () => toast("复制失败，请手动选择", "error")
        );
      }}
    >
      {done ? <Check size={13} /> : <Copy size={13} />}
      {label ?? (done ? "已复制" : "复制")}
    </button>
  );
}

export function Pagination({
  page,
  total,
  pageSize,
  onChange,
}: {
  page: number;
  total: number;
  pageSize: number;
  onChange: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "11px 16px",
        borderTop: "1px solid var(--line)",
        fontSize: 12.5,
        color: "var(--muted)",
      }}
    >
      <span>
        共 {total} 条 · 第 {page} / {pages} 页
      </span>
      <div style={{ display: "flex", gap: 6 }}>
        <button className="btn btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          上一页
        </button>
        <button className="btn btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
          下一页
        </button>
      </div>
    </div>
  );
}

export function PageHead({
  title,
  sub,
  actions,
}: {
  title: string;
  sub?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-head">
      <div>
        <h1 className="page-title">{title}</h1>
        {sub && <p className="page-sub">{sub}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}
