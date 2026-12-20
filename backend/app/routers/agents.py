import difflib
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from .. import models, schemas, services
from ..database import get_db
from ..utils import iso

router = APIRouter(prefix="/api/agents", tags=["agents"])


def serialize_version(v: models.PromptVersion) -> dict:
    return {
        "id": v.id,
        "version": v.version,
        "label": v.label,
        "system_prompt": v.system_prompt,
        "temperature": v.temperature,
        "max_tokens": v.max_tokens,
        "tools": v.tools or [],
        "changelog": v.changelog,
        "author": v.author,
        "is_active": v.is_active,
        "created_at": iso(v.created_at),
    }


def agent_stats(db: Session, agent_id: str, days: int = 7) -> dict:
    since = datetime.utcnow() - timedelta(days=days)
    runs = (
        db.query(models.Run)
        .filter(models.Run.agent_id == agent_id, models.Run.created_at >= since)
        .all()
    )
    total = len(runs)
    ok = sum(1 for r in runs if r.status == "success")
    tokens = sum(r.tokens_in + r.tokens_out for r in runs)
    cost = sum(r.cost for r in runs)
    latency = [r.latency_ms for r in runs if r.status == "success"]
    return {
        "runs": total,
        "success_rate": round(ok / total, 4) if total else 0,
        "avg_latency": int(sum(latency) / len(latency)) if latency else 0,
        "tokens": tokens,
        "cost": round(cost, 4),
    }


def serialize_agent(agent: models.Agent, db: Session, active: models.PromptVersion | None) -> dict:
    return {
        "id": agent.id,
        "name": agent.name,
        "slug": agent.slug,
        "description": agent.description,
        "category": agent.category,
        "owner": agent.owner,
        "status": agent.status,
        "model": agent.model,
        "temperature": agent.temperature,
        "max_tokens": agent.max_tokens,
        "system_prompt": agent.system_prompt,
        "tools": agent.tools or [],
        "tags": agent.tags or [],
        "color": agent.color,
        "created_at": iso(agent.created_at),
        "updated_at": iso(agent.updated_at),
        "version": active.version if active else "v1",
        "stats": agent_stats(db, agent.id),
    }


def _active_version(db: Session, agent_id: str) -> models.PromptVersion | None:
    return (
        db.query(models.PromptVersion)
        .filter(models.PromptVersion.agent_id == agent_id, models.PromptVersion.is_active.is_(True))
        .order_by(models.PromptVersion.created_at.desc())
        .first()
    )


@router.get("")
def list_agents(db: Session = Depends(get_db)):
    agents = db.query(models.Agent).order_by(models.Agent.created_at).all()
    return {"items": [serialize_agent(a, db, _active_version(db, a.id)) for a in agents]}


@router.post("")
def create_agent(payload: schemas.AgentCreate, db: Session = Depends(get_db)):
    slug = (payload.name.strip().lower().replace(" ", "-") or "agent") + "-" + services.new_id("x")[-4:]
    agent = models.Agent(
        id=services.new_id("agt"),
        slug=slug,
        name=payload.name,
        description=payload.description,
        category=payload.category,
        owner=payload.owner,
        model=payload.model,
        temperature=payload.temperature,
        max_tokens=payload.max_tokens,
        system_prompt=payload.system_prompt,
        tools=payload.tools,
        tags=payload.tags,
        color=payload.color,
        status="draft",
    )
    db.add(agent)
    db.flush()
    db.add(
        models.PromptVersion(
            id=services.new_id("ver"),
            agent_id=agent.id,
            version="v1",
            label="基线版",
            system_prompt=payload.system_prompt,
            temperature=payload.temperature,
            max_tokens=payload.max_tokens,
            tools=payload.tools,
            changelog="创建 Agent 时自动生成的基线版本",
            author=payload.owner,
            is_active=True,
        )
    )
    db.commit()
    db.refresh(agent)
    return serialize_agent(agent, db, _active_version(db, agent.id))


