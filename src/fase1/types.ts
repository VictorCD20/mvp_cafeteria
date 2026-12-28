// CODIA POS · Fase 1 — tipos de dominio
// Mantiene los tipos heredados en src/types/index.ts intactos; aquí vive la taxonomía confirmada en Gate A.1.

export type FaseUnoRole = 'administrador' | 'caja' | 'mesero';

export const FASE_UNO_ROLES: readonly FaseUnoRole[] = ['administrador', 'caja', 'mesero'] as const;

export type Canal = 'mostrador' | 'para_llevar' | 'mesa';

export type EstadoOperativo =
  | 'borrador'
  | 'abierto'
  | 'en_preparacion'
  | 'listo'
  | 'entregado'
  | 'cerrado'
  | 'cancelado';

export type EstadoFinanciero =
  | 'pendiente'
  | 'pago_parcial'
  | 'pagado'
  | 'reembolsado_parcial'
  | 'reembolsado_total'
  | 'sin_cobro';

export type MetodoPago = 'efectivo' | 'tarjeta_externa' | 'transferencia';

export type EstadoTurno = 'abierto' | 'cerrado';

/** Un UUID v7 string, ordenado por tiempo. Opaco: nadie lo parsea. */
export type Id = string & { readonly __brand: 'Id' };

/** Importes en centavos enteros, sin decimales. */
export type Centavos = number & { readonly __brand: 'Centavos' };

/** ISO-8601 con zona horaria explícita; nunca UTC desnudo en la UI. */
export type IsoDateTime = string & { readonly __brand: 'IsoDateTime' };

export interface Empresa {
  id: Id;
  nombre: string;
  zona_horaria: 'America/Mexico_City';
  created_at: IsoDateTime;
}

export interface Sucursal {
  id: Id;
  empresa_id: Id;
  nombre: string;
  activa: boolean;
}

export interface Usuario {
  id: Id;
  empresa_id: Id;
  sucursal_id: Id;
  rol: FaseUnoRole;
  nombre: string;
  login: string;              // identificador corto (usuario o PIN alias)
  pin_hash: string;           // argon2id/scrypt
  activo: boolean;
  created_at: IsoDateTime;
  /** Incrementa con cada cambio de rol o `activo`. Las sesiones viejas quedan
   *  invalidadas al no coincidir con este número, sin eliminar el usuario. */
  rol_rev: number;
  /** Autenticación local: intentos fallidos consecutivos y ventana de bloqueo. */
  fallos_consecutivos: number;
  bloqueado_hasta: IsoDateTime | null;
}

export interface Area {
  id: Id;
  sucursal_id: Id;
  nombre: string;
  orden: number;
  activa: boolean;
}

export interface Mesa {
  id: Id;
  area_id: Id;
  nombre: string;
  activa: boolean;
}

export interface CajaFisica {
  id: Id;
  sucursal_id: Id;
  nombre: string;
  dispositivo_id?: string;
  activa: boolean;
}

export interface Categoria {
  id: Id;
  sucursal_id: Id;
  nombre: string;
  orden: number;
  activa: boolean;
}

export interface Producto {
  id: Id;
  categoria_id: Id;
  nombre: string;
  sku: string;
  activo: boolean;
}

export interface ProductoPrecio {
  id: Id;
  producto_id: Id;
  importe_centavos: Centavos;
  vigente_desde: IsoDateTime;
  vigente_hasta: IsoDateTime | null;  // null = vigente
}

export interface Variante {
  id: Id;
  producto_id: Id;
  nombre: string;
  activa: boolean;
}

export interface VariantePrecio {
  id: Id;
  variante_id: Id;
  delta_centavos: Centavos;
  vigente_desde: IsoDateTime;
  vigente_hasta: IsoDateTime | null;
}

export interface Extra {
  id: Id;
  producto_id: Id;
  nombre: string;
  activo: boolean;
}

export interface ExtraPrecio {
  id: Id;
  extra_id: Id;
  delta_centavos: Centavos;
  vigente_desde: IsoDateTime;
  vigente_hasta: IsoDateTime | null;
}

