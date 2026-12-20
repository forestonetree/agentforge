"""内置推理引擎（模拟）。

默认使用确定性的本地模拟器，让整套产品在没有真实模型密钥时也能完整跑通：
- 调试台实时返回结构化回答、Token 用量、耗时与执行链路
- 评测任务按规则打分，得到可解释的通过 / 失败原因
配置环境变量 AGENTFORGE_LLM_MODE=live 并接入真实网关后，可替换 `_live_completion`。
"""

from __future__ import annotations

import hashlib
import random
import re

MODEL_PRICES = {  # 美元 / 百万 token (输入, 输出)
    "doubao-pro-32k": (0.11, 0.28),
    "deepseek-v3": (0.27, 1.10),
    "qwen-max": (0.34, 1.02),
    "gpt-4o": (2.50, 10.00),
    "gpt-4o-mini": (0.15, 0.60),
    "claude-3-5-sonnet": (3.00, 15.00),
}

CATEGORY_ANSWER_KEYS = {
    "客服": "您好，我已经收到您的问题，下面给出处理方案与需要您确认的信息。",
    "数据分析": "已理解取数需求，下面是可直接执行的查询与字段说明。",
    "内容审核": "审核完成，以下是风险判定、命中依据与处置建议。",
    "销售": "线索信息已提取，以下是资质判断与跟进建议。",
    "研发": "已定位问题范围，以下是排查结论与建议改动。",
}


def _seed(*parts: str) -> int:
    raw = "|".join(parts).encode("utf-8")
    return int(hashlib.md5(raw).hexdigest()[:8], 16)


def _summary(text: str, limit: int = 46) -> str:
    clean = re.sub(r"\s+", " ", text).strip()
    return clean if len(clean) <= limit else clean[:limit] + "…"


def tokenize(text: str) -> set[str]:
    low = text.lower()
    latin = re.findall(r"[a-z0-9_.]+", low)
    zh = re.findall(r"[\u4e00-\u9fff]", low)
    bigrams = ["".join(zh[i : i + 2]) for i in range(len(zh) - 1)]
    unigrams = zh if len(zh) <= 4 else []
    return set(latin) | set(bigrams) | set(unigrams)


def score_answer(output: str, expected: str) -> tuple[float, str]:
    """基于词面覆盖 + Jaccard 的规则打分，输出可解释理由。"""
    if not expected.strip():
        return 1.0, "该用例未设置参考答案，仅做格式校验"
    exp, out = tokenize(expected), tokenize(output)
    if not exp:
        return 0.0, "参考答案无法解析"
    coverage = len(exp & out) / len(exp)
    jaccard = len(exp & out) / max(1, len(exp | out))
    score = round(0.7 * coverage + 0.3 * jaccard, 3)
    missing = "、".join(list(exp - out)[:4])
    if score >= 0.45:
        reason = f"关键信息覆盖 {coverage:.0%}，语义重合度 {jaccard:.0%}，达到通过阈值 45%"
    else:
        reason = f"关键信息覆盖仅 {coverage:.0%}，缺失要素：{missing or '核心结论'}"
    return score, reason


def _customer_service(inp: str, expected: str | None) -> str:
    order = re.search(r"(订单|单号)[^\d]{0,6}(\d{6,})", inp)
    order_no = order.group(2) if order else "—"
    body = f"""{CATEGORY_ANSWER_KEYS['客服']}

一、问题归类
· 类型：售后 / 物流咨询
· 关联订单：{order_no}
· 紧急程度：{'高（涉及退款时效）' if '退款' in inp else '中'}

二、处理步骤
1. 核对订单状态：请在「我的订单」确认签收时间与物流最新节点；
2. 若已超过承诺时效，可立即发起「超时未收到」工单，系统将自动补偿 5 元无门槛券；
3. 需要退款时走原路退回，到账时间 1–3 个工作日。

三、给用户的回复话术
"非常抱歉给您带来不便，您的订单 {order_no} 我已为您加急核实，预计 24 小时内给出处理结果，期间无需重复提交。"

四、升级条件
若用户二次追问同一问题，或金额超过 500 元，转人工客服二线处理。"""
    if expected:
        body += f"\n\n五、结论\n{expected}"
    return body


def _data_analysis(inp: str, expected: str | None) -> str:
    body = f"""{CATEGORY_ANSWER_KEYS['数据分析']}

```sql
-- 需求：{_summary(inp, 40)}
SELECT
    DATE(created_at)              AS dt,
    channel                       AS 渠道,
    COUNT(DISTINCT user_id)       AS uv,
    COUNT(*)                      AS pv,
    ROUND(SUM(amount) / 100, 2)   AS gmv_yuan
FROM orders
WHERE created_at >= CURRENT_DATE - INTERVAL '7 day'
  AND status IN ('paid', 'shipped', 'completed')
GROUP BY 1, 2
ORDER BY 1 DESC, 5 DESC;
```

字段说明
· dt：自然日，按东八区截断
· uv / pv：去重用户数与订单数
· gmv_yuan：已支付口径，剔除取消与退款订单

注意事项
1. 金额字段为「分」，需除以 100；
2. 存在跨天支付场景，建议以 paid_at 而非 created_at 做归因；
3. 若需同比，请补充去年同期分区。"""
    if expected:
        body += f"\n\n结论\n{expected}"
    return body


