/**
 * memory_forget — Delete a memory by ID
 */

import { Type } from '@sinclair/typebox';

const MemoryForgetSchema = Type.Object({
  id: Type.Number({ description: '要删除的记忆 ID' })
});

export function createMemoryForget(memDb, logger) {
  return (ctx) => ({
    name: 'memory_forget',
    label: 'Memory: Forget',
    parameters: MemoryForgetSchema,
    async execute(toolCallId, params) {
      const result = memDb.remove(params.id);
      logger.info(`memory_forget: id=${params.id} deleted=${result.deleted} by ${ctx.agentId}`);
      return {
        content: [{ type: 'text', text: JSON.stringify(result) }]
      };
    }
  });
}
