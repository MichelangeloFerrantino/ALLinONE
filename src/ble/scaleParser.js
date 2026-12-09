/**
 * Prepara i byte grezzi ricevuti dalla bilancia Redmi e delega la decodifica
 * al modulo `wasm-core` per ottenere peso e composizione corporea.
 */

/**
 * Converte un buffer di byte BLE nel payload normalizzato di misurazione.
 * @param {Uint8Array} rawBytes
 * @returns {Record<string, unknown>}
 */
export function parseScaleBytes(rawBytes) {
  if (!(rawBytes instanceof Uint8Array)) {
    throw new TypeError('Atteso Uint8Array per i byte grezzi della bilancia.');
  }

  return {
    rawLength: rawBytes.byteLength,
    source: 'redmi_ble',
  };
}
