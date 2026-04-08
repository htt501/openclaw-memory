/**
 * memory_stats v2.0 — Full memory system statistics (replaces memory_status)
 */

import { Type } from '@sinclair/typebox';

const MemoryStatsSchema = Type.Object({
  agent_id: Type.Optional(Type.String({ description: '按 agent 过滤（可选）' }))
});

export function createMemoryStats(memDb, logger) {
  return (ctx) => ({
    name: 'memory_stats',
    label: 'Memory: Stats',
    parameters: MemoryStatsSchema,
    async execute(toolCallId, params) {
      const stats = memDb.getStats();
      logger.info(`memory_stats: ${stats.total} memories, ${Object.keys(stats.by_project).length} projects`);
      return {
        content: [{ type: 'text', text: JSON.stringify(stats) }]
      };
    }
  });
}
