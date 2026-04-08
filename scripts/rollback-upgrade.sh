#!/bin/bash
# OpenClaw 升级回滚脚本
# Usage: bash rollback-upgrade.sh

set -e

BACKUP_DIR=~/.openclaw/backups/upgrade-20260402
OPENCLAW_BIN=$(which openclaw)

if [ ! -d "$BACKUP_DIR" ]; then
  echo "❌ 备份目录不存在: $BACKUP_DIR"
  exit 1
fi

echo "=== OpenClaw 升级回滚 ==="
echo "备份目录: $BACKUP_DIR"
echo ""

# 1. 停止 gateway
echo "1. 停止 gateway..."
launchctl stop ai.openclaw.gateway 2>/dev/null || true
sleep 3

# 2. 回滚 openclaw 到旧版本
OLD_VERSION=$(cat "$BACKUP_DIR/version-before.txt" | grep -o '[0-9]\+\.[0-9]\+\.[0-9]\+')
echo "2. 回滚 openclaw 到 $OLD_VERSION..."
npm install -g "openclaw@$OLD_VERSION" 2>/dev/null

# 3. 恢复配置
echo "3. 恢复 openclaw.json..."
cp "$BACKUP_DIR/openclaw.json" ~/.openclaw/openclaw.json

# 4. 恢复插件
echo "4. 恢复插件..."
if [ -d "$BACKUP_DIR/openclaw-lark" ]; then
  rm -rf ~/.openclaw/extensions/openclaw-lark
  cp -r "$BACKUP_DIR/openclaw-lark" ~/.openclaw/extensions/openclaw-lark
  echo "   ✅ openclaw-lark"
fi
if [ -d "$BACKUP_DIR/openclaw-message-bus" ]; then
  rm -rf ~/.openclaw/extensions/openclaw-message-bus
  cp -r "$BACKUP_DIR/openclaw-message-bus" ~/.openclaw/extensions/openclaw-message-bus
  echo "   ✅ openclaw-message-bus"
fi
if [ -d "$BACKUP_DIR/openclaw-memory" ]; then
  rm -rf ~/.openclaw/extensions/openclaw-memory
  cp -r "$BACKUP_DIR/openclaw-memory" ~/.openclaw/extensions/openclaw-memory
  echo "   ✅ openclaw-memory"
fi

# 5. 恢复数据库
echo "5. 恢复数据库..."
cp "$BACKUP_DIR/message-bus.sqlite" ~/.openclaw/message-bus.sqlite 2>/dev/null && echo "   ✅ message-bus.sqlite"
cp "$BACKUP_DIR/memory.db" ~/.openclaw/memory.db 2>/dev/null && echo "   ✅ memory.db"

# 6. 恢复 gateway plist
echo "6. 恢复 gateway plist..."
cp "$BACKUP_DIR/ai.openclaw.gateway.plist" ~/Library/LaunchAgents/ai.openclaw.gateway.plist 2>/dev/null

# 7. 重启 gateway
echo "7. 重启 gateway..."
launchctl start ai.openclaw.gateway
sleep 5

# 8. 验证
echo ""
echo "=== 验证 ==="
openclaw --version 2>&1
pgrep -f "openclaw-gateway" > /dev/null && echo "✅ gateway running" || echo "❌ gateway NOT running"

echo ""
echo "=== 回滚完成 ==="
