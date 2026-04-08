/**
 * memory_write v2.0 — Store a memory with optional space tags
 */

import { Type } from '@sinclair/typebox';

const MemoryWriteSchema = Type.Object({
  content: Type.String({ description: '记忆内容' }),
  tags: Type.Optional(Type.String({ description: '标签，逗号分隔' })),
  importance: Type.Optional(Type.Number({ description: '重要度 1-10，默认 5' })),
  source: Type.Optional(Type.String({ description: '来源: manual/auto/compact/migration' })),
  project: Type.Optional(Type.String({ description: '项目名（如 news-briefing-v2）' })),
  topic: Type.Optional(Type.String({ description: '主题名（如 translation）' })),
  hall: Type.Optional(Type.String({ description: '类型: facts/events/discoveries/preferences/advice' }))
});

export function createMemoryWrite(memDb, logger) {
  return (ctx) => ({
    name: 'memory_write',
    label: 'Memory: Write',
    parameters: MemoryWriteSchema,
    async execute(toolCallId, params) {
      const agentId = ctx.agentId;

      // Auto-infer project if not provided
      let project = params.project ?? null;
      if (!project) {
        project = memDb.inferProject(agentId);
      }

      const result = memDb.write({
        content: params.content,
        source: params.source ?? 'manual',
        agentId,
        tags: params.tags ?? '',
        importance: params.importance ?? 5,
        project,
        topic: params.topic ?? null,
        hall: params.hall ?? null
      });
      logger.info(`memory_write: ${result.status} by ${agentId} project=${project} (id=${result.id})`);
      return {
        content: [{ type: 'text', text: JSON.stringify({ ...result, project }) }]
      };
    }
  });
}
