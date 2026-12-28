import { endpoint } from '../../../../../fase1/http/endpoint';
import { hashPin } from '../../../../../fase1/auth/pin';
import { newId } from '../../../../../fase1/ids';
import type { Usuario, Id, FaseUnoRole, IsoDateTime } from '../../../../../fase1/types';

export const GET = endpoint('admin.config.usuarios', async ({ repos, scope }) => {
  const users = await repos.users.listBySucursal(scope);
  return users.map((u) => { const { pin_hash: _, ...safe } = u; void _; return safe; });
});

export const POST = endpoint('admin.config.usuarios', async ({ req, repos, scope, authz }) => {
  const body = (await req.json()) as {
    id?: Id; nombre: string; login: string; rol: FaseUnoRole;
    pin?: string; activo: boolean;
  };
  const existing = body.id ? await repos.users.byId(body.id) : null;
  const pin_hash = body.pin ? hashPin(body.pin) : existing?.pin_hash;
  if (!pin_hash) throw new Error('PIN requerido al crear un usuario');
  const user: Usuario = {
    id: existing?.id ?? newId(),
    empresa_id: scope.empresa_id, sucursal_id: scope.sucursal_id,
    rol: body.rol, nombre: body.nombre, login: body.login,
    pin_hash, activo: body.activo,
    created_at: existing?.created_at ?? (new Date().toISOString() as IsoDateTime),
    rol_rev: existing?.rol_rev ?? 1,
    fallos_consecutivos: existing?.fallos_consecutivos ?? 0,
    bloqueado_hasta: existing?.bloqueado_hasta ?? null,
  };
  await repos.txn.run(scope, authz.session.sub, async (txn) => {
    await repos.users.upsert(txn, user);
    txn.audit({
      empresa_id: scope.empresa_id, actor_id: authz.session.sub,
      entidad: 'usuario', entidad_id: user.id,
      accion: existing ? 'actualizar' : 'crear',
      payload: { rol: user.rol, activo: user.activo }, motivo: null,
    });
  });
  const { pin_hash: _p, ...safe } = user; void _p;
  return safe;
});
