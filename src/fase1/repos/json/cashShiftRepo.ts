// Repositorio JSON de turnos de caja (demostración del contrato Repos.cashShifts).
import type { Id, TurnoCaja, MovimientoCaja } from '../../types.ts';
import type { CashShiftRepo, TenancyScope, Txn } from '../contracts.ts';
import { readVersioned, readAll, entityPath } from './store.ts';
import { getDataDir } from './paths.ts';

export function createCashShiftRepo(opts: { dataDir?: string } = {}): CashShiftRepo {
  const dataDir = opts.dataDir ?? getDataDir();

  async function get(scope: TenancyScope, id: Id): Promise<TurnoCaja | null> {
    const v = readVersioned<TurnoCaja>(entityPath(scope.empresa_id, scope.sucursal_id, 'turnos', id), dataDir);
    return v?.value ?? null;
  }

  async function openByCaja(scope: TenancyScope, caja_fisica_id: Id): Promise<TurnoCaja | null> {
    const dir = entityPath(scope.empresa_id, scope.sucursal_id, 'turnos');
    const all = readAll<TurnoCaja>(dir, dataDir);
    const abiertos = all.filter((v) =>
      v.value.estado === 'abierto' && v.value.caja_fisica_id === caja_fisica_id
    );
    return abiertos[0]?.value ?? null;
  }

  return {
    get,
    openByCaja,
    async upsert(txn: Txn, turno: TurnoCaja): Promise<void> {
      // Lee la versión actual dentro del lock; si existe, la actualiza con
      // from_version correcta (previene from_version:null sobre un registro vivo,
      // que causaría ConflictError en el WAL).
      const prev = await txn.read<TurnoCaja>('turnos', turno.id);
      txn.stage('turnos', turno.id, prev, turno);
    },
    appendMovimiento(txn: Txn, mov: MovimientoCaja): void {
      // Los movimientos son append-only por id único; siempre nuevos.
      txn.stage('movimientos_caja', mov.id, null, mov);
    },
  };
}
