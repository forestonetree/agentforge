from collections import Counter, defaultdict
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from .. import models
from ..database import get_db
from ..utils import iso

router = APIRouter(prefix="/api/overview", tags=["overview"])

CST = timedelta(hours=8)


def _local_date(dt: datetime):
    return (dt + CST).date()


@router.get("")
def overview(db: Session = Depends(get_db)):
    now = datetime.utcnow()
    agents = db.query(models.Agent).all()
    since14 = now - timedelta(days=14)
    runs = (
        db.query(models.Run)
        .filter(models.Run.created_at >= since14)
        .order_by(models.Run.created_at.desc())
        .all()
    )
    runs7 = [r for r in runs if r.created_at >= now - timedelta(days=7)]
    runs24 = [r for r in runs if r.created_at >= now - timedelta(hours=24)]
    ok7 = [r for r in runs7 if r.status == "success"]
    tokens7 = sum(r.tokens_in + r.tokens_out for r in runs7)
    cost7 = round(sum(r.cost for r in runs7), 2)
    latencies = sorted(r.latency_ms for r in ok7)
    p95 = latencies[int(len(latencies) * 0.95) - 1] if latencies else 0

    # 近 14 天趋势
    days = [(now - timedelta(days=i)).date() for i in range(13, -1, -1)]
    bucket: dict = {d: {"runs": 0, "errors": 0, "tokens": 0, "cost": 0.0} for d in days}
    for r in runs:
        d = _local_date(r.created_at)
        if d in bucket:
            bucket[d]["runs"] += 1
            bucket[d]["errors"] += int(r.status != "success")
            bucket[d]["tokens"] += r.tokens_in + r.tokens_out
            bucket[d]["cost"] += r.cost
    trend = [
        {
            "date": d.strftime("%m-%d"),
            "runs": v["runs"],
            "errors": v["errors"],
            "tokens": v["tokens"],
            "cost": round(v["cost"], 3),
            "success_rate": round((v["runs"] - v["errors"]) / v["runs"], 4) if v["runs"] else 0,
        }
        for d, v in bucket.items()
    ]

    model_dist = Counter(r.model for r in runs7)
    source_dist = Counter(r.source for r in runs7)

    tasks = db.query(models.EvalTask).order_by(models.EvalTask.created_at.desc()).all()
    latest_by_agent: dict[str, models.EvalTask] = {}
    for t in tasks:
        latest_by_agent.setdefault(t.agent_id, t)
    avg_pass = round(sum(t.pass_rate for t in latest_by_agent.values()) / len(latest_by_agent), 4) if latest_by_agent else 0

    names = {a.id: a for a in agents}
    per_agent = []
    for a in agents:
        ar = [r for r in runs7 if r.agent_id == a.id]
        ok = sum(1 for r in ar if r.status == "success")
        per_agent.append(
            {
                "id": a.id,
                "name": a.name,
                "category": a.category,
                "color": a.color,
                "status": a.status,
                "runs": len(ar),
                "success_rate": round(ok / len(ar), 4) if ar else 0,
                "avg_latency": int(sum(r.latency_ms for r in ar) / len(ar)) if ar else 0,
                "pass_rate": latest_by_agent[a.id].pass_rate if a.id in latest_by_agent else None,
            }
        )
    per_agent.sort(key=lambda x: x["runs"], reverse=True)

    ds_names = {d.id: d.name for d in db.query(models.Dataset).all()}

    return {
        "cards": {
            "agents": len(agents),
            "online": sum(1 for a in agents if a.status == "online"),
            "runs_24h": len(runs24),
            "runs_7d": len(runs7),
            "success_rate": round(len(ok7) / len(runs7), 4) if runs7 else 0,
            "p95_latency": p95,
            "tokens_7d": tokens7,
            "cost_7d": cost7,
            "eval_pass_rate": avg_pass,
            "error_24h": sum(1 for r in runs24 if r.status != "success"),
        },
        "trend": trend,
        "model_dist": [{"name": k, "value": v} for k, v in model_dist.most_common()],
        "source_dist": [{"name": k, "value": v} for k, v in source_dist.most_common()],
        "agents": per_agent,
        "recent_runs": [
            {
                "id": r.id,
                "agent_id": r.agent_id,
                "agent_name": names[r.agent_id].name if r.agent_id in names else "—",
                "input": r.input,
                "status": r.status,
                "latency_ms": r.latency_ms,
                "tokens_in": r.tokens_in,
                "tokens_out": r.tokens_out,
                "cost": r.cost,
                "channel": r.channel,
                "version": r.version,
                "created_at": iso(r.created_at),
            }
            for r in runs[:8]
        ],
        "latest_evals": [
            {
                "id": t.id,
                "agent_name": names[t.agent_id].name if t.agent_id in names else "—",
                "dataset": ds_names.get(t.dataset_id, "—"),
                "version": t.version,
                "pass_rate": t.pass_rate,
                "total": t.total,
                "created_at": iso(t.created_at),
            }
            for t in tasks[:4]
        ],
    }
