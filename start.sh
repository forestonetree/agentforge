#!/usr/bin/env bash
# AgentForge 一键启动：自动准备 Python 依赖、构建前端、启动服务
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"
PORT="${PORT:-8000}"

if [ ! -d ".venv" ]; then
  echo "→ 创建 Python 虚拟环境"
  python3 -m venv .venv
fi
./.venv/bin/pip install -q --disable-pip-version-check -r backend/requirements.txt

if [ ! -f "frontend/dist/index.html" ]; then
  echo "→ 首次启动，安装并构建前端（约 1 分钟）"
  (cd frontend && npm install --no-audit --no-fund && npm run build)
fi

echo ""
echo "  AgentForge 已启动"
echo "  控制台   http://localhost:${PORT}"
echo "  接口文档 http://localhost:${PORT}/docs"
echo ""

cd backend
exec ../.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port "$PORT"
