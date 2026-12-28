// Fábrica de repos JSON: expone el conjunto completo requerido por la capa
// de aplicación. Todo lo que no está implementado todavía devuelve stubs que
// lanzan NotImplementedError para forzar errores tempranos.
import type { Repos } from '../contracts.ts';
import { createJsonTxnRunner } from './txnRunner.ts';
import { createUserRepo } from './userRepo.ts';
import { createCatalogRepo } from './catalogRepo.ts';
import { createCashShiftRepo } from './cashShiftRepo.ts';
import { readAll, readVersioned } from './store.ts';
import { getDataDir } from './paths.ts';
import type { Empresa, Sucursal, Id } from '../../types.ts';

class NotImplementedError extends Error {
  constructor(what: string) { super(`Pendiente en Sprint 1: ${what}`); }
}

export function createJsonRepos(opts: { dataDir?: string } = {}): Repos {
  const dataDir = opts.dataDir ?? getDataDir();

  return {
    empresa: {
      async get(id: Id): Promise<Empresa | null> {
        const v = readVersioned<Empresa>(`empresas/${id}/_root.json`, dataDir);
        return v?.value ?? null;
      },
      async getSucursal(sucursal_id: Id): Promise<Sucursal | null> {
        const empresas = readAll<Empresa>('empresas', dataDir);
        for (const e of empresas) {
          const s = readVersioned<Sucursal>(
            `empresas/${e.value.id}/sucursales/${sucursal_id}.json`, dataDir,
          );
          if (s) return s.value;
        }
        return null;
      },
    },
    users: createUserRepo({ dataDir }),
    catalog: createCatalogRepo({ dataDir }),
    cashShifts: createCashShiftRepo({ dataDir }),
    orders: {
      get: () => { throw new NotImplementedError('OrderRepo.get'); },
      listAbiertos: async () => [],
      upsert: () => { throw new NotImplementedError('OrderRepo.upsert'); },
      appendComanda: () => { throw new NotImplementedError('OrderRepo.appendComanda'); },
    },
    payments: {
      get: () => { throw new NotImplementedError('PaymentRepo.get'); },
      upsert: () => { throw new NotImplementedError('PaymentRepo.upsert'); },
    },
    receipts: {
      upsert: () => { throw new NotImplementedError('ReceiptRepo.upsert'); },
    },
    devoluciones: {
      upsert: () => { throw new NotImplementedError('DevolucionRepo.upsert'); },
    },
    txn: createJsonTxnRunner({ dataDir }),
  };
}
