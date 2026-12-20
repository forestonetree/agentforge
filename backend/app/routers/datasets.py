from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import models, schemas, services
from ..database import get_db
from ..utils import iso

router = APIRouter(prefix="/api/datasets", tags=["datasets"])


@router.get("")
def list_datasets(db: Session = Depends(get_db)):
    datasets = db.query(models.Dataset).order_by(models.Dataset.created_at).all()
    items = []
    for ds in datasets:
        cases = db.query(models.EvalCase).filter(models.EvalCase.dataset_id == ds.id).count()
        tasks = (
            db.query(models.EvalTask)
            .filter(models.EvalTask.dataset_id == ds.id)
            .order_by(models.EvalTask.created_at.desc())
            .all()
        )
        items.append(
            {
                "id": ds.id,
                "name": ds.name,
                "description": ds.description,
                "category": ds.category,
                "case_count": cases,
                "eval_count": len(tasks),
                "best_pass_rate": max((t.pass_rate for t in tasks), default=0),
                "last_eval_at": iso(tasks[0].created_at) if tasks else None,
                "created_at": iso(ds.created_at),
            }
        )
    return {"items": items}


@router.post("")
def create_dataset(payload: schemas.DatasetCreate, db: Session = Depends(get_db)):
    ds = models.Dataset(
        id=services.new_id("ds"),
        name=payload.name,
        description=payload.description,
        category=payload.category,
    )
    db.add(ds)
    db.commit()
    db.refresh(ds)
    return {"id": ds.id, "name": ds.name, "case_count": 0, "created_at": iso(ds.created_at)}


@router.get("/{dataset_id}")
def get_dataset(dataset_id: str, db: Session = Depends(get_db)):
    ds = db.get(models.Dataset, dataset_id)
    if not ds:
        raise HTTPException(404, "数据集不存在")
    cases = (
        db.query(models.EvalCase)
        .filter(models.EvalCase.dataset_id == dataset_id)
        .all()
    )
    return {
        "id": ds.id,
        "name": ds.name,
        "description": ds.description,
        "category": ds.category,
        "created_at": iso(ds.created_at),
        "cases": [
            {
                "id": c.id,
                "input": c.input,
                "expected": c.expected,
                "difficulty": c.difficulty,
                "tags": c.tags or [],
            }
            for c in cases
        ],
    }


@router.post("/{dataset_id}/cases")
def add_case(dataset_id: str, payload: schemas.CaseCreate, db: Session = Depends(get_db)):
    if not db.get(models.Dataset, dataset_id):
        raise HTTPException(404, "数据集不存在")
    case = models.EvalCase(
        id=services.new_id("case"),
        dataset_id=dataset_id,
        input=payload.input,
        expected=payload.expected,
        difficulty=payload.difficulty,
        tags=payload.tags,
    )
    db.add(case)
    db.commit()
    db.refresh(case)
    return {"id": case.id, "input": case.input, "expected": case.expected}


@router.delete("/{dataset_id}/cases/{case_id}")
def delete_case(dataset_id: str, case_id: str, db: Session = Depends(get_db)):
    case = db.get(models.EvalCase, case_id)
    if not case or case.dataset_id != dataset_id:
        raise HTTPException(404, "用例不存在")
    db.delete(case)
    db.commit()
    return {"ok": True}
