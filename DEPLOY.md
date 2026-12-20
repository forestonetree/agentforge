# AgentForge 部署指南

这个项目的形态很简单：**一个 Python 进程同时提供 API 和网页**（`main.py` 把 `frontend/dist` 挂在同一个端口上），数据库是单个 SQLite 文件。所以部署没有「前后端分开、要配置跨域、要装数据库」这些麻烦事——但也带来两个硬约束：

- **只能跑 1 个进程**（SQLite 写锁 + 进程内数据），不要加 `--workers 4`。
- **`agentforge.db` 必须放在持久化目录**，否则重启就回滚到初始演示数据。

前端请求全部走相对路径 `/api/...`，所以绑任何域名都不用改代码。

---

## 一、选哪条路

| 路线 | 耗时 | 费用 | 适合 | 缺点 |
| --- | --- | --- | --- | --- |
| A. Cloudflare Tunnel 从自己电脑暴露 | 5 分钟 | 免费 | 马上给面试官/朋友一个可点开的链接 | 电脑要开着；链接每次重启会变 |
| B. Docker 部署到云服务器 | 30–60 分钟 | ￥100/年起 | 长期在线、写进简历的项目链接 | 要买服务器、会一点 Linux |
| C. 云平台托管（Zeabur / Render / Fly.io） | 20 分钟 | 有免费额度 | 不想管服务器 | 免费实例会休眠；必须挂持久磁盘 |
| ✗ Vercel / Netlify 纯静态 | — | — | **不适用** | 只能跑静态文件，后端和 SQLite 没有地方放 |

建议：**先走 A 拿到链接**（今天就能给出去），觉得值得长期挂着再按 B 补。

---

## 二、路线 A：5 分钟临时公网链接（Windows 本机）

原理：在本机起一个隧道客户端，把 `127.0.0.1:8000` 映射到一个公网 HTTPS 地址。别人访问的是 Cloudflare 的域名，流量转发到你电脑上的服务。

1. **先把服务跑起来**：双击 `start.bat`，确认浏览器能打开 `http://127.0.0.1:8000`。这个窗口别关。
2. **下载 cloudflared**：打开 <https://github.com/cloudflare/cloudflared/releases/latest>，下载 `cloudflared-windows-amd64.exe`，重命名为 `cloudflared.exe`，放到 `C:\cloudflared\`。
3. **新开一个 PowerShell 窗口**，执行：

```powershell
cd C:\cloudflared
.\cloudflared.exe tunnel --url http://127.0.0.1:8000
```

4. 等十几秒，窗口里会出现一行：

```
https://random-words-1234.trycloudflare.com
```

这个就是公网地址，直接发给别人。`/docs` 也能访问。

注意：
- **两个窗口都得开着**（start.bat 一个，cloudflared 一个），合上电脑链接就失效。
- 每次重新运行 cloudflared，链接会变；想固定链接要注册 Cloudflare 账号做 named tunnel。
- 系统没有登录鉴权，**任何人拿到链接都能改你的数据**。只用于演示，别放真实业务数据。

---

## 三、路线 B：Docker 部署到云服务器

适合：一台能 SSH 登录的 Linux 服务器（Ubuntu 22.04 最省事）。国内服务器绑域名需要备案，所以**先用 `http://服务器IP:8000` 访问就行，不需要域名**；想用域名再挂 Nginx。

### 1. 服务器装 Docker

```bash
curl -fsSL https://get.docker.com | sh
docker --version
```

### 2. 上传代码

在**你 Windows 电脑的项目目录**里执行（把 `root@1.2.3.4` 换成你的服务器）：

```powershell
scp -r . root@1.2.3.4:/opt/agentforge
```

或者更省事：把 `agentforge.zip` 传到服务器（用 `scp agentforge.zip root@1.2.3.4:/opt/`），再在服务器上 `cd /opt && unzip agentforge.zip`。

### 3. 构建并启动

```bash
cd /opt/agentforge
mkdir -p data
docker compose up -d --build
docker compose logs -f          # 看启动日志，Ctrl+C 退出查看
```

`docker-compose.yml` 里已经把 `./data` 挂到容器的 `/data`，数据库落在宿主机 `/opt/agentforge/data/agentforge.db`，重建容器数据不丢。

### 4. 打开

浏览器访问 `http://服务器IP:8000`。首次启动会自动建表并灌入演示数据（5 个 Agent、217 次调用、5 次评测）。

服务器有防火墙的话要放行端口：阿里云/腾讯云在**控制台安全组**里加 8000；本机 ufw 则 `ufw allow 8000`。

