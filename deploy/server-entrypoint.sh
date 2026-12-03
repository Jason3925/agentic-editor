#!/bin/sh
set -eu
cd /app

DATA_DIR="${DATA_DIR:-/data}"
mkdir -p "$DATA_DIR/works" "$DATA_DIR/versions" "$DATA_DIR/sessions"

# 首次启动且 data 为空时，写入演示作品（含最终版 0bf9753d-…）
if [ -z "$(ls -A "$DATA_DIR/works" 2>/dev/null || true)" ]; then
  echo "Seeding demo work/versions into $DATA_DIR"
  cp -R /app/deploy/seed/works/. "$DATA_DIR/works/"
  cp -R /app/deploy/seed/versions/. "$DATA_DIR/versions/"
fi

exec pnpm --filter server start
