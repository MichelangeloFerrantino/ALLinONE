/**
 * Esportazione completa (JSON / predisposizione SQLite) e ripristino backup locali.
 */

import { DB_NAME, DB_VERSION, STORES } from './schema.js';

/**
 * Crea la struttura base di un payload di esportazione completo.
 * @param {Record<string, unknown[]>} [collections]
 * @returns {Record<string, unknown>}
 */
export function buildBackupPayload(collections = {}) {
  const data = {};
  for (const storeName of Object.values(STORES)) {
    data[storeName] = collections[storeName] ?? [];
  }

  return {
    db: DB_NAME,
    version: DB_VERSION,
    exported_at: new Date().toISOString(),
    data,
  };
}