### 5. 常用运维命令

```bash
docker compose ps                # 状态
docker compose restart           # 重启
docker compose down              # 停掉
docker compose up -d --build     # 改完代码重新构建
```

重置演示数据：`docker compose down && rm -rf data && docker compose up -d`。

---

## 四、路线 B 补充：绑域名 + HTTPS（可选）

需要：一个域名 + 国内服务器的话要备案（或用香港/海外服务器免备案）。

1. 域名解析 A 记录指向服务器 IP。
2. 装 Nginx：`apt install -y nginx`。
3. 把 `deploy/nginx.conf` 复制到 `/etc/nginx/conf.d/agentforge.conf`，改里面的 `server_name`。
4. `nginx -t && systemctl reload nginx`，此时 `http://你的域名` 可以访问。
5. 上 HTTPS：`apt install -y certbot python3-certbot-nginx && certbot --nginx -d 你的域名`，自动签发并改配置。

安全上还差一步（重要）：Nginx 只反代、项目本身**没有登录**。要挡住陌生人，用 Nginx 加一层 Basic Auth：

```bash
apt install -y apache2-utils
htpasswd -c /etc/nginx/.htpasswd demo
```

然后在 `location /` 里加：

```nginx
auth_basic "AgentForge";
auth_basic_user_file /etc/nginx/.htpasswd;
```

---

## 五、路线 C：云端部署（不买服务器）

适合不想管 Linux 的情况。**任何平台都只认这四项配置**，界面叫法不同而已：

1. 部署方式选 **Docker / Dockerfile**（不能用"Python 环境"，因为前端产物要先构建）
2. 环境变量 `AGENTFORGE_DB=/data/agentforge.db`
3. 环境变量 `AGENTFORGE_AUTH=用户名:密码`（**必填**，否则公开可改）
4. 挂一块**持久卷到 `/data`**，对外端口指向容器端口

`Dockerfile` 已经写成读取平台注入的 `PORT` 环境变量（没注入时用 8000），所以不用改端口。健康检查用 `/api/health`，它不校验密码。

### Zeabur（推荐：中文界面、有港区、支持卷）

1. 登录 <https://zeabur.com>，New Project → 选一个区域（香港/新加坡离国内近）
2. Add Service → **Git** → 授权并选中你的仓库；它会自动发现 `Dockerfile`
3. 服务页 → Variables 加两条：`AGENTFORGE_DB=/data/agentforge.db`、`AGENTFORGE_AUTH=demo:你的密码`
4. 服务页 → Volumes → 新建卷，**挂载路径填 `/data`**
5. Networking → 生成域名（形如 `agentforge.zeabur.app`），打开即用

### Render

仓库里已带 `deploy/render.yaml`：New → Blueprint → 选仓库 → Apply。
**免费的 web 实例不支持持久磁盘**，要挂盘得用付费实例（starter 起）；不挂盘的话每次重新部署 SQLite 会被重置回演示数据。

### Fly.io

```bash
cp deploy/fly.toml ./fly.toml
fly launch --no-deploy
fly volumes create agentforge_data --size 1 --region hkg
fly secrets set AGENTFORGE_AUTH="demo:你的密码"
fly deploy
```

### 完全免费、只做展示：Hugging Face Spaces（Docker）

免费、不用信用卡。但 Space 重启会重置磁盘，数据每次回到初始演示数据——**只适合"点开看看"，不适合存东西**。注意 Secrets 里同样要设 `AGENTFORGE_AUTH`。

### 平台对比

| 平台 | 免费额度 | 数据能持久 | 国内访问 |
| --- | --- | --- | --- |
| Zeabur | 少量试用额度，之后按量计费 | ✅ 卷 | 较快（可选港区） |
| Render | 免费实例会休眠，且不支持磁盘 | ❌ 免费层 / ✅ 付费 | 一般 |
| Fly.io | 按量计费（需信用卡） | ✅ 卷 | 较慢 |
| HF Spaces | 免费 | ❌ 重启重置 | 一般 |
| 国内云托管（阿里/腾讯） | 按量计费 | ✅ 需挂文件存储 | 最快，但对公网域名要备案 |

两个坑：

- **别用 Serverless**（Vercel / Netlify / 云函数）：没有长驻进程和本地文件，这个应用跑不起来。
- 平台一般会在前面套一层 HTTPS 反代，所以你不用自己配证书；但也意味着**Basic Auth 的密码是走 HTTPS 的**，相对安全。

## 六、不用 Docker 的传统 VPS 部署

适合已经装了 Python 3.10+ 的机器，适合想看清每一步在做什么。

