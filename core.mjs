import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

export function replyTo(message, notes = []) {
  const text = message.toLowerCase();
  if (/^(hi|hello|hey|হ্যালো|নমস্কার)[! .]*$/i.test(text)) return 'Hello! I’m NOVA. You can ask for help with notes, reminders, files or quick actions.';
  if (/time|সময়|সময়/.test(text)) return 'Local time is ' + new Date().toLocaleTimeString() + '.';
  if (/date|today|তারিখ/.test(text)) return 'Today is ' + new Date().toLocaleDateString() + '.';
  if (/remember|memory|মনে/.test(text)) return notes.length ? 'Your saved notes:\n' + notes.map(n => '• ' + n.text).join('\n') : 'No saved memories yet. Add a note in Memory.';
  if (/help|কী করতে|কি করতে/.test(text)) return 'Use Quick actions to open an app, Files to find a file, Reminders to schedule a task, or Memory to save a note. Enable a local model for open-ended chat.';
  return 'I’m in offline command mode. For open-ended answers, connect an installed local Ollama model in Settings. You can also use the tools in the sidebar.';
}

export async function findFiles(root, query, limit = 80) {
  const results = [];
  let visited = 0;
  async function walk(dir, depth) {
    if (depth > 4 || visited >= 5000 || results.length >= limit) return;
    let entries;
    try { entries = await readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (++visited > 5000 || results.length >= limit) break;
      if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await walk(path, depth + 1);
      else if (entry.isFile() && entry.name.toLowerCase().includes(query.toLowerCase())) {
        const info = await stat(path).catch(() => null);
        if (info) results.push({ name: entry.name, path, size: info.size });
      }
    }
  }
  await walk(root, 0);
  return results;
}