def _content_review(inp: str, expected: str | None) -> str:
    high = any(k in inp for k in ("违禁", "赌博", "诈骗", "涉政", "色情"))
    noisy = bool(re.search(r"微信|vx|电话|1[3-9]\d{9}", inp))
    body = f"""{CATEGORY_ANSWER_KEYS['内容审核']}

判定结果：{'高风险 · 建议拦截' if high else '低风险 · 建议放行'}
风险分：{'0.91' if high else '0.12'}

命中规则
· R-102 营销夸大：{ '命中「最」字极限词' if '最' in inp else '未命中'}
· R-207 敏感品类：{'命中' if high else '未命中'}
· R-311 联系方式导流：{'命中，含站外联系方式' if noisy else '未命中'}

处置建议
1. {'直接拦截并向作者下发规则说明，允许申诉一次' if high else '正常放行，进入抽样复核池'}
2. 保留原文快照与规则版本号，便于复核追溯

置信度：0.88（规则引擎 + 语义模型融合）"""
    if expected:
        body += f"\n\n结论\n{expected}"
    return body


def _sales(inp: str, expected: str | None) -> str:
    budget = re.search(r"(\d+(?:\.\d+)?)\s*(万|w|W)", inp)
    body = f"""{CATEGORY_ANSWER_KEYS['销售']}

线索摘要：{_summary(inp, 60)}

资质判断
· 预算规模：{budget.group(1) + ' 万' if budget else '未明确，需电话确认'}
· 决策角色：疑似业务负责人（出现「我们团队」「采购」等表述）
· 采购阶段：需求澄清期
· 意向评分：78 / 100（B+ 级）

跟进建议
1. 24 小时内电话触达，优先确认预算审批链与上线时间；
2. 发送同行业标杆案例（制造业 / 百人团队版本）；
3. 若 3 日内无回复，转入 7 日培育序列，推送 ROI 测算表。

风险提示
· 未提及竞品，但询问了「私有化部署」，可能存在合规诉求，需提前同步安全白皮书。"""
    if expected:
        body += f"\n\n结论\n{expected}"
    return body


def _engineering(inp: str, expected: str | None) -> str:
    body = f"""{CATEGORY_ANSWER_KEYS['研发']}

现象：{_summary(inp, 50)}

排查结论
1. 复现路径已确认，问题稳定出现在并发 > 20 的场景；
2. 根因指向连接池未复用，SQLite 写锁在高并发下排队超时；
3. 错误日志关键行：`database is locked`（重试 3 次后向上抛出）。

建议改动
· 将 `check_same_thread=False` 与 WAL 模式同时开启：`PRAGMA journal_mode=WAL;`
· 写操作收敛到单一事务队列，读请求走只读连接；
· 补充 30s 超时与指数退避重试。

验证方式
```bash
ab -n 500 -c 30 http://127.0.0.1:8000/api/runs
```
预期 P99 < 300ms，无 locked 报错。"""
    if expected:
        body += f"\n\n结论\n{expected}"
    return body


GENERATORS = {
    "客服": _customer_service,
    "数据分析": _data_analysis,
    "内容审核": _content_review,
    "销售": _sales,
    "研发": _engineering,
}


def _generic(inp: str, expected: str | None) -> str:
    body = f"""已处理你的请求：{_summary(inp, 50)}

要点
1. 已识别核心意图并补齐必要上下文；
2. 输出遵循结构化格式，便于下游系统解析；
3. 若信息不足，会先追问而不是直接猜测。

建议下一步
· 补充更具体的输入样例，可获得更稳定的结果。"""
    if expected:
        body += f"\n\n结论\n{expected}"
    return body


def _trace(agent_name: str, model: str, tokens_in: int, tokens_out: int, tools: list, rng: random.Random):
    steps = [
        {"name": "输入安全检查", "type": "guard", "latency_ms": rng.randint(8, 22), "detail": "无敏感指令注入，长度校验通过"},
        {"name": "上下文组装", "type": "prompt", "latency_ms": rng.randint(5, 15), "detail": f"system prompt + 变量注入，{tokens_in} tokens"},
    ]
    for tool in tools[:3]:
        steps.append(
            {
                "name": f"工具调用 · {tool}",
                "type": "tool",
                "latency_ms": rng.randint(60, 320),
                "detail": "返回 3 条命中记录，相关性 0.82",
            }
        )
    steps.append(
        {
            "name": f"模型推理 · {model}",
            "type": "llm",
            "latency_ms": rng.randint(420, 1600),
            "detail": f"输出 {tokens_out} tokens，温度参数生效",
        }
    )
    steps.append({"name": "输出合规校验", "type": "guard", "latency_ms": rng.randint(6, 18), "detail": "未命中拦截规则"})
    return steps


def simulate(
    *,
    agent_name: str,
    category: str,
    model: str,
    system_prompt: str,
    user_input: str,
    tools: list | None = None,
    expected: str | None = None,
    quality_bias: float = 0.78,
    force_pass: bool | None = None,
) -> dict:
    """返回一次推理的完整结果（输出、用量、耗时、链路）。"""
    tools = tools or []
    rng = random.Random(_seed(agent_name, user_input, expected or ""))

    correct = force_pass
    if correct is None:
        correct = expected is not None and rng.random() < quality_bias

    gen = GENERATORS.get(category, _generic)
    output = gen(user_input, expected if correct else None)

    tokens_in = max(24, int(len(system_prompt) * 0.55 + len(user_input) * 0.9))
    tokens_out = max(60, int(len(output) * 0.62))
    price_in, price_out = MODEL_PRICES.get(model, (0.2, 0.6))
    cost = round((tokens_in * price_in + tokens_out * price_out) / 1_000_000, 6)
    latency = int(320 + tokens_out * 5.5 + rng.randint(60, 420))

    return {
        "output": output,
        "tokens_in": tokens_in,
        "tokens_out": tokens_out,
        "cost": cost,
        "latency_ms": latency,
        "trace": _trace(agent_name, model, tokens_in, tokens_out, tools, rng),
        "model": model,
        "matched": bool(correct),
    }
