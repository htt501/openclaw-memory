# openclaw-memory

Long-term memory system for [OpenClaw](https://github.com/nicktao/openclaw) agents.

SQLite + FTS5 full-text search with time-decay ranking, auto-deduplication, and per-agent memory tracking.

## Features

- **4 tools**: `memory_write`, `memory_search`, `memory_forget`, `memory_status`
- **FTS5 full-text search**: SQLite native, zero external dependencies
- **Time-decay ranking**: 7-day half-life, recent memories rank higher
- **Auto-deduplication**: SHA256 content hash prevents duplicates
- **Per-agent tracking**: each memory records which agent wrote it
- **Importance scoring**: 1-10 scale, filterable in search

## Quick Start

### 1. Install

```bash
cd ~/.openclaw/extensions
git clone https://github.com/htt501/openclaw-memory.git
cd openclaw-memory
npm install
```

### 2. Register plugin

Add to `~/.openclaw/openclaw.json`:

```json
{
  "plugins": {
    "entries": {
      "openclaw-memory": {
        "enabled": true
      }
    },
    "installs": {
      "openclaw-memory": {
        "source": "path",
        "installPath": "~/.openclaw/extensions/openclaw-memory",
        "version": "1.0.0",
        "spec": "~/.openclaw/extensions/openclaw-memory"
      }
    },
    "allow": ["openclaw-memory"]
  }
}
```

### 3. Restart gateway

```bash
launchctl kickstart -k gui/$(id -u)/ai.openclaw.gateway
```

## Tools

### memory_write

```js
memory_write({
  content: "OpenClaw gateway restart: launchctl stop/start ai.openclaw.gateway",
  tags: "openclaw,gateway,ops",
  importance: 8
})
```

### memory_search

```js
memory_search({
  query: "gateway restart",
  limit: 5,
  min_importance: 3
})
```

### memory_forget

```js
memory_forget({ id: 42 })
```

### memory_status

```js
memory_status({})
// Returns: { total_memories, db_size_kb, recent: [...] }
```

## Backup & Restore

```bash
# Daily backup (add to cron)
bash scripts/backup.sh

# Restore from latest backup
bash scripts/restore.sh
```

## License

MIT
