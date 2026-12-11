import { registerRoute, initRouter } from './ui/router.js';
import { renderCard } from './ui/components.js';
import {
  renderGymHome,
  renderTemplatesManager,
  renderExercisesCatalog,
  renderAnnualCalendar,
  renderDaySessionEditor,
  renderBackupPanel,
} from './modules/gym/gymView.js';

function renderWipModule(container, title, phaseLabel) {
  container.innerHTML = '';
  container.appendChild(
    renderCard({
      title,
      subtitle: phaseLabel,
      content: '<p class="empty-state">WIP — Sezione prevista nelle fasi successive del piano ALLinONE.</p>',
    })
  );
}

export async function bootstrapApp() {
  registerRoute('/gym', (container) => renderGymHome(container));
  registerRoute('/gym/workout', (container, params) => renderDaySessionEditor(container, params?.date));
  registerRoute('/gym/templates', (container) => renderTemplatesManager(container));
  registerRoute('/gym/exercises', (container) => renderExercisesCatalog(container));
  registerRoute('/gym/calendar', (container, params) =>
    renderAnnualCalendar(container, params?.year ? Number(params.year) : new Date().getFullYear())
  );
  registerRoute('/backup', (container) => renderBackupPanel(container));
  registerRoute('/agenda', (container) =>
    renderWipModule(container, '📅 Agenda Personale', 'Fase 5 — Modulo Agenda')
  );
  registerRoute('/scale', (container) =>
    renderWipModule(container, '⚖️ Bilancia Redmi BLE', 'Fase 6 — Misurazioni Corporee')
  );

  await initRouter('/gym');
}

document.addEventListener('DOMContentLoaded', () => {
  bootstrapApp();
});