// Helpers para respuestas JSON uniformes y traducción de errores de dominio
// a códigos HTTP. Toda API route de Fase 1 usa estos helpers.
import { NextResponse } from 'next/server';
import { PermissionDeniedError } from '../permissions.ts';
import { TenancyError } from '../auth/tenancy.ts';
import { InvalidSessionError } from '../auth/session.ts';
import { SessionRevokedError } from '../auth/authorize.ts';
import { LoginError } from '../auth/login.ts';

export function jsonOk<T>(data: T): NextResponse {
  return NextResponse.json({ ok: true, data });
}

export function jsonError(status: number, code: string, message: string): NextResponse {
  return NextResponse.json({ ok: false, code, message }, { status });
}

/** Mapea errores a HTTP. Mantiene trazas en servidor, no las expone. */
export function errorToResponse(err: unknown): NextResponse {
  if (err instanceof LoginError) {
    const status = err.code === 'ACCOUNT_LOCKED' ? 423 : 401;
    return jsonError(status, err.code, err.message);
  }
  if (err instanceof InvalidSessionError) return jsonError(401, 'INVALID_SESSION', err.message);
  if (err instanceof SessionRevokedError) return jsonError(401, 'SESSION_REVOKED', err.message);
  if (err instanceof PermissionDeniedError) return jsonError(403, 'PERMISSION_DENIED', err.message);
  if (err instanceof TenancyError) return jsonError(403, 'TENANCY_VIOLATION', err.message);
  const msg = err instanceof Error ? err.message : String(err);
  // Fallback: 400 (bad request) para errores de dominio controlados,
  // 500 para lo inesperado. No filtramos stack traces.
  console.error('[fase1] unhandled error:', err);
  return jsonError(500, 'INTERNAL', msg);
}
