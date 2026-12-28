// Aislamiento de tenancy en servidor. Toda operación sobre una empresa/sucursal
// debe pasar por assertScopeMatches: compara los claims de la sesión con el
// scope solicitado. Si no coinciden, se rechaza con TenancyError.
import type { SessionPayload } from './session.ts';
import type { TenancyScope } from '../repos/contracts.ts';
import type { Id } from '../types.ts';

export class TenancyError extends Error {
  readonly code = 'TENANCY_VIOLATION';
  readonly expected: TenancyScope;
  readonly actual: TenancyScope;
  constructor(expected: TenancyScope, actual: TenancyScope) {
    super(`Tenancy violation: sesión en ${actual.empresa_id}/${actual.sucursal_id} intentó operar sobre ${expected.empresa_id}/${expected.sucursal_id}`);
    this.expected = expected;
    this.actual = actual;
  }
}

export function sessionScope(session: SessionPayload): TenancyScope {
  return { empresa_id: session.empresa_id, sucursal_id: session.sucursal_id };
}

/** Rechaza si el scope solicitado no es exactamente el de la sesión.
 *  Se usa en el middleware HTTP y antes de cada RPC. */
export function assertScopeMatches(session: SessionPayload, requested: TenancyScope): void {
  if (session.empresa_id !== requested.empresa_id || session.sucursal_id !== requested.sucursal_id) {
    throw new TenancyError(requested, sessionScope(session));
  }
}

/** Dado un id leído del almacén, verifica que su empresa/sucursal coincide
 *  con la sesión. Usado para defensa en profundidad tras lookups por id. */
export function assertEntityInScope(session: SessionPayload, entity: { empresa_id?: Id; sucursal_id?: Id }): void {
  if (entity.empresa_id && entity.empresa_id !== session.empresa_id) {
    throw new TenancyError(
      { empresa_id: entity.empresa_id, sucursal_id: entity.sucursal_id ?? session.sucursal_id },
      sessionScope(session),
    );
  }
  if (entity.sucursal_id && entity.sucursal_id !== session.sucursal_id) {
    throw new TenancyError(
      { empresa_id: entity.empresa_id ?? session.empresa_id, sucursal_id: entity.sucursal_id },
      sessionScope(session),
    );
  }
}
