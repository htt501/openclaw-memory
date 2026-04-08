/**
 * Memory Database v2.0 — SQLite + FTS5 + Space Tags
 * Stores long-term memories with full-text search, time-decay ranking,
 * and project/topic/hall space tags.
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
  project TEXT,
  topic TEXT,
  hall TEXT,
  created_at TEXT NOT NULL,
  accessed_at TEXT,
  access_count INTEGER DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_mem_hash ON memories(content_hash);
CREATE INDEX IF NOT EXISTS idx_mem_created ON memories(created_at);
CREATE INDEX IF NOT EXISTS idx_mem_importance ON memories(importance DESC);
CREATE INDEX IF NOT EXISTS idx_mem_agent ON memories(agent_id);
CREATE INDEX IF NOT EXISTS idx_mem_project ON memories(project);
CREATE INDEX IF NOT EXISTS idx_mem_topic ON memories(topic);
CREATE INDEX IF NOT EXISTS idx_mem_hall ON memories(hall);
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

// v2.0 migration: add project/topic/hall columns to existing databases
const MIGRATIONS_V2 = [
  'ALTER TABLE memories ADD COLUMN project TEXT',
  'ALTER TABLE memories ADD COLUMN topic TEXT',
  'ALTER TABLE memories ADD COLUMN hall TEXT',
];

function runMigrations(db) {
  for (const sql of MIGRATIONS_V2) {
    try { db.exec(sql); } catch (e) {
      if (!e.message.includes('duplicate column')) throw e;
    }
  }
  // Ensure indexes exist
  try {
    db.exec('CREATE INDEX IF NOT EXISTS idx_mem_project ON memories(project)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_mem_topic ON memories(topic)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_mem_hall ON memories(hall)');
  } catch { /* ignore */ }
}

