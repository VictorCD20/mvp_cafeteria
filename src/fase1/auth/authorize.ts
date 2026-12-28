// Autoriza una request: verifica cookie, compara rol_rev con el usuario
// vigente (revocación por desactivación o cambio de rol), checa permiso.
import type { Repos } from '../repos/contracts.ts';
import { verifySession, InvalidSessionError, type SessionPayload } from './session.ts';
import { can, assertCan, PermissionDeniedError, type Action } from '../permissions.ts';
import { assertScopeMatches, TenancyError } from './tenancy.ts';
import type { TenancyScope } from '../repos/contracts.ts';

export class SessionRevokedError extends Error {
  readonly code = 'SESSION_REVOKED';
  constructor(reason: string) { super(`Sesión revocada: ${reason}`); }
}

export interface Authorized {
  session: SessionPayload;
}

/** Valida sesión + revocación. */
export async function authorizeRequest(repos: Repos, token: string | null | undefined): Promise<Authorized> {
  if (!token) throw new InvalidSessionError('sin token');
  const session = verifySession(token);
  const user = await repos.users.byId(session.sub);
  if (!user) throw new SessionRevokedError('usuario borrado');
  if (!user.activo) throw new SessionRevokedError('usuario desactivado');
  if (user.rol_rev !== session.rol_rev) throw new SessionRevokedError('rol actualizado');
  if (user.rol !== session.rol) throw new SessionRevokedError('rol cambió');
  return { session };
}

/** Autorización completa de endpoint: sesión válida, scope coincide, permiso presente. */
export async function authorizeEndpoint(
  repos: Repos, token: string | null | undefined,
  requested: TenancyScope, action: Action,
): Promise<Authorized> {
  const authz = await authorizeRequest(repos, token);
  assertScopeMatches(authz.session, requested);
  assertCan(authz.session.rol, action);
  return authz;
}

export { PermissionDeniedError, TenancyError, InvalidSessionError, can };
