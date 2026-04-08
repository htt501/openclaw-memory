/**
 * memory_search v2.0 — Search with optional space tag filters
 */

import { Type } from '@sinclair/typebox';

const MemorySearchSchema = Type.Object({
  query: Type.String({ description: '搜索关键词' }),
  limit: Type.Optional(Type.Number({ description: '最大返回条数，默认 5' })),
  min_importance: Type.Optional(Type.Number({ description: '最低重要度过滤，默认 0' })),
  project: Type.Optional(Type.String({ description: '按项目过滤' })),
  topic: Type.Optional(Type.String({ description: '按主题过滤' })),
  hall: Type.Optional(Type.String({ description: '按类型过滤: facts/events/discoveries/preferences/advice' })),
  agent_id: Type.Optional(Type.String({ description: '按 Agent 过滤' }))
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
        params.min_importance ?? 0,
        {
          project: params.project,
          topic: params.topic,
          hall: params.hall,
          agentId: params.agent_id
        }
      );
      logger.info(`memory_search: "${params.query}" project=${params.project ?? '*'} → ${results.length} results`);
      return {
        content: [{ type: 'text', text: JSON.stringify({ results, count: results.length }) }]
      };
    }
  });
}
