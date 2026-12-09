import crypto from 'node:crypto';
import { getDb } from '../../db/db.js';

// ============================================================================
// workout_sessions
// ============================================================================

/**
 * Recupera una sessione di allenamento per ID.
 * @param {string} id
 */
export function get_workout_session(id) {
  const db = getDb();
  const row = db
    .prepare('SELECT id, date, workout_templates FROM workout_sessions WHERE id = ?')
    .get(id);

  if (!row) return null;

  return {
    id: row.id,
    date: row.date,
    workout_templates: JSON.parse(row.workout_templates),
  };
}

/**
 * Crea una nuova sessione di allenamento.
 * @param {{ id?: string, date: string, workout_templates: object }} input
 */
export function create_workout_session(input) {
  const db = getDb();
  const id = input.id ?? crypto.randomUUID();
  const workoutTemplatesJson = JSON.stringify(input.workout_templates);

  db.prepare(
    'INSERT INTO workout_sessions (id, date, workout_templates) VALUES (?, ?, ?)'
  ).run(id, input.date, workoutTemplatesJson);

  return get_workout_session(id);
}

/**
 * Aggiorna una sessione di allenamento esistente.
 * @param {string} id
 * @param {{ date?: string, workout_templates?: object }} updates
 */
export function update_workout_session(id, updates) {
  const existing = get_workout_session(id);
  if (!existing) return null;

  const date = updates.date !== undefined ? updates.date : existing.date;
  const workoutTemplates =
    updates.workout_templates !== undefined
      ? updates.workout_templates
      : existing.workout_templates;

  const db = getDb();
  db.prepare(
    'UPDATE workout_sessions SET date = ?, workout_templates = ? WHERE id = ?'
  ).run(date, JSON.stringify(workoutTemplates), id);

  return get_workout_session(id);
}

/**
 * Elimina fisicamente una sessione di allenamento per ID.
 * @param {string} id
 * @returns {boolean}
 */
export function delete_workout_session(id) {
  const db = getDb();
  const result = db.prepare('DELETE FROM workout_sessions WHERE id = ?').run(id);
  return result.changes > 0;
}

// ============================================================================
// workout_templates
// ============================================================================

/**
 * Recupera una scheda di allenamento per ID.
 * @param {string} id
 */
export function get_workout_template(id) {
  const db = getDb();
  const row = db
    .prepare('SELECT id, name, exercises FROM workout_templates WHERE id = ?')
    .get(id);

  if (!row) return null;

  return {
    id: row.id,
    name: row.name,
    exercises: JSON.parse(row.exercises),
  };
}

/**
 * Crea una nuova scheda di allenamento.
 * @param {{ id?: string, name: string, exercises: Array<object> }} input
 */
export function create_workout_template(input) {
  const db = getDb();
  const id = input.id ?? crypto.randomUUID();
  const exercisesJson = JSON.stringify(input.exercises);

  db.prepare(
    'INSERT INTO workout_templates (id, name, exercises) VALUES (?, ?, ?)'
  ).run(id, input.name, exercisesJson);

  return get_workout_template(id);
}

/**
 * Aggiorna una scheda di allenamento esistente.
 * @param {string} id
 * @param {{ name?: string, exercises?: Array<object> }} updates
 */
export function update_workout_template(id, updates) {
  const existing = get_workout_template(id);
  if (!existing) return null;

  const name = updates.name !== undefined ? updates.name : existing.name;
  const exercises = updates.exercises !== undefined ? updates.exercises : existing.exercises;

  const db = getDb();
  db.prepare(
    'UPDATE workout_templates SET name = ?, exercises = ? WHERE id = ?'
  ).run(name, JSON.stringify(exercises), id);

  return get_workout_template(id);
}

/**
 * Elimina fisicamente una scheda di allenamento per ID.
 * @param {string} id
 * @returns {boolean}
 */
export function delete_workout_template(id) {
  const db = getDb();
  const result = db.prepare('DELETE FROM workout_templates WHERE id = ?').run(id);
  return result.changes > 0;
}

// ============================================================================
// exercise_logs
// ============================================================================

/**
 * Recupera un esercizio salvato per ID.
 * @param {string} id
 */
export function get_exercise_log(id) {
  const db = getDb();
  const row = db
    .prepare('SELECT id, exercise_name, weight FROM exercise_logs WHERE id = ?')
    .get(id);

  if (!row) return null;

  return {
    id: row.id,
    exercise_name: row.exercise_name,
    weight: row.weight,
  };
}

