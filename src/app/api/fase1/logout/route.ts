import { cookies } from 'next/headers';
import { SESSION_COOKIE } from '../../../../fase1/http/server';
import { jsonOk } from '../../../../fase1/http/respond';

export async function POST(): Promise<Response> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  return jsonOk({});
}
