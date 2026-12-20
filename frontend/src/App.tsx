import { NavLink, Route, Routes, useLocation } from "react-router-dom";
import {
  Activity,
  Boxes,
  ChevronRight,
  Command,
  FlaskConical,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  Rocket,
  Search,
} from "lucide-react";
import Dashboard from "./pages/Dashboard";
import Agents from "./pages/Agents";
import AgentDetail from "./pages/AgentDetail";
import Evals from "./pages/Evals";
import EvalDetail from "./pages/EvalDetail";
import Logs from "./pages/Logs";
import Keys from "./pages/Keys";
import { ToastProvider } from "./components/ui";

const NAV = [
  { to: "/", label: "概览", icon: LayoutDashboard, end: true },
  { to: "/agents", label: "Agent 管理", icon: Boxes },
  { to: "/evals", label: "评测中心", icon: FlaskConical },
  { to: "/logs", label: "调用日志", icon: Activity },
  { to: "/keys", label: "API 密钥", icon: KeyRound },
];

const TITLES: Record<string, string> = {
  "": "概览",
  agents: "Agent 管理",
  evals: "评测中心",
  logs: "调用日志",
  keys: "API 密钥",
};

function Topbar() {
  const { pathname } = useLocation();
  const seg = pathname.split("/").filter(Boolean);
  const root = TITLES[seg[0] ?? ""] ?? "概览";
  return (
    <div className="topbar">
      <div className="crumb">
        <Command size={14} />
        <span>工作台</span>
        <ChevronRight size={13} />
        <b>{root}</b>
        {seg.length > 1 && (
          <>
            <ChevronRight size={13} />
            <span>{seg[0] === "agents" ? "详情" : "任务详情"}</span>
          </>
        )}
      </div>
      <div className="topbar-right">
        <div className="search" style={{ width: 210 }}>
          <Search size={14} />
          <input
            className="input"
            placeholder="搜索 Agent / 调用…"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                const q = (e.target as HTMLInputElement).value.trim();
                if (q) window.location.href = `/logs?q=${encodeURIComponent(q)}`;
              }
            }}
          />
        </div>
        <span className="env-pill">
          <span className="dot" />
          模拟推理引擎
        </span>
        <div className="avatar" style={{ background: "linear-gradient(135deg,#f59e0b,#d97706)" }}>
          我
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <div className="shell">
        <aside className="sidebar">
          <div className="brand">
            <div className="brand-mark">
              <Rocket size={17} color="#fff" />
            </div>
            <div className="brand-text">
              <div className="brand-name">AgentForge</div>
              <div className="brand-sub">Agent Ops Platform</div>
            </div>
          </div>

          <div className="nav-group">
            <div className="nav-label">工作台</div>
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={(item as any).end}
                className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
              >
                <item.icon size={16.5} />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </div>

          <div className="nav-group">
            <div className="nav-label">资源</div>
            <a className="nav-item" href="/docs" target="_blank" rel="noreferrer">
              <LifeBuoy size={16.5} />
              <span>接口文档</span>
            </a>
          </div>

          <div className="sidebar-foot">
            <div className="quota-card">
              <div className="quota-title">
                <span>本月 Token 配额</span>
                <span style={{ color: "#a5b4fc" }}>62%</span>
              </div>
              <div className="quota-bar">
                <div style={{ width: "62%" }} />
              </div>
              <div className="quota-sub">3.1M / 5.0M · 12 天后重置</div>
            </div>
            <div className="user-chip">
              <div className="avatar">林</div>
              <div className="user-chip-text">
                <div className="user-chip-name">林晓</div>
                <div className="user-chip-role">Agent 平台组</div>
              </div>
            </div>
          </div>
        </aside>

        <div className="main">
          <Topbar />
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/agents" element={<Agents />} />
            <Route path="/agents/:id" element={<AgentDetail />} />
            <Route path="/evals" element={<Evals />} />
            <Route path="/evals/:id" element={<EvalDetail />} />
            <Route path="/logs" element={<Logs />} />
            <Route path="/keys" element={<Keys />} />
            <Route path="*" element={<Dashboard />} />
          </Routes>
        </div>
      </div>
    </ToastProvider>
  );
}
