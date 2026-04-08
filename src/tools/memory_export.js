/**
 * memory_export v2.0 — Export project memories to Markdown
 */

import { Type } from '@sinclair/typebox';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const MemoryExportSchema = Type.Object({
  project: Type.String({ description: '要导出的项目名' }),
  output_path: Type.Optional(Type.String({ description: '输出文件路径（默认当前目录）' }))
});

export function createMemoryExport(memDb, logger) {
  return (ctx) => ({
    name: 'memory_export',
    label: 'Memory: Export',
    parameters: MemoryExportSchema,
    async execute(toolCallId, params) {
      const rows = memDb.exportProject(params.project);
      if (rows.length === 0) {
        return { content: [{ type: 'text', text: JSON.stringify({ error: 'NO_MEMORIES', project: params.project }) }] };
      }

      // Group by topic → hall
      const grouped = {};
      for (const r of rows) {
        const t = r.topic || '_general';
        const h = r.hall || '_untyped';
        if (!grouped[t]) grouped[t] = {};
        if (!grouped[t][h]) grouped[t][h] = [];
        grouped[t][h].push(r);
      }

      // Build markdown
      const lines = [
        `# ${params.project} 记忆导出`,
        '',
        `**Agent**: ${ctx.agentId}`,
        `**导出时间**: ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`,
        `**记忆总数**: ${rows.length}`,
        '',
        '---',
        ''
      ];

      for (const [topic, halls] of Object.entries(grouped)) {
        lines.push(`## ${topic}`, '');
        for (const [hall, memories] of Object.entries(halls)) {
          lines.push(`### ${hall}`, '');
          for (const m of memories) {
            const preview = m.content.split('\n')[0].slice(0, 120);
            lines.push(`- ${preview}${m.content.length > 120 ? '...' : ''}`);
          }
          lines.push('');
        }
      }

      const md = lines.join('\n');
      const outputPath = params.output_path || `./${params.project}-memory-export.md`;

      try {
        mkdirSync(dirname(outputPath), { recursive: true });
        writeFileSync(outputPath, md, 'utf-8');
        logger.info(`memory_export: ${params.project} → ${outputPath} (${rows.length} memories)`);
        return {
          content: [{ type: 'text', text: JSON.stringify({ exported: rows.length, path: outputPath, project: params.project }) }]
        };
      } catch (err) {
        return {
          content: [{ type: 'text', text: JSON.stringify({ error: 'WRITE_FAILED', message: err.message }) }]
        };
      }
    }
  });
}
