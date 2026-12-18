import type { SqlDatabase, SqlValue } from '@/application/ports/SqlDatabase';

// Not copied: the account keeps its own sync cursor; the outbox is copied
// apart, without its local ids.
const SKIPPED = new Set(['sync_state', 'outbox']);

type Row = Record<string, SqlValue>;

const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;

function insert(table: string, row: Row, orIgnore: boolean) {
  const columns = Object.keys(row);
  return {
    sql: `INSERT ${orIgnore ? 'OR IGNORE ' : ''}INTO ${quote(table)} (${columns
      .map(quote)
      .join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    params: columns.map(column => row[column] ?? null),
  };
}

/**
 * Copies every row of `from` into `to` (same schema), then empties `from`.
 * Rows whose id `to` already has keep `to`'s version. Queued changes are
 * appended to `to`'s outbox, so the next sync pushes them under the account.
 * The copy is one transaction on `to`: if it fails, neither side changed.
 */
export async function moveLocalData(
  from: SqlDatabase,
  to: SqlDatabase,
): Promise<void> {
  const tables = (
    await from.query<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
  )
    .map(row => row.name)
    .filter(name => !SKIPPED.has(name));

  await to.transaction(async tx => {
    for (const table of tables) {
      for (const row of await from.query<Row>(
        `SELECT * FROM ${quote(table)}`,
      )) {
        const { sql, params } = insert(table, row, true);
        await tx.execute(sql, params);
      }
    }
    const queued = await from.query<Row>('SELECT * FROM outbox ORDER BY id');
    for (const { ...entry } of queued) {
      delete entry.id;
      // No OR IGNORE: a lost change would never reach the server.
      const { sql, params } = insert('outbox', entry, false);
      await tx.execute(sql, params);
    }
  });

  await from.transaction(async tx => {
    for (const table of [...tables, 'outbox']) {
      await tx.execute(`DELETE FROM ${quote(table)}`);
    }
  });
}
