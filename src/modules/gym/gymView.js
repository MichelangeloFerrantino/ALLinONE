import {
  apiGetSession,
  apiCreateSession,
  apiUpdateSession,
  apiDeleteSession,
  apiCreateTemplate,
  apiUpdateTemplate,
  apiDeleteTemplate,
  apiCreateExercise,
  apiUpdateExercise,
  apiDeleteExercise,
  apiListTemplates,
  apiListExercises,
  apiListSessionsByDate,
  apiListSessionsByRange,
  apiGetBackupInfo,
  apiDownloadJsonBackup,
  apiUploadJsonBackup,
  apiDownloadSqliteBackup,
  apiUploadSqliteBackup,
} from '../../ui/apiClient.js';
import {
  calculateSessionVolume,
  calculateExerciseVolume,
  suggest_next_weight,
} from './gymCalc.js';
import { navigate } from '../../ui/router.js';
import {
  renderCard,
  renderModal,
  closeModal,
  renderConfirmDialog,
  renderCalendarGrid,
  showToast,
  escapeHtml,
} from '../../ui/components.js';

const ACTIVE_DRAFT_KEY = 'allinone_active_workout_draft_v1';

export function todayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function makeId(prefix = 'id') {
  if (globalThis.crypto?.randomUUID) {
    return `${prefix}_${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getActiveDraft() {
  try {
    const raw = sessionStorage.getItem(ACTIVE_DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setActiveDraft(draft) {
  try {
    if (!draft) sessionStorage.removeItem(ACTIVE_DRAFT_KEY);
    else sessionStorage.setItem(ACTIVE_DRAFT_KEY, JSON.stringify(draft));
  } catch (err) {
    console.warn('Errore salvataggio bozza:', err);
  }
}

export function clearActiveDraft() {
  setActiveDraft(null);
}

async function upsertExerciseStandardWeight(exerciseName, weight, preferredId = null) {
  const cleanName = String(exerciseName || '').trim();
  const numericWeight = Number(weight) || 0;
  if (!cleanName) return null;

  const logs = await apiListExercises();
  const existing =
    (preferredId ? logs.find((item) => item.id === preferredId) : null) ||
    logs.find((item) => item.exercise_name.toLowerCase() === cleanName.toLowerCase());

  if (existing) {
    return apiUpdateExercise(existing.id, {
      exercise_name: cleanName,
      weight: numericWeight,
    });
  }

  return apiCreateExercise({
    id: makeId('exlog'),
    exercise_name: cleanName,
    weight: numericWeight,
  });
}

function getExerciseMaxWeight(exercise) {
  if (Array.isArray(exercise?.sets_detail) && exercise.sets_detail.length > 0) {
    return Math.max(...exercise.sets_detail.map((d) => Number(d?.weight) || 0));
  }
  return Number(exercise?.weight) || 0;
}

function buildDraftFromTemplate(template, date = todayIsoDate()) {
  const exercises = Array.isArray(template?.exercises)
    ? template.exercises.map((ex, idx) => ({
        id_execise: ex.id_execise || ex.id || makeId('ex'),
        exercise_name: ex.exercise_name,
        weight: Number(ex.weight) || 0,
        n_order: ex.n_order ?? idx + 1,
        set: Number(ex.set) || 3,
        reps: Number(ex.reps) || 10,
        res: ex.res ?? '90s',
      }))
    : [];

  return {
    id: makeId('sess'),
    date,
    workout_templates: {
      id_template: template?.id || makeId('tpl'),
      name_template: template?.name || 'Sessione Personalizzata',
      exercises,
    },
  };
}

async function getSuggestedWeightForExercise(exerciseName, targetSets, targetReps, step = 2.5) {
  const allSessions = await apiListSessionsByRange('0000-01-01', '9999-12-31');
  const history = [];

  for (const sess of allSessions) {
    const list = sess?.workout_templates?.exercises || [];
    for (const ex of list) {
      if (String(ex.exercise_name || '').toLowerCase() === String(exerciseName || '').toLowerCase()) {
        history.push({
          date: sess.date,
          weight: Number(ex.weight) || 0,
          set: Number(ex.set) || 0,
          reps: Number(ex.reps) || 0,
          completed: true,
        });
      }
    }
  }

  return suggest_next_weight(history, Number(targetSets) || 3, Number(targetReps) || 10, step);
}

function setHeader(title, subtitle = '') {
  const t = document.getElementById('topbar-title');
  const s = document.getElementById('topbar-subtitle');
  if (t) t.textContent = title;
  if (s) s.textContent = subtitle;
}

function renderSessionSummaryHtml(session) {
  const tpl = session?.workout_templates || {};
  const exercises = Array.isArray(tpl.exercises) ? tpl.exercises : [];
  const totalVol = calculateSessionVolume(session);

  const items = exercises
    .map((ex) => {
      const exId = ex.id_execise || ex.id;
      const maxW = getExerciseMaxWeight(ex);
      const exVol = exId ? calculateExerciseVolume(session, exId) : 0;
      return `<li><strong>${escapeHtml(ex.exercise_name)}</strong> — Peso max: <strong>${maxW} kg</strong> (${escapeHtml(String(ex.set ?? 0))}x${escapeHtml(String(ex.reps ?? 0))}, vol: ${exVol} kg)</li>`;
    })
    .join('');

  return `
    <div>
      <p style="margin:0 0 6px"><strong>Allenamento:</strong> ${escapeHtml(tpl.name_template || 'Sessione')}</p>
      <p style="margin:0 0 8px;color:var(--muted);font-size:0.84rem">Data: ${escapeHtml(session.date)} • Volume sessione: ${totalVol} kg</p>
      <ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:4px">
        ${items || '<li>Nessun esercizio</li>'}
      </ul>
    </div>
  `;
}

async function openTemplateComposerModal({
  existingTemplate = null,
  onSaved = null,
  startImmediatelyOnDate = null,
} = {}) {
  const catalog = await apiListExercises();
  const draftExercises = Array.isArray(existingTemplate?.exercises)
    ? existingTemplate.exercises.map((ex, i) => ({
        id_execise: ex.id_execise || ex.id || makeId('ex'),
        exercise_name: ex.exercise_name,
        weight: Number(ex.weight) || 0,
        n_order: ex.n_order ?? i + 1,
        set: Number(ex.set) || 3,
        reps: Number(ex.reps) || 10,
        res: ex.res ?? '90s',
      }))
    : [];

  const body = document.createElement('div');
  body.style.display = 'flex';
  body.style.flexDirection = 'column';
  body.style.gap = '12px';

  body.innerHTML = `
    <div class="form-row">
      <label for="tpl-name-input">Nome scheda / allenamento</label>
      <input id="tpl-name-input" type="text" placeholder="Es. Push Day" value="${escapeHtml(existingTemplate?.name || '')}" />
    </div>

    <div class="exercise-item">
      <strong>Aggiungi esercizio</strong>
      <div class="form-grid">
        <div class="form-row">
          <label for="pick-catalog">Da rubrica</label>
          <select id="pick-catalog">
            <option value="">— Nuovo o seleziona —</option>
            ${catalog
              .map(
                (item) =>
                  `<option value="${escapeHtml(item.id)}" data-name="${escapeHtml(item.exercise_name)}" data-weight="${escapeHtml(String(item.weight))}">${escapeHtml(item.exercise_name)} (${item.weight} kg)</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="form-row">
          <label for="new-ex-name">Nome esercizio</label>
          <input id="new-ex-name" type="text" placeholder="Es. Lento avanti" />
        </div>
        <div class="form-row">
          <label for="new-ex-weight">Peso iniziale (kg)</label>
          <input id="new-ex-weight" type="number" step="0.5" min="0" value="20" />
        </div>
        <div class="form-row">
          <label for="new-ex-sets">Serie</label>
          <input id="new-ex-sets" type="number" min="1" value="3" />
        </div>
        <div class="form-row">
          <label for="new-ex-reps">Reps</label>
          <input id="new-ex-reps" type="number" min="1" value="10" />
        </div>
        <div class="form-row">
          <label for="new-ex-res">Recupero</label>
          <input id="new-ex-res" type="text" value="90s" />
        </div>
      </div>
      <button type="button" id="btn-add-ex-to-tpl" class="btn btn-sm btn-primary">+ Aggiungi esercizio</button>
    </div>

    <div id="tpl-ex-list" style="display:flex;flex-direction:column;gap:8px"></div>

    <div class="card-actions">
      <button type="button" id="btn-save-tpl" class="btn btn-primary">
        ${startImmediatelyOnDate ? 'Salva e avvia allenamento' : 'Salva scheda'}
      </button>
    </div>
  `;

  const modal = renderModal({
    title: existingTemplate ? 'Modifica scheda' : 'Nuova scheda di allenamento',
    body,
  });

  const listEl = modal.bodyEl.querySelector('#tpl-ex-list');
  const pickCatalog = modal.bodyEl.querySelector('#pick-catalog');
  const nameInput = modal.bodyEl.querySelector('#new-ex-name');
  const weightInput = modal.bodyEl.querySelector('#new-ex-weight');
  const setsInput = modal.bodyEl.querySelector('#new-ex-sets');
  const repsInput = modal.bodyEl.querySelector('#new-ex-reps');
  const resInput = modal.bodyEl.querySelector('#new-ex-res');

  function refreshList() {
    listEl.innerHTML = '';
    if (draftExercises.length === 0) {
      listEl.innerHTML = '<p class="empty-state">Nessun esercizio inserito.</p>';
      return;
    }

    draftExercises.forEach((ex, idx) => {
      const row = document.createElement('div');
      row.className = 'exercise-item';
      row.innerHTML = `
        <div class="exercise-top">
          <div>
            <strong>${idx + 1}. ${escapeHtml(ex.exercise_name)}</strong>
            <div class="card-subtitle">${ex.weight} kg • ${ex.set}x${ex.reps} • Rec: ${escapeHtml(ex.res)}</div>
          </div>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn btn-sm" data-dir="up" ${idx === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="btn btn-sm" data-dir="down" ${idx === draftExercises.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="btn btn-sm btn-danger" data-del="1">Elimina</button>
          </div>
        </div>
      `;

      row.querySelector('[data-dir="up"]')?.addEventListener('click', () => {
        [draftExercises[idx - 1], draftExercises[idx]] = [draftExercises[idx], draftExercises[idx - 1]];
        refreshList();
      });

      row.querySelector('[data-dir="down"]')?.addEventListener('click', () => {
        [draftExercises[idx + 1], draftExercises[idx]] = [draftExercises[idx], draftExercises[idx + 1]];
        refreshList();
      });

      row.querySelector('[data-del="1"]')?.addEventListener('click', () => {
        draftExercises.splice(idx, 1);
        refreshList();
      });

      listEl.appendChild(row);
    });
  }

  refreshList();

  pickCatalog.addEventListener('change', () => {
    const opt = pickCatalog.selectedOptions[0];
    if (opt && opt.value) {
      nameInput.value = opt.dataset.name || '';
      weightInput.value = opt.dataset.weight || '0';
    }
  });

  modal.bodyEl.querySelector('#btn-add-ex-to-tpl').addEventListener('click', async () => {
    const exName = nameInput.value.trim();
    const exWeight = Number(weightInput.value) || 0;
    const exSets = Math.max(1, Number(setsInput.value) || 3);
    const exReps = Math.max(1, Number(repsInput.value) || 10);
    const exRes = resInput.value.trim() || '90s';

    if (!exName) {
      showToast('Inserisci il nome dell’esercizio', 'error');
      return;
    }

    await upsertExerciseStandardWeight(exName, exWeight);

    draftExercises.push({
      id_execise: makeId('ex'),
      exercise_name: exName,
      weight: exWeight,
      n_order: draftExercises.length + 1,
      set: exSets,
      reps: exReps,
      res: exRes,
    });

    nameInput.value = '';
    pickCatalog.value = '';
    refreshList();
  });

  modal.bodyEl.querySelector('#btn-save-tpl').addEventListener('click', async () => {
    const tplName = modal.bodyEl.querySelector('#tpl-name-input').value.trim();
    if (!tplName) {
      showToast('Inserisci il nome della scheda', 'error');
      return;
    }
    if (draftExercises.length === 0) {
      showToast('Aggiungi almeno un esercizio', 'error');
      return;
    }

    const ordered = draftExercises.map((ex, idx) => ({ ...ex, n_order: idx + 1 }));
    const saved = existingTemplate
      ? await apiUpdateTemplate(existingTemplate.id, { name: tplName, exercises: ordered })
      : await apiCreateTemplate({ name: tplName, exercises: ordered });

    closeModal();
    showToast('Scheda salvata', 'success');

    if (startImmediatelyOnDate) {
      setActiveDraft(buildDraftFromTemplate(saved, startImmediatelyOnDate));
      navigate('/gym/workout', { date: startImmediatelyOnDate });
    } else if (typeof onSaved === 'function') {
      await onSaved(saved);
    }
  });
}

export async function renderGymHome(container) {
  setHeader('🏋️ Palestra', 'Calendario, allenamento attivo e azioni rapide');
  container.innerHTML = '';

  const today = todayIsoDate();
  const activeDraft = getActiveDraft();
  const templates = await apiListTemplates();

  let calYear = new Date().getFullYear();
  let calMonth = new Date().getMonth();
  let selectedDate = activeDraft?.date || today;

  if (activeDraft) {
    container.appendChild(
      renderCard({
        title: `⚡ Allenamento in corso: ${activeDraft.workout_templates?.name_template || 'Sessione'}`,
        subtitle: `Data: ${activeDraft.date} • Le modifiche a peso e reps sono salvate automaticamente`,
        content: `<p style="margin:0;color:var(--muted);font-size:0.88rem">Puoi riprendere l’allenamento in qualsiasi momento senza perdere le modifiche.</p>`,
        actions: [
          {
            label: 'Riprendi allenamento',
            variant: 'primary',
            onClick: () => navigate('/gym/workout', { date: activeDraft.date }),
          },
          {
            label: 'Scarta bozza',
            variant: 'danger',
            onClick: () =>
              renderConfirmDialog({
                message: 'Vuoi scartare l’allenamento in corso?',
                onConfirm: () => {
                  clearActiveDraft();
                  showToast('Bozza scartata');
                  renderGymHome(container);
                },
              }),
          },
        ],
      })
    );
  }

  const pickerContent = document.createElement('div');
  pickerContent.innerHTML = `
    <div class="form-grid">
      <div class="form-row">
        <label for="home-tpl-select">Scegli un allenamento / scheda</label>
        <select id="home-tpl-select">
          <option value="">— Seleziona scheda —</option>
          ${templates
            .map(
              (t) =>
                `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)} (${(t.exercises || []).length} es.)</option>`
            )
            .join('')}
        </select>
      </div>
      <div class="form-row">
        <label for="home-date-input">Data</label>
        <input id="home-date-input" type="date" value="${escapeHtml(selectedDate)}" />
      </div>
    </div>
  `;

  container.appendChild(
    renderCard({
      title: 'Avvia o crea un allenamento',
      subtitle: 'Seleziona una scheda salvata o creane una nuova con esercizi, peso iniziale, serie, reps e recupero',
      content: pickerContent,
      actions: [
        {
          label: '▶ Inizia allenamento',
          variant: 'primary',
          onClick: () => {
            const tplId = container.querySelector('#home-tpl-select')?.value;
            const dateVal = container.querySelector('#home-date-input')?.value || today;
            const chosen = templates.find((t) => t.id === tplId);
            if (!chosen) {
              showToast('Seleziona una scheda oppure crea un nuovo allenamento', 'error');
              return;
            }
            setActiveDraft(buildDraftFromTemplate(chosen, dateVal));
            navigate('/gym/workout', { date: dateVal });
          },
        },
        {
          label: '+ Crea nuovo allenamento',
          variant: 'success',
          onClick: async () => {
            const dateVal = container.querySelector('#home-date-input')?.value || today;
            await openTemplateComposerModal({
              startImmediatelyOnDate: dateVal,
              onSaved: () => renderGymHome(container),
            });
          },
        },
        { label: 'Schede', small: true, onClick: () => navigate('/gym/templates') },
        { label: 'Rubrica esercizi', small: true, onClick: () => navigate('/gym/exercises') },
        {
          label: 'Calendario annuale',
          small: true,
          onClick: () => navigate('/gym/calendar', { year: calYear }),
        },
      ],
    })
  );

  const twoCols = document.createElement('div');
  twoCols.className = 'grid-2';

  const calMount = document.createElement('div');
  const dayMount = document.createElement('div');

  async function refreshCalendarAndDay() {
    const yearSessions = await apiListSessionsByRange(`${calYear}-01-01`, `${calYear}-12-31`);
    const highlightedDates = yearSessions.map((s) => s.date);

    calMount.innerHTML = '';
    calMount.appendChild(
      renderCalendarGrid({
        year: calYear,
        month: calMonth,
        highlightedDates,
        selectedDate,
        onSelectDate: async (iso) => {
          selectedDate = iso;
          await refreshCalendarAndDay();
        },
        onMonthChange: async (newY, newM) => {
          calYear = newY;
          calMonth = newM;
          await refreshCalendarAndDay();
        },
      })
    );

    const daySessions = await apiListSessionsByDate(selectedDate);
    dayMount.innerHTML = '';

    if (daySessions.length === 0) {
      dayMount.innerHTML = `<p class="empty-state">Nessun allenamento salvato per il <strong>${escapeHtml(selectedDate)}</strong>.</p>`;
    } else {
      daySessions.forEach((sess) => {
        const box = document.createElement('div');
        box.className = 'exercise-item';
        box.style.marginBottom = '10px';
        box.innerHTML = renderSessionSummaryHtml(sess);

        const actions = document.createElement('div');
        actions.className = 'card-actions';

        const openBtn = document.createElement('button');
        openBtn.type = 'button';
        openBtn.className = 'btn btn-sm';
        openBtn.textContent = 'Modifica';
        openBtn.addEventListener('click', () => {
          setActiveDraft({
            ...sess,
            workout_templates: {
              ...(sess.workout_templates || {}),
              exercises: [...(sess.workout_templates?.exercises || [])],
            },
          });
          navigate('/gym/workout', { date: sess.date });
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-sm btn-danger';
        delBtn.textContent = 'Elimina';
        delBtn.addEventListener('click', () => {
          renderConfirmDialog({
            message: `Eliminare l’allenamento del ${sess.date}?`,
            onConfirm: async () => {
              await apiDeleteSession(sess.id);
              showToast('Allenamento eliminato', 'success');
              await refreshCalendarAndDay();
            },
          });
        });

        actions.append(openBtn, delBtn);
        box.appendChild(actions);
        dayMount.appendChild(box);
      });
    }

    const startForDayBtn = document.createElement('button');
    startForDayBtn.type = 'button';
    startForDayBtn.className = 'btn btn-sm btn-primary';
    startForDayBtn.textContent = `Allenati il ${selectedDate}`;
    startForDayBtn.addEventListener('click', () => {
      const currentDraft = getActiveDraft();
      if (!currentDraft || currentDraft.date !== selectedDate) {
        const fallbackTpl = templates[0] || { name: 'Allenamento libero', exercises: [] };
        setActiveDraft(buildDraftFromTemplate(fallbackTpl, selectedDate));
      }
      navigate('/gym/workout', { date: selectedDate });
    });
    dayMount.appendChild(startForDayBtn);
  }

  twoCols.appendChild(
    renderCard({
      title: 'Calendario allenamenti',
      subtitle: 'Giorni colorati = sessioni completate',
      content: calMount,
    })
  );

  twoCols.appendChild(
    renderCard({
      title: 'Dettaglio giorno',
      subtitle: 'Clicca su un giorno per vedere nome allenamento, esercizi e peso massimo',
      content: dayMount,
    })
  );

  container.appendChild(twoCols);
  await refreshCalendarAndDay();
}

export async function renderDaySessionEditor(container, dateParam) {
  const targetDate = dateParam || todayIsoDate();
  setHeader('🔥 Allenamento Attivo', `Data: ${targetDate} • Salvataggio continuo su modifica`);
  container.innerHTML = '';

  const templates = await apiListTemplates();
  let draft = getActiveDraft();

  if (!draft || draft.date !== targetDate) {
    const existingForDate = await apiListSessionsByDate(targetDate);
    if (!draft && existingForDate.length > 0) {
      const latest = existingForDate[existingForDate.length - 1];
      draft = {
        ...latest,
        workout_templates: {
          ...(latest.workout_templates || {}),
          exercises: [...(latest.workout_templates?.exercises || [])],
        },
      };
      setActiveDraft(draft);
    } else if (!draft) {
      const baseTpl = templates[0] || { id: makeId('tpl'), name: 'Nuovo Allenamento', exercises: [] };
      draft = buildDraftFromTemplate(baseTpl, targetDate);
      setActiveDraft(draft);
    }
  }

  function persistDraft() {
    setActiveDraft(draft);
  }

  const topSetup = document.createElement('div');
  topSetup.innerHTML = `
    <div class="form-grid">
      <div class="form-row">
        <label for="session-tpl-select">Carica / cambia scheda</label>
        <select id="session-tpl-select">
          <option value="">— Scheda corrente: ${escapeHtml(draft.workout_templates?.name_template || '')} —</option>
          ${templates.map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`).join('')}
        </select>
      </div>
      <div class="form-row">
        <label for="session-date-input">Data</label>
        <input id="session-date-input" type="date" value="${escapeHtml(draft.date)}" />
      </div>
    </div>
  `;

  container.appendChild(
    renderCard({
      title: `Sessione: ${draft.workout_templates?.name_template || 'Allenamento'}`,
      subtitle: `Volume corrente: ${calculateSessionVolume(draft)} kg • Stato persistito durante la navigazione`,
      content: topSetup,
      actions: [
        {
          label: '+ Nuova scheda / esercizi',
          variant: 'success',
          onClick: async () =>
            await openTemplateComposerModal({
              startImmediatelyOnDate: draft.date,
              onSaved: () => renderDaySessionEditor(container, draft.date),
            }),
        },
        { label: '← Home Palestra', small: true, onClick: () => navigate('/gym') },
      ],
    })
  );

  const exercisesMount = document.createElement('div');
  exercisesMount.style.display = 'flex';
  exercisesMount.style.flexDirection = 'column';
  exercisesMount.style.gap = '10px';

  async function paintExercises() {
    exercisesMount.innerHTML = '';
    const list = draft.workout_templates?.exercises || [];

    if (list.length === 0) {
      exercisesMount.innerHTML = '<p class="empty-state">Nessun esercizio nella scheda corrente.</p>';
    }

    for (let idx = 0; idx < list.length; idx++) {
      const ex = list[idx];
      const suggested = await getSuggestedWeightForExercise(ex.exercise_name, ex.set, ex.reps, 2.5);
      const exId = ex.id_execise || ex.id;
      const currentVol = exId ? calculateExerciseVolume(draft, exId) : 0;

      const row = document.createElement('div');
      row.className = 'exercise-item';
      row.innerHTML = `
        <div class="exercise-top">
          <div>
            <strong>${idx + 1}. ${escapeHtml(ex.exercise_name)}</strong>
            <div class="card-subtitle">
              Serie: ${escapeHtml(String(ex.set ?? 3))} • Rec: ${escapeHtml(ex.res ?? '90s')} • Vol: ${currentVol} kg
              ${suggested !== null ? ` • Consigliato: <strong>${suggested} kg</strong>` : ''}
            </div>
          </div>
          <button type="button" class="btn btn-sm btn-danger" data-remove="1">Rimuovi</button>
        </div>

        <div class="stepper-group">
          <div class="stepper">
            <button type="button" class="btn btn-sm" data-step="w-">-2.5</button>
            <span class="stepper-value">${Number(ex.weight) || 0} kg</span>
            <button type="button" class="btn btn-sm" data-step="w+">+2.5</button>
          </div>

          <div class="stepper">
            <button type="button" class="btn btn-sm" data-step="r-">-1</button>
            <span class="stepper-value">${Number(ex.reps) || 0} reps</span>
            <button type="button" class="btn btn-sm" data-step="r+">+1</button>
          </div>
        </div>
      `;

      row.querySelector('[data-step="w-"]').addEventListener('click', async () => {
        ex.weight = Math.max(0, Number(((Number(ex.weight) || 0) - 2.5).toFixed(2)));
        persistDraft();
        await paintExercises();
      });

      row.querySelector('[data-step="w+"]').addEventListener('click', async () => {
        ex.weight = Number(((Number(ex.weight) || 0) + 2.5).toFixed(2));
        persistDraft();
        await paintExercises();
      });

      row.querySelector('[data-step="r-"]').addEventListener('click', async () => {
        ex.reps = Math.max(0, (Number(ex.reps) || 0) - 1);
        persistDraft();
        await paintExercises();
      });

      row.querySelector('[data-step="r+"]').addEventListener('click', async () => {
        ex.reps = (Number(ex.reps) || 0) + 1;
        persistDraft();
        await paintExercises();
      });

      row.querySelector('[data-remove="1"]').addEventListener('click', async () => {
        draft.workout_templates.exercises.splice(idx, 1);
        persistDraft();
        await paintExercises();
      });

      exercisesMount.appendChild(row);
    }

    const addBox = document.createElement('div');
    addBox.className = 'exercise-item';
    addBox.innerHTML = `
      <strong>Aggiungi esercizio alla sessione</strong>
      <div class="form-grid">
        <div class="form-row">
          <label for="sess-ex-name">Nome esercizio</label>
          <input id="sess-ex-name" type="text" placeholder="Es. Dip alle parallele" />
        </div>
        <div class="form-row">
          <label for="sess-ex-weight">Peso iniziale (kg)</label>
          <input id="sess-ex-weight" type="number" step="0.5" min="0" value="0" />
        </div>
        <div class="form-row">
          <label for="sess-ex-reps">Reps</label>
          <input id="sess-ex-reps" type="number" min="1" value="10" />
        </div>
      </div>
      <button type="button" id="btn-sess-add-ex" class="btn btn-sm">+ Aggiungi esercizio</button>
    `;

    addBox.querySelector('#btn-sess-add-ex').addEventListener('click', async () => {
      const exName = addBox.querySelector('#sess-ex-name').value.trim();
      const exWeight = Number(addBox.querySelector('#sess-ex-weight').value) || 0;
      const exReps = Math.max(1, Number(addBox.querySelector('#sess-ex-reps').value) || 10);

      if (!exName) {
        showToast('Inserisci il nome dell’esercizio', 'error');
        return;
      }

      await upsertExerciseStandardWeight(exName, exWeight);
      draft.workout_templates.exercises.push({
        id_execise: makeId('ex'),
        exercise_name: exName,
        weight: exWeight,
        n_order: draft.workout_templates.exercises.length + 1,
        set: 3,
        reps: exReps,
        res: '90s',
      });
      persistDraft();
      await paintExercises();
    });

    exercisesMount.appendChild(addBox);
  }

  await paintExercises();

  async function saveSessionToServer() {
    try {
      await apiGetSession(draft.id);
      await apiUpdateSession(draft.id, {
        date: draft.date,
        workout_templates: draft.workout_templates,
      });
    } catch {
      await apiCreateSession({
        id: draft.id,
        date: draft.date,
        workout_templates: draft.workout_templates,
      });
    }
  }

  container.appendChild(
    renderCard({
      title: 'Esercizi in esecuzione',
      content: exercisesMount,
      actions: [
        {
          label: '💾 Salva allenamento',
          variant: 'success',
          onClick: () => {
            renderConfirmDialog({
              message:
                'Vuoi salvare i pesi usati in questo allenamento come peso standard per i prossimi allenamenti?',
              onConfirm: async () => {
                for (const ex of draft.workout_templates?.exercises || []) {
                  await upsertExerciseStandardWeight(ex.exercise_name, Number(ex.weight) || 0);
                }
                await saveSessionToServer();
                clearActiveDraft();
                showToast('Allenamento salvato e pesi standard aggiornati!', 'success');
                navigate('/gym');
              },
              onCancel: async () => {
                await saveSessionToServer();
                clearActiveDraft();
                showToast('Allenamento salvato', 'success');
                navigate('/gym');
              },
            });
          },
        },
        {
          label: 'Elimina sessione',
          variant: 'danger',
          onClick: () => {
            renderConfirmDialog({
              message: 'Eliminare questa sessione?',
              onConfirm: async () => {
                if (draft.id) await apiDeleteSession(draft.id).catch(() => {});
                clearActiveDraft();
                showToast('Sessione eliminata', 'success');
                navigate('/gym');
              },
            });
          },
        },
      ],
    })
  );

  container.querySelector('#session-tpl-select')?.addEventListener('change', (e) => {
    const chosen = templates.find((t) => t.id === e.target.value);
    if (!chosen) return;
    draft = buildDraftFromTemplate(chosen, draft.date);
    persistDraft();
    renderDaySessionEditor(container, draft.date);
  });

  container.querySelector('#session-date-input')?.addEventListener('change', (e) => {
    draft.date = e.target.value || targetDate;
    persistDraft();
  });
}

export async function renderTemplatesManager(container) {
  setHeader('📋 Schede di Allenamento', 'Crea, modifica, avvia o elimina le schede');
  container.innerHTML = '';

  const templates = await apiListTemplates();

  container.appendChild(
    renderCard({
      title: 'Gestione schede',
      subtitle: `${templates.length} schede presenti`,
      content: '<p style="margin:0;color:var(--muted);font-size:0.88rem">Crea nuove schede, avvia una sessione o rimuovi quelle non più necessarie.</p>',
      actions: [
        {
          label: '+ Nuova scheda',
          variant: 'primary',
          onClick: async () =>
            await openTemplateComposerModal({
              onSaved: () => renderTemplatesManager(container),
            }),
        },
        { label: '← Home Palestra', small: true, onClick: () => navigate('/gym') },
      ],
    })
  );

  if (templates.length === 0) {
    container.appendChild(
      renderCard({
        title: 'Nessuna scheda',
        content: '<p class="empty-state">Non ci sono ancora schede salvate.</p>',
      })
    );
    return;
  }

  const grid = document.createElement('div');
  grid.className = 'grid-2';

  templates.forEach((tpl) => {
    const exItems = (tpl.exercises || [])
      .map(
        (ex) =>
          `<li>${escapeHtml(ex.exercise_name)} — ${escapeHtml(String(ex.weight))} kg (${escapeHtml(String(ex.set))}x${escapeHtml(String(ex.reps))})</li>`
      )
      .join('');

    grid.appendChild(
      renderCard({
        title: tpl.name,
        subtitle: `${(tpl.exercises || []).length} esercizi`,
        content: `<ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:4px">${exItems || '<li>Nessun esercizio</li>'}</ul>`,
        actions: [
          {
            label: '▶ Avvia',
            variant: 'primary',
            small: true,
            onClick: () => {
              const d = todayIsoDate();
              setActiveDraft(buildDraftFromTemplate(tpl, d));
              navigate('/gym/workout', { date: d });
            },
          },
          {
            label: 'Modifica',
            small: true,
            onClick: async () =>
              await openTemplateComposerModal({
                existingTemplate: tpl,
                onSaved: () => renderTemplatesManager(container),
              }),
          },
          {
            label: 'Elimina',
            variant: 'danger',
            small: true,
            onClick: () =>
              renderConfirmDialog({
                message: `Eliminare la scheda "${tpl.name}"?`,
                onConfirm: async () => {
                  await apiDeleteTemplate(tpl.id);
                  showToast('Scheda eliminata', 'success');
                  renderTemplatesManager(container);
                },
              }),
          },
        ],
      })
    );
  });

  container.appendChild(grid);
}

