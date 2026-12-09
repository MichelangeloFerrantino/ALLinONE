import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  exportJsonBackup,
  exportSqliteBackup,
  getSqliteBackupInfo,
  importJsonBackup,
  importSqliteBackup,
} from './db/backup.js';
import { DEFAULT_DB_PATH, getDb } from './db/db.js';
import { initSchema } from './db/schema.js';
import {
  create_exercise_log,
  create_workout_session,
  create_workout_template,
  delete_exercise_log,
  delete_workout_session,
  delete_workout_template,
  get_exercise_log,
  get_workout_session,
  get_workout_template,
  list_exercise_logs,
  list_workout_sessions_by_date,
  list_workout_sessions_by_range,
  list_workout_templates,
  update_exercise_log,
  update_workout_session,
  update_workout_template,
} from './modules/gym/gymStore.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const SRC_DIR = path.join(ROOT_DIR, 'src');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function sendJson(res, statusCode, data) {
  const payload = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

async function readBodyBuffer(req, maxBytes = 25 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      throw new Error('Payload troppo grande.');
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJsonBody(req) {
  const buf = await readBodyBuffer(req);
  if (buf.length === 0) return {};
  return JSON.parse(buf.toString('utf8'));
}

function resolveSafePath(baseDir, requestPath) {
  const normalized = path.normalize(requestPath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(baseDir, normalized);
  if (!fullPath.startsWith(baseDir + path.sep) && fullPath !== baseDir) {
    return null;
  }
  return fullPath;
}

async function serveStaticFile(res, filePath) {
  try {
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) return false;
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const content = await fs.readFile(filePath);
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-store',
    });
    res.end(content);
    return true;
  } catch {
    return false;
  }
}

function getExerciseHistory(exerciseId) {
  const sessions = list_workout_sessions_by_range('0000-01-01', '9999-12-31');
  const history = [];
  for (const session of sessions) {
    const exercises = session?.workout_templates?.exercises ?? [];
    for (const ex of exercises) {
      if (ex.id_execise === exerciseId) {
        history.push({
          sessionId: session.id,
          date: session.date,
          weight: ex.weight,
          set: ex.set,
          reps: ex.reps,
        });
      }
    }
  }
  return history;
}

