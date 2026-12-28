import { endpoint } from '../../../../../fase1/http/endpoint';
import { newId } from '../../../../../fase1/ids';
import type { Mesa, Id } from '../../../../../fase1/types';

export const GET = endpoint('admin.config.mesas', async ({ repos, scope }) =>
  repos.catalog.listMesas(scope));

export const POST = endpoint('admin.config.mesas', async ({ req, repos, scope, authz }) => {
  const b = (await req.json()) as { id?: Id; area_id: Id; nombre: string; activa: boolean };
  const mesa: Mesa = { id: b.id ?? newId(), area_id: b.area_id, nombre: b.nombre, activa: b.activa };
  await repos.txn.run(scope, authz.session.sub, async (txn) => {
    await repos.catalog.upsertMesa(txn, mesa);
    txn.audit({
      empresa_id: scope.empresa_id, actor_id: authz.session.sub,
      entidad: 'mesa', entidad_id: mesa.id, accion: b.id ? 'actualizar' : 'crear',
      payload: { nombre: mesa.nombre, area_id: mesa.area_id }, motivo: null,
    });
  });
  return mesa;
});
