/**
 * Componenti grafici comuni riutilizzabili tra i moduli.
 */

/**
 * Crea un elemento DOM semplice con eventuale classe e testo.
 * @param {string} tag
 * @param {{ className?: string, textContent?: string }} [options]
 * @returns {HTMLElement}
 */
export function createElement(tag, { className, textContent } = {}) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (textContent !== undefined) el.textContent = textContent;
  return el;
}
