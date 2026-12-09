/**
 * Gestione delle schermate e navigazione tra i moduli della suite.
 */

/**
 * Crea un router minimale basato su mappa di viste.
 * @param {Record<string, (container: HTMLElement) => void>} routes
 * @param {HTMLElement} rootElement
 */
export function createRouter(routes, rootElement) {
  return {
    navigate(routeKey) {
      const render = routes[routeKey];
      if (!render) {
        throw new Error(`Rotta sconosciuta: ${routeKey}`);
      }
      render(rootElement);
    },
  };
}
