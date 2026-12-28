// Pruebas de los 4 refinamientos del Sprint 1 (round 2):
//  (a) idempotencia bajo lock: dos runIdempotent concurrentes con la misma key
//      se serializan y solo una ejecuta work.
//  (b) CashShiftRepo.upsert actualiza un turno existente con la versión correcta.
//  (c) firma HMAC de devolución: firma válida pasa, cualquier manipulación falla.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createJsonTxnRunner } from '../../src/fase1/repos/json/txnRunner.ts';
import { createCashShiftRepo } from '../../src/fase1/repos/json/cashShiftRepo.ts';
import { _resetLocks } from '../../src/fase1/repos/json/lockfile.ts';
import { newId } from '../../src/fase1/ids.ts';
import { cents } from '../../src/fase1/money.ts';
import {
  signDevolucionAuthorization,
  verifyDevolucionAuthorization,
  InvalidAuthorizationError,
} from '../../src/fase1/devolucion-auth.ts';
import type { Id, TurnoCaja } from '../../src/fase1/types.ts';
import type { TenancyScope } from '../../src/fase1/repos/contracts.ts';

function mkDir(): string { return fs.mkdtempSync(path.join(os.tmpdir(), 'codia-fx2-')); }

function scope(): TenancyScope & { actor: Id; caja: Id } {
  return {
    empresa_id: newId(), sucursal_id: newId(), actor: newId(), caja: newId(),
  };
}

function mkTurno(s: ReturnType<typeof scope>, fondo = 50_000): TurnoCaja {
  return {
    id: newId(),
    caja_fisica_id: s.caja,
    empleado_id: s.actor,
    apertura_ts: new Date().toISOString() as TurnoCaja['apertura_ts'],
    fondo_inicial_centavos: cents(fondo),
    cierre_ts: null,
    efectivo_contado_centavos: null,
    diferencia_centavos: null,
    estado: 'abierto',
  };
}

test.beforeEach(() => _resetLocks());

// --- (a) idempotencia bajo lock ---

test('runIdempotent concurrente con la misma key: solo una ejecuta work', async () => {
  const dir = mkDir();
  const s = scope();
  const runner = createJsonTxnRunner({ dataDir: dir });
  const repo = createCashShiftRepo({ dataDir: dir });
  const turno = mkTurno(s);
  const key = `abrir-${turno.id}`;

  let workCalls = 0;
  const makeCall = () => runner.runIdempotent(s, s.actor, key, async (txn) => {
    workCalls += 1;
    // Micro delay para forzar interleaving si el lock no estuviera.
    await new Promise((r) => setTimeout(r, 5));
    await repo.upsert(txn, turno);
    txn.recordOperation(key, { entidad: 'turnos', id: turno.id });
    return turno;
  });

  const [r1, r2, r3] = await Promise.all([makeCall(), makeCall(), makeCall()]);
  // Las tres devuelven el mismo turno; work se ejecutó exactamente una vez.
  assert.equal(workCalls, 1, `workCalls=${workCalls}`);
  assert.equal(r1.id, turno.id);
  assert.equal(r2.id, turno.id);
  assert.equal(r3.id, turno.id);
});

// --- (b) upsert con versión correcta ---

test('CashShiftRepo.upsert actualiza turno existente sin ConflictError', async () => {
  const dir = mkDir();
  const s = scope();
  const runner = createJsonTxnRunner({ dataDir: dir });
  const repo = createCashShiftRepo({ dataDir: dir });
  const turno = mkTurno(s, 50_000);

  // Crear
  await runner.run(s, s.actor, async (txn) => repo.upsert(txn, turno));
  const t1 = await repo.get(s, turno.id);
  assert.equal(t1!.fondo_inicial_centavos, 50_000);

  // Actualizar (cambiar estado a cerrado): si upsert siguiera marcando como nuevo
  // esto lanzaría ConflictError en el WAL (version 1 ya existe).
  const turnoActualizado: TurnoCaja = {
    ...turno,
    estado: 'cerrado',
    cierre_ts: new Date().toISOString() as TurnoCaja['cierre_ts'],
    efectivo_contado_centavos: cents(55_000),
    diferencia_centavos: cents(5_000),
  };
  await runner.run(s, s.actor, async (txn) => repo.upsert(txn, turnoActualizado));
  const t2 = await repo.get(s, turno.id);
  assert.equal(t2!.estado, 'cerrado');
  assert.equal(t2!.efectivo_contado_centavos, 55_000);
});

// --- (c) firma HMAC de devolución ---

const SECRET = 'a'.repeat(64);  // 64 bytes de secreto para los tests

