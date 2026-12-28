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
  | 'devolucion.aplicar'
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
  'devolucion.aplicar': ['administrador', 'caja'],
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

export const PERMISSION_MATRIX = matrix;