export async function renderExercisesCatalog(container) {
  setHeader('📚 Rubrica Esercizi', 'Gestisci esercizi e pesi standard');
  container.innerHTML = '';

  const logs = await apiListExercises();

  const formWrap = document.createElement('div');
  formWrap.className = 'form-grid';
  formWrap.innerHTML = `
    <div class="form-row">
      <label for="log-ex-name">Nome esercizio</label>
      <input id="log-ex-name" type="text" placeholder="Es. Panca inclinata manubri" />
    </div>
    <div class="form-row">
      <label for="log-ex-weight">Peso standard (kg)</label>
      <input id="log-ex-weight" type="number" step="0.5" min="0" value="20" />
    </div>
  `;

  container.appendChild(
    renderCard({
      title: 'Nuovo esercizio o aggiornamento peso',
      content: formWrap,
      actions: [
        {
          label: 'Salva',
          variant: 'primary',
          onClick: async () => {
            const nameVal = container.querySelector('#log-ex-name')?.value.trim();
            const weightVal = Number(container.querySelector('#log-ex-weight')?.value) || 0;
            if (!nameVal) {
              showToast('Inserisci il nome dell’esercizio', 'error');
              return;
            }
            await upsertExerciseStandardWeight(nameVal, weightVal);
            showToast('Esercizio salvato', 'success');
            renderExercisesCatalog(container);
          },
        },
        { label: '← Home Palestra', small: true, onClick: () => navigate('/gym') },
      ],
    })
  );

  const listWrap = document.createElement('div');
  listWrap.style.display = 'flex';
  listWrap.style.flexDirection = 'column';
  listWrap.style.gap = '8px';

  if (logs.length === 0) {
    listWrap.innerHTML = '<p class="empty-state">Nessun esercizio in rubrica.</p>';
  } else {
    logs.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'exercise-item';
      row.innerHTML = `
        <div class="exercise-top">
          <div>
            <strong>${escapeHtml(item.exercise_name)}</strong>
            <div class="card-subtitle">Peso standard: ${escapeHtml(String(item.weight))} kg</div>
          </div>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn btn-sm" data-delta="-2.5">-2.5</button>
            <button type="button" class="btn btn-sm" data-delta="+2.5">+2.5</button>
            <button type="button" class="btn btn-sm btn-danger" data-del="1">Elimina</button>
          </div>
        </div>
      `;

      row.querySelector('[data-delta="-2.5"]').addEventListener('click', async () => {
        const nextW = Math.max(0, Number(((Number(item.weight) || 0) - 2.5).toFixed(2)));
        await apiUpdateExercise(item.id, { weight: nextW });
        renderExercisesCatalog(container);
      });

      row.querySelector('[data-delta="+2.5"]').addEventListener('click', async () => {
        const nextW = Number(((Number(item.weight) || 0) + 2.5).toFixed(2));
        await apiUpdateExercise(item.id, { weight: nextW });
        renderExercisesCatalog(container);
      });

      row.querySelector('[data-del="1"]').addEventListener('click', () => {
        renderConfirmDialog({
          message: `Eliminare "${item.exercise_name}"?`,
          onConfirm: async () => {
            await apiDeleteExercise(item.id);
            showToast('Esercizio eliminato', 'success');
            renderExercisesCatalog(container);
          },
        });
      });

      listWrap.appendChild(row);
    });
  }

  container.appendChild(
    renderCard({
      title: 'Esercizi salvati',
      content: listWrap,
    })
  );
}

