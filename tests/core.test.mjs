import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { replyTo, findFiles } from '../core.mjs';

test('offline memory response uses saved notes', () => {
  assert.match(replyTo('remember', [{ text: 'Study at 7' }]), /Study at 7/);
  assert.match(replyTo('help'), /Quick actions/);
});
test('file search finds names in nested folders', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'nova-test-'));
  try {
    await mkdir(join(dir, 'notes'));
    await writeFile(join(dir, 'notes', 'biology.txt'), 'Example');
    assert.equal((await findFiles(dir, 'biology')).length, 1);
    assert.equal((await findFiles(dir, 'missing')).length, 0);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
