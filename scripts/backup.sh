#!/bin/bash
# Memory DB daily backup script
# Add to cron: 0 2 * * * bash ~/.openclaw/extensions/openclaw-memory/scripts/backup.sh

DB_PATH=~/.openclaw/memory.db
BACKUP_DIR=~/.openclaw/backups/memory
LOG=~/.openclaw/logs/memory-backup.log
KEEP_DAYS=7

mkdir -p "$BACKUP_DIR"

DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="$BACKUP_DIR/memory-${DATE}.db"

# Backup
cp "$DB_PATH" "$BACKUP_FILE" 2>/dev/null
if [ $? -ne 0 ]; then
  echo "[$(date)] ❌ Backup failed: cp error" >> "$LOG"
  exit 1
fi

# Verify integrity
INTEGRITY=$(sqlite3 "$BACKUP_FILE" "PRAGMA integrity_check;" 2>&1)
if [ "$INTEGRITY" != "ok" ]; then
  echo "[$(date)] ❌ Backup integrity check failed: $INTEGRITY" >> "$LOG"
  rm -f "$BACKUP_FILE"
  exit 1
fi

SIZE=$(du -h "$BACKUP_FILE" | cut -f1)
echo "[$(date)] ✅ Backup ok: $BACKUP_FILE ($SIZE)" >> "$LOG"

# Cleanup old backups
find "$BACKUP_DIR" -name "memory-*.db" -mtime +${KEEP_DAYS} -delete 2>/dev/null
REMAINING=$(ls "$BACKUP_DIR"/memory-*.db 2>/dev/null | wc -l | tr -d ' ')
echo "[$(date)] Backups retained: $REMAINING" >> "$LOG"
