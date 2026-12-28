// Repositorio JSON de usuarios con lockout por intentos fallidos y
// revocación de sesiones por rol_rev.
import type { Id, Usuario, IsoDateTime } from '../../types.ts';
import type { UserRepo, TenancyScope, Txn } from '../contracts.ts';
import { readVersioned, readAll } from './store.ts';
import { getDataDir } from './paths.ts';

const MAX_FALLOS = 5;
const LOCKOUT_MS = 10 * 60_000;  // 10 min

export function createUserRepo(opts: { dataDir?: string } = {}): UserRepo {
  const dataDir = opts.dataDir ?? getDataDir();

  function dirFor(scope: TenancyScope): string {
    return `empresas/${scope.empresa_id}/sucursales/${scope.sucursal_id}/usuarios`;
  }

  async function byLogin(scope: TenancyScope, login: string): Promise<Usuario | null> {
    const all = readAll<Usuario>(dirFor(scope), dataDir);
    return all.find((v) => v.value.login === login)?.value ?? null;
  }

  async function byId(id: Id): Promise<Usuario | null> {
    // byId busca globalmente: barre todas las empresas/sucursales. Para Fase 1
    // y volúmenes de demo esto es suficiente; en Supabase se reemplaza por índice.
    const empresas = readAll<{ id: Id }>('empresas', dataDir).map((v) => v.value.id);
    for (const empresa_id of empresas) {
      const sucursales = readAll<{ id: Id }>(`empresas/${empresa_id}/sucursales`, dataDir);
      for (const s of sucursales) {
        const u = readVersioned<Usuario>(
          `empresas/${empresa_id}/sucursales/${s.value.id}/usuarios/${id}.json`, dataDir,
        );
        if (u) return u.value;
      }
    }
    return null;
  }

  async function listBySucursal(scope: TenancyScope): Promise<Usuario[]> {
    return readAll<Usuario>(dirFor(scope), dataDir).map((v) => v.value);
  }

  async function upsert(txn: Txn, user: Usuario): Promise<void> {
    const prev = await txn.read<Usuario>('usuarios', user.id);
    // rol_rev avanza si cambian rol o activo (revoca sesiones existentes).
    let rol_rev = user.rol_rev;
    if (prev) {
      const changedScope = prev.value.rol !== user.rol || prev.value.activo !== user.activo;
      rol_rev = changedScope ? prev.value.rol_rev + 1 : prev.value.rol_rev;
    }
    txn.stage('usuarios', user.id, prev, { ...user, rol_rev });
  }

  async function recordLoginAttempt(txn: Txn, user_id: Id, outcome: 'success' | 'fail'): Promise<void> {
    const prev = await txn.read<Usuario>('usuarios', user_id);
    if (!prev) return;
    const u = prev.value;
    if (outcome === 'success') {
      txn.stage('usuarios', user_id, prev, { ...u, fallos_consecutivos: 0, bloqueado_hasta: null });
      return;
    }
    const fallos = u.fallos_consecutivos + 1;
    const bloqueado_hasta = fallos >= MAX_FALLOS
      ? new Date(Date.now() + LOCKOUT_MS).toISOString() as IsoDateTime
      : null;
    txn.stage('usuarios', user_id, prev, { ...u, fallos_consecutivos: fallos, bloqueado_hasta });
  }

  return { byLogin, byId, listBySucursal, upsert, recordLoginAttempt };
}

export const USER_LOCKOUT = { MAX_FALLOS, LOCKOUT_MS };
