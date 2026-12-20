#!/usr/bin/env bash
# SQLite 在线备份：用 sqlite3 的 backup API，不停服务也不会拷到半截状态。
#
#   ./deploy/backup.sh                         # 默认备份 /opt/agentforge/data/agentforge.db
#   ./deploy/backup.sh /data/agentforge.db /backups
#
# 定时任务（每天 3 点，保留 14 天）：
#   crontab -e
#   0 3 * * * /opt/agentforge/deploy/backup.sh >> /var/log/agentforge-backup.log 2>&1
set -euo pipefail

DB="${1:-/opt/agentforge/data/agentforge.db}"
OUT="${2:-/opt/agentforge/backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"

[ -f "$DB" ] || { echo "找不到数据库：$DB" >&2; exit 1; }
mkdir -p "$OUT"
TARGET="$OUT/agentforge-$(date +%Y%m%d-%H%M).db"

python3 - "$DB" "$TARGET" <<'PY'
import sqlite3, sys
src, dst = sys.argv[1], sys.argv[2]
source = sqlite3.connect(src)
target = sqlite3.connect(dst)
with target:
    source.backup(target)
source.close()
target.close()
print("backup ->", dst)
PY

find "$OUT" -name 'agentforge-*.db' -mtime +"$KEEP_DAYS" -delete
echo "kept (last ${KEEP_DAYS} days): $(ls -1 "$OUT" | wc -l) files"
