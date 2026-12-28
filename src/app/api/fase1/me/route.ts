import { getRepos, readSessionCookie } from '../../../../fase1/http/server';
import { jsonOk, errorToResponse } from '../../../../fase1/http/respond';
import { authorizeRequest } from '../../../../fase1/auth/authorize';

export async function GET(): Promise<Response> {
  try {
    const token = await readSessionCookie();
    const { session } = await authorizeRequest(getRepos(), token);
    const user = await getRepos().users.byId(session.sub);
    if (!user) return errorToResponse(new Error('usuario no encontrado'));
    const safe = { ...user };
    delete (safe as { pin_hash?: string }).pin_hash;
    return jsonOk({ usuario: safe, scope: { empresa_id: session.empresa_id, sucursal_id: session.sucursal_id } });
  } catch (e) {
    return errorToResponse(e);
  }
}
