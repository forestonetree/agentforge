from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from .. import models
from ..database import get_db
from ..utils import iso

router = APIRouter(prefix="/api/runs", tags=["runs"])


def serialize(r: models.Run, agent_name: str | None = None) -> dict:
    return {
        "id": r.id,
        "agent_id": r.agent_id,
        "agent_name": agent_name,
        "version": r.version,
        "source": r.source,
        "status": r.status,
        "input": r.input,
        "output": r.output,
        "model": r.model,
        "latency_ms": r.latency_ms,
        "tokens_in": r.tokens_in,
        "tokens_out": r.tokens_out,
        "cost": r.cost,
        "error": r.error,
        "channel": r.channel,
        "created_at": iso(r.created_at),
    }


@router.get("")
def list_runs(
    agent_id: str | None = None,
    status: str | None = None,
    source: str | None = None,
    q: str | None = None,
    days: int = Query(14, ge=1, le=90),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=5, le=100),
    db: Session = Depends(get_db),
):
    since = datetime.utcnow() - timedelta(days=days)
    query = db.query(models.Run).filter(models.Run.created_at >= since)
    if agent_id:
        query = query.filter(models.Run.agent_id == agent_id)
    if status:
        query = query.filter(models.Run.status == status)
    if source:
        query = query.filter(models.Run.source == source)
    if q:
        like = f"%{q}%"
        query = query.filter(models.Run.input.like(like) | models.Run.output.like(like))

    total = query.count()
    rows = (
        query.order_by(models.Run.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    names = {a.id: a.name for a in db.query(models.Agent).all()}
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [serialize(r, names.get(r.agent_id)) for r in rows],
    }


@router.get("/{run_id}")
def get_run(run_id: str, db: Session = Depends(get_db)):
    run = db.get(models.Run, run_id)
    if not run:
        raise HTTPException(404, "调用记录不存在")
    agent = db.get(models.Agent, run.agent_id)
    data = serialize(run, agent.name if agent else None)
    data["trace"] = run.trace or []
    return data