@router.get("/{agent_id}")
def get_agent(agent_id: str, db: Session = Depends(get_db)):
    agent = db.get(models.Agent, agent_id)
    if not agent:
        raise HTTPException(404, "Agent 不存在")
    versions = (
        db.query(models.PromptVersion)
        .filter(models.PromptVersion.agent_id == agent_id)
        .order_by(models.PromptVersion.created_at.desc())
        .all()
    )
    runs = (
        db.query(models.Run)
        .filter(models.Run.agent_id == agent_id)
        .order_by(models.Run.created_at.desc())
        .limit(20)
        .all()
    )
    tasks = (
        db.query(models.EvalTask)
        .filter(models.EvalTask.agent_id == agent_id)
        .order_by(models.EvalTask.created_at.desc())
        .limit(5)
        .all()
    )
    ds_names = {d.id: d.name for d in db.query(models.Dataset).all()}
    data = serialize_agent(agent, db, _active_version(db, agent_id))
    data.update(
        {
            "versions": [serialize_version(v) for v in versions],
            "recent_runs": [
                {
                    "id": r.id,
                    "input": r.input,
                    "status": r.status,
                    "latency_ms": r.latency_ms,
                    "tokens_in": r.tokens_in,
                    "tokens_out": r.tokens_out,
                    "cost": r.cost,
                    "source": r.source,
                    "channel": r.channel,
                    "version": r.version,
                    "created_at": iso(r.created_at),
                }
                for r in runs
            ],
            "evals": [
                {
                    "id": t.id,
                    "version": t.version,
                    "dataset": ds_names.get(t.dataset_id, "—"),
                    "pass_rate": t.pass_rate,
                    "total": t.total,
                    "status": t.status,
                    "created_at": iso(t.created_at),
                }
                for t in tasks
            ],
        }
    )
    return data


@router.patch("/{agent_id}")
def update_agent(agent_id: str, payload: schemas.AgentUpdate, db: Session = Depends(get_db)):
    agent = db.get(models.Agent, agent_id)
    if not agent:
        raise HTTPException(404, "Agent 不存在")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(agent, field, value)
    agent.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(agent)
    return serialize_agent(agent, db, _active_version(db, agent_id))


@router.delete("/{agent_id}")
def delete_agent(agent_id: str, db: Session = Depends(get_db)):
    agent = db.get(models.Agent, agent_id)
    if not agent:
        raise HTTPException(404, "Agent 不存在")
    db.query(models.Run).filter(models.Run.agent_id == agent_id).delete()
    db.query(models.PromptVersion).filter(models.PromptVersion.agent_id == agent_id).delete()
    task_ids = [t.id for t in db.query(models.EvalTask).filter(models.EvalTask.agent_id == agent_id).all()]
    if task_ids:
        db.query(models.EvalResult).filter(models.EvalResult.task_id.in_(task_ids)).delete(synchronize_session=False)
        db.query(models.EvalTask).filter(models.EvalTask.agent_id == agent_id).delete(synchronize_session=False)
    db.delete(agent)
    db.commit()
    return {"ok": True}


@router.get("/{agent_id}/versions")
def list_versions(agent_id: str, db: Session = Depends(get_db)):
    versions = (
        db.query(models.PromptVersion)
        .filter(models.PromptVersion.agent_id == agent_id)
        .order_by(models.PromptVersion.created_at.desc())
        .all()
    )
    return {"items": [serialize_version(v) for v in versions]}


@router.post("/{agent_id}/versions")
def create_version(agent_id: str, payload: schemas.VersionCreate, db: Session = Depends(get_db)):
    agent = db.get(models.Agent, agent_id)
    if not agent:
        raise HTTPException(404, "Agent 不存在")
    count = db.query(models.PromptVersion).filter(models.PromptVersion.agent_id == agent_id).count()
    version = models.PromptVersion(
        id=services.new_id("ver"),
        agent_id=agent_id,
        version=f"v{count + 1}",
        label=payload.label or f"迭代 v{count + 1}",
        system_prompt=payload.system_prompt,
        temperature=payload.temperature,
        max_tokens=payload.max_tokens,
        tools=payload.tools,
        changelog=payload.changelog,
        author=payload.author,
        is_active=False,
    )
    db.add(version)
    agent.system_prompt = payload.system_prompt
    agent.temperature = payload.temperature
    agent.max_tokens = payload.max_tokens
    agent.tools = payload.tools
    agent.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(version)
    return serialize_version(version)


