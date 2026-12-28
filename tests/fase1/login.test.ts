// Login integrado: autenticación, lockout por intentos fallidos, revocación
// de sesión al desactivar o cambiar rol de un empleado.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createJsonRepos } from '../../src/fase1/repos/json/index.ts';
import { commitAtomic } from '../../src/fase1/repos/json/wal.ts';
import { encodeEnvelope } from '../../src/fase1/repos/json/store.ts';
import { _resetLocks } from '../../src/fase1/repos/json/lockfile.ts';
import { USER_LOCKOUT } from '../../src/fase1/repos/json/userRepo.ts';
import { hashPin } from '../../src/fase1/auth/pin.ts';
import { loginUser, LoginError } from '../../src/fase1/auth/login.ts';
import { authorizeRequest, SessionRevokedError } from '../../src/fase1/auth/authorize.ts';
import { newId } from '../../src/fase1/ids.ts';
import type { Id, Usuario, Empresa, Sucursal, IsoDateTime } from '../../src/fase1/types.ts';
import type { TenancyScope } from '../../src/fase1/repos/contracts.ts';

const SESSION_SECRET = 'a'.repeat(64);

function withEnv<T>(env: Record<string, string>, fn: () => T | Promise<T>): T | Promise<T> {
  const prev: Record<string, string | undefined> = {};
  for (const k of Object.keys(env)) { prev[k] = process.env[k]; process.env[k] = env[k]; }
  const done = () => {
    for (const k of Object.keys(prev)) {
      if (prev[k] === undefined) delete process.env[k];
      else process.env[k] = prev[k]!;
    }
  };
  try {
    const out = fn();
    if (out && typeof (out as Promise<T>).finally === 'function') return (out as Promise<T>).finally(done);
    done();
    return out;
  } catch (e) { done(); throw e; }
}

async function setupFixture(): Promise<{ dir: string; scope: TenancyScope; userId: Id }> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codia-login-'));
  const empresa_id = newId();
  const sucursal_id = newId();
  const user_id = newId();

  const empresa: Empresa = { id: empresa_id, nombre: 'Demo', zona_horaria: 'America/Mexico_City', created_at: new Date().toISOString() as IsoDateTime };
  const sucursal: Sucursal = { id: sucursal_id, empresa_id, nombre: 'Matriz', activa: true };
  const user: Usuario = {
    id: user_id, empresa_id, sucursal_id, rol: 'caja', nombre: 'Test', login: 'caja',
    pin_hash: hashPin('1234'), activo: true, created_at: new Date().toISOString() as IsoDateTime,
    rol_rev: 1, fallos_consecutivos: 0, bloqueado_hasta: null,
  };

  const env = <T,>(rel: string, v: T) => ({ relPath: rel, from_version: null as null, to_version: 1, content: encodeEnvelope(v, 1) });
  await commitAtomic([
    env(`empresas/${empresa_id}.json`, { id: empresa_id }),
    env(`empresas/${empresa_id}/_root.json`, empresa),
    env(`empresas/${empresa_id}/sucursales/${sucursal_id}.json`, sucursal),
    env(`empresas/${empresa_id}/sucursales/${sucursal_id}/usuarios/${user_id}.json`, user),
  ], { dataDir: dir });

  return { dir, scope: { empresa_id, sucursal_id }, userId: user_id };
}

test.beforeEach(() => _resetLocks());

test('login: credenciales correctas devuelven token', async () => withEnv({ CODIA_SESSION_SECRET: SESSION_SECRET }, async () => {
  const { dir, scope } = await setupFixture();
  const repos = createJsonRepos({ dataDir: dir });
  const r = await loginUser(repos, scope, 'caja', '1234');
  assert.ok(r.token.includes('.'));
  assert.equal(r.usuario.login, 'caja');
  assert.ok(!('pin_hash' in (r.usuario as Record<string, unknown>)));
}));

test('login: PIN incorrecto incrementa contador y a los MAX_FALLOS bloquea', async () => withEnv({ CODIA_SESSION_SECRET: SESSION_SECRET }, async () => {
  const { dir, scope, userId } = await setupFixture();
  const repos = createJsonRepos({ dataDir: dir });
  for (let i = 0; i < USER_LOCKOUT.MAX_FALLOS; i++) {
    await assert.rejects(loginUser(repos, scope, 'caja', 'wrong'), LoginError);
  }
  // Siguiente intento, aun con PIN correcto, está bloqueado.
  await assert.rejects(loginUser(repos, scope, 'caja', '1234'), (e: unknown) => {
    return e instanceof LoginError && e.code === 'ACCOUNT_LOCKED';
  });
  const u = await repos.users.byId(userId);
  assert.ok(u!.bloqueado_hasta, 'debería tener bloqueado_hasta');
}));

test('login: éxito resetea el contador de fallos', async () => withEnv({ CODIA_SESSION_SECRET: SESSION_SECRET }, async () => {
  const { dir, scope, userId } = await setupFixture();
  const repos = createJsonRepos({ dataDir: dir });
  await assert.rejects(loginUser(repos, scope, 'caja', 'wrong'), LoginError);
  await assert.rejects(loginUser(repos, scope, 'caja', 'wrong'), LoginError);
  await loginUser(repos, scope, 'caja', '1234');
  const u = await repos.users.byId(userId);
  assert.equal(u!.fallos_consecutivos, 0);
}));

test('login: usuario inactivo rechaza antes de verificar PIN', async () => withEnv({ CODIA_SESSION_SECRET: SESSION_SECRET }, async () => {
  const { dir, scope, userId } = await setupFixture();
  const repos = createJsonRepos({ dataDir: dir });
  await repos.txn.run(scope, userId, async (txn) => {
    const u = await repos.users.byId(userId);
    await repos.users.upsert(txn, { ...u!, activo: false });
  });
  await assert.rejects(loginUser(repos, scope, 'caja', '1234'), (e: unknown) =>
    e instanceof LoginError && e.code === 'USER_INACTIVE');
}));

test('revocación: desactivar al empleado invalida su sesión activa', async () => withEnv({ CODIA_SESSION_SECRET: SESSION_SECRET }, async () => {
  const { dir, scope, userId } = await setupFixture();
  const repos = createJsonRepos({ dataDir: dir });
  const { token } = await loginUser(repos, scope, 'caja', '1234');

  // La sesión funciona.
  await assert.doesNotReject(authorizeRequest(repos, token));

  // Admin desactiva al usuario.
  await repos.txn.run(scope, userId, async (txn) => {
    const u = await repos.users.byId(userId);
    await repos.users.upsert(txn, { ...u!, activo: false });
  });

  // La sesión ya no vale.
  await assert.rejects(authorizeRequest(repos, token), SessionRevokedError);
}));

test('revocación: cambiar el rol invalida sesiones previas', async () => withEnv({ CODIA_SESSION_SECRET: SESSION_SECRET }, async () => {
  const { dir, scope, userId } = await setupFixture();
  const repos = createJsonRepos({ dataDir: dir });
  const { token } = await loginUser(repos, scope, 'caja', '1234');
  await assert.doesNotReject(authorizeRequest(repos, token));

  await repos.txn.run(scope, userId, async (txn) => {
    const u = await repos.users.byId(userId);
    await repos.users.upsert(txn, { ...u!, rol: 'administrador' });
  });

  await assert.rejects(authorizeRequest(repos, token), SessionRevokedError);
}));
