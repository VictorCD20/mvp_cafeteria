// Pruebas de las tres correcciones del slice 3:
//  (1) lockfile: timeout no deja un lock fantasma en la cola.
//  (2) WAL: recovery con stage ausente y destino que no matchea sha → corrupción.
//  (3) permisos: devolución requiere autorización firmada y turno propio.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { acquire, _resetLocks, LockTimeoutError } from '../../src/fase1/repos/json/lockfile.ts';
import { commitAtomic, recoverPending, WalCorruptionError } from '../../src/fase1/repos/json/wal.ts';
import {
  assertDevolucionPolicy,
  AuthorizationRequiredError,
  PermissionDeniedError,
  type DevolucionAuthorization,
} from '../../src/fase1/permissions.ts';
import { newId } from '../../src/fase1/ids.ts';

function mkDir(): string { return fs.mkdtempSync(path.join(os.tmpdir(), 'codia-fix-')); }
function envelope(v: number, data: unknown): string { return JSON.stringify({ version: v, data }); }

test.beforeEach(() => _resetLocks());

// --- (1) lockfile ---

test('lockfile: tras timeout de waiter, un release no le entrega el lock', async () => {
  const dir = mkDir();
  const target = path.join(dir, 'x.json');

  // Holder1 tiene lock exclusivo.
  const hA = await acquire(dir, target, 'op-A', 'exclusive');

  // Holder2 pide exclusivo con timeout corto → debería rechazar.
  await assert.rejects(acquire(dir, target, 'op-B', 'exclusive', 50), LockTimeoutError);

  // Release de op-A deja el lock libre; adquirible por un tercero sin bloqueo.
  hA.release();
  const hC = await acquire(dir, target, 'op-C', 'exclusive', 100);

  // op-B nunca recibió el lock (su waiter quedó marcado settled por timeout y
  // se descartó en el siguiente drain). op-C es el único holder.
  //
  // Un nuevo waiter con timeout corto rechaza normalmente (op-C sigue en posesión).
  await assert.rejects(acquire(dir, target, 'op-D', 'exclusive', 50), LockTimeoutError);
  hC.release();
});

// --- (2) WAL corruption ---

test('wal: recovery con stage ausente y destino incorrecto reporta WalCorruptionError', async () => {
  const dir = mkDir();
  const relPath = 'corrupt/a.json';

  // 1. Primera transacción honesta.
  await commitAtomic([{ relPath, from_version: null, to_version: 1, content: envelope(1, { ok: true }) }], { dataDir: dir });

  // 2. Simular transacción que crasheó tras COMMIT pero antes de APPLY,
  //    y además alguien borró el stage o lo pisó el disco.
  //    Para construirlo manualmente, forzamos un commit y luego:
  //    - creamos un WAL con intent que apunta a un sha_destino nuevo,
  //    - marcamos COMMIT pero NO escribimos stage,
  //    - dejamos el destino con el contenido viejo (hash no coincide).
  const walRoot = path.join(dir, '_meta/wal');
  const txnDir = path.join(walRoot, 'mock-txn-01');
  fs.mkdirSync(path.join(txnDir, 'stage'), { recursive: true });

  const nuevoContenido = envelope(2, { ok: false });
  const sha256 = (s: string): string => createHash('sha256').update(s).digest('hex');
  const intent = {
    op_id: 'mock-txn-01',
    created_at: new Date().toISOString(),
    entries: [{
      relPath,
      path_hash: 'ffff',
      from_version: 1,
      to_version: 2,
      sha256_destino: sha256(nuevoContenido),
    }],
  };
  fs.writeFileSync(path.join(txnDir, 'intent.json'), JSON.stringify(intent));
  fs.writeFileSync(path.join(txnDir, 'COMMIT'), '');
  // Intencional: NO escribimos stage/ffff y el destino sigue en v1 (sha != sha_destino)

  // La recuperación debe detectar corrupción y rechazar.
  assert.throws(() => recoverPending(dir), WalCorruptionError);
});

