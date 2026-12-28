// Pruebas de auth local: hash PIN, sesión firmada y aislamiento de tenancy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPin, verifyPin } from '../../src/fase1/auth/pin.ts';
import { issueSession, verifySession, InvalidSessionError } from '../../src/fase1/auth/session.ts';
import { assertScopeMatches, assertEntityInScope, TenancyError } from '../../src/fase1/auth/tenancy.ts';
import { newId } from '../../src/fase1/ids.ts';
import type { Id } from '../../src/fase1/types.ts';

const SESSION_SECRET = 'a'.repeat(64);

function withEnv<T>(env: Record<string, string>, fn: () => T): T {
  const prev: Record<string, string | undefined> = {};
  for (const k of Object.keys(env)) { prev[k] = process.env[k]; process.env[k] = env[k]; }
  try { return fn(); } finally {
    for (const k of Object.keys(prev)) {
      if (prev[k] === undefined) delete process.env[k];
      else process.env[k] = prev[k]!;
    }
  }
}

// --- PIN ---

test('hashPin: PIN válido se hashea y verifica', () => {
  const h = hashPin('1234');
  assert.ok(h.startsWith('scrypt$'));
  assert.equal(verifyPin('1234', h), true);
  assert.equal(verifyPin('1235', h), false);
});

test('hashPin: rechaza PIN con letras o longitud fuera de rango', () => {
  assert.throws(() => hashPin('abcd'));
  assert.throws(() => hashPin('123'));
  assert.throws(() => hashPin('123456789'));
});

test('verifyPin: hash corrupto devuelve false sin lanzar', () => {
  assert.equal(verifyPin('1234', 'bcrypt$invalid'), false);
  assert.equal(verifyPin('1234', 'scrypt$32768$8$1$short$short'), false);
});

// --- Sesión ---

test('issueSession/verifySession: token válido se verifica', () => withEnv({ CODIA_SESSION_SECRET: SESSION_SECRET }, () => {
  const sub = newId();
  const empresa_id = newId();
  const sucursal_id = newId();
  const token = issueSession({ sub, rol: 'caja', empresa_id, sucursal_id, rol_rev: 1 });
  const payload = verifySession(token);
  assert.equal(payload.sub, sub);
  assert.equal(payload.rol, 'caja');
  assert.equal(payload.empresa_id, empresa_id);
}));

test('verifySession: firma manipulada rechaza', () => withEnv({ CODIA_SESSION_SECRET: SESSION_SECRET }, () => {
  const token = issueSession({ sub: newId(), rol: 'caja', empresa_id: newId(), sucursal_id: newId(), rol_rev: 1 });
  const [b64, sig] = token.split('.');
  const bad = sig.replace(/.$/, sig.slice(-1) === 'A' ? 'B' : 'A');
  assert.throws(() => verifySession(`${b64}.${bad}`), InvalidSessionError);
}));

test('verifySession: payload manipulado rechaza (firma no cuadra)', () => withEnv({ CODIA_SESSION_SECRET: SESSION_SECRET }, () => {
  const token = issueSession({ sub: newId(), rol: 'caja', empresa_id: newId(), sucursal_id: newId(), rol_rev: 1 });
  const [b64, sig] = token.split('.');
  const originalPayload = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
  const tampered = { ...originalPayload, rol: 'administrador' };  // intento de escalar privilegio
  const tamperedB64 = Buffer.from(JSON.stringify(tampered)).toString('base64url');
  assert.throws(() => verifySession(`${tamperedB64}.${sig}`), InvalidSessionError);
}));

test('verifySession: token expirado rechaza', () => withEnv({ CODIA_SESSION_SECRET: SESSION_SECRET }, () => {
  const token = issueSession({ sub: newId(), rol: 'caja', empresa_id: newId(), sucursal_id: newId(), rol_rev: 1 }, 1);
  const future = () => Math.floor(Date.now() / 1000) + 3600;
  assert.throws(() => verifySession(token, future), InvalidSessionError);
}));

test('verifySession: secreto distinto rechaza', () => {
  const token = withEnv({ CODIA_SESSION_SECRET: SESSION_SECRET }, () =>
    issueSession({ sub: newId(), rol: 'caja', empresa_id: newId(), sucursal_id: newId(), rol_rev: 1 }));
  withEnv({ CODIA_SESSION_SECRET: 'b'.repeat(64) }, () => {
    assert.throws(() => verifySession(token), InvalidSessionError);
  });
});

// --- Tenancy ---

test('assertScopeMatches: misma empresa y sucursal pasa', () => {
  const empresa_id = newId(); const sucursal_id = newId();
  const session = { sub: 'u' as Id, rol: 'caja' as const, empresa_id, sucursal_id, rol_rev: 1, iat: 0, exp: 0 };
  assert.doesNotThrow(() => assertScopeMatches(session, { empresa_id, sucursal_id }));
});

test('assertScopeMatches: distinta empresa lanza TenancyError', () => {
  const session = { sub: 'u' as Id, rol: 'caja' as const, empresa_id: newId(), sucursal_id: newId(), rol_rev: 1, iat: 0, exp: 0 };
  assert.throws(() => assertScopeMatches(session, { empresa_id: newId(), sucursal_id: session.sucursal_id }), TenancyError);
});

test('assertScopeMatches: distinta sucursal lanza TenancyError', () => {
  const session = { sub: 'u' as Id, rol: 'caja' as const, empresa_id: newId(), sucursal_id: newId(), rol_rev: 1, iat: 0, exp: 0 };
  assert.throws(() => assertScopeMatches(session, { empresa_id: session.empresa_id, sucursal_id: newId() }), TenancyError);
});

test('assertEntityInScope: rechaza entidad de otra empresa aun si existe el id', () => {
  const session = { sub: 'u' as Id, rol: 'caja' as const, empresa_id: newId(), sucursal_id: newId(), rol_rev: 1, iat: 0, exp: 0 };
  const entidadAjena = { empresa_id: newId(), sucursal_id: session.sucursal_id };
  assert.throws(() => assertEntityInScope(session, entidadAjena), TenancyError);
});
