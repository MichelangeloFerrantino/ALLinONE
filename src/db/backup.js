import fs from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync, backup as sqliteBackup } from 'node:sqlite';
import { closeDb, DEFAULT_DB_PATH, getDb } from './db.js';

export const BACKUP_FORMAT = 'allinone-backup-json';
export const BACKUP_SCHEMA_VERSION = 1;

const REQUIRED_TABLES = [
  'workout_templates',
  'workout_sessions',
  'exercise_logs',
  'body_measurements',
];

function resolveDb({ db, dbPath } = {}) {
  if (db) return db;
  return dbPath !== undefined ? getDb(dbPath) : getDb();
}

function assertBackupPayload(rawPayload) {
  const payload = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Payload di backup non valido: atteso un oggetto JSON.');
  }

  if (payload.format !== undefined && payload.format !== BACKUP_FORMAT) {
    throw new Error(`Formato backup non supportato: ${payload.format}`);
  }

  if (!payload.tables || typeof payload.tables !== 'object' || Array.isArray(payload.tables)) {
    throw new Error('Payload di backup non valido: proprietà "tables" mancante.');
  }

  for (const table of REQUIRED_TABLES) {
    const rows = payload.tables[table];
    if (rows !== undefined && !Array.isArray(rows)) {
      throw new Error(`Tabella "${table}" non valida nel backup: atteso un array.`);
    }
  }

  const templates = payload.tables.workout_templates ?? [];
  for (const row of templates) {
    if (!row || typeof row.id !== 'string' || typeof row.name !== 'string' || !Array.isArray(row.exercises)) {
      throw new Error('Record non valido in workout_templates durante il ripristino.');
    }
  }

  const sessions = payload.tables.workout_sessions ?? [];
  for (const row of sessions) {
    if (
      !row ||
      typeof row.id !== 'string' ||
      typeof row.date !== 'string' ||
      !row.workout_templates ||
      typeof row.workout_templates !== 'object'
    ) {
      throw new Error('Record non valido in workout_sessions durante il ripristino.');
    }
  }

  const logs = payload.tables.exercise_logs ?? [];
  for (const row of logs) {
    if (
      !row ||
      typeof row.id !== 'string' ||
      typeof row.exercise_name !== 'string' ||
      typeof row.weight !== 'number'
    ) {
      throw new Error('Record non valido in exercise_logs durante il ripristino.');
    }
  }

  const measurements = payload.tables.body_measurements ?? [];
  for (const row of measurements) {
    if (
      !row ||
      typeof row.id !== 'string' ||
      typeof row.measured_at !== 'string' ||
      typeof row.date !== 'string' ||
      typeof row.weight_kg !== 'number' ||
      (row.source !== 'redmi_ble' && row.source !== 'manual') ||
      typeof row.updated_at !== 'string'
    ) {
      throw new Error('Record non valido in body_measurements durante il ripristino.');
    }
  }

  return {
    schemaVersion: payload.schemaVersion ?? BACKUP_SCHEMA_VERSION,
    tables: {
      workout_templates: templates,
      workout_sessions: sessions,
      exercise_logs: logs,
      body_measurements: measurements,
    },
  };
}

// ============================================================================
// Export / Import JSON
// ============================================================================

/**
 * Esporta tutte le tabelle del database locale in un oggetto JSON strutturato.
 * Di default include anche i record soft-deleted in `body_measurements` per preservare la storia sync.
 * @param {{ db?: DatabaseSync, dbPath?: string, includeDeleted?: boolean }} [options]
 */
export function exportJsonBackup(options = {}) {
  const { includeDeleted = true } = options;
  const db = resolveDb(options);

  const workoutTemplates = db
    .prepare('SELECT id, name, exercises FROM workout_templates ORDER BY id')
    .all()
    .map((row) => ({
      id: row.id,
      name: row.name,
      exercises: JSON.parse(row.exercises),
    }));

  const workoutSessions = db
    .prepare('SELECT id, date, workout_templates FROM workout_sessions ORDER BY date, id')
    .all()
    .map((row) => ({
      id: row.id,
      date: row.date,
      workout_templates: JSON.parse(row.workout_templates),
    }));

  const exerciseLogs = db
    .prepare('SELECT id, exercise_name, weight FROM exercise_logs ORDER BY id')
    .all()
    .map((row) => ({ ...row }));

  const measurementsSql = includeDeleted
    ? `SELECT id, measured_at, date, weight_kg, body_fat_pct, muscle_mass_kg,
              water_pct, visceral_fat, source, updated_at, deleted_at
       FROM body_measurements
       ORDER BY measured_at, id`
    : `SELECT id, measured_at, date, weight_kg, body_fat_pct, muscle_mass_kg,
              water_pct, visceral_fat, source, updated_at, deleted_at
       FROM body_measurements
       WHERE deleted_at IS NULL
       ORDER BY measured_at, id`;

  const bodyMeasurements = db.prepare(measurementsSql).all().map((row) => ({ ...row }));

  return {
    app: 'ALLinONE',
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    tables: {
      workout_templates: workoutTemplates,
      workout_sessions: workoutSessions,
      exercise_logs: exerciseLogs,
      body_measurements: bodyMeasurements,
    },
  };
}

