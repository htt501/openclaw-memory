/**
 * Memory Database — SQLite + FTS5
 * Stores long-term memories with full-text search and time-decay ranking.
 */

import Database from 'better-sqlite3';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const CREATE_TABLES_SQL = `
CREATE TABLE IF NOT EXISTS memories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  content TEXT NOT NULL,
  content_hash TEXT UNIQUE,
  source TEXT DEFAULT 'manual',
  agent_id TEXT,
  tags TEXT,
  importance INTEGER DEFAULT 5,
  created_at TEXT NOT NULL,
  accessed_at TEXT,
  access_count INTEGER DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_mem_hash ON memories(content_hash);
CREATE INDEX IF NOT EXISTS idx_mem_created ON memories(created_at);
CREATE INDEX IF NOT EXISTS idx_mem_importance ON memories(importance DESC);
CREATE INDEX IF NOT EXISTS idx_mem_agent ON memories(agent_id);
`;

const CREATE_FTS_SQL = `
CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts USING fts5(
  content, tags,
  content=memories,
  content_rowid=id
);
`;

const FTS_TRIGGERS_SQL = `
CREATE TRIGGER IF NOT EXISTS memories_ai AFTER INSERT ON memories BEGIN
  INSERT INTO memories_fts(rowid, content, tags) VALUES (new.id, new.content, new.tags);
END;
CREATE TRIGGER IF NOT EXISTS memories_ad AFTER DELETE ON memories BEGIN
  INSERT INTO memories_fts(memories_fts, rowid, content, tags) VALUES('delete', old.id, old.content, old.tags);
END;
CREATE TRIGGER IF NOT EXISTS memories_au AFTER UPDATE ON memories BEGIN
  INSERT INTO memories_fts(memories_fts, rowid, content, tags) VALUES('delete', old.id, old.content, old.tags);
  INSERT INTO memories_fts(rowid, content, tags) VALUES (new.id, new.content, new.tags);
END;
`;

function hashContent(content) {
  return createHash('sha256').update(content).digest('hex');
}

/**
 * Initialize memory database
 * @param {string} dbPath - Path to SQLite file
 * @param {object} logger
 * @returns {object} Database operations
 */
export function initMemoryDb(dbPath, logger) {
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 10000');

  db.exec(CREATE_TABLES_SQL);
  db.exec(CREATE_FTS_SQL);
  db.exec(FTS_TRIGGERS_SQL);

  logger.info(`memory db initialized at ${dbPath}`);

  // --- Prepared statements ---

  const stmtInsert = db.prepare(`
    INSERT OR IGNORE INTO memories (content, content_hash, source, agent_id, tags, importance, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const stmtSearch = db.prepare(`
    SELECT m.id, m.content, m.source, m.agent_id, m.tags, m.importance,
           m.created_at, m.accessed_at, m.access_count,
           rank
    FROM memories_fts f
    JOIN memories m ON m.id = f.rowid
    WHERE memories_fts MATCH ?
    ORDER BY rank
    LIMIT ?
  `);

  const stmtGetById = db.prepare(`SELECT * FROM memories WHERE id = ?`);

  const stmtDelete = db.prepare(`DELETE FROM memories WHERE id = ?`);

  const stmtDeleteByHash = db.prepare(`DELETE FROM memories WHERE content_hash = ?`);

  const stmtUpdateAccess = db.prepare(`
    UPDATE memories SET accessed_at = ?, access_count = access_count + 1 WHERE id = ?
  `);

  const stmtCount = db.prepare(`SELECT COUNT(*) as count FROM memories`);

  const stmtRecent = db.prepare(`
    SELECT * FROM memories ORDER BY created_at DESC LIMIT ?
  `);

  const stmtByAgent = db.prepare(`
    SELECT * FROM memories WHERE agent_id = ? ORDER BY created_at DESC LIMIT ?
  `);

  const stmtDbSize = db.prepare(`SELECT page_count * page_size as size FROM pragma_page_count(), pragma_page_size()`);

  // --- Operations ---

  return {
    write({ content, source = 'manual', agentId = null, tags = '', importance = 5 }) {
      const hash = hashContent(content);
      const now = new Date().toISOString();
      const result = stmtInsert.run(content, hash, source, agentId, tags, importance, now);
      if (result.changes === 0) {
        return { id: null, status: 'duplicate', hash };
      }
      return { id: result.lastInsertRowid, status: 'created', hash };
    },

    search(query, limit = 5, minImportance = 0) {
      const now = Date.now();
      const halfLife = 7 * 24 * 60 * 60 * 1000; // 7 days

      // FTS5 query — escape special chars
      const safeQuery = query.replace(/['"]/g, ' ').trim();
      if (!safeQuery) return [];

      let rows;
      try {
        rows = stmtSearch.all(safeQuery, limit * 3); // fetch extra for filtering
      } catch {
        // FTS5 syntax error fallback: wrap each word in quotes
        const words = safeQuery.split(/\s+/).filter(Boolean).map(w => `"${w}"`).join(' OR ');
        if (!words) return [];
        try {
          rows = stmtSearch.all(words, limit * 3);
        } catch {
          return [];
        }
      }

      // Filter by importance + apply time decay
      const results = rows
        .filter(r => r.importance >= minImportance)
        .map(r => {
          const ageMs = now - new Date(r.created_at).getTime();
          const decay = Math.pow(0.5, ageMs / halfLife);
          const score = (Math.abs(r.rank) * 0.6 + r.importance * 0.2 + decay * 10 * 0.2);
          return { ...r, score, decay: decay.toFixed(3) };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);

      // Update access timestamps
      const accessNow = new Date().toISOString();
      for (const r of results) {
        stmtUpdateAccess.run(accessNow, r.id);
      }

      return results;
    },

    getById(id) {
      return stmtGetById.get(id);
    },

    remove(id) {
      const result = stmtDelete.run(id);
      return { deleted: result.changes > 0 };
    },

    removeByContent(content) {
      const hash = hashContent(content);
      const result = stmtDeleteByHash.run(hash);
      return { deleted: result.changes > 0 };
    },

    count() {
      return stmtCount.get().count;
    },

    recent(limit = 10) {
      return stmtRecent.all(limit);
    },

    byAgent(agentId, limit = 10) {
      return stmtByAgent.all(agentId, limit);
    },

    getDbSizeBytes() {
      try {
        return stmtDbSize.get()?.size ?? 0;
      } catch { return 0; }
    },

    getDb() { return db; }
  };
}