export async function renderAnnualCalendar(container, initialYear = new Date().getFullYear()) {
  let year = Number(initialYear) || new Date().getFullYear();
  let month = new Date().getMonth();
  let selectedDate = todayIsoDate();

  setHeader('🗓️ Calendario Annuale', `Anno ${year}`);
  container.innerHTML = '';

  const sessions = await apiListSessionsByRange(`${year}-01-01`, `${year}-12-31`);
  const highlighted = sessions.map((s) => s.date);
  const totalVolume = sessions.reduce((acc, s) => acc + calculateSessionVolume(s), 0);

  const body = document.createElement('div');
  body.style.display = 'flex';
  body.style.flexDirection = 'column';
  body.style.gap = '12px';

  body.insertAdjacentHTML(
    'beforeend',
    `
    <div style="display:flex;flex-wrap:wrap;gap:8px">
      <span class="pill">Sessioni: <strong>${sessions.length}</strong></span>
      <span class="pill">Volume totale: <strong>${totalVolume} kg</strong></span>
    </div>
  `
  );

  const calMount = document.createElement('div');
  const dayMount = document.createElement('div');

  function paintDay(iso) {
    const daySess = sessions.filter((s) => s.date === iso);
    dayMount.innerHTML =
      daySess.length > 0
        ? daySess.map((s) => `<div class="exercise-item" style="margin-bottom:8px">${renderSessionSummaryHtml(s)}</div>`).join('')
        : `<p class="empty-state">Nessun allenamento per il <strong>${escapeHtml(iso)}</strong>.</p>`;
  }

  function paintCal() {
    calMount.innerHTML = '';
    calMount.appendChild(
      renderCalendarGrid({
        year,
        month,
        highlightedDates: highlighted,
        selectedDate,
        onSelectDate: (iso) => {
          selectedDate = iso;
          paintCal();
          paintDay(iso);
        },
        onMonthChange: (newY, newM) => {
          if (newY !== year) {
            renderAnnualCalendar(container, newY);
            return;
          }
          month = newM;
          paintCal();
        },
      })
    );
  }

  body.append(calMount, dayMount);
  paintCal();
  paintDay(selectedDate);

  container.appendChild(
    renderCard({
      title: `Riepilogo ${year}`,
      content: body,
      actions: [
        { label: '← Anno prec.', small: true, onClick: () => renderAnnualCalendar(container, year - 1) },
        { label: 'Anno succ. →', small: true, onClick: () => renderAnnualCalendar(container, year + 1) },
        { label: '← Home Palestra', small: true, onClick: () => navigate('/gym') },
      ],
    })
  );
}

