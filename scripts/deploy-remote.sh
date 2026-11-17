#!/usr/bin/env bash
# 部署脚本：默认生产（car.aition.art），通过环境变量可指向独立 staging
# 用法：pnpm deploy:remote / pnpm deploy:staging
# 前置：本机 ~/.ssh/config 已配置对应 Host（生产 aition-prod，预发 aition-staging）
set -euo pipefail

ENV_NAME="${DEPLOY_ENV:-production}"
HOST="${DEPLOY_HOST:-aition-prod}"
APP_DIR="${DEPLOY_DIR:-/opt/shanye}"
API_BASE_URL="${DEPLOY_API_BASE:-https://car.aition.art/api}"
SERVICE="${DEPLOY_SERVICE:-shanye-api}"
PORT="${DEPLOY_PORT:-3101}"
SITE_BASE="${API_BASE_URL%/api}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
NODE_BIN="/home/ubuntu/.nvm/versions/node/v22.23.4/bin"

echo "▸ [$ENV_NAME] 1/6 构建管理后台（子路径 /admin/）与小程序 H5（指向 ${API_BASE_URL}）"
(cd "$ROOT" && ADMIN_BASE=/admin/ pnpm --filter @shanye/admin build >/dev/null)
(cd "$ROOT" && API_BASE="$API_BASE_URL" pnpm --filter @shanye/miniapp build:h5 >/dev/null)

echo "▸ [$ENV_NAME] 2/6 同步代码与产物到 $HOST:$APP_DIR"
rsync -az --delete \
  --exclude 'node_modules' --exclude '.git' --exclude '.env' \
  --exclude 'apps/miniapp/dist' --exclude 'apps/admin/dist' \
  --exclude 'backups' --exclude 'uploads' --exclude 'coverage' \
  --exclude 'test-results' --exclude 'playwright-report' \
  --exclude '.screenshots' --exclude '.trae-html-share-packages' --exclude '*.log' \
  "$ROOT/" "$HOST:$APP_DIR/"

rsync -az --delete "$ROOT/apps/admin/dist/" "$HOST:$APP_DIR/apps/admin/dist/"
rsync -az --delete "$ROOT/apps/miniapp/dist/" "$HOST:$APP_DIR/apps/miniapp/dist/"

echo "▸ [$ENV_NAME] 3/6 安装依赖（仅变更时）"
ssh "$HOST" "export NVM_DIR=\$HOME/.nvm; . \$NVM_DIR/nvm.sh; cd $APP_DIR && pnpm install --frozen-lockfile 2>&1 | tail -3"

echo "▸ [$ENV_NAME] 4/6 数据库迁移"
ssh "$HOST" "export NVM_DIR=\$HOME/.nvm; . \$NVM_DIR/nvm.sh; cd $APP_DIR && pnpm --filter @shanye/api exec prisma migrate deploy 2>&1 | tail -3"

echo "▸ [$ENV_NAME] 5/6 构建并重启 API（保留上一版产物用于回滚）"
ssh "$HOST" "export NVM_DIR=\$HOME/.nvm; . \$NVM_DIR/nvm.sh; cd $APP_DIR && if [ -d apps/api/dist ]; then rm -rf apps/api/dist.prev && cp -a apps/api/dist apps/api/dist.prev; fi && pnpm --filter @shanye/api exec prisma generate >/dev/null && pnpm build:api >/dev/null && sudo systemctl restart $SERVICE"

echo "▸ [$ENV_NAME] 6/6 健康检查（最多 20s）"
HEALTHY=0
for _ in $(seq 1 10); do
  if ssh "$HOST" "curl -fsS --max-time 3 http://127.0.0.1:$PORT/api/health >/dev/null"; then
    HEALTHY=1
    break
  fi
  sleep 2
done

if [ "$HEALTHY" != "1" ]; then
  echo "✗ 健康检查失败，回滚到上一版 API 产物"
  ssh "$HOST" "cd $APP_DIR && if [ -d apps/api/dist.prev ]; then rm -rf apps/api/dist && mv apps/api/dist.prev apps/api/dist && sudo systemctl restart $SERVICE && echo '已回滚'; else echo '无上一版产物可回滚'; fi"
  echo "最近日志："
  ssh "$HOST" "sudo journalctl -u $SERVICE -n 30 --no-pager"
  exit 1
fi

echo "✓ [$ENV_NAME] 部署完成：$SITE_BASE/（H5）  $SITE_BASE/admin/（后台）"
echo "  提示：本次本地 H5 产物已指向线上 API；如需本地预览请重新执行 pnpm --filter @shanye/miniapp build:h5"
echo "  服务器 Node 路径：${NODE_BIN}（换版本时请同步修改）"
