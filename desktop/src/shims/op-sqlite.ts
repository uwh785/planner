import { invoke } from '@tauri-apps/api/core';

type Row = Record<string, unknown>;

/** op-sqlite's surface that OpSqliteDatabase uses, over the Rust `db_*` commands. */
export interface DB {
  execute(sql: string, params?: unknown[]): Promise<{ rows: Row[]; rowsAffected: number }>;
  close(): void;
}

export function open({ name }: { name: string }): DB {
  return {
    execute: (sql, params = []) => invoke('db_execute', { name, sql, params }),
    close: () => {
      invoke('db_close', { name }).catch(() => undefined);
    },
  };
}
