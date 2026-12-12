import type { TopicBreakdownRow } from './types';

export function parseTopicBreakdown(value: unknown): TopicBreakdownRow[] {
  if (!Array.isArray(value)) return [];
  const rows: TopicBreakdownRow[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const topicId = typeof row.topicId === 'string' ? row.topicId : '';
    const topicTitle = typeof row.topicTitle === 'string' ? row.topicTitle : topicId;
    const correct = Number(row.correct);
    const total = Number(row.total);
    if (!topicId || !Number.isFinite(correct) || !Number.isFinite(total) || total < 0 || correct < 0) continue;
    rows.push({
      topicId,
      topicTitle,
      correct,
      total,
      accuracyPercent: total === 0 ? 0 : Math.round((correct / total) * 100),
    });
  }
  return rows;
}
