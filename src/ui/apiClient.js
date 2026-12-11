async function requestJson(url, options = {}) {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let errMsg = `Errore HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.error) errMsg = data.error;
    } catch {}
    throw new Error(errMsg);
  }

  return res.json();
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function pickLocalFile(accept) {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) {
        reject(new Error('Nessun file selezionato.'));
        return;
      }
      resolve(file);
    });
    input.click();
  });
}

// --- Templates ---
export const apiListTemplates = () => requestJson('/api/templates');
export const apiCreateTemplate = (tpl) =>
  requestJson('/api/templates', { method: 'POST', body: JSON.stringify(tpl) });
export const apiUpdateTemplate = (id, updates) =>
  requestJson(`/api/templates/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(updates),
  });
export const apiDeleteTemplate = (id) =>
  requestJson(`/api/templates/${encodeURIComponent(id)}`, { method: 'DELETE' });

// --- Exercises ---
export const apiListExercises = () => requestJson('/api/exercises');
export const apiCreateExercise = (ex) =>
  requestJson('/api/exercises', { method: 'POST', body: JSON.stringify(ex) });
export const apiUpdateExercise = (id, updates) =>
  requestJson(`/api/exercises/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(updates),
  });
export const apiDeleteExercise = (id) =>
  requestJson(`/api/exercises/${encodeURIComponent(id)}`, { method: 'DELETE' });

// --- Sessions ---
export const apiGetSession = (id) => requestJson(`/api/sessions/${encodeURIComponent(id)}`);
export const apiListSessionsByDate = (date) =>
  requestJson(`/api/sessions?date=${encodeURIComponent(date)}`);
export const apiListSessionsByRange = (from, to) =>
  requestJson(`/api/sessions?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
export const apiCreateSession = (session) =>
  requestJson('/api/sessions', { method: 'POST', body: JSON.stringify(session) });
export const apiUpdateSession = (id, updates) =>
  requestJson(`/api/sessions/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(updates),
  });
export const apiDeleteSession = (id) =>
  requestJson(`/api/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' });

// --- Backup ---
export const apiGetBackupInfo = () => requestJson('/api/backup/info');

export async function apiDownloadJsonBackup() {
  const data = await requestJson('/api/backup/json');
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload(blob, `allinone-backup-${stamp}.json`);
}

export async function apiUploadJsonBackup(mode = 'merge') {
  const file = await pickLocalFile('application/json,.json');
  const text = await file.text();
  const parsed = JSON.parse(text);
  return requestJson('/api/backup/json/import', {
    method: 'POST',
    body: JSON.stringify({ backup: parsed, mode }),
  });
}

export async function apiDownloadSqliteBackup() {
  const res = await fetch('/api/backup/sqlite');
  if (!res.ok) throw new Error(`Errore export SQLite (${res.status})`);
  const blob = await res.blob();
  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload(blob, `allinone-backup-${stamp}.sqlite`);
}

export async function apiUploadSqliteBackup() {
  const file = await pickLocalFile('.sqlite,.db,application/octet-stream');
  const buffer = await file.arrayBuffer();
  const res = await fetch('/api/backup/sqlite/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: buffer,
  });
  if (!res.ok) {
    let msg = `Errore import SQLite (${res.status})`;
    try {
      const d = await res.json();
      if (d?.error) msg = d.error;
    } catch {}
    throw new Error(msg);
  }
  return res.json();
}