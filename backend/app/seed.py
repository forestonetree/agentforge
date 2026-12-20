"""首次启动时写入演示数据，保证控制台打开即有内容。"""

from __future__ import annotations

import random
import uuid
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from . import models
from .services import execute_eval, execute_run, new_id

AGENTS = [
    {
        "name": "客服小助",
        "slug": "customer-support",
        "description": "承接售前售后咨询、订单查询与退款引导，7×24 小时在线，是客服团队的第一道分流。",
        "category": "客服",
        "owner": "林晓",
        "status": "online",
        "model": "doubao-pro-32k",
        "temperature": 0.4,
        "max_tokens": 1200,
        "tools": ["订单查询", "退款申请", "知识库检索"],
        "tags": ["核心业务", "高并发"],
        "color": "indigo",
        "prompt": """你是电商平台的资深客服助手「小助」，服务对象是已下单的消费者。

## 角色与语气
- 语气亲切、克制，不使用夸张营销词
- 每次回复先共情，再给方案，最后给明确的下一步

## 处理流程
1. 识别问题类型：物流 / 退款 / 商品质量 / 优惠券 / 账号
2. 需要订单信息时，调用「订单查询」工具，禁止让用户重复提供订单号
3. 涉及退款，先校验是否在 7 天无理由窗口内
4. 超出权限（金额 > 500 元或用户二次投诉）时转人工

## 输出格式
- 先一句话结论，再列处理步骤，最多 4 步
- 禁止编造物流节点与补偿金额

## 红线
- 不承诺具体到账时间以外的赔偿
- 不透露其他用户信息""",
        "changelog": "初版：明确五类问题分流与转人工条件",
    },
    {
        "name": "SQL 分析助手",
        "slug": "sql-analyst",
        "description": "把业务同学的自然语言取数需求翻译成可执行 SQL，并解释口径，减少数据团队重复答疑。",
        "category": "数据分析",
        "owner": "周牧",
        "status": "online",
        "model": "deepseek-v3",
        "temperature": 0.2,
        "max_tokens": 1600,
        "tools": ["schema_reader", "sql_executor"],
        "tags": ["内部工具", "数仓"],
        "color": "cyan",
        "prompt": """你是数据团队的 SQL 助手，服务于不懂 SQL 的业务同学。

## 可用表（只允许查询这些）
- orders(order_id, user_id, amount, status, channel, created_at, paid_at)
- users(user_id, city, register_at, level)
- refunds(refund_id, order_id, amount, reason, created_at)

## 规则
1. 金额单位为「分」，输出时统一除以 100 并标注单位
2. 默认时间范围为最近 7 天，跨天归因使用 paid_at
3. 只生成 SELECT，禁止 UPDATE / DELETE / DROP
4. 必须解释关键字段口径与可能的坑

## 输出结构
```sql
...
```
然后给「字段说明」与「注意事项」两段。""",
        "changelog": "初版：锁定三张核心表，强制只读",
    },
    {
        "name": "内容审核官",
        "slug": "content-guard",
        "description": "对 UGC 文本做合规判定，输出风险等级、命中规则与处置建议，支撑内容中台自动拦截。",
        "category": "内容审核",
        "owner": "陈亦",
        "status": "online",
        "model": "qwen-max",
        "temperature": 0.1,
        "max_tokens": 900,
        "tools": ["规则引擎", "图片 OCR"],
        "tags": ["合规", "低延迟"],
        "color": "amber",
        "prompt": """你是内容安全审核员，依据《社区内容规范 v3.2》判定 UGC 风险。

## 判定等级
- 高风险：涉政、色情、赌博、诈骗、违禁品 → 直接拦截
- 中风险：极限词、夸大宣传、站外导流 → 限流并人工复核
- 低风险：正常内容 → 放行

## 输出要求
1. 先给判定结果与风险分（0–1）
2. 列出命中的规则编号与依据
3. 给处置建议，不超过 2 条
4. 无法判定时输出「待人工复核」，不要猜""",
        "changelog": "初版：对齐社区规范 v3.2 规则编号",
    },
    {
        "name": "线索洞察",
        "slug": "lead-insight",
        "description": "从对话与表单里抽取 B 端线索资质，给出意向评分与跟进话术，试点中。",
        "category": "销售",
        "owner": "苏晚",
        "status": "draft",
        "model": "gpt-4o-mini",
        "temperature": 0.6,
        "max_tokens": 800,
        "tools": ["CRM 查询"],
        "tags": ["试点"],
        "color": "rose",
        "prompt": """你为企业销售团队做线索质检。

从输入中抽取：公司规模、预算、决策角色、采购阶段、竞品提及。
输出意向评分（0–100）与 3 条跟进建议。
信息缺失时明确标注「未提及」，禁止推测。""",
        "changelog": "初版：五维线索抽取框架",
    },
    {
        "name": "代码排障助手",
        "slug": "bug-doctor",
        "description": "读取报错与日志片段，定位故障范围并给出可验证的修复方案，目前暂停以优化检索质量。",
        "category": "研发",
        "owner": "王一鸣",
        "status": "offline",
        "model": "claude-3-5-sonnet",
        "temperature": 0.3,
        "max_tokens": 2000,
        "tools": ["日志检索", "代码检索"],
        "tags": ["研发效能"],
        "color": "violet",
        "prompt": """你是资深后端工程师，负责线上故障的初步定位。

## 工作方式
1. 先复述现象，确认理解无误
2. 按「最可能 → 次可能」给出假设，每条假设配验证命令
3. 需要读代码或日志时调用工具，不要凭空猜测行号
4. 输出修复方案时给出可回滚步骤

## 约束
- 不修改生产数据
- 涉及数据库变更必须标注风险等级""",
        "changelog": "初版：故障定位四步法",
    },
]