/**
 * Crea un nuovo esercizio con peso salvato.
 * @param {{ id?: string, exercise_name: string, weight: number }} input
 */
export function create_exercise_log(input) {
  const db = getDb();
  const id = input.id ?? crypto.randomUUID();

  db.prepare(
    'INSERT INTO exercise_logs (id, exercise_name, weight) VALUES (?, ?, ?)'
  ).run(id, input.exercise_name, input.weight);

  return get_exercise_log(id);
}

/**
 * Aggiorna un esercizio salvato esistente.
 * @param {string} id
 * @param {{ exercise_name?: string, weight?: number }} updates
 */
export function update_exercise_log(id, updates) {
  const existing = get_exercise_log(id);
  if (!existing) return null;

  const exerciseName =
    updates.exercise_name !== undefined ? updates.exercise_name : existing.exercise_name;
  const weight = updates.weight !== undefined ? updates.weight : existing.weight;

  const db = getDb();
  db.prepare(
    'UPDATE exercise_logs SET exercise_name = ?, weight = ? WHERE id = ?'
  ).run(exerciseName, weight, id);

  return get_exercise_log(id);
}

/**
 * Elimina fisicamente un esercizio salvato per ID.
 * @param {string} id
 * @returns {boolean}
 */
export function delete_exercise_log(id) {
  const db = getDb();
  const result = db.prepare('DELETE FROM exercise_logs WHERE id = ?').run(id);
  return result.changes > 0;
}

// ============================================================================
// body_measurements (con updated_at e soft-delete su deleted_at)
// ============================================================================

/**
 * Recupera una misurazione corporea attiva (non soft-deleted) per ID.
 * @param {string} id
 */
export function get_body_measurement(id) {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, measured_at, date, weight_kg, body_fat_pct, muscle_mass_kg,
              water_pct, visceral_fat, source, updated_at, deleted_at
       FROM body_measurements
       WHERE id = ? AND deleted_at IS NULL`
    )
    .get(id);

  if (!row) return null;

  return { ...row };
}

/**
 * Crea una nuova misurazione corporea.
 * Imposta automaticamente id, measured_at, date, updated_at e deleted_at se mancanti.
 * @param {{
 *   id?: string,
 *   measured_at?: string,
 *   date?: string,
 *   weight_kg: number,
 *   body_fat_pct?: number | null,
 *   muscle_mass_kg?: number | null,
 *   water_pct?: number | null,
 *   visceral_fat?: number | null,
 *   source: 'redmi_ble' | 'manual',
 *   updated_at?: string,
 *   deleted_at?: string | null
 * }} input
 */
export function create_body_measurement(input) {
  const db = getDb();
  const id = input.id ?? crypto.randomUUID();
  const now = new Date().toISOString();
  const measuredAt = input.measured_at ?? now;
  const date = input.date ?? measuredAt.slice(0, 10);
  const updatedAt = input.updated_at ?? now;
  const deletedAt = input.deleted_at ?? null;

  db.prepare(
    `INSERT INTO body_measurements (
      id, measured_at, date, weight_kg, body_fat_pct, muscle_mass_kg,
      water_pct, visceral_fat, source, updated_at, deleted_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    measuredAt,
    date,
    input.weight_kg,
    input.body_fat_pct ?? null,
    input.muscle_mass_kg ?? null,
    input.water_pct ?? null,
    input.visceral_fat ?? null,
    input.source,
    updatedAt,
    deletedAt
  );

  return get_body_measurement(id);
}

/**
 * Aggiorna una misurazione corporea attiva, aggiornando automaticamente `updated_at`.
 * @param {string} id
 * @param {{
 *   measured_at?: string,
 *   date?: string,
 *   weight_kg?: number,
 *   body_fat_pct?: number | null,
 *   muscle_mass_kg?: number | null,
 *   water_pct?: number | null,
 *   visceral_fat?: number | null,
 *   source?: 'redmi_ble' | 'manual'
 * }} updates
 */
