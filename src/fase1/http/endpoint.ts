// Helper para endpoints de Fase 1: valida sesión, aísla tenancy, aplica permiso.
import type { NextRequest } from 'next/server';
import { getRepos, readSessionCookie } from './server.ts';
import { authorizeEndpoint, type Authorized } from '../auth/authorize.ts';
import type { Action } from '../permissions.ts';
import { errorToResponse, jsonOk } from './respond.ts';
import type { Repos, TenancyScope } from '../repos/contracts.ts';

type Handler<T> = (ctx: { req: NextRequest; repos: Repos; authz: Authorized; scope: TenancyScope }) => Promise<T>;

/** Envuelve un handler con autorización completa. scope viene de la sesión. */
export function endpoint<T>(action: Action, handler: Handler<T>) {
  return async (req: NextRequest): Promise<Response> => {
    try {
      const token = await readSessionCookie();
      const repos = getRepos();
      // Primero descodificamos sin verificar revocación para obtener scope;
      // authorizeEndpoint hará el chequeo completo contra ese scope.
      // Para endpoints de Fase 1 el scope solicitado coincide con la sesión.
      const peek = await import('../auth/session.ts').then((m) => m.verifySession(token ?? ''));
      const scope: TenancyScope = { empresa_id: peek.empresa_id, sucursal_id: peek.sucursal_id };
      const authz = await authorizeEndpoint(repos, token, scope, action);
      const data = await handler({ req, repos, authz, scope });
      return jsonOk(data);
    } catch (e) {
      return errorToResponse(e);
    }
  };
}