export async function renderBackupPanel(container) {
  setHeader('💾 Backup & Ripristino', 'JSON e SQLite');
  container.innerHTML = '';

  let countsSummary = 'Non disponibile';
  try {
    const info = await apiGetBackupInfo();
    countsSummary = JSON.stringify(info.counts);
  } catch (err) {
    countsSummary = err.message;
  }

  container.appendChild(
    renderCard({
      title: 'Backup e ripristino locale',
      subtitle: `Record DB: ${countsSummary}`,
      content:
        '<p style="margin:0;color:var(--muted);font-size:0.86rem">Scarica o carica i file di backup JSON o SQLite direttamente dal browser.</p>',
      actions: [
        {
          label: 'Esporta JSON',
          variant: 'primary',
          onClick: async () => {
            await apiDownloadJsonBackup();
            showToast('Backup JSON scaricato', 'success');
          },
        },
        {
          label: 'Importa JSON (Merge)',
          onClick: async () => {
            const res = await apiUploadJsonBackup('merge');
            showToast(`JSON importato (${JSON.stringify(res.counts)})`, 'success');
          },
        },
        {
          label: 'Importa JSON (Replace)',
          variant: 'danger',
          onClick: () =>
            renderConfirmDialog({
              message: 'Sovrascrivere i dati attuali con il file JSON selezionato?',
              onConfirm: async () => {
                const res = await apiUploadJsonBackup('replace');
                showToast(`JSON sostituito (${JSON.stringify(res.counts)})`, 'success');
              },
            }),
        },
        {
          label: 'Esporta SQLite',
          onClick: async () => {
            await apiDownloadSqliteBackup();
            showToast('Snapshot SQLite scaricato', 'success');
          },
        },
        {
          label: 'Importa SQLite',
          variant: 'danger',
          onClick: () =>
            renderConfirmDialog({
              message: 'Ripristinare il database dal file .sqlite selezionato?',
              onConfirm: async () => {
                await apiUploadSqliteBackup();
                showToast('Database SQLite ripristinato', 'success');
                await renderBackupPanel(container);
              },
            }),
        },
      ],
    })
  );
}