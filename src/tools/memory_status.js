/**
 * memory_status — Show memory system stats
 */

import { Type } from '@sinclair/typebox';

const MemoryStatusSchema = Type.Object({
  agent_id: Type.Optional(Type.String({ description: '按 agent 过滤' }))
});

export function createMemoryStatus(memDb, logger) {
  return (ctx) => ({
    name: 'memory_status',
    label: 'Memory: Status',
    parameters: MemoryStatusSchema,
    async execute(toolCallId, params) {
      const count = memDb.count();
      const sizeBytes = memDb.getDbSizeBytes();
      const recent = memDb.recent(3);
      const result = {
        total_memories: count,
        db_size_kb: Math.round(sizeBytes / 1024),
        recent: recent.map(r => ({
          id: r.id,
          content: r.content.slice(0, 80) + (r.content.length > 80 ? '...' : ''),
          importance: r.importance,
          created_at: r.created_at
        }))
      };
      logger.info(`memory_status: ${count} memories, ${result.db_size_kb}KB`);
      return {
        content: [{ type: 'text', text: JSON.stringify(result) }]
      };
    }
  });
}
