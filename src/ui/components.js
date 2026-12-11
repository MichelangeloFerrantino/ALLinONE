export function escapeHtml(str = '') {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderCard({ title = '', subtitle = '', content = '', actions = [] } = {}) {
  const card = document.createElement('section');
  card.className = 'card';

  const header = document.createElement('div');
  header.className = 'card-header';

  const titlesWrap = document.createElement('div');
  if (title) {
    const h = document.createElement('h3');
    h.className = 'card-title';
    h.textContent = title;
    titlesWrap.appendChild(h);
  }
  if (subtitle) {
    const sub = document.createElement('p');
    sub.className = 'card-subtitle';
    sub.textContent = subtitle;
    titlesWrap.appendChild(sub);
  }
  header.appendChild(titlesWrap);
  card.appendChild(header);

  const body = document.createElement('div');
  body.className = 'card-body';
  if (typeof content === 'string') {
    body.innerHTML = content;
  } else if (content instanceof HTMLElement) {
    body.appendChild(content);
  }
  card.appendChild(body);

  if (Array.isArray(actions) && actions.length > 0) {
    const actionsBar = document.createElement('div');
    actionsBar.className = 'card-actions';
    actions.forEach((act) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `btn ${act.variant ? `btn-${act.variant}` : ''} ${act.small ? 'btn-sm' : ''}`.trim();
      btn.textContent = act.label;
      if (typeof act.onClick === 'function') {
        btn.addEventListener('click', act.onClick);
      }
      actionsBar.appendChild(btn);
    });
    card.appendChild(actionsBar);
  }

  return card;
}

export function closeModal() {
  const modalRoot = document.getElementById('modal-root');
  if (modalRoot) modalRoot.innerHTML = '';
}

export function renderModal({ title = '', body = '', onClose = null } = {}) {
  closeModal();
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return null;

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';

  const dialog = document.createElement('div');
  dialog.className = 'modal-dialog';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');

  const top = document.createElement('div');
  top.className = 'card-header';

  const h = document.createElement('h3');
  h.className = 'card-title';
  h.textContent = title;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn btn-sm';
  closeBtn.textContent = '✕';

  const handleClose = () => {
    closeModal();
    if (typeof onClose === 'function') onClose();
  };

  closeBtn.addEventListener('click', handleClose);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) handleClose();
  });

  top.append(h, closeBtn);
  dialog.appendChild(top);

  const bodyEl = document.createElement('div');
  if (typeof body === 'string') {
    bodyEl.innerHTML = body;
  } else if (body instanceof HTMLElement) {
    bodyEl.appendChild(body);
  }
  dialog.appendChild(bodyEl);

  backdrop.appendChild(dialog);
  modalRoot.appendChild(backdrop);

  return { element: backdrop, bodyEl, close: handleClose };
}

export function renderConfirmDialog({ message = 'Confermi l’operazione?', onConfirm = null, onCancel = null } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'card-actions';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn';
  cancelBtn.textContent = 'Annulla';

  const confirmBtn = document.createElement('button');
  confirmBtn.type = 'button';
  confirmBtn.className = 'btn btn-danger';
  confirmBtn.textContent = 'Conferma';

  const modal = renderModal({
    title: 'Conferma richiesta',
    body: `<p style="margin:0 0 12px">${escapeHtml(message)}</p>`,
    onClose: onCancel,
  });

  if (!modal) return;

  cancelBtn.addEventListener('click', () => {
    closeModal();
    if (typeof onCancel === 'function') onCancel();
  });

  confirmBtn.addEventListener('click', async () => {
    closeModal();
    if (typeof onConfirm === 'function') await onConfirm();
  });

  wrap.append(cancelBtn, confirmBtn);
  modal.bodyEl.appendChild(wrap);
}

function toIsoDate(year, monthIndex, day) {
  const mm = String(monthIndex + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

export function renderCalendarGrid({
  year = new Date().getFullYear(),
  month = new Date().getMonth(),
  highlightedDates = [],
  selectedDate = null,
  onSelectDate = null,
  onMonthChange = null,
} = {}) {
  const highlightedSet = new Set(highlightedDates);
  const wrapper = document.createElement('div');
  wrapper.style.display = 'flex';
  wrapper.style.flexDirection = 'column';
  wrapper.style.gap = '10px';

  const monthFormatter = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' });
  const toolbar = document.createElement('div');
  toolbar.className = 'calendar-toolbar';

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'btn btn-sm';
  prevBtn.textContent = '◀ Mese prec.';

  const label = document.createElement('strong');
  label.textContent = monthFormatter.format(new Date(year, month, 1));
  label.style.textTransform = 'capitalize';

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'btn btn-sm';
  nextBtn.textContent = 'Mese succ. ▶';

  prevBtn.addEventListener('click', () => {
    const prevDate = new Date(year, month - 1, 1);
    if (typeof onMonthChange === 'function') {
      onMonthChange(prevDate.getFullYear(), prevDate.getMonth());
    }
  });

  nextBtn.addEventListener('click', () => {
    const nextDate = new Date(year, month + 1, 1);
    if (typeof onMonthChange === 'function') {
      onMonthChange(nextDate.getFullYear(), nextDate.getMonth());
    }
  });

  toolbar.append(prevBtn, label, nextBtn);
  wrapper.appendChild(toolbar);

  const grid = document.createElement('div');
  grid.className = 'calendar-grid';

  ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'].forEach((d) => {
    const dow = document.createElement('div');
    dow.className = 'cal-dow';
    dow.textContent = d;
    grid.appendChild(dow);
  });

  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 6) % 7; // Lunedì = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  for (let i = 0; i < startOffset; i++) {
    const spacer = document.createElement('div');
    spacer.className = 'cal-day is-muted';
    spacer.setAttribute('aria-hidden', 'true');
    grid.appendChild(spacer);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const iso = toIsoDate(year, month, day);
    const hasWorkout = highlightedSet.has(iso);
    const isSelected = selectedDate === iso;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `cal-day ${hasWorkout ? 'has-workout' : ''} ${isSelected ? 'is-selected' : ''}`.trim();
    btn.dataset.date = iso;
    btn.innerHTML = `<span>${day}</span>${hasWorkout ? '<span class="cal-dot"></span>' : ''}`;

    if (typeof onSelectDate === 'function') {
      btn.addEventListener('click', () => onSelectDate(iso));
    }

    grid.appendChild(btn);
  }

  wrapper.appendChild(grid);
  return wrapper;
}

export function showToast(message = '', type = 'info', durationMs = 2600) {
  const root = document.getElementById('toast-root');
  if (!root) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type === 'success' ? 'is-success' : ''} ${type === 'error' ? 'is-error' : ''}`.trim();
  toast.textContent = message;
  root.appendChild(toast);

  window.setTimeout(() => {
    toast.remove();
  }, durationMs);
}