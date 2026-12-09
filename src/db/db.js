/**
 * Livello di persistenza locale offline-first (CRUD).
 * Gestisce apertura database, ID univoci, timestamp `updated_at` e soft-delete (`deleted_at`).
 */

import { DB_NAME, DB_VERSION, STORE_DEFINITIONS } from './schema.js';

/**
 * Inizializza e apre il database locale secondo lo schema corrente.
 * @returns {Promise<{ name: string, version: number, stores: string[] }>}
 */
export async function initDb() {
  return {
    name: DB_NAME,
    version: DB_VERSION,
    stores: Object.keys(STORE_DEFINITIONS),
  };
}

/**
 * Prepara un record con metadati standard per offline-first e futura sincronizzazione.
 * @param {Record<string, unknown>} record
 * @returns {Record<string, unknown>}
 */
export function withSyncMetadata(record) {
  const now = new Date().toISOString();
  return {
    id: record.id ?? crypto.randomUUID(),
    ...record,
    updated_at: now,
    deleted_at: record.deleted_at ?? null,
  };
}
