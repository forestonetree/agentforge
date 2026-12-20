import pathlib

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .database import Base, SessionLocal, engine
from .routers import agents, datasets, evals, keys, overview, runs
from .security import BasicAuthGate
from .seed import seed

app = FastAPI(title="AgentForge · Agent 研发管理平台", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_middleware(BasicAuthGate)

for router in (overview.router, agents.router, runs.router, datasets.router, evals.router, keys.router):
    app.include_router(router)


@app.on_event("startup")
def on_startup() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed(db)
    finally:
        db.close()


@app.get("/api/health")
def health():
    return {"ok": True, "service": "agentforge", "mode": "simulated-llm"}


DIST = pathlib.Path(__file__).resolve().parents[2] / "frontend" / "dist"
if (DIST / "assets").exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")


@app.get("/{full_path:path}")
def spa(full_path: str):
    index = DIST / "index.html"
    if index.exists():
        return FileResponse(index)
    return {
        "message": "前端尚未构建。请在 frontend 目录执行 npm install && npm run build，或使用 ./start.sh 一键启动。",
        "docs": "/docs",
    }
