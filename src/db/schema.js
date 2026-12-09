import { getDb } from './db.js';

/**
 * Inizializza in modo idempotente tutte le tabelle e gli indici SQLite dell'app.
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
