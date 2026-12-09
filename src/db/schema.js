/**
 * Definizione dello schema locale (store/tabelle, indici e versione)
 * per supportare funzionamento offline-first, migrazioni future e sync.
 */

export const DB_NAME = 'allinone-db';
export const DB_VERSION = 1;

export const STORES = {
  WORKOUT_TEMPLATES: 'workout_templates',
  WORKOUT_SESSIONS: 'workout_sessions',
  EXERCISE_LOGS: 'exercise_logs',
  SET_ENTRIES: 'set_entries',
  BODY_MEASUREMENTS: 'body_measurements',
};

export const STORE_DEFINITIONS = {
  [STORES.WORKOUT_TEMPLATES]: {
    keyPath: 'id',
    indexes: [{ name: 'updated_at', keyPath: 'updated_at' }],
  },
  [STORES.WORKOUT_SESSIONS]: {
    keyPath: 'id',
    indexes: [
      { name: 'date', keyPath: 'date' },
      { name: 'updated_at', keyPath: 'updated_at' },
    ],
  },
  [STORES.EXERCISE_LOGS]: {
    keyPath: 'id',
    indexes: [
      { name: 'session_id', keyPath: 'session_id' },
      { name: 'updated_at', keyPath: 'updated_at' },
    ],
  },
  [STORES.SET_ENTRIES]: {
    keyPath: 'id',
    indexes: [
      { name: 'exercise_log_id', keyPath: 'exercise_log_id' },
      { name: 'updated_at', keyPath: 'updated_at' },
    ],
  },
  [STORES.BODY_MEASUREMENTS]: {
    keyPath: 'id',
    indexes: [
      { name: 'date', keyPath: 'date' },
      { name: 'measured_at', keyPath: 'measured_at' },
      { name: 'updated_at', keyPath: 'updated_at' },
    ],
  },
};
