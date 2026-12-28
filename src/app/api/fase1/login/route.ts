import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { getRepos, SESSION_COOKIE } from '../../../../fase1/http/server';
import { jsonOk, errorToResponse, jsonError } from '../../../../fase1/http/respond';
import { loginUser } from '../../../../fase1/auth/login';
import { readAll } from '../../../../fase1/repos/json/store';
import type { Empresa, Sucursal } from '../../../../fase1/types';

// Para Fase 1 (un solo tenant demo), el scope sale del primer registro de
// empresa + sucursal sembrado. En producción el login recibiría tenant explícito.
function resolveDemoScope(): { empresa_id: string; sucursal_id: string } | null {
  const empresas = readAll<Empresa>('empresas');
  const e = empresas.find((v) => v.value.id === v.value.id);
  if (!e) return null;
  const sucs = readAll<Sucursal>(`empresas/${e.value.id}/sucursales`);
  const s = sucs[0];
  if (!s) return null;
  return { empresa_id: e.value.id, sucursal_id: s.value.id };
}

export async function POST(req: NextRequest): Promise<Response> {
  try {
    const body = (await req.json()) as { login?: string; pin?: string };
    if (!body.login || !body.pin) return jsonError(400, 'BAD_REQUEST', 'login y pin requeridos');
    const scope = resolveDemoScope();
    if (!scope) return jsonError(500, 'NOT_SEEDED', 'ejecuta: npm run seed:fase1');

    const { token, usuario } = await loginUser(
      getRepos(),
      { empresa_id: scope.empresa_id as import('../../../../fase1/types').Id,
        sucursal_id: scope.sucursal_id as import('../../../../fase1/types').Id },
      body.login, body.pin,
    );

    const jar = await cookies();
    jar.set(SESSION_COOKIE, token, {
      httpOnly: true, sameSite: 'strict', path: '/',
      // No secure en localhost; en prod HTTPS → true.
      secure: process.env.NODE_ENV === 'production',
      maxAge: 12 * 3600,
    });
    return jsonOk({ usuario });
  } catch (e) {
    return errorToResponse(e);
  }
}
