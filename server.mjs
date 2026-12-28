import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { statfs, stat, mkdtemp, readFile, rm } from 'node:fs/promises';
import { dirname, join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { findFiles, replyTo } from './core.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const python = join(root, 'voice', 'python', 'python.exe');
const voice = join(root, 'voice', 'en_GB-northern_english_male-medium.onnx');
async function speak(text, res) {
  if (!existsSync(python) || !existsSync(voice)) throw Error('Piper voice is unavailable');
  const dir = await mkdtemp(join(os.tmpdir(), 'nova-voice-'));
  try {
    const output = join(dir, 'speech.wav');
    await new Promise((resolve, reject) => {
      const proc = spawn(python, ['-m', 'piper', '--model', voice, '--output_file', output], { cwd: root, windowsHide: true });
      const timer = setTimeout(() => { proc.kill(); reject(Error('Voice generation timed out')); }, 60000);
      proc.on('error', e => { clearTimeout(timer); reject(e); });
      proc.on('close', code => { clearTimeout(timer); code === 0 ? resolve() : reject(Error('Voice generation failed')); });
      proc.stdin.on('error', () => {});
      proc.stdin.end(text.replace(/[\r\n]+/g, ' ') + '\n');
    });
    const wav = await readFile(output);
    res.writeHead(200, { 'Content-Type': 'audio/wav' }); res.end(wav);
  } finally { await rm(dir, { recursive: true, force: true }); }
}
mkdirSync(join(root, 'data'), { recursive: true });
const db = new DatabaseSync(join(root, 'data', 'nova.sqlite'));
db.exec(`CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, role TEXT, text TEXT, created TEXT);
CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY, text TEXT, created TEXT);
CREATE TABLE IF NOT EXISTS reminders(id INTEGER PRIMARY KEY, text TEXT, due TEXT, done INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);`);
const all = (table) => db.prepare('SELECT * FROM ' + table + ' ORDER BY id DESC').all();
const setting = (key, fallback = '') => db.prepare('SELECT value FROM settings WHERE key=?').get(key)?.value ?? fallback;
const putSetting = (key, value) => db.prepare('INSERT OR REPLACE INTO settings VALUES (?,?)').run(key, value);
const folder = () => setting('folder', os.homedir());
const saveMessage = (role, text) => db.prepare('INSERT INTO messages(role,text,created) VALUES (?,?,?)').run(role, text, new Date().toISOString());
const recentFiles = new Set();
function launch(command, args = []) {
  const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true });
  child.on('error', () => {}); child.unref();
}
const apps = { notepad: 'notepad.exe', calculator: 'calc.exe', explorer: 'explorer.exe' };
const staticFiles = { '/': 'index.html', '/app.js': 'app.js', '/style.css': 'style.css' };
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
async function body(req) {
  let text = '';
  for await (const chunk of req) { text += chunk; if (text.length > 16000) throw Error('Request too large'); }
  return text ? JSON.parse(text) : {};
}
function clean(value, max = 1000) { return String(value ?? '').trim().slice(0, max); }
function send(res, code, value) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(value));
}
function cpuSnapshot() {
  return os.cpus().reduce((a, c) => {
    a.idle += c.times.idle; a.total += Object.values(c.times).reduce((s, n) => s + n, 0); return a;
  }, { idle: 0, total: 0 });
}
let previousCpu = cpuSnapshot();
async function monitor() {
  const current = cpuSnapshot(), delta = current.total - previousCpu.total;
  const cpu = delta > 0 ? Math.round(100 * (1 - (current.idle - previousCpu.idle) / delta)) : 0;
  previousCpu = current;
  const disk = await statfs(root).catch(() => null);
  return { cpu: Math.max(0, Math.min(100, cpu)), memory: Math.round(100 * (1 - os.freemem() / os.totalmem())),
    memoryTotal: Math.round(os.totalmem() / 1073741824 * 10) / 10,
    diskFree: disk ? Math.round(disk.bavail * disk.bsize / 1073741824) : null, platform: os.platform() };
}
async function models() {
  try {
    const res = await fetch('http://127.0.0.1:11434/api/tags', { signal: AbortSignal.timeout(1500) });
    if (!res.ok) return [];
    return (await res.json()).models.map(m => m.name);
  } catch { return []; }
}
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && staticFiles[url.pathname]) {
      const file = join(root, 'public', staticFiles[url.pathname]);
      res.writeHead(200, { 'Content-Type': mime[extname(file)] }); res.end(readFileSync(file)); return;
    }
    const route = url.pathname;
    if (req.method === 'GET' && route === '/api/state') return send(res, 200, {
      messages: all('messages').reverse().slice(-100), notes: all('notes'), reminders: all('reminders'),
      folder: folder(), model: setting('model')
    });
    if (req.method === 'GET' && route === '/api/monitor') return send(res, 200, await monitor());
    if (req.method === 'GET' && route === '/api/models') return send(res, 200, await models());
    if (req.method !== 'POST') return send(res, 404, { error: 'Not found' });
    const data = await body(req);
    if (route === '/api/speak') return await speak(clean(data.text, 1500), res);
    if (route === '/api/chat') {
      const message = clean(data.message, 3000); if (!message) throw Error('Enter a message');
      const notes = all('notes').slice(0, 30);
      let answer = '';
      const model = setting('model');
      if (model) {
        try {
          const history = all('messages').reverse().slice(-12).map(m => ({ role: m.role, content: m.text }));
          const response = await fetch('http://127.0.0.1:11434/api/chat', { method: 'POST',
            headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(120000),
            body: JSON.stringify({ model, stream: false, messages: [
              { role: 'system', content: 'You are NOVA, a concise personal assistant. Saved notes: ' + notes.map(n => n.text).join('; ') },
              ...history, { role: 'user', content: message }
            ] }) });
          if (response.ok) answer = clean((await response.json()).message?.content, 12000);
        } catch { /* Offline commands remain available when the model is unavailable. */ }
      }
      if (!answer) answer = replyTo(message, notes);
      saveMessage('user', message); saveMessage('assistant', answer); return send(res, 200, { answer });
    }
    if (route === '/api/notes') {
      const text = clean(data.text, 1000); if (!text) throw Error('Enter a note');
      db.prepare('INSERT INTO notes(text,created) VALUES (?,?)').run(text, new Date().toISOString()); return send(res, 200, { ok: true });
    }
    if (route === '/api/reminders') {
      const text = clean(data.text, 200), due = clean(data.due, 40);
      if (!text || !Number.isFinite(Date.parse(due))) throw Error('Enter a reminder and date');
      db.prepare('INSERT INTO reminders(text,due) VALUES (?,?)').run(text, due); return send(res, 200, { ok: true });
    }
    if (route === '/api/reminders/done') {
      db.prepare('UPDATE reminders SET done=1 WHERE id=?').run(Number(data.id)); return send(res, 200, { ok: true });
    }
    if (route === '/api/settings') {
      if ('folder' in data) {
        const dir = resolve(clean(data.folder, 500)); if (!(await stat(dir)).isDirectory()) throw Error('Folder not found');
        putSetting('folder', dir); recentFiles.clear();
      }
      if ('model' in data) {
        const model = clean(data.model, 100);
        if (model && !(await models()).includes(model)) throw Error('Model is not installed in Ollama');
        putSetting('model', model);
      }
      return send(res, 200, { ok: true });
    }
    if (route === '/api/files') {
      const query = clean(data.query, 100); if (!query) throw Error('Enter a file name');
      const files = await findFiles(folder(), query); recentFiles.clear(); files.forEach(f => recentFiles.add(f.path));
      return send(res, 200, files);
    }
    if (route === '/api/open-file') {
      if (os.platform() !== 'win32' || !recentFiles.has(data.path)) throw Error('Select a search result first');
      launch('explorer.exe', [data.path]); return send(res, 200, { ok: true });
    }
    if (route === '/api/action') {
      if (os.platform() !== 'win32' || !Object.hasOwn(apps, data.action)) throw Error('Action unavailable');
      launch(apps[data.action]); return send(res, 200, { ok: true });
    }
    return send(res, 404, { error: 'Not found' });
  } catch (error) { send(res, 400, { error: error.message || 'Request failed' }); }
});
server.listen(Number(process.env.PORT || 5190), '127.0.0.1', () => console.log('NOVA is running at http://127.0.0.1:' + server.address().port));