export interface TurnoCaja {
  id: Id;
  caja_fisica_id: Id;
  empleado_id: Id;
  apertura_ts: IsoDateTime;
  fondo_inicial_centavos: Centavos;
  cierre_ts: IsoDateTime | null;
  efectivo_contado_centavos: Centavos | null;
  diferencia_centavos: Centavos | null;
  estado: EstadoTurno;
}

export interface PedidoLinea {
  id: Id;
  pedido_id: Id;
  producto_id: Id;
  variante_id: Id | null;
  cantidad: number;
  // Snapshots congelados al momento de agregar la línea.
  precio_base_centavos_snapshot: Centavos;
  delta_variante_centavos_snapshot: Centavos;
  delta_extras_centavos_snapshot: Centavos;
  descuento_centavos_snapshot: Centavos;
  importe_unitario_centavos: Centavos;
  nota: string;
  extras_json: ReadonlyArray<{ extra_id: Id; nombre: string; delta_centavos: Centavos }>;
  origen_comanda_id: Id | null;
  estado_linea: 'pendiente' | 'enviada' | 'cancelada';
}

export interface Pedido {
  id: Id;
  empresa_id: Id;
  sucursal_id: Id;
  folio: string;
  canal: Canal;
  mesa_id: Id | null;
  estado_op: EstadoOperativo;
  estado_fin: EstadoFinanciero;
  total_centavos: Centavos;
  abierto_ts: IsoDateTime;
  cerrado_ts: IsoDateTime | null;
  version: number;
  operation_key: string;
  created_by: Id;
  lineas: ReadonlyArray<PedidoLinea>;
}

export interface Comanda {
  id: Id;
  pedido_id: Id;
  impresora_id: Id | null;
  estacion: string;
  emitida_ts: IsoDateTime;
  deltas: ReadonlyArray<{ pedido_linea_id: Id; delta_cantidad: number; motivo?: string }>;
}

export interface PagoParte {
  id: Id;
  pago_id: Id;
  metodo: MetodoPago;
  importe_centavos: Centavos;
  referencia_externa?: string;
  ultimos4?: string;
  propina_centavos: Centavos;
}

export interface Pago {
  id: Id;
  pedido_id: Id;
  turno_id: Id;
  caja_fisica_id: Id;
  importe_total_centavos: Centavos;
  operation_key: string;
  aplicado_ts: IsoDateTime;
  aplicado_por: Id;
  estado: 'aplicado' | 'anulado';
  partes: ReadonlyArray<PagoParte>;
}

export interface Recibo {
  id: Id;
  pago_id: Id;
  folio: string;
  formato: 'ticket' | 'pdf' | 'a4';
  impreso_ts: IsoDateTime | null;
  reimpresiones_count: number;
  snapshot_pedido_json: string;
  snapshot_pago_json: string;
}

export interface Devolucion {
  id: Id;
  pedido_id: Id;
  pago_id_original: Id;
  importe_centavos: Centavos;
  motivo: string;
  autorizado_por: Id;
  aplicado_ts: IsoDateTime;
  operation_key: string;
  partes: ReadonlyArray<{ pago_parte_id: Id; importe_centavos: Centavos }>;
}

export interface MovimientoCaja {
  id: Id;
  turno_id: Id;
  tipo: 'venta' | 'entrada' | 'retiro' | 'devolucion' | 'redondeo';
  importe_centavos: Centavos;
  pago_id: Id | null;
  devolucion_id: Id | null;
  motivo: string | null;
  autorizado_por: Id | null;
  created_at: IsoDateTime;
}

export interface AuditEntry {
  id: Id;
  empresa_id: Id;
  actor_id: Id;
  entidad: string;
  entidad_id: Id;
  accion: string;
  payload: Record<string, unknown>;
  motivo: string | null;
  ts: IsoDateTime;
}

export interface SessionClaims {
  user_id: Id;
  empresa_id: Id;
  sucursal_id: Id;
  rol: FaseUnoRole;
  issued_at: IsoDateTime;
  expires_at: IsoDateTime;
}
