// Pruebas de interrupción REAL: el subproceso muere con SIGKILL
// en cada punto del protocolo del WAL; la recuperación se ejecuta
// en un proceso distinto que no comparte memoria con el que crasheó.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { recoverPending, type CrashPoint } from '../../src/fase1/repos/json/wal.ts';

function mkDataDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'codia-wal-crash-'));
}

function read(dir: string, rel: string): string | null {
  try { return fs.readFileSync(path.join(dir, rel), 'utf8'); } catch { return null; }
}

function walDirs(dir: string): string[] {
  const root = path.join(dir, '_meta/wal');
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root);
}

const CHILD = path.join(process.cwd(), 'tests/fase1/_wal_child.ts');

function runChildCrash(dataDir: string, point: CrashPoint | 'none', tag: string): { exitCode: number | null; signal: NodeJS.Signals | null; stderr: string } {
  const res = spawnSync(process.execPath, ['--test-reporter=spec', '--no-warnings', CHILD, dataDir, point, tag], {
    encoding: 'utf8',
    timeout: 10_000,
  });
  return { exitCode: res.status, signal: res.signal, stderr: res.stderr };
}

// Puntos que producen un crash real (no "antes de crear el WAL", que no deja rastro).
const POINTS_WITH_RECOVERY: CrashPoint[] = [
  'between_commit_and_first_rename',
  'between_renames',
  'before_applied',
];

const POINTS_DISCARDED: CrashPoint[] = [
  'after_intent_partial',
  'after_intent',
  'before_commit',
];

/** Verifica que el hijo crasheó EN el punto esperado, no en cualquier otro lado.
 *  La prueba del punto es el marcador `CRASHING at <point>` que el runner emite
 *  justo antes de SIGKILL. Un exit 0, o la ausencia del marcador, invalida el test. */
function assertCrashedAt(r: { exitCode: number | null; signal: NodeJS.Signals | null; stderr: string }, point: string): void {
  assert.notEqual(r.exitCode, 0, `el hijo terminó con exit 0, no crasheó. stderr=${r.stderr}`);
  assert.ok(
    r.stderr.includes(`CRASHING at ${point}`),
    `el hijo no reportó crash en el punto esperado "${point}". exit=${r.exitCode} signal=${r.signal} stderr=${r.stderr}`,
  );
}

for (const point of POINTS_DISCARDED) {
  test(`crash REAL (SIGKILL) en ${point}: nada vivo, wal/ se barre en otro proceso`, () => {
    const dir = mkDataDir();
    const r = runChildCrash(dir, point, point);
    assertCrashedAt(r, point);
    // El árbol vivo no debe tener los archivos de la transacción.
    assert.equal(read(dir, `txn-${point}-a.json`), null);
    assert.equal(read(dir, `txn-${point}-b.json`), null);
    assert.equal(read(dir, `txn-${point}-c.json`), null);
    // Recuperación en proceso distinto (este mismo test runner) no aplica nada.
    const rec = recoverPending(dir);
    assert.equal(rec.recovered, 0);
    assert.ok(rec.discarded >= 0);
    assert.deepEqual(walDirs(dir), []);
  });
}

for (const point of POINTS_WITH_RECOVERY) {
  test(`crash REAL (SIGKILL) en ${point}: recuperación en otro proceso aplica la transacción`, () => {
    const dir = mkDataDir();
    const r = runChildCrash(dir, point, point);
    assertCrashedAt(r, point);
    // Puede que algún rename ya haya ocurrido o no (depende del punto).
    // La recuperación debe dejar los tres archivos en versión 1.
    const rec = recoverPending(dir);
    assert.equal(rec.recovered, 1, `esperaba 1 wal recuperado, hubo ${rec.recovered}`);
    for (const which of ['a', 'b', 'c']) {
      const raw = read(dir, `txn-${point}-${which}.json`);
      assert.ok(raw, `falta archivo ${which} tras recuperación`);
      assert.equal(JSON.parse(raw).version, 1);
    }
    assert.deepEqual(walDirs(dir), []);
  });
}

test('sin crash (control): el hijo escribe y sale con 0, no queda wal/ pendiente', () => {
  const dir = mkDataDir();
  const r = runChildCrash(dir, 'none', 'ok');
  assert.equal(r.exitCode, 0, r.stderr);
  for (const which of ['a', 'b', 'c']) {
    const raw = read(dir, `txn-ok-${which}.json`);
    assert.ok(raw);
    assert.equal(JSON.parse(raw).version, 1);
  }
  assert.deepEqual(walDirs(dir), []);
});

test('segundo proceso tras recuperación es idempotente: no vuelve a recuperar', () => {
  const dir = mkDataDir();
  runChildCrash(dir, 'between_commit_and_first_rename', 'idem');
  const rec1 = recoverPending(dir);
  assert.equal(rec1.recovered, 1);
  const rec2 = recoverPending(dir);
  assert.equal(rec2.recovered, 0);
  assert.equal(rec2.discarded, 0);
});
