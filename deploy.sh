#!/bin/sh
set -eu
cd "$(dirname "$0")"

if [ ! -f .env ]; then
  echo "缺少 .env。请复制 .env.example 为 .env 并填好 DeepSeek 与端口配置。" >&2
  exit 1
fi

# BuildKit required for Dockerfile cache mounts (apt/pnpm)
export DOCKER_BUILDKIT=1
export COMPOSE_DOCKER_CLI_BUILD=1

docker compose up -d --build --wait
echo "编辑器端口: ${EDITOR_PORT:-8081}"
echo "试玩端端口: ${PLAY_PORT:-8082}"
echo "最终版试玩: http://localhost:${PLAY_PORT:-8082}/?versionId=0bf9753d-0536-4aed-b028-a60daebb8cf0"
