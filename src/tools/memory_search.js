/**
 * memory_search — Search memories with FTS5 + time decay
 */

import { Type } from '@sinclair/typebox';

const MemorySearchSchema = Type.Object({
  query: Type.String({ description: '搜索关键词' }),
  limit: Type.Optional(Type.Number({ description: '最大返回条数，默认 5' })),
  min_importance: Type.Optional(Type.Number({ description: '最低重要度过滤，默认 0' }))
});

export function createMemorySearch(memDb, logger) {
  return (ctx) => ({
    name: 'memory_search',
    label: 'Memory: Search',
    parameters: MemorySearchSchema,
    async execute(toolCallId, params) {
      const results = memDb.search(
        params.query,
        params.limit ?? 5,
        params.min_importance ?? 0
      );
      logger.info(`memory_search: "${params.query}" → ${results.length} results for ${ctx.agentId}`);
      return {
        content: [{ type: 'text', text: JSON.stringify({ results, count: results.length }) }]
      };
    }
  });
}
