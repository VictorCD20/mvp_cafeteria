// Contratos de repositorios y transacción atómica.
// La capa de aplicación depende de estas interfaces, no de la implementación JSON.
import type {
  Id, Empresa, Sucursal, Usuario, Area, Mesa, CajaFisica, Categoria, Producto,
  ProductoPrecio, Variante, VariantePrecio, Extra, ExtraPrecio, Pedido, Comanda,
  Pago, Recibo, Devolucion, TurnoCaja, MovimientoCaja, AuditEntry,
} from '../types.ts';

export interface TenancyScope {
  readonly empresa_id: Id;
  readonly sucursal_id: Id;
}

/**
 * Transacción atómica. La capa de aplicación arma todas las intenciones
 * y las envía juntas; el backend (WAL JSON o Postgres) garantiza "todo o nada".
 */
export interface Txn {
  /** Lee un archivo versionado dentro del lock. */
  read<T>(repoKey: string, id: Id): Promise<Versioned<T> | null>;
  /** Lee una colección completa (small tables). */
  readAll<T>(repoKey: string): Promise<Array<Versioned<T>>>;
  /** Marca una escritura para commit con la versión esperada. */
  stage<T>(repoKey: string, id: Id, prev: Versioned<T> | null, next: T): void;
  /** Idempotencia perpetua: asocia una operation_key al resultado. */
  recordOperation(key: string, result: OperationResult): void;
  /** Audita una acción dentro de la misma transacción. */
  audit(entry: Omit<AuditEntry, 'id' | 'ts'>): void;
}

export interface Versioned<T> {
  readonly version: number;
  readonly value: T;
}

export interface OperationResult {
  entidad: string;
  id: Id;
  sha256_resultado?: string;
}

export type TxnWork<R> = (txn: Txn) => Promise<R>;

export interface TxnRunner {
  /** Ejecuta `work` dentro de una transacción atómica del backend. */
  run<R>(scope: TenancyScope, actor: Id, work: TxnWork<R>): Promise<R>;

  /**
   * Resuelve una operation_key repetida; si ya existe, retorna su resultado
   * previo sin ejecutar `work`.
   */
  runIdempotent<R>(
    scope: TenancyScope,
    actor: Id,
    operation_key: string,
    work: TxnWork<R>,
  ): Promise<R>;
}

// -------- Repositorios --------

export interface EmpresaRepo {
  get(id: Id): Promise<Empresa | null>;
  getSucursal(sucursal_id: Id): Promise<Sucursal | null>;
}

export interface UserRepo {
  byLogin(scope: TenancyScope, login: string): Promise<Usuario | null>;
  byId(id: Id): Promise<Usuario | null>;
  listBySucursal(scope: TenancyScope): Promise<Usuario[]>;
  /** Crea o actualiza. Incrementa rol_rev cuando cambia rol o activo. */
  upsert(txn: Txn, user: Usuario): Promise<void>;
  /** Actualiza contador de fallos y ventana de bloqueo tras un intento de login. */
  recordLoginAttempt(txn: Txn, user_id: Id, outcome: 'success' | 'fail'): Promise<void>;
}

export interface CatalogRepo {
  listAreas(scope: TenancyScope): Promise<Area[]>;
  upsertArea(txn: Txn, area: Area): Promise<void>;
  listMesas(scope: TenancyScope): Promise<Mesa[]>;
  upsertMesa(txn: Txn, mesa: Mesa): Promise<void>;
  listCajas(scope: TenancyScope): Promise<CajaFisica[]>;
  upsertCaja(txn: Txn, caja: CajaFisica): Promise<void>;
  listCategorias(scope: TenancyScope): Promise<Categoria[]>;
  upsertCategoria(txn: Txn, cat: Categoria): Promise<void>;
  listProductos(scope: TenancyScope): Promise<Producto[]>;
  upsertProducto(txn: Txn, p: Producto): Promise<void>;
  listProductoPrecios(scope: TenancyScope): Promise<ProductoPrecio[]>;
  upsertProductoPrecio(txn: Txn, pp: ProductoPrecio): Promise<void>;
  listVariantes(scope: TenancyScope): Promise<Variante[]>;
  listVariantePrecios(scope: TenancyScope): Promise<VariantePrecio[]>;
  listExtras(scope: TenancyScope): Promise<Extra[]>;
  listExtraPrecios(scope: TenancyScope): Promise<ExtraPrecio[]>;
}

export interface OrderRepo {
  get(scope: TenancyScope, id: Id): Promise<Pedido | null>;
  listAbiertos(scope: TenancyScope): Promise<Pedido[]>;
  upsert(txn: Txn, pedido: Pedido): void;
  appendComanda(txn: Txn, comanda: Comanda): void;
}

export interface PaymentRepo {
  get(scope: TenancyScope, id: Id): Promise<Pago | null>;
  upsert(txn: Txn, pago: Pago): void;
}

export interface ReceiptRepo {
  upsert(txn: Txn, recibo: Recibo): void;
}

export interface CashShiftRepo {
  openByCaja(scope: TenancyScope, caja_fisica_id: Id): Promise<TurnoCaja | null>;
  get(scope: TenancyScope, id: Id): Promise<TurnoCaja | null>;
  /** Crea o actualiza: lee la versión actual dentro del txn para evitar
   *  from_version:null sobre un registro existente. Idempotente para el mismo contenido. */
  upsert(txn: Txn, turno: TurnoCaja): Promise<void>;
  appendMovimiento(txn: Txn, mov: MovimientoCaja): void;
}

export interface DevolucionRepo {
  upsert(txn: Txn, devolucion: Devolucion): void;
}

export interface Repos {
  readonly empresa: EmpresaRepo;
  readonly users: UserRepo;
  readonly catalog: CatalogRepo;
  readonly orders: OrderRepo;
  readonly payments: PaymentRepo;
  readonly receipts: ReceiptRepo;
  readonly cashShifts: CashShiftRepo;
  readonly devoluciones: DevolucionRepo;
  readonly txn: TxnRunner;
}

// -------- Errores de dominio --------

export class ConflictError extends Error {
  readonly code = 'VERSION_CONFLICT';
  constructor(repoKey: string, id: Id, expected: number, actual: number) {
    super(`${repoKey}:${id} esperaba v${expected}, actual v${actual}`);
  }
}

export class NotFoundError extends Error {
  readonly code = 'NOT_FOUND';
  constructor(repoKey: string, id: Id) {
    super(`${repoKey}:${id} no existe`);
  }
}

export class TenancyError extends Error {
  readonly code = 'TENANCY_VIOLATION';
  constructor(detail: string) {
    super(`Violación de aislamiento: ${detail}`);
  }
}
