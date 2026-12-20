from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import models, schemas, services
from ..database import get_db
from ..utils import iso

router = APIRouter(prefix="/api/evals", tags=["evals"])


def _task_dict(task: models.EvalTask, agent_name: str, dataset_name: str) -> dict:
    return {
        "id": task.id,
        "agent_id": task.agent_id,
        "agent_name": agent_name,
        "dataset_id": task.dataset_id,
        "dataset_name": dataset_name,
        "version": task.version,
        "status": task.status,
        "total": task.total,
        "passed": task.passed,
        "pass_rate": task.pass_rate,
        "avg_score": task.avg_score,
        "avg_latency": task.avg_latency,
        "created_at": iso(task.created_at),
        "finished_at": iso(task.finished_at),
    }


@router.get("")
def list_evals(db: Session = Depends(get_db)):
    tasks = db.query(models.EvalTask).order_by(models.EvalTask.created_at.desc()).all()
    names = {a.id: a.name for a in db.query(models.Agent).all()}
    ds = {d.id: d.name for d in db.query(models.Dataset).all()}
    return {"items": [_task_dict(t, names.get(t.agent_id, "—"), ds.get(t.dataset_id, "—")) for t in tasks]}


@router.post("")
def create_eval(payload: schemas.EvalCreate, db: Session = Depends(get_db)):
    agent = db.get(models.Agent, payload.agent_id)
    dataset = db.get(models.Dataset, payload.dataset_id)
    if not agent or not dataset:
        raise HTTPException(404, "Agent 或数据集不存在")
    if payload.version_id:
        version = db.get(models.PromptVersion, payload.version_id)
    else:
        version = (
            db.query(models.PromptVersion)
            .filter(models.PromptVersion.agent_id == agent.id, models.PromptVersion.is_active.is_(True))
            .order_by(models.PromptVersion.created_at.desc())
            .first()
        )
    bias = min(0.95, services._version_bias(version.version if version else "v1"))
    task = services.execute_eval(db, agent=agent, version=version, dataset=dataset, pass_bias=bias)
    return _task_dict(task, agent.name, dataset.name)


@router.get("/{task_id}")
def get_eval(task_id: str, db: Session = Depends(get_db)):
    task = db.get(models.EvalTask, task_id)
    if not task:
        raise HTTPException(404, "评测任务不存在")
    agent = db.get(models.Agent, task.agent_id)
    dataset = db.get(models.Dataset, task.dataset_id)
    results = (
        db.query(models.EvalResult)
        .filter(models.EvalResult.task_id == task_id)
        .all()
    )
    data = _task_dict(task, agent.name if agent else "—", dataset.name if dataset else "—")
    data["results"] = [
        {
            "id": r.id,
            "case_id": r.case_id,
            "input": r.input,
            "expected": r.expected,
            "output": r.output,
            "passed": r.passed,
            "score": r.score,
            "reason": r.reason,
            "latency_ms": r.latency_ms,
            "tokens": r.tokens,
        }
        for r in results
    ]
    return data