/**
 * Esporta il backup completo in formato JSON su file.
 * @param {string} filePath
 * @param {{ db?: DatabaseSync, dbPath?: string, includeDeleted?: boolean }} [options]
 */
export async function exportJsonToFile(filePath, options = {}) {
  const resolvedPath = path.resolve(filePath);
  const backup = exportJsonBackup(options);

  await fs.mkdir(path.dirname(resolvedPath), { recursive: true });
  await fs.writeFile(resolvedPath, JSON.stringify(backup, null, 2), 'utf8');

  return {
    filePath: resolvedPath,
    backup,
  };
}

/**
 * Importa/ripristina un backup JSON nel database SQLite locale.
 * - `mode: 'replace'` (default): sostituisce interamente i dati delle tabelle.
 * - `mode: 'merge'`: inserisce o aggiorna per `id`, rispettando `updated_at` su `body_measurements`.
 * @param {object | string} backupInput
 * @param {{ mode?: 'replace' | 'merge', db?: DatabaseSync, dbPath?: string }} [options]
 */
export function importJsonBackup(backupInput, options = {}) {
  const { mode = 'replace' } = options;
  if (mode !== 'replace' && mode !== 'merge') {
    throw new Error(`Modalità di import non valida: "${mode}". Usa "replace" o "merge".`);
  }

  const { tables } = assertBackupPayload(backupInput);
  const db = resolveDb(options);

  const counts = {
    workout_templates: 0,
    workout_sessions: 0,
    exercise_logs: 0,
    body_measurements: 0,
  };
  let skipped = 0;

  db.exec('BEGIN IMMEDIATE');
  try {
    if (mode === 'replace') {
      db.exec(`
        DELETE FROM workout_sessions;
        DELETE FROM workout_templates;
        DELETE FROM exercise_logs;
        DELETE FROM body_measurements;
      `);
    }

    const upsertTemplate = db.prepare(`
      INSERT INTO workout_templates (id, name, exercises)
      VALUES (?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        exercises = excluded.exercises
    `);

    for (const tpl of tables.workout_templates) {
      upsertTemplate.run(tpl.id, tpl.name, JSON.stringify(tpl.exercises));
      counts.workout_templates += 1;
    }

    const upsertSession = db.prepare(`
      INSERT INTO workout_sessions (id, date, workout_templates)
      VALUES (?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        date = excluded.date,
        workout_templates = excluded.workout_templates
    `);

    for (const session of tables.workout_sessions) {
      upsertSession.run(session.id, session.date, JSON.stringify(session.workout_templates));
      counts.workout_sessions += 1;
    }

    const upsertLog = db.prepare(`
      INSERT INTO exercise_logs (id, exercise_name, weight)
      VALUES (?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        exercise_name = excluded.exercise_name,
        weight = excluded.weight
    `);

    for (const log of tables.exercise_logs) {
      upsertLog.run(log.id, log.exercise_name, log.weight);
      counts.exercise_logs += 1;
    }

    const selectExistingMeasurement = db.prepare(
      'SELECT updated_at FROM body_measurements WHERE id = ?'
    );
    const insertMeasurement = db.prepare(`
      INSERT INTO body_measurements (
        id, measured_at, date, weight_kg, body_fat_pct, muscle_mass_kg,
        water_pct, visceral_fat, source, updated_at, deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const updateMeasurement = db.prepare(`
      UPDATE body_measurements
      SET measured_at = ?, date = ?, weight_kg = ?, body_fat_pct = ?,
          muscle_mass_kg = ?, water_pct = ?, visceral_fat = ?, source = ?,
          updated_at = ?, deleted_at = ?
      WHERE id = ?
    `);

    for (const bm of tables.body_measurements) {
      if (mode === 'merge') {
        const existing = selectExistingMeasurement.get(bm.id);
        if (existing) {
          if (bm.updated_at < existing.updated_at) {
            skipped += 1;
            continue;
          }
          updateMeasurement.run(
            bm.measured_at,
            bm.date,
            bm.weight_kg,
            bm.body_fat_pct ?? null,
            bm.muscle_mass_kg ?? null,
            bm.water_pct ?? null,
            bm.visceral_fat ?? null,
            bm.source,
            bm.updated_at,
            bm.deleted_at ?? null,
            bm.id
          );
          counts.body_measurements += 1;
          continue;
        }
      }

      insertMeasurement.run(
        bm.id,
        bm.measured_at,
        bm.date,
        bm.weight_kg,
        bm.body_fat_pct ?? null,
        bm.muscle_mass_kg ?? null,
        bm.water_pct ?? null,
        bm.visceral_fat ?? null,
        bm.source,
        bm.updated_at,
        bm.deleted_at ?? null
      );
      counts.body_measurements += 1;
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return {
    mode,
    counts,
    skipped,
  };
}

/**
 * Legge un file JSON di backup e lo importa nel database SQLite locale.
 * @param {string} filePath
 * @param {{ mode?: 'replace' | 'merge', db?: DatabaseSync, dbPath?: string }} [options]
 */
export async function importJsonFromFile(filePath, options = {}) {
  const resolvedPath = path.resolve(filePath);
  const raw = await fs.readFile(resolvedPath, 'utf8');
  return importJsonBackup(raw, options);
}

// ============================================================================
// Predisposizione Export / Import SQLite
// ============================================================================

/**
 * Restituisce i metadati e il conteggio righe di un file/database SQLite.
 * @param {string} [dbPath]
 */
export function getSqliteBackupInfo(dbPath = DEFAULT_DB_PATH) {
  const resolvedPath = path.resolve(dbPath);
  const db = new DatabaseSync(resolvedPath, { readOnly: true });

  try {
    const existingTables = new Set(
      db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all()
        .map((row) => row.name)
    );

    const missingTables = REQUIRED_TABLES.filter((t) => !existingTables.has(t));
    const counts = {};

    for (const table of REQUIRED_TABLES) {
      if (existingTables.has(table)) {
        const { total } = db.prepare(`SELECT COUNT(*) AS total FROM ${table}`).get();
        counts[table] = total;
      } else {
        counts[table] = null;
      }
    }

    return {
      filePath: resolvedPath,
      valid: missingTables.length === 0,
      missingTables,
      counts,
    };
  } finally {
    db.close();
  }
}

/**
 * Crea uno snapshot consistente del database SQLite locale su un file di destinazione
 * usando l'Online Backup API di SQLite.
 * @param {string} destinationPath
 * @param {{ db?: DatabaseSync, dbPath?: string }} [options]
 */
export async function exportSqliteBackup(destinationPath, options = {}) {
  const resolvedDest = path.resolve(destinationPath);
  const sourceDb = resolveDb(options);

  await fs.mkdir(path.dirname(resolvedDest), { recursive: true });
  const pagesTransferred = await sqliteBackup(sourceDb, resolvedDest);

  return {
    filePath: resolvedDest,
    pagesTransferred,
  };
}

/**
 * Ripristina il database locale da un file `.sqlite` di backup validato.
 * Chiude temporaneamente la connessione gestita da `db.js` prima del ripristino e la riapre al termine.
 * @param {string} sourcePath
 * @param {{ targetDbPath?: string }} [options]
 */
export async function importSqliteBackup(sourcePath, options = {}) {
  const resolvedSource = path.resolve(sourcePath);
  const resolvedTarget = path.resolve(options.targetDbPath ?? DEFAULT_DB_PATH);

  await fs.access(resolvedSource);

  const sourceDb = new DatabaseSync(resolvedSource, { readOnly: true });
  let pagesTransferred = 0;

  try {
    const existingTables = new Set(
      sourceDb
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all()
        .map((row) => row.name)
    );

    const missingTables = REQUIRED_TABLES.filter((t) => !existingTables.has(t));
    if (missingTables.length > 0) {
      throw new Error(
        `Backup SQLite non valido: tabelle mancanti (${missingTables.join(', ')}).`
      );
    }

    closeDb();
    await fs.mkdir(path.dirname(resolvedTarget), { recursive: true });
    pagesTransferred = await sqliteBackup(sourceDb, resolvedTarget);
  } finally {
    sourceDb.close();
  }

  getDb(resolvedTarget);

  return {
    filePath: resolvedTarget,
    pagesTransferred,
  };
}