```bash
# 1. 代码放 /opt/agentforge，建虚拟环境装依赖
cd /opt/agentforge
mkdir -p data
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt

# 2. 前端产物：直接上传本机已构建好的 frontend/dist 即可
#    （或服务器装 Node 后 cd frontend && npm ci && npm run build）

# 3. 手动试跑一次
AGENTFORGE_DB=/opt/agentforge/data/agentforge.db \
  .venv/bin/python -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

能访问后 Ctrl+C 停掉，交给 systemd 常驻：

```bash
cp deploy/agentforge.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now agentforge
systemctl status agentforge      # 看是否 active (running)
journalctl -u agentforge -f      # 看日志
```

前面再套 Nginx（见第四节），就是一套标准部署。

---

## 七、上线前必做：访问控制与备份

**这个系统本身没有账号体系。** 只要把端口暴露到公网，任何人拿到地址就能删 Agent、改 Prompt、删密钥。所以对外之前至少要加一道门。

### 1. 开启登录（HTTP Basic，一行环境变量）

内置了一个可选开关：设置 `AGENTFORGE_AUTH="用户名:密码"` 就启用，不设置就完全不生效（本地开发不受影响）。

```bash
# Docker：写进 .env（已在 .gitignore，不会进 Git）
echo 'AGENTFORGE_AUTH=demo:换成你的密码' > .env
docker compose up -d
```

```bash
# systemd：编辑 deploy/agentforge.service，在 [Service] 加一行
Environment=AGENTFORGE_AUTH=demo:换成你的密码
systemctl daemon-reload && systemctl restart agentforge
```

验证（期望 401 / 401 / 200 / 200）：

```bash
curl -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8000/                     # 401
curl -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8000/api/overview          # 401
curl -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8000/api/health            # 200 健康检查永远放行
curl -o /dev/null -w '%{http_code}\n' -u demo:密码 http://127.0.0.1:8000/          # 200
```

注意两点：

- Basic Auth 的密码是**明文传输**的，所以**必须先上 HTTPS**（第四节），否则等于把密码写在信封外面。
- 浏览器会弹原生登录框，适合给几个人用；如果要多人协作、区分身份，得换成真正的账号体系（这一步没做）。

### 2. 定时备份

数据库就一个文件，备份和恢复都极简单：

```bash
# 手动备份一次
./deploy/backup.sh /opt/agentforge/data/agentforge.db /opt/agentforge/backups

# 每天 3 点自动备份，保留 14 天
crontab -e
0 3 * * * /opt/agentforge/deploy/backup.sh >> /var/log/agentforge-backup.log 2>&1
```

脚本用的是 SQLite 的 `backup` 接口，**服务运行中也能安全备份**，不会拷到写了一半的状态。

恢复：停服务 → 把某个备份文件覆盖成 `agentforge.db` → 启服务。

```bash
docker compose down
cp backups/agentforge-20261220-0300.db data/agentforge.db
docker compose up -d
```

### 3. 限流（接了真实模型后必做）

一旦接上付费模型又公开访问，别人写个循环脚本就能刷掉你的钱。最省事的做法是在 Nginx 层限速：

```nginx
# 放在 http {} 里
limit_req_zone $binary_remote_addr zone=agentforge:10m rate=10r/s;

# 放在 location / 里
limit_req zone=agentforge burst=20 nodelay;
```

## 八、部署后自检清单

```bash
curl -i http://127.0.0.1:8000/api/health     # 期望 {"ok":true,...}
curl -s http://127.0.0.1:8000/api/overview | head -c 200
```

- [ ] 首页能打开，KPI 有数字（无数据说明 seed 没跑起来，看日志）
- [ ] 刷新页面不 404（catch-all 已返回 index.html，若 404 说明 `frontend/dist` 没进镜像）
- [ ] 新建一个 Agent 后重启容器，数据还在（验证 volume 已挂对）
- [ ] `/docs` 能打开
- [ ] 日志里没有 `database is locked`（有则说明开了多进程）
- [ ] 设了 `AGENTFORGE_AUTH` 后，匿名访问返回 401、正确密码返回 200
- [ ] `deploy/backup.sh` 跑一次能产出 .db 文件

## 九、什么时候要换掉 SQLite

一旦出现多人同时编辑、需要备份策略、或部署到多实例平台，就该换 Postgres：把 `database.py` 里的连接串改成 `postgresql+psycopg://...`，装上 `psycopg[binary]`，其余代码不用动（SQLAlchemy 已经隔离了方言差异）。这也是这个项目当前唯一的结构性技术债。
