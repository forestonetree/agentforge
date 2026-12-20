# AgentForge

一个管 Agent 的后台：每次改 Prompt 存成一个版本，用一批固定的用例把各个版本都跑一遍比通过率，线上每次调用都留日志能追回来。

前后端在同一个进程里，一条命令启动，不需要装数据库、也不需要模型账号（原因见下面「模型」一节）。

![概览](docs/screenshots/01-dashboard.png)

| Agent 管理 | 调试台 | 评测报告 |
| --- | --- | --- |
| ![Agents](docs/screenshots/02-agents.png) | ![Debug](docs/screenshots/03-debug.png) | ![Eval](docs/screenshots/04-eval.png) |

## 起因

最开始改 Prompt 就是在聊天窗口里：改一句话、随手试一条、感觉好像好一点，就上了。

过两个星期问题就来了——不记得当时改了什么，也说不清线上这版比上一版好还是差，想退回去连旧的那版都找不到。

所以这里做的其实是很朴素的三件事：

- 改一次 Prompt 存一个新版本，旧版本永不覆盖；回滚就是把旧版本重新设为线上
- 拿一批固定用例（期望输出是人工写的）把各版本都跑一遍，比通过率
- 每次调用记下用的哪个版本、输入输出、token、耗时，出问题能倒推当时的配置

## 有什么

- **概览**：7 日调用量 / 成功率 / P95 延迟 / Agent 数，14 天趋势、模型分布、Agent 排行、最新评测
- **Agent 列表**：卡片式，按状态筛、可搜索；新建时自动生成 v1
- **Agent 详情**，四个 tab
  - 概览：线上 Prompt、工具、评测记录、最近调用
  - Prompt 版本：版本时间线、任意两版逐行 diff、一键切换线上版本
  - 调试台：选版本、调温度和 max tokens、跑一次，看输出和执行链路，满意就「存为版本」
  - 日志：这个 Agent 自己的调用流水
- **评测中心**：数据集和用例管理、发起评测、报告里逐条展开看期望和实际差在哪
- **调用日志**：按 Agent / 状态 / 来源 / 时间筛选，关键词搜索，分页，导出 CSV，点开看链路
- **密钥**：创建（完整 key 只显示一次）、吊销、删除、配额进度

## 跑起来

```bash
cd agentforge
./start.sh          # 首次自动装依赖、构建前端
```

打开 http://localhost:8000 ，接口文档在 http://localhost:8000/docs 。

需要 Python 3.10+、Node.js 18+（`frontend/dist` 已经构建好的话可以不装 Node）。

**Windows**：双击 `start.bat`。它会自己建 `.venv`、装依赖、检查前端产物、启动服务。如果双击报错，在同目录打开 PowerShell 手动来：

```powershell
cd D:\path\to\agentforge
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --port 8000
```

8000 被占用就改 `set PORT=8001`，或者命令里换 `--port 8001`。

**改前端**（热更新）：

```bash
# 一个终端跑后端
cd backend && ../.venv/bin/uvicorn app.main:app --reload --port 8000
# 另一个终端跑 Vite，已经配好 /api 代理
cd frontend && npm run dev     # http://localhost:5173
```

**部署**：见 [DEPLOY.md](DEPLOY.md)。仓库里带了 `Dockerfile`、`docker-compose.yml`、Nginx 和 systemd 的配置模板：

```bash
mkdir -p data && docker compose up -d --build   # 数据库落在 ./data
```

对外之前记得设 `AGENTFORGE_AUTH="user:password"`（默认关闭），再用 `deploy/backup.sh` 挂个定时备份。

## 目录

```
agentforge/
├── start.sh / start.bat      # 一键启动
├── backend/
│   ├── requirements.txt
│   └── app/
│       ├── main.py           # FastAPI 入口，顺带托管前端 dist
│       ├── database.py       # SQLite + Session
│       ├── models.py         # 8 张表
│       ├── schemas.py        # 入参校验
│       ├── services.py       # 跑一次调用 / 跑一次评测的公共逻辑
│       ├── security.py       # 可选的基本认证
│       ├── simulator.py      # 内置的模拟推理引擎
│       ├── seed.py           # 演示数据
│       └── routers/          # overview / agents / runs / datasets / evals / keys
└── frontend/
    ├── vite.config.ts
    └── src/
        ├── api.ts            # 类型 + 请求封装
        ├── styles.css        # 设计变量和组件样式
        ├── components/       # 图表、通用 UI、调用详情抽屉
        └── pages/            # 7 个页面
```

