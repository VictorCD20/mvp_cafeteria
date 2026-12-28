import { endpoint } from '../../../../../fase1/http/endpoint';
import { newId } from '../../../../../fase1/ids';
import type { Area, Id } from '../../../../../fase1/types';

export const GET = endpoint('admin.config.areas', async ({ repos, scope }) =>
  repos.catalog.listAreas(scope));

export const POST = endpoint('admin.config.areas', async ({ req, repos, scope, authz }) => {
  const b = (await req.json()) as { id?: Id; nombre: string; orden: number; activa: boolean };
  const area: Area = {
    id: b.id ?? newId(), sucursal_id: scope.sucursal_id,
    nombre: b.nombre, orden: b.orden, activa: b.activa,
  };
  await repos.txn.run(scope, authz.session.sub, async (txn) => {
    await repos.catalog.upsertArea(txn, area);
    txn.audit({
      empresa_id: scope.empresa_id, actor_id: authz.session.sub,
      entidad: 'area', entidad_id: area.id, accion: b.id ? 'actualizar' : 'crear',
      payload: { nombre: area.nombre }, motivo: null,
    });
  });
  return area;
});
