import { useEffect, useLayoutEffect, useRef, useState } from "react";

export function useWidth<T extends HTMLElement>(initial = 640) {
  const ref = useRef<T | null>(null);
  const [w, setW] = useState(initial);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth || initial);
    const ro = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width) setW(width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [initial]);
  return { ref, width: w };
}

interface TrendPoint {
  date: string;
  runs: number;
  errors: number;
}

function smoothPath(pts: { x: number; y: number }[]) {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M${pts[0].x},${pts[0].y}`;
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const cur = pts[i];
    const cx = (prev.x + cur.x) / 2;
    d += ` C${cx},${prev.y} ${cx},${cur.y} ${cur.x},${cur.y}`;
  }
  return d;
}

export function TrendChart({ data, height = 232 }: { data: TrendPoint[]; height?: number }) {
  const { ref, width } = useWidth<HTMLDivElement>(720);
  const [hover, setHover] = useState<number | null>(null);

  const pad = { l: 38, r: 14, t: 14, b: 26 };
  const innerW = Math.max(80, width - pad.l - pad.r);
  const innerH = height - pad.t - pad.b;
  const max = Math.max(4, ...data.map((d) => d.runs));
  const step = data.length > 1 ? innerW / (data.length - 1) : innerW;
  const x = (i: number) => pad.l + i * step;
  const y = (v: number) => pad.t + innerH - (v / max) * innerH;

  const pts = data.map((d, i) => ({ x: x(i), y: y(d.runs) }));
  const errPts = data.map((d, i) => ({ x: x(i), y: y(d.errors) }));
  const line = smoothPath(pts);
  const area = `${line} L${x(data.length - 1)},${pad.t + innerH} L${x(0)},${pad.t + innerH} Z`;

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(max * f));

  return (
    <div ref={ref} style={{ position: "relative", width: "100%" }}>
      <svg
        width="100%"
        height={height}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const px = e.clientX - rect.left - pad.l;
          const idx = Math.round(px / step);
          setHover(Math.min(data.length - 1, Math.max(0, idx)));
        }}
      >
        <defs>
          <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6366f1" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {ticks.map((t, i) => (
          <g key={i}>
            <line
              x1={pad.l}
              x2={width - pad.r}
              y1={y(t)}
              y2={y(t)}
              stroke="#eef0f6"
              strokeWidth="1"
              strokeDasharray={i === 0 ? "0" : "3 4"}
            />
            <text x={pad.l - 8} y={y(t) + 3.5} textAnchor="end" fontSize="10" fill="#9aa2b3">
              {t}
            </text>
          </g>
        ))}

        <path d={area} fill="url(#areaFill)" />
        <path d={line} fill="none" stroke="#4f46e5" strokeWidth="2.2" strokeLinecap="round" />
        <path d={smoothPath(errPts)} fill="none" stroke="#f04438" strokeWidth="1.6" strokeDasharray="4 4" opacity="0.85" />

        {data.map((d, i) =>
          i % 2 === 0 || i === data.length - 1 ? (
            <text key={d.date} x={x(i)} y={height - 6} textAnchor="middle" fontSize="10" fill="#9aa2b3">
              {d.date}
            </text>
          ) : null
        )}

        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + innerH} stroke="#c7c9fb" strokeWidth="1" />
            <circle cx={x(hover)} cy={pts[hover].y} r="4.5" fill="#fff" stroke="#4f46e5" strokeWidth="2.2" />
          </g>
        )}
      </svg>

      {hover !== null && (
        <div
          className="chart-tip"
          style={{ left: x(hover), top: pts[hover].y + 6 }}
        >
          <div style={{ color: "#a9b4cc", fontSize: 10.5 }}>{data[hover].date}</div>
          <div>
            调用 <b>{data[hover].runs}</b> 次
          </div>
          <div style={{ color: "#fca5a5" }}>失败 {data[hover].errors} 次</div>
        </div>
      )}
    </div>
  );
}

export function Sparkline({
  values,
  color = "#4f46e5",
  width = 92,
  height = 30,
}: {
  values: number[];
  color?: string;
  width?: number;
  height?: number;
}) {
  if (!values.length) return null;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const pts = values.map((v, i) => ({
    x: (i / Math.max(1, values.length - 1)) * width,
    y: height - ((v - min) / span) * (height - 4) - 2,
  }));
  const d = smoothPath(pts);
  const id = `sp-${color.replace("#", "")}`;
  return (
    <svg width={width} height={height} className="spark">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L${width},${height} L0,${height} Z`} fill={`url(#${id})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

const DONUT_COLORS = ["#4f46e5", "#22c1a4", "#f5a524", "#f2617a", "#8b7cf6", "#45a3f5"];

export function Donut({
  data,
  size = 152,
  thickness = 16,
  centerLabel,
  centerValue,
}: {
  data: { name: string; value: number }[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
  centerValue?: string;
}) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
      <div style={{ position: "relative", width: size, height: size, flex: "0 0 auto" }}>
        <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f1f3f8" strokeWidth={thickness} />
          {data.map((d, i) => {
            const len = (d.value / total) * c;
            const el = (
              <circle
                key={d.name}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={DONUT_COLORS[i % DONUT_COLORS.length]}
                strokeWidth={thickness}
                strokeDasharray={`${Math.max(0, len - 2)} ${c - len + 2}`}
                strokeDashoffset={-offset}
                strokeLinecap="round"
              />
            );
            offset += len;
            return el;
          })}
        </svg>
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
            textAlign: "center",
            lineHeight: 1.2,
          }}
        >
          <div>
            <div className="donut-center">{centerValue ?? total}</div>
            <div style={{ fontSize: 10.5, color: "var(--muted)" }}>{centerLabel ?? "总计"}</div>
          </div>
        </div>
      </div>
      <div style={{ flex: 1, minWidth: 120 }}>
        {data.map((d, i) => (
          <div
            key={d.name}
            style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, padding: "3.5px 0" }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: 3,
                background: DONUT_COLORS[i % DONUT_COLORS.length],
                flex: "0 0 auto",
              }}
            />
            <span style={{ color: "var(--text-2)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {d.name}
            </span>
            <span style={{ marginLeft: "auto", color: "var(--muted)", fontVariantNumeric: "tabular-nums" }}>
              {((d.value / total) * 100).toFixed(0)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MiniBars({ data }: { data: { date: string; runs: number }[] }) {
  const max = Math.max(...data.map((d) => d.runs), 1);
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 3, height: 46 }}>
      {data.map((d) => (
        <div
          key={d.date}
          title={`${d.date} · ${d.runs} 次`}
          style={{
            flex: 1,
            height: `${Math.max(8, (d.runs / max) * 100)}%`,
            background: "linear-gradient(180deg, #a5b4fc, #e0e7ff)",
            borderRadius: 3,
          }}
        />
      ))}
    </div>
  );
}

export function useCountUp(target: number, duration = 600) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      setValue(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
}
