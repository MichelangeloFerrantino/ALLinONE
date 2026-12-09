/**
 * Interfaccia utente del modulo Palestra.
 * Separata da `gymStore.js` e `gymCalc.js` per mantenere la UI indipendente dalla logica.
 */

/**
 * Renderizza la vista iniziale del modulo Palestra nel contenitore indicato.
 * @param {HTMLElement} container
 */
export function renderGymView(container) {
  container.innerHTML = `
    <section class="panel">
      <h2>Modulo Palestra</h2>
      <p>Schede, calendario annuale (YYYY-MM-DD), serie e misurazioni corporee.</p>
    </section>
  `;
}