test('wal: recovery con stage ausente pero destino ya aplicado (sha coincide) es OK', async () => {
  const dir = mkDir();
  const relPath = 'ok/a.json';
  await commitAtomic([{ relPath, from_version: null, to_version: 1, content: envelope(1, { ok: true }) }], { dataDir: dir });

  const sha256 = (s: string): string => createHash('sha256').update(s).digest('hex');
  const target = envelope(1, { ok: true });
  const walRoot = path.join(dir, '_meta/wal');
  const txnDir = path.join(walRoot, 'mock-txn-02');
  fs.mkdirSync(path.join(txnDir, 'stage'), { recursive: true });
  const intent = {
    op_id: 'mock-txn-02',
    created_at: new Date().toISOString(),
    entries: [{ relPath, path_hash: 'eeee', from_version: null, to_version: 1, sha256_destino: sha256(target) }],
  };
  fs.writeFileSync(path.join(txnDir, 'intent.json'), JSON.stringify(intent));
  fs.writeFileSync(path.join(txnDir, 'COMMIT'), '');

  // Destino ya tiene el contenido correcto → recovery lo considera aplicado; limpia wal/.
  const rec = recoverPending(dir);
  assert.equal(rec.recovered, 1);
  assert.ok(!fs.existsSync(txnDir));
});

// --- (3) devolución ---

test('permisos: caja sin autorización no puede aplicar devolución', () => {
  assert.throws(() =>
    assertDevolucionPolicy({
      actor_rol: 'caja',
      actor_id: 'u1',
      turno_empleado_id: 'u1',
      importe_centavos: 10_000,
      authorization: null,
    }),
    AuthorizationRequiredError,
  );
});

test('permisos: caja con autorización insuficiente en importe es rechazada', () => {
  const auth: DevolucionAuthorization = {
    autorizador_id: 'admin1', pedido_id: 'p', pago_id_original: 'pg',
    importe_max_centavos: 5_000, ts: new Date().toISOString(), signature: 'sig',
  };
  assert.throws(() =>
    assertDevolucionPolicy({
      actor_rol: 'caja', actor_id: 'u1', turno_empleado_id: 'u1',
      importe_centavos: 10_000, authorization: auth,
    }),
    AuthorizationRequiredError,
  );
});

test('permisos: caja operando turno ajeno es rechazada aunque haya autorización', () => {
  const auth: DevolucionAuthorization = {
    autorizador_id: 'admin1', pedido_id: 'p', pago_id_original: 'pg',
    importe_max_centavos: 100_000, ts: new Date().toISOString(), signature: 'sig',
  };
  assert.throws(() =>
    assertDevolucionPolicy({
      actor_rol: 'caja', actor_id: 'u1', turno_empleado_id: 'otro-empleado',
      importe_centavos: 10_000, authorization: auth,
    }),
    AuthorizationRequiredError,
  );
});

test('permisos: caja con autorización válida y turno propio aplica', () => {
  const auth: DevolucionAuthorization = {
    autorizador_id: 'admin1', pedido_id: 'p', pago_id_original: 'pg',
    importe_max_centavos: 100_000, ts: new Date().toISOString(), signature: 'sig',
  };
  assert.doesNotThrow(() =>
    assertDevolucionPolicy({
      actor_rol: 'caja', actor_id: 'u1', turno_empleado_id: 'u1',
      importe_centavos: 10_000, authorization: auth,
    }),
  );
});

test('permisos: admin sobre su propio turno no requiere autorización', () => {
  assert.doesNotThrow(() =>
    assertDevolucionPolicy({
      actor_rol: 'administrador', actor_id: 'a1', turno_empleado_id: 'a1',
      importe_centavos: 10_000, authorization: null,
    }),
  );
});

test('permisos: admin sobre turno ajeno sin autorización escrita es rechazada', () => {
  assert.throws(() =>
    assertDevolucionPolicy({
      actor_rol: 'administrador', actor_id: 'a1', turno_empleado_id: 'otro',
      importe_centavos: 10_000, authorization: null,
    }),
    AuthorizationRequiredError,
  );
});

test('permisos: mesero NO puede aplicar devolución (PermissionDenied antes de la política)', () => {
  assert.throws(() =>
    assertDevolucionPolicy({
      actor_rol: 'mesero', actor_id: 'u1', turno_empleado_id: 'u1',
      importe_centavos: 10_000, authorization: null,
    }),
    PermissionDeniedError,
  );
  // Evita warning de import no usado
  void newId;
});
