from typing import Any, Literal

from pydantic import BaseModel, Field


class AgentCreate(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    description: str = ""
    category: str = "通用"
    owner: str = "未分配"
    model: str = "doubao-pro-32k"
    temperature: float = 0.7
    max_tokens: int = 1024
    system_prompt: str = ""
    tools: list[str] = []
    tags: list[str] = []
    color: str = "indigo"


class AgentUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    category: str | None = None
    owner: str | None = None
    status: Literal["online", "draft", "offline"] | None = None
    model: str | None = None
    temperature: float | None = None
    max_tokens: int | None = None
    system_prompt: str | None = None
    tools: list[str] | None = None
    tags: list[str] | None = None
    color: str | None = None


class VersionCreate(BaseModel):
    system_prompt: str
    temperature: float = 0.7
    max_tokens: int = 1024
    tools: list[str] = []
    changelog: str = ""
    author: str = "我"
    label: str = ""


class DebugRequest(BaseModel):
    input: str
    version_id: str | None = None
    system_prompt: str | None = None
    temperature: float | None = None
    max_tokens: int | None = None


class DatasetCreate(BaseModel):
    name: str
    description: str = ""
    category: str = "通用"


class CaseCreate(BaseModel):
    input: str
    expected: str = ""
    difficulty: str = "中等"
    tags: list[str] = []


class EvalCreate(BaseModel):
    agent_id: str
    dataset_id: str
    version_id: str | None = None


class KeyCreate(BaseModel):
    name: str
    agent_id: str | None = None
    monthly_quota: int = 1_000_000


class ApiResponse(BaseModel):
    ok: bool = True
    data: Any = None
