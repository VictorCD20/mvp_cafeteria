// Matriz de permisos Fase 1 (Gate A.1): 3 roles, enforcement obligatorio en UI y API.
import type { FaseUnoRole } from './types.ts';

export type Action =
  | 'auth.login'
  | 'admin.config.catalog'
  | 'admin.config.areas'
  | 'admin.config.mesas'
  | 'admin.config.cajas'
  | 'admin.config.usuarios'
  | 'admin.config.impresoras'
  | 'caja.turno.abrir'
  | 'caja.turno.cerrar'
  | 'pedido.crear'
  | 'pedido.editar'
  | 'pedido.enviar_comanda'
  | 'pedido.marcar_listo'
  | 'pedido.marcar_entregado'
  | 'pedido.solicitar_cuenta'
  | 'pago.registrar'
  | 'pago.reimprimir_recibo'
  // Devolución: Caja/Admin pueden solicitar y aplicar la ejecución mecánica,
  // pero cada aplicación requiere además 'devolucion.autorizar' de un Admin
  // (token firmado) y que el turno sea propio. Ver assertDevolucionPolicy.
  | 'devolucion.solicitar'
  | 'devolucion.aplicar'
  | 'devolucion.autorizar'
  | 'descuento.aplicar_excepcional'
  | 'cancelacion.autorizar'
  | 'reporte.turno'
  | 'reporte.historial';

const matrix: Readonly<Record<Action, ReadonlyArray<FaseUnoRole>>> = {
  'auth.login': ['administrador', 'caja', 'mesero'],
  'admin.config.catalog': ['administrador'],
  'admin.config.areas': ['administrador'],
  'admin.config.mesas': ['administrador'],
  'admin.config.cajas': ['administrador'],
  'admin.config.usuarios': ['administrador'],
  'admin.config.impresoras': ['administrador'],
  'caja.turno.abrir': ['administrador', 'caja'],
  'caja.turno.cerrar': ['administrador', 'caja'],
  'pedido.crear': ['administrador', 'caja', 'mesero'],
  'pedido.editar': ['administrador', 'caja', 'mesero'],
  'pedido.enviar_comanda': ['administrador', 'caja', 'mesero'],
  'pedido.marcar_listo': ['administrador', 'caja', 'mesero'],
  'pedido.marcar_entregado': ['administrador', 'caja', 'mesero'],
  'pedido.solicitar_cuenta': ['administrador', 'caja', 'mesero'],
  // Decisión A.1: solo Caja y Administrador cobran; Mesero no.
  'pago.registrar': ['administrador', 'caja'],
  'pago.reimprimir_recibo': ['administrador', 'caja'],
  'devolucion.solicitar': ['administrador', 'caja'],
  'devolucion.aplicar': ['administrador', 'caja'],
  'devolucion.autorizar': ['administrador'],
  // Descuentos excepcionales solo autoriza Admin.
  'descuento.aplicar_excepcional': ['administrador'],
  'cancelacion.autorizar': ['administrador'],
  'reporte.turno': ['administrador', 'caja'],
  'reporte.historial': ['administrador', 'caja'],
};

export function can(rol: FaseUnoRole, action: Action): boolean {
  return matrix[action].includes(rol);
}

export function assertCan(rol: FaseUnoRole, action: Action): void {
  if (!can(rol, action)) {
    throw new PermissionDeniedError(rol, action);
  }
}

export class PermissionDeniedError extends Error {
  readonly code = 'PERMISSION_DENIED';
  readonly rol: FaseUnoRole;
  readonly action: Action;
  constructor(rol: FaseUnoRole, action: Action) {
    super(`Rol ${rol} no puede ${action}`);
    this.rol = rol;
    this.action = action;
  }
}

/**
 * Autorización firmada por un Administrador para una devolución específica.
 * El token debe conservarse en audit; la lógica de firma/verificación real
 * vive en src/fase1/app/auth.ts (pendiente) y aquí se modela su presencia.
 */
export interface DevolucionAuthorization {
  autorizador_id: string;    // debe pertenecer al mismo empresa_id
  pedido_id: string;
  pago_id_original: string;
  importe_max_centavos: number;
  ts: string;
  signature: string;         // HMAC/JWT firmado por Admin
}

export class AuthorizationRequiredError extends Error {
  readonly code = 'AUTHORIZATION_REQUIRED';
  readonly action: Action;
  constructor(action: Action, detail: string) {
    super(`${action} requiere autorización: ${detail}`);
    this.action = action;
  }
}

/**
 * Política de devolución (Gate A.1 + corrección de Víctor en slice 3):
 *   1. El actor debe poder `devolucion.aplicar` (Caja o Admin).
 *   2. Debe existir autorización firmada por un Admin con alcance ≥ al importe.
 *   3. El turno sobre el que se aplica la devolución debe ser propio del actor
 *      o cerrado por él, nunca turno de otro empleado.
 *
 * Esta función NO verifica la firma del token (ese paso ocurre en app/auth.ts);
 * garantiza que los requisitos estructurales están presentes.
 */
export function assertDevolucionPolicy(params: {
  actor_rol: FaseUnoRole;
  actor_id: string;
  turno_empleado_id: string;
  importe_centavos: number;
  authorization: DevolucionAuthorization | null;
}): void {
  assertCan(params.actor_rol, 'devolucion.aplicar');

  if (params.actor_rol !== 'administrador') {
    if (!params.authorization) {
      throw new AuthorizationRequiredError('devolucion.aplicar', 'falta autorización de Administrador');
    }
    if (params.authorization.importe_max_centavos < params.importe_centavos) {
      throw new AuthorizationRequiredError('devolucion.aplicar', 'importe excede el alcance autorizado');
    }
    if (params.actor_id !== params.turno_empleado_id) {
      throw new AuthorizationRequiredError('devolucion.aplicar', 'el turno debe ser propio del actor');
    }
  } else {
    // Admin puede aplicar directamente, pero el turno debe seguir siendo propio
    // o la devolución se asocia a su propio turno activo. Un admin no debe
    // operar sobre el turno de otro empleado sin autorización explícita escrita.
    if (params.actor_id !== params.turno_empleado_id) {
      if (!params.authorization) {
        throw new AuthorizationRequiredError('devolucion.aplicar', 'admin operando turno ajeno requiere autorización escrita');
      }
    }
  }
}

export const PERMISSION_MATRIX = matrix;
