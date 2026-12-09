/**
 * Client Bluetooth Low Energy per la connessione e lettura dei pacchetti dalla bilancia.
 * Progettato per poter incapsulare in futuro anche un bridge nativo mobile.
 */

/**
 * Verifica se l'ambiente corrente espone Web Bluetooth.
 * @returns {boolean}
 */
export function isBleSupported() {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}

/**
 * Avvia la connessione al dispositivo BLE (placeholder fase iniziale).
 * @returns {Promise<never>}
 */
export async function connectScale() {
  if (!isBleSupported()) {
    throw new Error('Web Bluetooth non supportato in questo ambiente.');
  }
  throw new Error('Connessione bilancia BLE non ancora implementata.');
}
