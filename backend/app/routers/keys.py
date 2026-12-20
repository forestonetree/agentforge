import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import models, schemas, services
from ..database import get_db
from ..utils import iso

router = APIRouter(prefix="/api/keys", tags=["keys"])


def _mask(token: str) -> str:
    return token[:7] + "•" * 12 + token[-4:]


def serialize(k: models.ApiKey, agent_name: str | None, reveal: bool = False) -> dict:
    return {
        "id": k.id,
        "name": k.name,
        "token": k.token if reveal else _mask(k.token),
        "agent_id": k.agent_id,
        "agent_name": agent_name,
        "status": k.status,
        "monthly_quota": k.monthly_quota,
        "used": k.used,
        "usage_rate": round(min(1.0, k.used / k.monthly_quota), 4) if k.monthly_quota else 0,
        "last_used_at": iso(k.last_used_at),
        "created_at": iso(k.created_at),
    }


@router.get("")
def list_keys(db: Session = Depends(get_db)):
    keys = db.query(models.ApiKey).order_by(models.ApiKey.created_at.desc()).all()
    names = {a.id: a.name for a in db.query(models.Agent).all()}
    return {"items": [serialize(k, names.get(k.agent_id)) for k in keys]}


@router.post("")
def create_key(payload: schemas.KeyCreate, db: Session = Depends(get_db)):
    token = "af-sk-" + uuid.uuid4().hex
    key = models.ApiKey(
        id=services.new_id("key"),
        name=payload.name,
        token=token,
        agent_id=payload.agent_id,
        monthly_quota=payload.monthly_quota,
        status="active",
        used=0,
    )
    db.add(key)
    db.commit()
    db.refresh(key)
    agent = db.get(models.Agent, key.agent_id) if key.agent_id else None
    data = serialize(key, agent.name if agent else None, reveal=True)
    return data


@router.post("/{key_id}/revoke")
def revoke_key(key_id: str, db: Session = Depends(get_db)):
    key = db.get(models.ApiKey, key_id)
    if not key:
        raise HTTPException(404, "密钥不存在")
    key.status = "revoked"
    db.commit()
    return {"ok": True}


@router.delete("/{key_id}")
def delete_key(key_id: str, db: Session = Depends(get_db)):
    key = db.get(models.ApiKey, key_id)
    if not key:
        raise HTTPException(404, "密钥不存在")
    db.delete(key)
    db.commit()
    return {"ok": True}
