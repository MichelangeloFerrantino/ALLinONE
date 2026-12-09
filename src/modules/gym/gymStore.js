/**
 * Gestione e accesso ai dati del modulo Palestra
 * (schede, sessioni giornaliere YYYY-MM-DD, esercizi e serie).
 */

import { STORES } from '../../db/schema.js';

export const GYM_STORES = [
  STORES.WORKOUT_TEMPLATES,
  STORES.WORKOUT_SESSIONS,
  STORES.EXERCISE_LOGS,
  STORES.SET_ENTRIES,
  STORES.BODY_MEASUREMENTS,
];
