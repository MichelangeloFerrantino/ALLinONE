import { get_workout_session } from './gymStore.js';

/**
 * Calcola il volume totale di una sessione di allenamento.
 * Accetta sia un oggetto `workout_session` sia l'ID della sessione.
 * @param {object | string} sessionOrId
 * @returns {number}
 */
export function calculateSessionVolume(sessionOrId) {
  const session =
    typeof sessionOrId === 'string' ? get_workout_session(sessionOrId) : sessionOrId;
  if (!session?.workout_templates?.exercises) return 0;

  let totalVolume = 0;
  session.workout_templates.exercises.forEach((exercise) => {
    totalVolume +=
      Number(exercise.set || 0) * Number(exercise.reps || 0) * Number(exercise.weight || 0);
  });
  return totalVolume;
}

/**
 * Calcola il volume di uno specifico esercizio all'interno di una sessione.
 * Accetta sia un oggetto `workout_session` sia l'ID della sessione.
 * @param {object | string} sessionOrId
 * @param {string} exerciseId
 * @returns {number}
 */
export function calculateExerciseVolume(sessionOrId, exerciseId) {
  const session =
    typeof sessionOrId === 'string' ? get_workout_session(sessionOrId) : sessionOrId;
  if (!session?.workout_templates?.exercises || !exerciseId) return 0;

  let totalVolume = 0;
  session.workout_templates.exercises.forEach((exercise) => {
    if (exercise.id_execise === exerciseId || exercise.id === exerciseId) {
      totalVolume +=
        Number(exercise.set || 0) * Number(exercise.reps || 0) * Number(exercise.weight || 0);
    }
  });
  return totalVolume;
}

/**
 * Valuta le ultime sessioni (3 consecutive completate al target)
 * e restituisce il carico consigliato per la prossima seduta.
 * @param {Array<{ weight: number, set?: number, sets?: number, reps: number, date?: string, completed?: boolean }>} history
 * @param {number} target_sets
 * @param {number} target_reps
 * @param {number} [step=2.5]
 * @returns {number | null}
 */
export function suggest_next_weight(history, target_sets, target_reps, step = 2.5) {
  if (!Array.isArray(history) || history.length === 0) return null;

  const ordered = history.every((entry) => typeof entry?.date === 'string')
    ? [...history].sort((a, b) => a.date.localeCompare(b.date))
    : history;

  const latest = ordered[ordered.length - 1];
  const currentWeight = Number(latest?.weight);
  if (!Number.isFinite(currentWeight) || currentWeight <= 0) return null;

  const requiredSessions = 3;
  if (ordered.length < requiredSessions) {
    return currentWeight;
  }

  const recent = ordered.slice(-requiredSessions);
  const allCompleted = recent.every((entry) => {
    const sets = Number(entry?.set ?? entry?.sets ?? 0);
    const reps = Number(entry?.reps ?? 0);
    const weight = Number(entry?.weight ?? 0);
    return (
      entry?.completed !== false &&
      weight >= currentWeight &&
      sets >= target_sets &&
      reps >= target_reps
    );
  });

  if (!allCompleted) {
    return currentWeight;
  }

  return Math.round((currentWeight + Number(step || 0)) * 100) / 100;
}
