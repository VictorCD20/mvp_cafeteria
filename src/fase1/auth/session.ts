// Sesión firmada: payload (JSON base64url) + HMAC-SHA256. Sin dependencias.
// La cookie es httpOnly + sameSite=Strict (el emisor de la cookie lo decide);
// este módulo solo firma y verifica.
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Id, FaseUnoRole } from '../types.ts';

const SESSION_SECRET_ENV = 'CODIA_SESSION_SECRET';

export interface SessionPayload {
  sub: Id;              // usuario_id
  rol: FaseUnoRole;
  empresa_id: Id;
  sucursal_id: Id;
  /** Snapshot de Usuario.rol_rev al emitir la sesión. Si el usuario cambia
   *  de rol o es desactivado, rol_rev avanza y esta sesión queda revocada. */
  rol_rev: number;
  iat: number;          // segundos epoch
  exp: number;          // segundos epoch
}

export class InvalidSessionError extends Error {
  readonly code = 'INVALID_SESSION';
  readonly reason: string;
  constructor(reason: string) {
    super(`Sesión inválida: ${reason}`);
    this.reason = reason;
  }
}

function getSecret(): Buffer {
  const raw = process.env[SESSION_SECRET_ENV];
  if (!raw || raw.length < 32) {
    throw new Error(`${SESSION_SECRET_ENV} no configurado (mínimo 32 bytes).`);
  }
  return Buffer.from(raw, 'utf8');
}

function sign(payloadB64: string): string {
  return createHmac('sha256', getSecret()).update(payloadB64).digest('base64url');
}

export function issueSession(claims: Omit<SessionPayload, 'iat' | 'exp'>, ttlSec = 12 * 3600): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = { ...claims, iat: now, exp: now + ttlSec };
  const b64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = sign(b64);
  return `${b64}.${sig}`;
}

export function verifySession(token: string, now: () => number = () => Math.floor(Date.now() / 1000)): SessionPayload {
  const dot = token.indexOf('.');
  if (dot < 0) throw new InvalidSessionError('formato');
  const b64 = token.slice(0, dot);
  const sig = token.slice(dot + 1);

  const expected = sign(b64);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new InvalidSessionError('firma');

  let payload: SessionPayload;
  try { payload = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8')) as SessionPayload; }
  catch { throw new InvalidSessionError('payload'); }

  const n = now();
  if (payload.exp < n) throw new InvalidSessionError('expirada');
  if (payload.iat > n + 60) throw new InvalidSessionError('iat en el futuro');
  return payload;
}
