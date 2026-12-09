/**
 * Calcola il volume totale di una sessione di allenamento.
 * Funzione pura: riceve l'oggetto `workout_session` e restituisce il volume complessivo.
 * @param {object | null | undefined} session
 * @returns {number}
 */
export function calculateSessionVolume(session) {
  const exercises = session?.workout_templates?.exercises;
  if (!Array.isArray(exercises)) return 0;

  let totalVolume = 0;
  exercises.forEach((exercise) => {
    totalVolume +=
      Number(exercise?.set || 0) * Number(exercise?.reps || 0) * Number(exercise?.weight || 0);
  });
  return Math.round(totalVolume * 100) / 100;
}

/**
 * Calcola il volume di uno specifico esercizio all'interno di una sessione.
 * Funzione pura: riceve l'oggetto `workout_session` e l'ID dell'esercizio.
 * @param {object | null | undefined} session
 * @param {string} exerciseId
 * @returns {number}
 */
export function calculateExerciseVolume(session, exerciseId) {
  const exercises = session?.workout_templates?.exercises;
  if (!Array.isArray(exercises) || !exerciseId) return 0;

  let totalVolume = 0;
  exercises.forEach((exercise) => {
    if (exercise?.id_execise === exerciseId || exercise?.id === exerciseId) {
      totalVolume +=
        Number(exercise?.set || 0) * Number(exercise?.reps || 0) * Number(exercise?.weight || 0);
    }
  });
  return Math.round(totalVolume * 100) / 100;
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