const VALID_HALLS = ['facts', 'events', 'discoveries', 'preferences', 'advice'];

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
  runMigrations(db);

  logger.info(`memory db initialized at ${dbPath}`);

  // --- Prepared statements ---

  const stmtInsert = db.prepare(`
    INSERT OR IGNORE INTO memories (content, content_hash, source, agent_id, tags, importance, project, topic, hall, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const stmtSearch = db.prepare(`
    SELECT m.id, m.content, m.source, m.agent_id, m.tags, m.importance,
           m.project, m.topic, m.hall,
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
  const stmtRecent = db.prepare(`SELECT * FROM memories ORDER BY created_at DESC LIMIT ?`);
  const stmtByAgent = db.prepare(`SELECT * FROM memories WHERE agent_id = ? ORDER BY created_at DESC LIMIT ?`);
  const stmtDbSize = db.prepare(`SELECT page_count * page_size as size FROM pragma_page_count(), pragma_page_size()`);

  // v2.0 statements
  const stmtRecentProjects = db.prepare(`
    SELECT project FROM memories WHERE agent_id = ? AND project IS NOT NULL
    ORDER BY created_at DESC LIMIT ?
  `);
  const stmtStatsByProject = db.prepare(`
    SELECT COALESCE(project, '_untagged') as project, COUNT(*) as count
    FROM memories GROUP BY project ORDER BY count DESC
  `);
  const stmtStatsByHall = db.prepare(`
    SELECT COALESCE(hall, '_untagged') as hall, COUNT(*) as count
    FROM memories GROUP BY hall ORDER BY count DESC
  `);
  const stmtStatsByAgent = db.prepare(`
    SELECT COALESCE(agent_id, '_unknown') as agent_id, COUNT(*) as count
    FROM memories GROUP BY agent_id ORDER BY count DESC
  `);
  const stmtExportProject = db.prepare(`
    SELECT * FROM memories WHERE project = ? ORDER BY topic, hall, created_at
  `);
  const stmtUpdateTags = db.prepare(`
    UPDATE memories SET project = ?, topic = ?, hall = ? WHERE id = ?
  `);

  // --- Operations ---

  return {
    write({ content, source = 'manual', agentId = null, tags = '', importance = 5, project = null, topic = null, hall = null }) {
      if (hall && !VALID_HALLS.includes(hall)) hall = null;
      const hash = hashContent(content);
      const now = new Date().toISOString();
      const result = stmtInsert.run(content, hash, source, agentId, tags, importance, project, topic, hall, now);
      if (result.changes === 0) {
        return { id: null, status: 'duplicate', hash };
      }
      return { id: result.lastInsertRowid, status: 'created', hash };
    },

    search(query, limit = 5, minImportance = 0, filters = {}) {
      const now = Date.now();
      const halfLife = 7 * 24 * 60 * 60 * 1000;

      const safeQuery = query.replace(/['"]/g, ' ').trim();
      if (!safeQuery) return [];

      let rows;
      try {
        rows = stmtSearch.all(safeQuery, limit * 5);
      } catch {
        const words = safeQuery.split(/\s+/).filter(Boolean).map(w => `"${w}"`).join(' OR ');
        if (!words) return [];
        try { rows = stmtSearch.all(words, limit * 5); } catch { return []; }
      }

      // Apply filters
      let filtered = rows;
      if (filters.project) filtered = filtered.filter(r => r.project === filters.project);
      if (filters.topic) filtered = filtered.filter(r => r.topic === filters.topic);
      if (filters.hall) filtered = filtered.filter(r => r.hall === filters.hall);
      if (filters.agentId) filtered = filtered.filter(r => r.agent_id === filters.agentId);
      filtered = filtered.filter(r => r.importance >= minImportance);

      // Time decay + scoring
      const results = filtered
        .map(r => {
          const ageMs = now - new Date(r.created_at).getTime();
          const decay = Math.pow(0.5, ageMs / halfLife);
          const score = (Math.abs(r.rank) * 0.6 + r.importance * 0.2 + decay * 10 * 0.2);
          return { ...r, score, decay: decay.toFixed(3) };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);

      const accessNow = new Date().toISOString();
      for (const r of results) {
        stmtUpdateAccess.run(accessNow, r.id);
      }
      return results;
    },

    getById(id) { return stmtGetById.get(id); },
    remove(id) { return { deleted: stmtDelete.run(id).changes > 0 }; },
    removeByContent(content) { return { deleted: stmtDeleteByHash.run(hashContent(content)).changes > 0 }; },
    count() { return stmtCount.get().count; },
    recent(limit = 10) { return stmtRecent.all(limit); },
    byAgent(agentId, limit = 10) { return stmtByAgent.all(agentId, limit); },
    getDbSizeBytes() { try { return stmtDbSize.get()?.size ?? 0; } catch { return 0; } },

    // v2.0: infer project from recent writes
    inferProject(agentId) {
      const rows = stmtRecentProjects.all(agentId, 5);
      if (rows.length === 0) return null;
      // Most frequent project in last 5 writes
      const counts = {};
      for (const r of rows) { counts[r.project] = (counts[r.project] || 0) + 1; }
      return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
    },

    // v2.0: full statistics
    getStats() {
      const total = stmtCount.get().count;
      const byProject = Object.fromEntries(stmtStatsByProject.all().map(r => [r.project, r.count]));
      const byHall = Object.fromEntries(stmtStatsByHall.all().map(r => [r.hall, r.count]));
      const byAgent = Object.fromEntries(stmtStatsByAgent.all().map(r => [r.agent_id, r.count]));
      const sizeBytes = this.getDbSizeBytes();
      const recent = stmtRecent.all(1);
      const nullProjectPct = total > 0 ? ((byProject['_untagged'] || 0) / total * 100).toFixed(1) : '0.0';

      return {
        total,
        by_project: byProject,
        by_hall: byHall,
        by_agent: byAgent,
        health: {
          last_write: recent[0]?.created_at ?? null,
          db_size_kb: Math.round(sizeBytes / 1024),
          null_project_pct: parseFloat(nullProjectPct)
        }
      };
    },

    // v2.0: export project memories as structured data
    exportProject(project) {
      return stmtExportProject.all(project);
    },

    // v2.0: update space tags on existing memory
    updateTags(id, project, topic, hall) {
      if (hall && !VALID_HALLS.includes(hall)) hall = null;
      return { updated: stmtUpdateTags.run(project, topic, hall, id).changes > 0 };
    },

    getDb() { return db; }
  };
}