@router.post("/{agent_id}/versions/{version_id}/activate")
def activate_version(agent_id: str, version_id: str, db: Session = Depends(get_db)):
    agent = db.get(models.Agent, agent_id)
    version = db.get(models.PromptVersion, version_id)
    if not agent or not version or version.agent_id != agent_id:
        raise HTTPException(404, "版本不存在")
    db.query(models.PromptVersion).filter(models.PromptVersion.agent_id == agent_id).update({"is_active": False})
    version.is_active = True
    agent.system_prompt = version.system_prompt
    agent.temperature = version.temperature
    agent.max_tokens = version.max_tokens
    agent.tools = version.tools
    agent.updated_at = datetime.utcnow()
    db.commit()
    return {"ok": True, "version": serialize_version(version)}


@router.get("/{agent_id}/versions/diff")
def diff_versions(
    agent_id: str,
    base: str = Query(...),
    target: str = Query(...),
    db: Session = Depends(get_db),
):
    a = db.get(models.PromptVersion, base)
    b = db.get(models.PromptVersion, target)
    if not a or not b:
        raise HTTPException(404, "版本不存在")
    a_lines = a.system_prompt.splitlines()
    b_lines = b.system_prompt.splitlines()
    matcher = difflib.SequenceMatcher(None, a_lines, b_lines)
    lines: list[dict] = []
    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            lines.extend({"type": "same", "text": t} for t in a_lines[i1:i2])
        else:
            lines.extend({"type": "del", "text": t} for t in a_lines[i1:i2])
            lines.extend({"type": "add", "text": t} for t in b_lines[j1:j2])
    added = sum(1 for l in lines if l["type"] == "add")
    removed = sum(1 for l in lines if l["type"] == "del")
    return {
        "base": serialize_version(a),
        "target": serialize_version(b),
        "lines": lines,
        "added": added,
        "removed": removed,
    }


@router.post("/{agent_id}/debug")
def debug_agent(agent_id: str, payload: schemas.DebugRequest, db: Session = Depends(get_db)):
    agent = db.get(models.Agent, agent_id)
    if not agent:
        raise HTTPException(404, "Agent 不存在")
    version = db.get(models.PromptVersion, payload.version_id) if payload.version_id else _active_version(db, agent_id)
    if payload.version_id and not version:
        raise HTTPException(404, "版本不存在")
    if not payload.input.strip():
        raise HTTPException(400, "请输入测试内容")

    run = services.execute_run(
        db,
        agent=agent,
        user_input=payload.input.strip(),
        version=version,
        source="debug",
        channel="调试台",
        system_prompt=payload.system_prompt,
    )
    return {
        "id": run.id,
        "output": run.output,
        "status": run.status,
        "version": run.version,
        "model": run.model,
        "latency_ms": run.latency_ms,
        "tokens_in": run.tokens_in,
        "tokens_out": run.tokens_out,
        "cost": run.cost,
        "trace": run.trace,
        "created_at": iso(run.created_at),
    }


@router.get("/{agent_id}/runs")
def agent_runs(
    agent_id: str,
    limit: int = 50,
    db: Session = Depends(get_db),
):
    runs = (
        db.query(models.Run)
        .filter(models.Run.agent_id == agent_id)
        .order_by(models.Run.created_at.desc())
        .limit(limit)
        .all()
    )
    return {
        "items": [
            {
                "id": r.id,
                "input": r.input,
                "output": r.output,
                "status": r.status,
                "source": r.source,
                "channel": r.channel,
                "version": r.version,
                "model": r.model,
                "latency_ms": r.latency_ms,
                "tokens_in": r.tokens_in,
                "tokens_out": r.tokens_out,
                "cost": r.cost,
                "error": r.error,
                "created_at": iso(r.created_at),
            }
            for r in runs
        ]
    }
