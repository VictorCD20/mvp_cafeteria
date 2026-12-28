// Pruebas de TxnRunner: idempotencia perpetua, audit dentro de la transacción,
// aislamiento inter-empresa y repo CashShift de ejemplo.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createJsonTxnRunner } from '../../src/fase1/repos/json/txnRunner.ts';
import { createCashShiftRepo } from '../../src/fase1/repos/json/cashShiftRepo.ts';
import { readVersioned } from '../../src/fase1/repos/json/store.ts';
import { newId } from '../../src/fase1/ids.ts';
import { cents } from '../../src/fase1/money.ts';
import { _resetLocks } from '../../src/fase1/repos/json/lockfile.ts';
import type { Id, TurnoCaja } from '../../src/fase1/types.ts';
import type { TenancyScope } from '../../src/fase1/repos/contracts.ts';

function mkDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'codia-txn-'));
}

function scope(): TenancyScope & { actor: Id; caja: Id } {
  return {
    empresa_id: newId(),
    sucursal_id: newId(),
    actor: newId(),
    caja: newId(),
  };
}

function mkTurno(s: ReturnType<typeof scope>): TurnoCaja {
  return {
    id: newId(),
    caja_fisica_id: s.caja,
    empleado_id: s.actor,
    apertura_ts: new Date().toISOString() as TurnoCaja['apertura_ts'],
    fondo_inicial_centavos: cents(50_000),
    cierre_ts: null,
    efectivo_contado_centavos: null,
    diferencia_centavos: null,
    estado: 'abierto',
  };
}

test.beforeEach(() => _resetLocks());

test('abrir turno persiste con operation_keys y audit en la misma transacción', async () => {
  const dir = mkDir();
  const s = scope();
  const runner = createJsonTxnRunner({ dataDir: dir });
  const repo = createCashShiftRepo({ dataDir: dir });

  const turno = mkTurno(s);
  const result = await runner.runIdempotent(s, s.actor, `abrir-${turno.id}`, async (txn) => {
    repo.upsert(txn, turno);
    txn.recordOperation(`abrir-${turno.id}`, { entidad: 'turnos', id: turno.id });
    txn.audit({
      empresa_id: s.empresa_id,
      actor_id: s.actor,
      entidad: 'turno_caja',
      entidad_id: turno.id,
      accion: 'abrir',
      payload: { fondo: 50_000 },
      motivo: null,
    });
    return turno;
  });

  assert.equal(result.id, turno.id);
  // operation_keys registra la entrada.
  const idx = readVersioned<Record<string, { entidad: string; id: string }>>(
    `empresas/${s.empresa_id}/sucursales/${s.sucursal_id}/operation_keys.json`,
    dir,
  );
  assert.ok(idx);
  assert.equal(idx.value[`abrir-${turno.id}`].entidad, 'turnos');
  // audit del mes vigente contiene la entrada.
  const month = new Date().toISOString().slice(0, 7);
  const audit = readVersioned<{ entries: Array<{ accion: string }> }>(
    `empresas/${s.empresa_id}/audit/${month}.json`,
    dir,
  );
  assert.ok(audit && audit.value.entries.some((e) => e.accion === 'abrir'));
});

test('idempotencia perpetua: segundo intento con misma operation_key devuelve lo previo sin duplicar', async () => {
  const dir = mkDir();
  const s = scope();
  const runner = createJsonTxnRunner({ dataDir: dir });
  const repo = createCashShiftRepo({ dataDir: dir });
  const turno = mkTurno(s);
  const key = `abrir-${turno.id}`;

  const r1 = await runner.runIdempotent(s, s.actor, key, async (txn) => {
    repo.upsert(txn, turno);
    txn.recordOperation(key, { entidad: 'turnos', id: turno.id });
    return turno;
  });

  // Segundo intento: aunque el trabajo intente aplicar otro turno, debe devolver el primero.
  const r2 = await runner.runIdempotent(s, s.actor, key, async (txn) => {
    repo.upsert(txn, { ...turno, fondo_inicial_centavos: cents(99_999_999) });
    txn.recordOperation(key, { entidad: 'turnos', id: turno.id });
    return { ...turno, fondo_inicial_centavos: cents(99_999_999) };
  });

  assert.equal((r1 as TurnoCaja).fondo_inicial_centavos, 50_000);
  assert.equal((r2 as TurnoCaja).fondo_inicial_centavos, 50_000);
  // Y en disco sigue el original.
  const rel = `empresas/${s.empresa_id}/sucursales/${s.sucursal_id}/turnos/${turno.id}.json`;
  const envv = readVersioned<TurnoCaja>(rel, dir);
  assert.equal(envv!.value.fondo_inicial_centavos, 50_000);
});

test('aislamiento inter-empresa: dos empresas no ven los turnos de la otra', async () => {
  const dir = mkDir();
  const runner = createJsonTxnRunner({ dataDir: dir });
  const repo = createCashShiftRepo({ dataDir: dir });

  const sA = scope();
  const sB = scope();  // IDs de empresa/sucursal distintos
  const tA = mkTurno(sA);
  const tB = mkTurno(sB);

  await runner.run(sA, sA.actor, async (txn) => repo.upsert(txn, tA));
  await runner.run(sB, sB.actor, async (txn) => repo.upsert(txn, tB));

  const foundInA = await repo.get(sA, tA.id);
  const spilloverFromB = await repo.get(sA, tB.id);
  const foundInB = await repo.get(sB, tB.id);
  const spilloverFromA = await repo.get(sB, tA.id);

  assert.ok(foundInA && foundInA.id === tA.id);
  assert.ok(foundInB && foundInB.id === tB.id);
  assert.equal(spilloverFromB, null, 'empresa A no debería ver turno de B');
  assert.equal(spilloverFromA, null, 'empresa B no debería ver turno de A');
});
