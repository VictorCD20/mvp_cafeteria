// Prueba de reinicio multi-proceso real: un proceso aplica un cambio con
// TxnRunner y muere con SIGKILL antes de APPLIED; otro proceso arranca,
// ejecuta recoverPending y lee el estado completo.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { recoverPending } from '../../src/fase1/repos/json/wal.ts';
import { createCashShiftRepo } from '../../src/fase1/repos/json/cashShiftRepo.ts';
import { newId } from '../../src/fase1/ids.ts';
import type { TenancyScope } from '../../src/fase1/repos/contracts.ts';
import type { Id, TurnoCaja } from '../../src/fase1/types.ts';

const CHILD = path.join(process.cwd(), 'tests/fase1/_turno_child.ts');

function mkDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'codia-restart-'));
}

function runChild(dataDir: string, point: string, payload: unknown): { exitCode: number | null; signal: NodeJS.Signals | null; stderr: string } {
  const payloadPath = path.join(dataDir, '_payload.json');
  fs.writeFileSync(payloadPath, JSON.stringify(payload));
  const res = spawnSync(process.execPath, ['--no-warnings', CHILD, dataDir, point, payloadPath], {
    encoding: 'utf8', timeout: 10_000,
  });
  return { exitCode: res.status, signal: res.signal, stderr: res.stderr };
}

test('abrir turno + SIGKILL antes de APPLIED: otro proceso recupera y lo lee', async () => {
  const dir = mkDir();
  const scope: TenancyScope = { empresa_id: newId(), sucursal_id: newId() };
  const actor: Id = newId();
  const caja: Id = newId();
  const turnoId: Id = newId();
  const turno: TurnoCaja = {
    id: turnoId,
    caja_fisica_id: caja,
    empleado_id: actor,
    apertura_ts: new Date().toISOString() as TurnoCaja['apertura_ts'],
    fondo_inicial_centavos: 75_000 as TurnoCaja['fondo_inicial_centavos'],
    cierre_ts: null,
    efectivo_contado_centavos: null,
    diferencia_centavos: null,
    estado: 'abierto',
  };
  const opKey = `abrir-${turnoId}`;
  const payload = { scope, actor, turno, opKey };

  // 1) Proceso A: ejecuta y se mata ANTES de APPLIED. El marcador CRASHING at
  //    prueba que el crash ocurrió en el punto esperado (no en una excepción
  //    accidental ni en un exit 0).
  const r = runChild(dir, 'before_applied', payload);
  assert.notEqual(r.exitCode, 0, `exit 0: ${r.stderr}`);
  assert.ok(r.stderr.includes('CRASHING at before_applied'),
    `no crasheó en before_applied: exit=${r.exitCode} signal=${r.signal} stderr=${r.stderr}`);

  // 2) Proceso B (este test runner): arranca "en frío" y recupera.
  const rec = recoverPending(dir);
  assert.equal(rec.recovered, 1);

  // 3) El turno se puede leer completo.
  const repo = createCashShiftRepo({ dataDir: dir });
  const persistido = await repo.get(scope, turnoId);
  assert.ok(persistido, 'turno no se recuperó');
  assert.equal(persistido!.id, turnoId);
  assert.equal(persistido!.estado, 'abierto');
  assert.equal(persistido!.fondo_inicial_centavos, 75_000);

  // 4) operation_keys también quedó aplicado dentro de la misma transacción.
  const opKeys = JSON.parse(fs.readFileSync(
    path.join(dir, `empresas/${scope.empresa_id}/sucursales/${scope.sucursal_id}/operation_keys.json`),
    'utf8',
  )) as { value: Record<string, { entidad: string }> };
  assert.equal(opKeys.value[opKey].entidad, 'turnos');
});

test('reintento con misma operation_key tras recuperación devuelve lo previo', async () => {
  const dir = mkDir();
  const scope: TenancyScope = { empresa_id: newId(), sucursal_id: newId() };
  const actor: Id = newId();
  const turnoId: Id = newId();
  const turno: TurnoCaja = {
    id: turnoId,
    caja_fisica_id: newId(),
    empleado_id: actor,
    apertura_ts: new Date().toISOString() as TurnoCaja['apertura_ts'],
    fondo_inicial_centavos: 50_000 as TurnoCaja['fondo_inicial_centavos'],
    cierre_ts: null,
    efectivo_contado_centavos: null,
    diferencia_centavos: null,
    estado: 'abierto',
  };
  const opKey = `abrir-${turnoId}`;
  const payload = { scope, actor, turno, opKey };

  // Primer intento crashea tras COMMIT. Recovery aplica.
  const r1 = runChild(dir, 'between_commit_and_first_rename', payload);
  assert.notEqual(r1.exitCode, 0, `exit 0: ${r1.stderr}`);
  assert.ok(r1.stderr.includes('CRASHING at between_commit_and_first_rename'),
    `no crasheó en between_commit_and_first_rename: stderr=${r1.stderr}`);
  const rec = recoverPending(dir);
  assert.equal(rec.recovered, 1, `recovered=${rec.recovered} stderr del hijo: ${r1.stderr}`);

  // Segundo intento con misma opKey — otro proceso igual, SIN crash.
  const r2 = runChild(dir, 'none', { ...payload, turno: { ...turno, fondo_inicial_centavos: 999 } });
  assert.equal(r2.exitCode, 0, r2.stderr);

  // El turno sigue en el valor del primer intento.
  const repo = createCashShiftRepo({ dataDir: dir });
  const t = await repo.get(scope, turnoId);
  assert.equal(t!.fondo_inicial_centavos, 50_000);
});
