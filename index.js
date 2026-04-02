/**
 * openclaw-memory 插件入口
 * Long-term memory system with FTS5 search
 */

import { initMemoryDb } from './src/db.js';
import { createMemoryWrite } from './src/tools/memory_write.js';
import { createMemorySearch } from './src/tools/memory_search.js';
import { createMemoryForget } from './src/tools/memory_forget.js';
import { createMemoryStatus } from './src/tools/memory_status.js';

const plugin = {
  id: 'openclaw-memory',
  name: 'Long-term Memory',
  description: 'Long-term memory with FTS5 search for all agents',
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
    api.registerTool(createMemoryStatus(memDb, logger), { name: 'memory_status' });

    logger.info(`openclaw-memory v1.0.0 initialized (${memDb.count()} memories)`);
  }
};

export default plugin;
