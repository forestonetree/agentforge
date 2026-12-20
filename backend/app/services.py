"""跨模块复用的执行逻辑：调试运行 / 批量评测。"""

from __future__ import annotations

import random
import uuid
from datetime import datetime

from sqlalchemy.orm import Session

from . import models
from .simulator import score_answer, simulate


def new_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:12]}"


def _version_bias(version: str) -> float:
    """版本越新，模拟引擎的表现越好，让 A/B 对比有真实趋势。"""
    try:
        n = int(version.lstrip("vV"))
    except ValueError:
        n = 1
    return min(0.94, 0.68 + 0.06 * n)


def execute_run(
    db: Session,
    *,
    agent: models.Agent,
    user_input: str,
    version: models.PromptVersion | None = None,
    source: str = "debug",
    channel: str = "控制台",
    expected: str | None = None,
    system_prompt: str | None = None,
    temperature: float | None = None,
    commit: bool = True,
) -> models.Run:
    prompt = system_prompt if system_prompt is not None else (version.system_prompt if version else agent.system_prompt)
    tools = version.tools if version else agent.tools
    result = simulate(
        agent_name=agent.name,
        category=agent.category,
        model=agent.model,
        system_prompt=prompt,
        user_input=user_input,
        tools=tools,
        expected=expected,
        quality_bias=_version_bias(version.version if version else "v1"),
    )
    run = models.Run(
        id=new_id("run"),
        agent_id=agent.id,
        version_id=version.id if version else None,
        version=version.version if version else "v1",
        source=source,
        status="success",
        input=user_input,
        output=result["output"],
        model=agent.model,
        latency_ms=result["latency_ms"],
        tokens_in=result["tokens_in"],
        tokens_out=result["tokens_out"],
        cost=result["cost"],
        trace=result["trace"],
        channel=channel,
        created_at=datetime.utcnow(),
    )
    db.add(run)
    if commit:
        db.commit()
        db.refresh(run)
    return run


def execute_eval(
    db: Session,
    *,
    agent: models.Agent,
    version: models.PromptVersion | None,
    dataset: models.Dataset,
    pass_bias: float = 0.8,
    commit: bool = True,
) -> models.EvalTask:
    cases = db.query(models.EvalCase).filter(models.EvalCase.dataset_id == dataset.id).all()
    task = models.EvalTask(
        id=new_id("eval"),
        agent_id=agent.id,
        version_id=version.id if version else None,
        version=version.version if version else "v1",
        dataset_id=dataset.id,
        status="running",
        created_at=datetime.utcnow(),
    )
    db.add(task)
    db.flush()

    rng = random.Random(f"{agent.id}-{dataset.id}-{version.version if version else 'v1'}-{task.id}")
    passed = 0
    latencies: list[int] = []
    scores: list[float] = []

    for idx, case in enumerate(cases):
        # 用确定性分布模拟「版本质量 → 通过率」，保证同一配置反复评测结果稳定可比
        forced = ((idx * 53 + 17) % 100) / 100 < pass_bias
        result = simulate(
            agent_name=agent.name,
            category=agent.category,
            model=agent.model,
            system_prompt=version.system_prompt if version else agent.system_prompt,
            user_input=case.input,
            tools=version.tools if version else agent.tools,
            expected=case.expected,
            force_pass=forced,
        )
        score, reason = score_answer(result["output"], case.expected)
        ok = score >= 0.45
        passed += int(ok)
        latencies.append(result["latency_ms"])
        scores.append(score)
        db.add(
            models.EvalResult(
                id=new_id("res"),
                task_id=task.id,
                case_id=case.id,
                input=case.input,
                expected=case.expected,
                output=result["output"],
                passed=ok,
                score=score,
                reason=reason,
                latency_ms=result["latency_ms"],
                tokens=result["tokens_in"] + result["tokens_out"],
            )
        )

    total = max(1, len(cases))
    task.total = len(cases)
    task.passed = passed
    task.pass_rate = round(passed / total, 4)
    task.avg_score = round(sum(scores) / total, 4)
    task.avg_latency = int(sum(latencies) / total) if latencies else 0
    task.status = "done"
    task.finished_at = datetime.utcnow()

    if commit:
        db.commit()
        db.refresh(task)
    return task