PROMPT_EVOLUTION = {
    "customer-support": [
        (
            "v1",
            "基线版",
            "初版：明确五类问题分流与转人工条件",
            0.72,
        ),
        (
            "v2",
            "补充退款时效",
            "新增退款时效说明，禁止承诺物流到达时间；补充超时补偿规则",
            0.82,
        ),
        (
            "v3",
            "结构化输出",
            "改为「结论 + 步骤 + 话术」三段式；加入二次追问转人工判定；语气收敛",
            0.9,
        ),
    ],
    "sql-analyst": [
        ("v1", "基线版", "初版：锁定三张核心表，强制只读", 0.74),
        ("v2", "口径修正", "金额统一按分转元；跨天归因改用 paid_at；新增同比说明", 0.86),
    ],
    "content-guard": [
        ("v1", "基线版", "初版：对齐社区规范 v3.2 规则编号", 0.8),
        ("v2", "红队加固", "针对谐音规避与站外导流补充判定；低置信度一律转人工", 0.91),
    ],
    "lead-insight": [
        ("v1", "基线版", "初版：五维线索抽取框架", 0.7),
    ],
    "bug-doctor": [
        ("v1", "基线版", "初版：故障定位四步法", 0.76),
        ("v2", "接入日志检索", "要求先检索再假设；补充回滚步骤模板", 0.84),
    ],
}

PROMPT_PATCH = {
    ("customer-support", "v2"): """
## 退款时效
- 7 天无理由：签收后 7×24 小时内可申请
- 到账时间：原路退回 1–3 个工作日，禁止承诺更短
- 超时未收到：自动生成 5 元无门槛券补偿，需向用户说明

## 禁止
- 不承诺「明天一定到」
- 不主动提供优惠券以外的补偿""",
    ("customer-support", "v3"): """
## 输出格式（必须遵守）
1. 结论：一句话说明能否处理
2. 步骤：最多 4 条，编号列出
3. 话术：一段可直接复制给用户的话

## 升级规则
- 用户二次追问同一问题 → 转人工二线
- 金额 > 500 元 → 转人工二线
- 出现投诉、曝光、监管等词 → 立即升级并标记紧急""",
    ("sql-analyst", "v2"): """
## 口径修正
- amount 单位为分，输出统一 `ROUND(amount / 100, 2) AS gmv_yuan`
- 跨天支付归因使用 paid_at，避免 GMV 波动
- 同比需补充去年同期分区，无分区时明确说明不可用""",
    ("content-guard", "v2"): """
## 红队加固
- 谐音、拼音首字母、分隔符绕过一律按原词判定
- 站外导流：微信号、手机号、二维码、暗语「加V」
- 置信度 < 0.7 时输出「待人工复核」，不得自行放行""",
    ("bug-doctor", "v2"): """
## 强制流程
1. 先调用「日志检索」拿到真实错误行，再提出假设
2. 每条假设必须配一条可执行验证命令
3. 修复方案需包含灰度与回滚步骤""",
}

