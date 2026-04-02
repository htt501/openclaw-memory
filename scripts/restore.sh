#!/bin/bash
# Memory DB restore script — RTO < 5 minutes
# Usage: bash restore.sh [backup_file]

DB_PATH=~/.openclaw/memory.db
BACKUP_DIR=~/.openclaw/backups/memory

if [ -n "$1" ]; then
  RESTORE_FROM="$1"
else
  RESTORE_FROM=$(ls -t "$BACKUP_DIR"/memory-*.db 2>/dev/null | head -1)
fi

if [ -z "$RESTORE_FROM" ] || [ ! -f "$RESTORE_FROM" ]; then
  echo "❌ No backup found"
  echo "Usage: bash restore.sh [backup_file]"
  exit 1
fi

echo "Restoring from: $RESTORE_FROM"

# Verify backup integrity
INTEGRITY=$(sqlite3 "$RESTORE_FROM" "PRAGMA integrity_check;" 2>&1)
if [ "$INTEGRITY" != "ok" ]; then
  echo "❌ Backup file is corrupted: $INTEGRITY"
  exit 1
fi

# Backup current (corrupted) db
if [ -f "$DB_PATH" ]; then
  cp "$DB_PATH" "${DB_PATH}.corrupted.$(date +%Y%m%d_%H%M%S)"
  echo "Current db backed up as .corrupted"
fi

# Restore
cp "$RESTORE_FROM" "$DB_PATH"
echo "✅ Restored successfully"

COUNT=$(sqlite3 "$DB_PATH" "SELECT COUNT(*) FROM memories;" 2>&1)
echo "Memories: $COUNT"
echo ""
echo "Restart gateway: launchctl kickstart -k gui/\$(id -u)/ai.openclaw.gateway"
