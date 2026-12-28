// Pruebas del WAL (Gate A.2.1 §5.7).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import {
  commitAtomic,
  recoverPending,
  crashAt,
  InjectedCrash,
  ConflictError,
  type CrashPoint,
} from '../../src/fase1/repos/json/wal.ts';
import { _resetLocks } from '../../src/fase1/repos/json/lockfile.ts';

function mkDataDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'codia-wal-'));
}

function read(dir: string, rel: string): string | null {
  try { return fs.readFileSync(path.join(dir, rel), 'utf8'); } catch { return null; }
}

function envelope(version: number, payload: unknown): string {
  return JSON.stringify({ version, data: payload });
}

function walDirs(dir: string): string[] {
  const root = path.join(dir, '_meta/wal');
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root);
}

test.beforeEach(() => _resetLocks());

test('commitAtomic escribe uno y varios archivos de modo atómico', async () => {
  const dir = mkDataDir();
  await commitAtomic([
    { relPath: 'a.json', from_version: null, to_version: 1, content: envelope(1, { a: 1 }) },
    { relPath: 'sub/b.json', from_version: null, to_version: 1, content: envelope(1, { b: 2 }) },
  ], { dataDir: dir });

  assert.ok(read(dir, 'a.json'));
  assert.ok(read(dir, 'sub/b.json'));
  assert.deepEqual(walDirs(dir), []); // cleanup
});

test('conflicto de versión aborta sin tocar el árbol vivo', async () => {
  const dir = mkDataDir();
  await commitAtomic([
    { relPath: 'a.json', from_version: null, to_version: 1, content: envelope(1, { a: 1 }) },
  ], { dataDir: dir });

  await assert.rejects(
    commitAtomic([
      { relPath: 'a.json', from_version: 99, to_version: 100, content: envelope(100, { a: 99 }) },
    ], { dataDir: dir }),
    (e: Error) => e instanceof ConflictError,
  );

  const raw = read(dir, 'a.json')!;
  assert.equal(JSON.parse(raw).version, 1);
});

async function runCrash(point: CrashPoint) {
  const dir = mkDataDir();
  await assert.rejects(
    commitAtomic([
      { relPath: 'x.json', from_version: null, to_version: 1, content: envelope(1, { x: 1 }) },
      { relPath: 'y.json', from_version: null, to_version: 1, content: envelope(1, { y: 2 }) },
    ], { dataDir: dir, crashHook: crashAt(point) }),
    (e: Error) => e instanceof InjectedCrash && e.point === point,
  );
  return dir;
}

test('crash en PREPARE antes de intent.json completo: árbol vivo intacto, wal/ se barre', async () => {
  const dir = await runCrash('after_intent_partial');
  assert.equal(read(dir, 'x.json'), null);
  assert.equal(read(dir, 'y.json'), null);
  const r = recoverPending(dir);
  assert.equal(r.recovered, 0);
  assert.ok(r.discarded >= 1);
  assert.deepEqual(walDirs(dir), []);
});

test('crash tras intent.json pero antes de COMMIT: árbol vivo intacto', async () => {
  const dir = await runCrash('before_commit');
  assert.equal(read(dir, 'x.json'), null);
  assert.equal(read(dir, 'y.json'), null);
  const r = recoverPending(dir);
  assert.equal(r.recovered, 0);
  assert.ok(r.discarded >= 1);
});

test('crash entre COMMIT y primer rename: recuperación completa el APPLY', async () => {
  const dir = await runCrash('between_commit_and_first_rename');
  assert.equal(read(dir, 'x.json'), null);
  assert.equal(read(dir, 'y.json'), null);
  const r = recoverPending(dir);
  assert.equal(r.recovered, 1);
  assert.equal(JSON.parse(read(dir, 'x.json')!).version, 1);
  assert.equal(JSON.parse(read(dir, 'y.json')!).version, 1);
  assert.deepEqual(walDirs(dir), []);
});

test('crash a mitad de los renames: recuperación idempotente termina el APPLY', async () => {
  const dir = await runCrash('between_renames');
  // Al menos un archivo pudo haberse aplicado; la recuperación completa el resto.
  const r = recoverPending(dir);
  assert.ok(r.recovered === 1 || r.recovered === 0);
  assert.equal(JSON.parse(read(dir, 'x.json')!).version, 1);
  assert.equal(JSON.parse(read(dir, 'y.json')!).version, 1);
});

test('crash antes de APPLIED: recuperación detecta estado final y marca APPLIED', async () => {
  const dir = await runCrash('before_applied');
  assert.equal(JSON.parse(read(dir, 'x.json')!).version, 1);
  assert.equal(JSON.parse(read(dir, 'y.json')!).version, 1);
  const r = recoverPending(dir);
  assert.equal(r.recovered, 1);
});

test('crash tras APPLIED: recuperación solo limpia wal/', async () => {
  const dir = await runCrash('after_applied');
  assert.equal(JSON.parse(read(dir, 'x.json')!).version, 1);
  assert.equal(JSON.parse(read(dir, 'y.json')!).version, 1);
  const r = recoverPending(dir);
  assert.equal(r.recovered, 0);
  assert.deepEqual(walDirs(dir), []);
});

test('idempotencia: aplicar el mismo contenido por sha256 no duplica trabajo', async () => {
  const dir = mkDataDir();
  const writes = [
    { relPath: 'z.json', from_version: null, to_version: 1, content: envelope(1, { z: 1 }) },
  ];
  await commitAtomic(writes, { dataDir: dir });
  // Simular que llega una recuperación de un WAL con el mismo sha256 ya aplicado:
  // forzamos un WAL "manual" que apunta al mismo estado y verificamos que recovery no falla.
  const fakeOp = '00000000-0000-0000-0000-000000000000';
  const walDir = path.join(dir, '_meta/wal', fakeOp);
  fs.mkdirSync(path.join(walDir, 'stage'), { recursive: true });
  fs.writeFileSync(path.join(walDir, 'stage', 'zhash'), envelope(1, { z: 1 }));
  const intent = {
    op_id: fakeOp,
    created_at: new Date().toISOString(),
    dataDir: dir,
    entries: [{
      relPath: 'z.json',
      from_version: 0,
      to_version: 1,
      content: envelope(1, { z: 1 }),
      path_hash: 'zhash',
      sha256_destino: createHash('sha256').update(envelope(1, { z: 1 })).digest('hex'),
    }],
  };
  fs.writeFileSync(path.join(walDir, 'intent.json'), JSON.stringify(intent));
  fs.writeFileSync(path.join(walDir, 'COMMIT'), '');
  const r = recoverPending(dir);
  assert.equal(r.recovered, 1);
  assert.equal(JSON.parse(read(dir, 'z.json')!).version, 1);
});