## 数据怎么组织

```
Agent 1─n PromptVersion
  │            │
  │            └─n Run            （调试 / API / 评测三种来源）
  └─n EvalTask ─n EvalResult ─1 EvalCase ─n Dataset
ApiKey ──(可选)── Agent
```

三个我比较在意的点：

- **版本不可变**。版本建好就不再改，改 Prompt 只新增版本。
- **运行留痕**。`Run` 存了 `version_id`，任何一条历史输出都能找回当时的 Prompt 和参数。
- **评测可解释**。`EvalResult` 里同时有期望、实际、分数和判定理由，失败能直接看出缺了什么。

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/overview` | 首页聚合指标、14 天趋势、排行 |
| GET/POST | `/api/agents` | 列表 / 新建 |
| GET/PATCH/DELETE | `/api/agents/{id}` | 详情（含版本、最近运行、评测）/ 改 / 删 |
| POST | `/api/agents/{id}/versions` | 新建版本 |
| POST | `/api/agents/{id}/versions/{vid}/activate` | 切线上版本 |
| GET | `/api/agents/{id}/versions/diff?base=&target=` | 两版逐行 diff |
| POST | `/api/agents/{id}/debug` | 调试运行，返回输出、用量、耗时、链路 |
| GET | `/api/runs` | 日志筛选、分页、搜索 |
| GET | `/api/runs/{id}` | 单次调用详情（含 trace） |
| GET/POST | `/api/datasets` | 数据集列表 / 新建 |
| POST | `/api/datasets/{id}/cases` | 加用例 |
| POST | `/api/evals` | 发起评测（同步跑完返回报告头） |
| GET | `/api/evals/{id}` | 报告详情（逐条结果） |
| GET/POST | `/api/keys` | 密钥列表（脱敏）/ 创建（返回一次完整 key） |
| POST | `/api/keys/{id}/revoke` | 吊销 |

## 模型

现在是 `backend/app/simulator.py` 里的**本地模拟引擎**，不联网、不用密钥：按 Agent 的业务类别（客服 / 取数 / 审核 / 销售 / 排障）拼一段结构化的中文回答，同时给出 token、耗时和五步执行链路（安全检查 → 上下文组装 → 工具调用 → 推理 → 输出校验）。

评测按「关键信息覆盖率 70% + 词面重合 30%」打分，45 分算通过，失败会列出缺了哪些要素。

这样没有模型账号也能把整个链路跑完，结果是确定性的，方便对照。**要接真实模型，只需要换 `simulate()` 的实现**（返回字段保持一致），上层业务代码一行都不用改。

## 演示数据

第一次启动、`agentforge.db` 还不存在时会自动写入：

- 5 个 Agent：客服小助（在线 v3）、SQL 分析助手（在线 v2）、内容审核官（在线 v2）、线索洞察（草稿）、代码排障助手（已下线），一共 10 个历史版本
- 14 天 382 次调用，其中近 7 天 217 次，20 次失败（模拟上游超时）
- 3 个数据集共 30 条用例，5 次历史评测：客服小助 v1 66.7% → v2 75% → v3 91.7%，SQL 分析助手 87.5%，内容审核官 90%
- 4 个 API Key，其中 1 个已吊销

想重置就删掉 `backend/agentforge.db` 再启动。

## 踩过的坑

留几条真实的，省得下次再踩：

1. **P95 延迟显示成 `2.73ss`**。前端拿到的是已经带单位的字符串，又在后面拼了一次 `ms`。改成按数值除 1000、单位单独渲染。
2. **每次重置数据，评测通过率都不一样**。原来是拿随机数模拟「版本质量」，结果 66%、75%、92% 每次漂。改成按用例序号取确定性分布，现在同一配置跑多少遍都是 8/12、9/12、11/12。
3. **`start.bat` 在 Windows 上是坏的**。文件在 Linux 上生成，换行是 LF，提示又是中文，cmd 直接把每一行从中间劈开，报一堆 `'ho' 不是内部或外部命令`。必须纯英文 + CRLF。
4. **SQLite 只能单进程**。开多 worker 立刻 `database is locked`，所以 uvicorn 从头到尾只跑一个进程。
5. **现在的打分对同义改写不公平**。模型换个说法、意思一样也会判低分。用例多了以后应该换成用另一个模型判分。
