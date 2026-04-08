#!/usr/bin/env node
/**
 * Migrate MEMORY.md files from all agents into memory.db
 * Usage: node scripts/migrate-memory-md.js
 */

import { initMemoryDb } from '../src/db.js';
import { readFileSync, readdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { homedir } from 'node:os';

const logger = { info: console.log, warn: console.warn, error: console.error };
const dbPath = join(homedir(), '.openclaw', 'memory.db');
const db = initMemoryDb(dbPath, logger);

const openclawDir = join(homedir(), '.openclaw');
const workspaces = [];

// Find all workspaces
const mainWs = join(openclawDir, 'workspace');
workspaces.push({ name: 'main', path: mainWs });

for (const entry of readdirSync(openclawDir)) {
  if (entry.startsWith('workspace-')) {
    const agentId = entry.replace('workspace-', '');
    workspaces.push({ name: agentId, path: join(openclawDir, entry) });
  }
}

let totalImported = 0;
let totalDuplicates = 0;

for (const ws of workspaces) {
  const memoryMd = join(ws.path, 'MEMORY.md');
  let content;
  try {
    content = readFileSync(memoryMd, 'utf-8');
  } catch {
    console.log(`⏭️  ${ws.name}: no MEMORY.md`);
    continue;
  }

  // Split by ## headers into chunks
  const chunks = content.split(/^## /m).filter(Boolean);
  let imported = 0;
  let duplicates = 0;

  for (const chunk of chunks) {
    const trimmed = chunk.trim();
    if (!trimmed || trimmed.length < 20) continue; // skip tiny chunks

    const firstLine = trimmed.split('\n')[0].trim();
    const result = db.write({
      content: '## ' + trimmed,
      source: 'migration',
      agentId: ws.name,
      tags: `migration,${ws.name}`,
      importance: 5
    });

    if (result.status === 'created') {
      imported++;
    } else {
      duplicates++;
    }
  }

  console.log(`✅ ${ws.name}: ${imported} imported, ${duplicates} duplicates (from ${chunks.length} chunks)`);
  totalImported += imported;
  totalDuplicates += duplicates;
}

console.log(`\nTotal: ${totalImported} imported, ${totalDuplicates} duplicates`);
console.log(`Database: ${db.count()} memories`);