function withSecret<T>(fn: () => T): T {
  const prev = process.env.CODIA_DEVOLUCION_SECRET;
  process.env.CODIA_DEVOLUCION_SECRET = SECRET;
  try { return fn(); } finally {
    if (prev === undefined) delete process.env.CODIA_DEVOLUCION_SECRET;
    else process.env.CODIA_DEVOLUCION_SECRET = prev;
  }
}

test('firma válida pasa verificación', () => withSecret(() => {
  const empresa_id = newId();
  const auth = signDevolucionAuthorization({
    empresa_id, autorizador_id: 'admin1', pedido_id: 'ped1',
    pago_id_original: 'pg1', importe_max_centavos: 100_000,
  });
  assert.doesNotThrow(() => verifyDevolucionAuthorization({
    auth, empresa_id, pedido_id: 'ped1', pago_id_original: 'pg1',
    importe_solicitado_centavos: 80_000,
  }));
}));

test('firma inválida si cambia la empresa', () => withSecret(() => {
  const auth = signDevolucionAuthorization({
    empresa_id: 'e1', autorizador_id: 'admin1', pedido_id: 'ped1',
    pago_id_original: 'pg1', importe_max_centavos: 100_000,
  });
  assert.throws(() => verifyDevolucionAuthorization({
    auth, empresa_id: 'e2',  // ← distinta empresa
    pedido_id: 'ped1', pago_id_original: 'pg1', importe_solicitado_centavos: 80_000,
  }), InvalidAuthorizationError);
}));

test('firma inválida si se pisa el importe_max en el token', () => withSecret(() => {
  const empresa_id = 'e1';
  const auth = signDevolucionAuthorization({
    empresa_id, autorizador_id: 'admin1', pedido_id: 'ped1',
    pago_id_original: 'pg1', importe_max_centavos: 50_000,
  });
  // Manipulación del cliente intentando elevar el alcance.
  const tampered = { ...auth, importe_max_centavos: 999_999_999 };
  assert.throws(() => verifyDevolucionAuthorization({
    auth: tampered, empresa_id, pedido_id: 'ped1', pago_id_original: 'pg1',
    importe_solicitado_centavos: 100_000,
  }), InvalidAuthorizationError);
}));

test('firma inválida si se cambia el pedido', () => withSecret(() => {
  const empresa_id = 'e1';
  const auth = signDevolucionAuthorization({
    empresa_id, autorizador_id: 'admin1', pedido_id: 'ped1',
    pago_id_original: 'pg1', importe_max_centavos: 100_000,
  });
  assert.throws(() => verifyDevolucionAuthorization({
    auth, empresa_id, pedido_id: 'otro-pedido',  // ← pedido distinto al firmado
    pago_id_original: 'pg1', importe_solicitado_centavos: 80_000,
  }), InvalidAuthorizationError);
}));

test('firma caduca pasado el maxAge', () => withSecret(() => {
  const empresa_id = 'e1';
  // Firmamos con ts "antiguo"
  const fakeNow = () => new Date('2026-01-01T00:00:00Z');
  const auth = signDevolucionAuthorization({
    empresa_id, autorizador_id: 'admin1', pedido_id: 'ped1',
    pago_id_original: 'pg1', importe_max_centavos: 100_000,
  }, fakeNow);
  assert.throws(() => verifyDevolucionAuthorization({
    auth, empresa_id, pedido_id: 'ped1', pago_id_original: 'pg1',
    importe_solicitado_centavos: 50_000, maxAgeMs: 60_000,
  }, () => new Date('2026-01-01T01:00:00Z')), InvalidAuthorizationError);
}));

test('firma con secreto distinto falla', () => {
  // Firmar con un secreto
  const empresa_id = 'e1';
  const auth = withSecret(() => signDevolucionAuthorization({
    empresa_id, autorizador_id: 'admin1', pedido_id: 'ped1',
    pago_id_original: 'pg1', importe_max_centavos: 100_000,
  }));
  // Verificar con otro
  const prev = process.env.CODIA_DEVOLUCION_SECRET;
  process.env.CODIA_DEVOLUCION_SECRET = 'b'.repeat(64);
  try {
    assert.throws(() => verifyDevolucionAuthorization({
      auth, empresa_id, pedido_id: 'ped1', pago_id_original: 'pg1',
      importe_solicitado_centavos: 50_000,
    }), InvalidAuthorizationError);
  } finally {
    if (prev === undefined) delete process.env.CODIA_DEVOLUCION_SECRET;
    else process.env.CODIA_DEVOLUCION_SECRET = prev;
  }
});