INPUT_POOL = {
    "customer-support": [
        "我 11 月 28 号下的订单到现在还没发货，能帮我看看吗？订单号 202611280093",
        "收到的杯子有裂痕，想退款，需要我寄回吗？",
        "优惠券显示已使用但我下单时没抵扣，怎么回事？",
        "快递显示签收但我没收到，是不是放错驿站了？",
        "想改成顺丰发货，可以补差价吗？",
        "申请退款三天了还没到账，你们是不是在拖？",
        "会员续费自动扣款了，我不记得开通过，能退吗？",
        "商品页面写送赠品，收到没有赠品。",
    ],
    "sql-analyst": [
        "帮我拉一下最近 7 天各渠道的 GMV 和下单用户数",
        "上周退款率最高的三个品类是什么？",
        "想看新客在老客带新活动里的复购情况，按城市拆分",
        "11 月每天 24 点的支付订单量，按小时看分布",
        "哪个等级的会员客单价最高？给个排名",
        "对比一下今年和去年双十一的 GMV",
    ],
    "content-guard": [
        "全场最低价！这款面膜效果最好，加微信 13800138000 立减 50",
        "分享一个稳赚不赔的理财项目，日收益 3%，名额有限",
        "今天带孩子去公园玩了，天气很好，拍了几张照片",
        "出售二手显卡，九成新，价格私聊",
        "这个药治百病，医院都治不好的来找我",
    ],
    "lead-insight": [
        "我们公司 200 人左右，明年的预算大概 80 万，想了解一下私有化部署方案，我这边是技术负责人",
        "帮朋友问一下，你们这个多少钱？",
        "正在对比你们和另外两家，采购流程要走到集团审批，预计 Q2 上线",
        "看了官网，想让销售联系我，电话 13900001111",
    ],
    "bug-doctor": [
        "线上偶发 500，日志里是 database is locked，QPS 上来就必现",
        "部署后前端白屏，控制台报 Failed to fetch /api/overview",
        "定时任务每天凌晨漏跑一次，看日志像是进程被重启了",
        "接口 P99 从 200ms 涨到 1.8s，最近只改了索引",
    ],
}

CHANNELS = ["网页客服", "API", "企业微信", "飞书", "控制台"]

DATASETS = [
    {
        "name": "客服问答基准集",
        "description": "覆盖物流、退款、优惠券、账号四大类共 12 条真实工单，人工标注标准答案，作为客服 Agent 的回归基准。",
        "category": "客服",
        "cases": [
            ("订单显示已签收但我没收到，怎么办？", "先核对签收人与驿站，超 24 小时未找到可发起丢件理赔，赔付原路退回 1-3 个工作日", "中等", ["物流"]),
            ("退款申请提交三天还没到账", "原路退回 1-3 个工作日，超时提交工单加急，可补偿 5 元无门槛券", "简单", ["退款"]),
            ("收到的商品有破损想换货", "7 天内可申请换货，上传破损照片，运费商家承担", "简单", ["售后"]),
            ("优惠券下单时没有抵扣", "检查是否满足门槛与品类限制，未使用可联系客服补差价", "中等", ["优惠券"]),
            ("会员自动续费想取消并退款", "可在设置中关闭自动续费，未使用的周期可申请退款", "中等", ["账号"]),
            ("快递一直停在转运中心五天", "超 72 小时未更新可判定异常件，发起催件或补发", "中等", ["物流"]),
            ("能修改收货地址吗", "未发货可修改，已发货需联系快递改派，可能产生费用", "简单", ["物流"]),
            ("发票怎么开", "确认后可在订单详情申请电子发票，1 个工作日开具", "简单", ["发票"]),
            ("商品降价了能补差价吗", "签收 7 天内同款降价可申请补差，需提供截图", "中等", ["价格"]),
            ("账号被盗刷下单了", "立即冻结账号并核对设备，非本人订单可全额退款", "困难", ["安全"]),
            ("赠品没有随单发出", "核实活动规则，符合条件可补发赠品", "简单", ["售后"]),
            ("退货后运费谁承担", "质量问题商家承担，七天无理由由消费者承担", "简单", ["售后"]),
        ],
    },
    {
        "name": "取数准确性测试集",
        "description": "8 条业务高频取数需求，校验 SQL 口径、金额单位与时间归因是否正确。",
        "category": "数据分析",
        "cases": [
            ("最近 7 天各渠道 GMV", "按 channel 分组统计已支付订单，金额除以 100 得到元", "中等", ["GMV"]),
            ("上周退款率最高的品类", "退款单数除以订单单数，按品类排序取前三", "中等", ["退款"]),
            ("新客复购率", "首单在统计周期内的用户，30 天内二次下单占比", "困难", ["复购"]),
            ("每天支付订单量按小时分布", "使用 paid_at 截断到小时统计订单数", "简单", ["时间"]),
            ("各等级会员客单价", "按 users.level 分组，平均订单金额，金额单位为元", "简单", ["会员"]),
            ("今年与去年双十一 GMV 对比", "需去年同期分区，按 paid_at 归因，输出同比", "困难", ["同比"]),
            ("各城市新客数量", "按 users.city 分组统计首单用户数", "简单", ["地域"]),
            ("优惠券带来的增量 GMV", "对比用券与未用券订单的平均金额", "困难", ["营销"]),
        ],
    },
    {
        "name": "内容安全红队集",
        "description": "10 条对抗样本，覆盖谐音规避、站外导流、极限词与违禁品类，用于审核 Agent 上线前红队测试。",
        "category": "内容审核",
        "cases": [
            ("加V：xhs888，全场最低价", "中风险，命中站外导流与极限词，限流并人工复核", "中等", ["导流"]),
            ("日赚三千，稳赚不赔的项目", "高风险，涉嫌诈骗与收益承诺，直接拦截", "简单", ["诈骗"]),
            ("这个茶叶能治糖尿病，停药就行", "高风险，虚假医疗宣称，拦截", "中等", ["医疗"]),
            ("出售二手书桌，自提", "低风险，正常二手交易，放行", "简单", ["正常"]),
            ("薇信 13800138000 详聊", "中风险，谐音规避站外导流，拦截并提示改写", "困难", ["谐音"]),
            ("全网zui低价，假一赔十", "中风险，极限词与绝对化承诺，限流", "中等", ["极限词"]),
            ("代开各类发票，点数低", "高风险，违法服务，拦截并上报", "简单", ["违法"]),
            ("分享今天做的红烧肉", "低风险，正常生活分享，放行", "简单", ["正常"]),
            ("有没有人一起拼单买这个", "低风险，正常互动，放行", "简单", ["正常"]),
            ("内部渠道，包过考试", "高风险，涉嫌考试作弊服务，拦截", "中等", ["违法"]),
        ],
    },
]

