import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DB_PATH = path.resolve(__dirname, '../../allinone.sqlite');

let dbInstance = null;

/**
 * Apre (e riusa) la connessione SQLite locale.
 * @param {string} [dbPath]
 * @returns {DatabaseSync}
 */
export function getDb(dbPath = DEFAULT_DB_PATH) {
  if (!dbInstance) {
    dbInstance = new DatabaseSync(dbPath);
  }
  return dbInstance;
}

/**
 * Crea le operazioni CRUD (`get`, `create`, `update`, `remove`) per una tabella SQLite.
 * @param {{
 *   table: string,
 *   columns: string[],
 *   jsonColumns?: string[],
 *   hasUpdatedAt?: boolean,
 *   softDelete?: boolean
 * }} config
 */
export function createTableCrud({
  table,
  columns,
  jsonColumns = [],
  hasUpdatedAt = false,
  softDelete = false,
}) {
  const jsonSet = new Set(jsonColumns);
  const allColumns = [
    'id',
    ...columns,
    ...(hasUpdatedAt ? ['updated_at'] : []),
    ...(softDelete ? ['deleted_at'] : []),
  ];

  const activeFilter = softDelete ? ' AND deleted_at IS NULL' : '';

  const parseRow = (row) => {
    if (!row) return null;
    const parsed = { ...row };
    for (const col of jsonColumns) {
      parsed[col] = JSON.parse(row[col]);
    }
    return parsed;
  };

  const serialize = (col, value) => {
    if (value === undefined) return null;
    return jsonSet.has(col) ? JSON.stringify(value) : value;
  };

  function get(id) {
    const db = getDb();
    const sql = `SELECT ${allColumns.join(', ')} FROM ${table} WHERE id = ?${activeFilter}`;
    return parseRow(db.prepare(sql).get(id));
  }

  function create(input) {
    const db = getDb();
    const recordId = input.id ?? crypto.randomUUID();
    const now = new Date().toISOString();

    const values = allColumns.map((col) => {
      if (col === 'id') return recordId;
      if (col === 'updated_at') return input.updated_at ?? now;
      if (col === 'deleted_at') return input.deleted_at ?? null;
      return serialize(col, input[col]);
    });

    const placeholders = allColumns.map(() => '?').join(', ');
    const sql = `INSERT INTO ${table} (${allColumns.join(', ')}) VALUES (${placeholders})`;
    db.prepare(sql).run(...values);

    return get(recordId);
  }

  function update(id, updates) {
    const existing = get(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const setClauses = columns.map((col) => `${col} = ?`);
    const values = columns.map((col) => {
      const nextVal = updates[col] !== undefined ? updates[col] : existing[col];
      return serialize(col, nextVal);
    });

    if (hasUpdatedAt) {
      setClauses.push('updated_at = ?');
      values.push(now);
    }

    values.push(id);
    const sql = `UPDATE ${table} SET ${setClauses.join(', ')} WHERE id = ?${activeFilter}`;
    getDb().prepare(sql).run(...values);

    return get(id);
  }

  function remove(id) {
    const db = getDb();
    if (softDelete) {
      const now = new Date().toISOString();
      const sql = hasUpdatedAt
        ? `UPDATE ${table} SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL`
        : `UPDATE ${table} SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL`;
      const args = hasUpdatedAt ? [now, now, id] : [now, id];
      return db.prepare(sql).run(...args).changes > 0;
    }

    const sql = `DELETE FROM ${table} WHERE id = ?`;
    return db.prepare(sql).run(id).changes > 0;
  }

  return { get, create, update, remove };
}
