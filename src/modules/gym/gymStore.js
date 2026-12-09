import { createTableCrud } from '../../db/db.js';

const sessionCrud = createTableCrud({
  table: 'workout_sessions',
  columns: ['date', 'workout_templates'],
  jsonColumns: ['workout_templates'],
});

const templateCrud = createTableCrud({
  table: 'workout_templates',
  columns: ['name', 'exercises'],
  jsonColumns: ['exercises'],
});

const exerciseLogCrud = createTableCrud({
  table: 'exercise_logs',
  columns: ['exercise_name', 'weight'],
});

const bodyMeasurementCrud = createTableCrud({
  table: 'body_measurements',
  columns: [
    'measured_at',
    'date',
    'weight_kg',
    'body_fat_pct',
    'muscle_mass_kg',
    'water_pct',
    'visceral_fat',
    'source',
  ],
  hasUpdatedAt: true,
  softDelete: true,
});

// --- workout_sessions ---
export const get_workout_session = (id) => sessionCrud.get(id);
export const create_workout_session = (input) => sessionCrud.create(input);
export const update_workout_session = (id, updates) => sessionCrud.update(id, updates);
export const delete_workout_session = (id) => sessionCrud.remove(id);

// --- workout_templates ---
export const get_workout_template = (id) => templateCrud.get(id);
export const create_workout_template = (input) => templateCrud.create(input);
export const update_workout_template = (id, updates) => templateCrud.update(id, updates);
export const delete_workout_template = (id) => templateCrud.remove(id);

// --- exercise_logs ---
export const get_exercise_log = (id) => exerciseLogCrud.get(id);
export const create_exercise_log = (input) => exerciseLogCrud.create(input);
export const update_exercise_log = (id, updates) => exerciseLogCrud.update(id, updates);
export const delete_exercise_log = (id) => exerciseLogCrud.remove(id);

// --- body_measurements ---
export const get_body_measurement = (id) => bodyMeasurementCrud.get(id);

export const create_body_measurement = (input) => {
  const measured_at = input.measured_at ?? new Date().toISOString();
  const date = input.date ?? measured_at.slice(0, 10);
  return bodyMeasurementCrud.create({ ...input, measured_at, date });
};

export const update_body_measurement = (id, updates) => bodyMeasurementCrud.update(id, updates);
export const delete_body_measurement = (id) => bodyMeasurementCrud.remove(id);
