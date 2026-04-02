/**
 * memory_write — Store a memory
 */

import { Type } from '@sinclair/typebox';

const MemoryWriteSchema = Type.Object({
  content: Type.String({ description: '记忆内容' }),
  tags: Type.Optional(Type.String({ description: '标签，逗号分隔' })),
  importance: Type.Optional(Type.Number({ description: '重要度 1-10，默认 5' })),
  source: Type.Optional(Type.String({ description: '来源: manual/auto/compact/migration' }))
});

export function createMemoryWrite(memDb, logger) {
  return (ctx) => ({
    name: 'memory_write',
    label: 'Memory: Write',
    parameters: MemoryWriteSchema,
    async execute(toolCallId, params) {
      const agentId = ctx.agentId;
      const result = memDb.write({
        content: params.content,
        source: params.source ?? 'manual',
        agentId,
        tags: params.tags ?? '',
        importance: params.importance ?? 5
      });
      logger.info(`memory_write: ${result.status} by ${agentId} (id=${result.id})`);
      return {
        content: [{ type: 'text', text: JSON.stringify(result) }]
      };
    }
  });
}
