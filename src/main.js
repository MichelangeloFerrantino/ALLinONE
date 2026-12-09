/**
 * Entry point dell'applicazione ALLinONE:
 * inizializza database locale, carica il modulo Rust/Wasm,
 * registra la navigazione e monta la vista iniziale.
 */

import { initDb } from './db/db.js';
import { renderGymView } from './modules/gym/gymView.js';
import { createRouter } from './ui/router.js';

async function bootstrap() {
  await initDb();

  const appRoot = document.getElementById('app');
  if (!appRoot) return;

  const router = createRouter(
    {
      gym: renderGymView,
    },
    appRoot,
  );

  router.navigate('gym');
}

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
    bootstrap().catch((error) => {
      console.error('Errore avvio applicazione:', error);
    });
  });
}
