/**
 * openclaw-memory v2.0 插件入口
 * Long-term memory with FTS5 search + space tags
 */

import { initMemoryDb } from './src/db.js';
import { createMemoryWrite } from './src/tools/memory_write.js';
import { createMemorySearch } from './src/tools/memory_search.js';
import { createMemoryForget } from './src/tools/memory_forget.js';
import { createMemoryStats } from './src/tools/memory_stats.js';
import { createMemoryExport } from './src/tools/memory_export.js';

const plugin = {
  id: 'openclaw-memory',
  name: 'Long-term Memory',
  description: 'Long-term memory with FTS5 search and space tags for all agents',
  register(api) {
    const runtime = api.runtime;
    const logger = runtime.logging.getChildLogger('memory');
    const stateDir = runtime.state.resolveStateDir();
    const config = api.config ?? {};
    const pluginConfig = config.plugins?.entries?.['openclaw-memory']?.config ?? config;

    const dbPath = `${stateDir}/memory.db`;
    const memDb = initMemoryDb(dbPath, logger);

    api.registerTool(createMemoryWrite(memDb, logger), { name: 'memory_write' });
    api.registerTool(createMemorySearch(memDb, logger), { name: 'memory_search' });
    api.registerTool(createMemoryForget(memDb, logger), { name: 'memory_forget' });
    api.registerTool(createMemoryStats(memDb, logger), { name: 'memory_stats' });
    api.registerTool(createMemoryExport(memDb, logger), { name: 'memory_export' });

    logger.info(`openclaw-memory v2.0.0 initialized (${memDb.count()} memories)`);
  }
};

export default plugin;