async function handleApi(req, res, url) {
  const { pathname, searchParams } = url;
  const method = req.method;

  if (method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, dbPath: DEFAULT_DB_PATH });
  }

  // Templates
  if (pathname === '/api/templates' && method === 'GET') {
    return sendJson(res, 200, list_workout_templates());
  }
  if (pathname === '/api/templates' && method === 'POST') {
    const body = await readJsonBody(req);
    return sendJson(res, 201, create_workout_template(body));
  }
  const tplMatch = pathname.match(/^\/api\/templates\/([^/]+)$/);
  if (tplMatch) {
    const id = decodeURIComponent(tplMatch[1]);
    if (method === 'GET') {
      const tpl = get_workout_template(id);
      return tpl ? sendJson(res, 200, tpl) : sendJson(res, 404, { error: 'Scheda non trovata' });
    }
    if (method === 'PUT') {
      const body = await readJsonBody(req);
      const updated = update_workout_template(id, body);
      return updated ? sendJson(res, 200, updated) : sendJson(res, 404, { error: 'Scheda non trovata' });
    }
    if (method === 'DELETE') {
      const removed = delete_workout_template(id);
      return removed ? sendJson(res, 200, { deleted: true }) : sendJson(res, 404, { error: 'Scheda non trovata' });
    }
  }

  // Exercises
  if (pathname === '/api/exercises' && method === 'GET') {
    return sendJson(res, 200, list_exercise_logs());
  }
  if (pathname === '/api/exercises' && method === 'POST') {
    const body = await readJsonBody(req);
    return sendJson(res, 201, create_exercise_log(body));
  }
  const exHistMatch = pathname.match(/^\/api\/exercises\/([^/]+)\/history$/);
  if (exHistMatch && method === 'GET') {
    const id = decodeURIComponent(exHistMatch[1]);
    return sendJson(res, 200, getExerciseHistory(id));
  }
  const exMatch = pathname.match(/^\/api\/exercises\/([^/]+)$/);
  if (exMatch) {
    const id = decodeURIComponent(exMatch[1]);
    if (method === 'GET') {
      const ex = get_exercise_log(id);
      return ex ? sendJson(res, 200, ex) : sendJson(res, 404, { error: 'Esercizio non trovato' });
    }
    if (method === 'PUT') {
      const body = await readJsonBody(req);
      const updated = update_exercise_log(id, body);
      return updated ? sendJson(res, 200, updated) : sendJson(res, 404, { error: 'Esercizio non trovato' });
    }
    if (method === 'DELETE') {
      const removed = delete_exercise_log(id);
      return removed ? sendJson(res, 200, { deleted: true }) : sendJson(res, 404, { error: 'Esercizio non trovato' });
    }
  }

  // Sessions
  if (pathname === '/api/sessions' && method === 'GET') {
    const date = searchParams.get('date');
    if (date) {
      return sendJson(res, 200, list_workout_sessions_by_date(date));
    }
    const from = searchParams.get('from') || '0000-01-01';
    const to = searchParams.get('to') || '9999-12-31';
    return sendJson(res, 200, list_workout_sessions_by_range(from, to));
  }
  if (pathname === '/api/sessions' && method === 'POST') {
    const body = await readJsonBody(req);
    return sendJson(res, 201, create_workout_session(body));
  }
  const sesMatch = pathname.match(/^\/api\/sessions\/([^/]+)$/);
  if (sesMatch) {
    const id = decodeURIComponent(sesMatch[1]);
    if (method === 'GET') {
      const ses = get_workout_session(id);
      return ses ? sendJson(res, 200, ses) : sendJson(res, 404, { error: 'Sessione non trovata' });
    }
    if (method === 'PUT') {
      const body = await readJsonBody(req);
      const updated = update_workout_session(id, body);
      return updated ? sendJson(res, 200, updated) : sendJson(res, 404, { error: 'Sessione non trovata' });
    }
    if (method === 'DELETE') {
      const removed = delete_workout_session(id);
      return removed ? sendJson(res, 200, { deleted: true }) : sendJson(res, 404, { error: 'Sessione non trovata' });
    }
  }

  // Backup
  if (pathname === '/api/backup/info' && method === 'GET') {
    return sendJson(res, 200, getSqliteBackupInfo());
  }
  if (pathname === '/api/backup/json' && method === 'GET') {
    return sendJson(res, 200, exportJsonBackup());
  }
  if (pathname === '/api/backup/json/import' && method === 'POST') {
    const body = await readJsonBody(req);
    const payload = body.backup !== undefined ? body.backup : body;
    const mode = body.mode === 'merge' ? 'merge' : 'replace';
    return sendJson(res, 200, importJsonBackup(payload, { mode }));
  }
  if (pathname === '/api/backup/sqlite' && method === 'GET') {
    const tempFile = path.join(os.tmpdir(), `allinone-export-${Date.now()}.sqlite`);
    try {
      await exportSqliteBackup(tempFile);
      const buffer = await fs.readFile(tempFile);
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="allinone-backup-${new Date().toISOString().slice(0, 10)}.sqlite"`,
      });
      res.end(buffer);
      return;
    } finally {
      await fs.rm(tempFile, { force: true });
    }
  }
  if (pathname === '/api/backup/sqlite/import' && method === 'POST') {
    const buf = await readBodyBuffer(req);
    const tempFile = path.join(os.tmpdir(), `allinone-import-${Date.now()}.sqlite`);
    try {
      await fs.writeFile(tempFile, buf);
      const result = await importSqliteBackup(tempFile);
      return sendJson(res, 200, result);
    } finally {
      await fs.rm(tempFile, { force: true });
    }
  }

  return sendJson(res, 404, { error: 'Endpoint API non trovato' });
}

export function createAppServer() {
  const db = getDb();
  initSchema(db);

  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const { pathname } = url;

      if (pathname.startsWith('/api/')) {
        await handleApi(req, res, url);
        return;
      }

      if (pathname.startsWith('/src/')) {
        const rel = pathname.slice('/src/'.length);
        const filePath = resolveSafePath(SRC_DIR, rel);
        if (filePath && (await serveStaticFile(res, filePath))) return;
      } else {
        const rel = pathname === '/' ? 'index.html' : pathname.slice(1);
        const filePath = resolveSafePath(PUBLIC_DIR, rel);
        if (filePath && (await serveStaticFile(res, filePath))) return;
      }

      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Risorsa non trovata');
    } catch (err) {
      sendJson(res, 400, { error: err?.message || 'Errore interno del server' });
    }
  });
}

export function startServer(port = Number(process.env.PORT || 3000)) {
  const server = createAppServer();
  return new Promise((resolve) => {
    server.listen(port, () => {
      console.log(`ALLinONE attivo su http://localhost:${server.address().port}`);
      resolve(server);
    });
  });
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  startServer();
}
