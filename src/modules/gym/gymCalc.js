/**
 * Logica di dominio per gli allenamenti (confronto serie, metriche di sessione,
 * integrazione con eventuali calcoli in `wasm-core`).
 */

/**
 * Calcola il volume totale (kg * ripetizioni) di una lista di serie completate.
 * @param {Array<{ weight_kg: number, reps: number, completed?: boolean }>} sets
 * @returns {number}
 */
export function calculateSessionVolume(sets = []) {
  return sets.reduce((total, entry) => {
    if (entry.completed === false) return total;
    return total + Number(entry.weight_kg || 0) * Number(entry.reps || 0);
  }, 0);
}
