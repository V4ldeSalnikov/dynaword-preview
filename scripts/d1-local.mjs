import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';

// SQLite adapter for local development and tests. Production uses the D1 binding.
export function localDatabase(path = ':memory:') {
  const sqlite = new DatabaseSync(path);
  sqlite.exec(readFileSync(new URL('../drizzle/0000_access_limits.sql', import.meta.url), 'utf8').replace('CREATE TABLE', 'CREATE TABLE IF NOT EXISTS'));
  return {
    prepare(sql) {
      return {bind(...values) {
        return {async first() { return sqlite.prepare(sql).get(...values) ?? null; }};
      }};
    },
    close() {sqlite.close();},
  };
}
