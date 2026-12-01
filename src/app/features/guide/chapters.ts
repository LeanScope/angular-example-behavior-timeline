import type { InventoryRow } from '../../leanscope/agent-server.types';

/**
 * What the Inventory remembers, by field key: a list answer (`participants[0]`,
 * `participants[1]`) under its key, in order.
 */
export function inventoryAnswers(rows: readonly InventoryRow[]): Record<string, unknown[]> {
  const answers: Record<string, unknown[]> = {};
  for (const row of rows) {
    for (const [coordinate, value] of Object.entries(row.values ?? {})) {
      if (value === null || value === undefined || value === '') continue;
      if (Array.isArray(value) && value.length === 0) continue;
      const key = coordinate.replace(/\[.*$/, '');
      (answers[key] ??= []).push(...(Array.isArray(value) ? value : [value]));
    }
  }
  return answers;
}