export function update_body_measurement(id, updates) {
  const existing = get_body_measurement(id);
  if (!existing) return null;

  const measuredAt =
    updates.measured_at !== undefined ? updates.measured_at : existing.measured_at;
  const date = updates.date !== undefined ? updates.date : existing.date;
  const weightKg = updates.weight_kg !== undefined ? updates.weight_kg : existing.weight_kg;
  const bodyFatPct =
    updates.body_fat_pct !== undefined ? updates.body_fat_pct : existing.body_fat_pct;
  const muscleMassKg =
    updates.muscle_mass_kg !== undefined ? updates.muscle_mass_kg : existing.muscle_mass_kg;
  const waterPct = updates.water_pct !== undefined ? updates.water_pct : existing.water_pct;
  const visceralFat =
    updates.visceral_fat !== undefined ? updates.visceral_fat : existing.visceral_fat;
  const source = updates.source !== undefined ? updates.source : existing.source;
  const updatedAt = new Date().toISOString();

  const db = getDb();
  db.prepare(
    `UPDATE body_measurements
     SET measured_at = ?, date = ?, weight_kg = ?, body_fat_pct = ?,
         muscle_mass_kg = ?, water_pct = ?, visceral_fat = ?, source = ?, updated_at = ?
     WHERE id = ? AND deleted_at IS NULL`
  ).run(
    measuredAt,
    date,
    weightKg,
    bodyFatPct,
    muscleMassKg,
    waterPct,
    visceralFat,
    source,
    updatedAt,
    id
  );

  return get_body_measurement(id);
}

/**
 * Esegue il soft-delete di una misurazione corporea impostando `deleted_at` e `updated_at`.
 * @param {string} id
 * @returns {boolean}
 */
export function delete_body_measurement(id) {
  const db = getDb();
  const now = new Date().toISOString();
  const result = db
    .prepare(
      `UPDATE body_measurements
       SET deleted_at = ?, updated_at = ?
       WHERE id = ? AND deleted_at IS NULL`
    )
    .run(now, now, id);

  return result.changes > 0;
}


/**
 * Inizializza in modo idempotente tabelle e indici del database SQLite locale.
 * @param {import('node:sqlite').DatabaseSync} [db]
 */
export function initSchema(db = getDb()) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS workout_sessions (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      workout_templates TEXT NOT NULL CHECK (json_valid(workout_templates))
    );

    CREATE TABLE IF NOT EXISTS workout_templates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      exercises TEXT NOT NULL CHECK (json_valid(exercises))
    );

    CREATE TABLE IF NOT EXISTS exercise_logs (
      id TEXT PRIMARY KEY,
      exercise_name TEXT NOT NULL,
      weight REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS body_measurements (
      id TEXT PRIMARY KEY,
      measured_at TEXT NOT NULL,
      date TEXT NOT NULL,
      weight_kg REAL NOT NULL,
      body_fat_pct REAL,
      muscle_mass_kg REAL,
      water_pct REAL,
      visceral_fat REAL,
      source TEXT NOT NULL CHECK (source IN ('redmi_ble', 'manual')),
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_workout_sessions_date ON workout_sessions(date);
    CREATE INDEX IF NOT EXISTS idx_body_measurements_date ON body_measurements(date);
    CREATE INDEX IF NOT EXISTS idx_body_measurements_measured_at ON body_measurements(measured_at);
    CREATE INDEX IF NOT EXISTS idx_body_measurements_updated_at ON body_measurements(updated_at);
  `);
}

export function list_workout_templates() {
  const db = getDb();
  const rows = db.prepare('SELECT id, name, exercises FROM workout_templates ORDER BY name').all();
  return rows.map(row => ({
    id: row.id,
    name: row.name,
    exercises: JSON.parse(row.exercises),
  }));
}

export function list_exercise_logs() {
  const db = getDb();
  const rows = db.prepare('SELECT id, exercise_name, weight FROM exercise_logs ORDER BY exercise_name').all();
  return rows.map(row => ({
    id: row.id,
    exercise_name: row.exercise_name,
    weight: row.weight,
  }));
}

export function list_workout_sessions_by_date(date) {
  const db = getDb();
  const rows = db
    .prepare('SELECT id, date, workout_templates FROM workout_sessions WHERE date = ? ORDER BY date, id')
    .all(date);
    
  return rows.map(row => ({
    id: row.id,
    date: row.date,
    workout_templates: JSON.parse(row.workout_templates),
  }));
}

export function list_workout_sessions_by_range(startDate, endDate) {
  const db = getDb();
  const rows = db
    .prepare(
      'SELECT id, date, workout_templates FROM workout_sessions WHERE date BETWEEN ? AND ? ORDER BY date, id'
    )
    .all(startDate, endDate);

  return rows.map(row => ({
    id: row.id,
    date: row.date,
    workout_templates: JSON.parse(row.workout_templates),
  }));
}