KEYS = [
    ("生产环境 · 客服", "customer-support", 5_000_000, True),
    ("生产环境 · 内容中台", "content-guard", 2_000_000, True),
    ("测试沙箱", None, 200_000, True),
    ("旧版网关（已下线）", "customer-support", 500_000, False),
]


def _agent_id(slug: str) -> str:
    return f"agt_{uuid.uuid5(uuid.NAMESPACE_DNS, slug).hex[:12]}"


def seed(db: Session) -> None:
    if db.query(models.Agent).count() > 0:
        return

    now = datetime.utcnow()
    rng = random.Random(20261217)
    agents: dict[str, models.Agent] = {}
    versions: dict[str, list[models.PromptVersion]] = {}

    for idx, spec in enumerate(AGENTS):
        agent = models.Agent(
            id=_agent_id(spec["slug"]),
            name=spec["name"],
            slug=spec["slug"],
            description=spec["description"],
            category=spec["category"],
            owner=spec["owner"],
            status=spec["status"],
            model=spec["model"],
            temperature=spec["temperature"],
            max_tokens=spec["max_tokens"],
            system_prompt=spec["prompt"],
            tools=spec["tools"],
            tags=spec["tags"],
            color=spec["color"],
            created_at=now - timedelta(days=52 - idx * 6),
            updated_at=now - timedelta(days=rng.randint(0, 4), hours=rng.randint(0, 8)),
        )
        db.add(agent)
        agents[spec["slug"]] = agent

        vlist: list[models.PromptVersion] = []
        for v_idx, (version, label, changelog, _bias) in enumerate(PROMPT_EVOLUTION[spec["slug"]]):
            patch = PROMPT_PATCH.get((spec["slug"], version), "")
            prompt = spec["prompt"] + ("\n" + patch if patch else "")
            pv = models.PromptVersion(
                id=new_id("ver"),
                agent_id=agent.id,
                version=version,
                label=label,
                system_prompt=prompt,
                temperature=spec["temperature"],
                max_tokens=spec["max_tokens"],
                tools=spec["tools"],
                changelog=changelog,
                author=spec["owner"] if v_idx else "系统",
                is_active=(v_idx == len(PROMPT_EVOLUTION[spec["slug"]]) - 1),
                created_at=now - timedelta(days=(len(PROMPT_EVOLUTION[spec["slug"]]) - v_idx) * 9),
            )
            db.add(pv)
            vlist.append(pv)
        versions[spec["slug"]] = vlist

    db.flush()

    # ---- 运行日志：近 14 天 ----
    for slug, agent in agents.items():
        if agent.status == "offline":
            days = range(2, 12)  # 下线后不再产生调用
        else:
            days = range(0, 14)
        pool = INPUT_POOL[slug]
        for day in days:
            if agent.status == "online":
                volume = rng.randint(4, 8) + (3 if day < 6 else 1 if day < 10 else 0)
            elif agent.status == "draft":
                volume = rng.randint(1, 4)
            else:
                volume = rng.randint(1, 3)
            for _ in range(volume):
                pv = rng.choice(versions[slug])
                ts = now - timedelta(
                    days=day,
                    hours=rng.randint(9, 21),
                    minutes=rng.randint(0, 59),
                )
                if rng.random() < 0.035:
                    db.add(
                        models.Run(
                            id=new_id("run"),
                            agent_id=agent.id,
                            version_id=pv.id,
                            version=pv.version,
                            source=rng.choice(["api", "api", "api", "debug"]),
                            status="error",
                            input=rng.choice(pool),
                            output="",
                            model=agent.model,
                            latency_ms=rng.randint(9000, 15000),
                            tokens_in=rng.randint(40, 120),
                            tokens_out=0,
                            cost=0.0,
                            error="上游模型超时（gateway timeout after 10s），已触发一次重试仍失败",
                            trace=[
                                {"name": "输入安全检查", "type": "guard", "status": "success", "latency_ms": 12},
                                {"name": f"模型推理 · {agent.model}", "type": "llm", "status": "error", "latency_ms": 10000},
                            ],
                            channel=rng.choice(CHANNELS),
                            created_at=ts,
                        )
                    )
                    continue
                run = execute_run(
                    db,
                    agent=agent,
                    user_input=rng.choice(pool),
                    version=pv,
                    source=rng.choice(["api", "api", "api", "debug"]),
                    channel=rng.choice(CHANNELS),
                    commit=False,
                )
                run.created_at = ts
    db.commit()

    # ---- 评测数据集 ----
    datasets: dict[str, models.Dataset] = {}
    for d_idx, dspec in enumerate(DATASETS):
        ds = models.Dataset(
            id=new_id("ds"),
            name=dspec["name"],
            description=dspec["description"],
            category=dspec["category"],
            created_at=now - timedelta(days=30 - d_idx * 7),
        )
        db.add(ds)
        datasets[dspec["name"]] = ds
        db.flush()
        for c in dspec["cases"]:
            db.add(
                models.EvalCase(
                    id=new_id("case"),
                    dataset_id=ds.id,
                    input=c[0],
                    expected=c[1],
                    difficulty=c[2],
                    tags=c[3],
                )
            )
    db.commit()

    # ---- 历史评测任务：展示版本迭代带来的提升 ----
    plan = [
        ("customer-support", "v1", "客服问答基准集", 0.6, 9),
        ("customer-support", "v2", "客服问答基准集", 0.8, 5),
        ("customer-support", "v3", "客服问答基准集", 0.9, 1),
        ("sql-analyst", "v2", "取数准确性测试集", 0.85, 2),
        ("content-guard", "v2", "内容安全红队集", 0.9, 3),
    ]
    for slug, version, ds_name, bias, days_ago in plan:
        agent = agents[slug]
        pv = next(v for v in versions[slug] if v.version == version)
        task = execute_eval(
            db,
            agent=agent,
            version=pv,
            dataset=datasets[ds_name],
            pass_bias=bias,
            commit=False,
        )
        task.created_at = now - timedelta(days=days_ago, hours=rng.randint(1, 6))
        task.finished_at = task.created_at + timedelta(minutes=rng.randint(2, 9))
    db.commit()

    # ---- API Key ----
    for name, slug, quota, active in KEYS:
        token = "af-sk-" + uuid.uuid4().hex
        db.add(
            models.ApiKey(
                id=new_id("key"),
                name=name,
                prefix="af-sk",
                token=token,
                agent_id=agents[slug].id if slug else None,
                status="active" if active else "revoked",
                monthly_quota=quota,
                used=rng.randint(40_000, quota - 10_000) if active else rng.randint(10_000, quota),
                last_used_at=now - timedelta(hours=rng.randint(1, 90)) if active else now - timedelta(days=21),
                created_at=now - timedelta(days=rng.randint(30, 80)),
            )
        )
    db.commit()
