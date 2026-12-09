import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DB_PATH = path.resolve(__dirname, '../../allinone.sqlite');

let dbInstance = null;
let currentDbPath = null;

/**
 * Apre (e riusa) la connessione SQLite locale.
 * Se viene passato un percorso diverso da quello attivo, chiude la connessione precedente e apre la nuova.
 * @param {string} [dbPath]
 * @returns {DatabaseSync}
 */
export function getDb(dbPath) {
  if (dbPath === undefined) {
    if (!dbInstance) {
      dbInstance = new DatabaseSync(DEFAULT_DB_PATH);
      currentDbPath = DEFAULT_DB_PATH;
    }
    return dbInstance;
  }

  const resolvedPath = path.resolve(dbPath);
  if (dbInstance && currentDbPath !== resolvedPath) {
    dbInstance.close();
    dbInstance = null;
    currentDbPath = null;
  }

  if (!dbInstance) {
    dbInstance = new DatabaseSync(resolvedPath);
    currentDbPath = resolvedPath;
  }

  return dbInstance;
}

/**
 * Chiude la connessione SQLite attiva, se presente.
 */
export function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
    currentDbPath = null;
  }
}
