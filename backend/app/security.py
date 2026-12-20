"""可选的 HTTP Basic 访问控制。

默认关闭（不影响本地开发）；设置环境变量即可启用：

    AGENTFORGE_AUTH="demo:my-password"

启用后浏览器会弹出登录框，所有页面与 /api 都要求凭证，只有健康检查放行
（Docker healthcheck 需要它保持匿名可达）。
"""

from __future__ import annotations

import base64
import os
import secrets

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import Response

# 健康检查必须匿名可达，否则容器会被判为不健康
EXEMPT_PATHS = frozenset({"/api/health"})


def _credentials() -> tuple[str, str] | None:
    raw = os.getenv("AGENTFORGE_AUTH", "").strip()
    if not raw or ":" not in raw:
        return None
    user, _, password = raw.partition(":")
    if not user or not password:
        return None
    return user, password


class BasicAuthGate(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        creds = _credentials()
        if creds is None or request.url.path in EXEMPT_PATHS:
            return await call_next(request)

        header = request.headers.get("authorization", "")
        if header[:6].lower() == "basic ":
            try:
                decoded = base64.b64decode(header[6:]).decode("utf-8")
            except Exception:
                decoded = ""
            user, _, password = decoded.partition(":")
            if secrets.compare_digest(user, creds[0]) and secrets.compare_digest(password, creds[1]):
                return await call_next(request)

        return Response(
            "需要登录才能访问",
            status_code=401,
            headers={"WWW-Authenticate": 'Basic realm="AgentForge", charset="UTF-8"'},
            media_type="text/plain; charset=utf-8",
        )
