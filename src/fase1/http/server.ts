// Contexto server-side: repos + lectura de cookie de sesión.
// Las API routes importan desde aquí (código server-only).
import 'server-only';
import { cookies } from 'next/headers';
import { createJsonRepos } from '../repos/json/index.ts';
import type { Repos } from '../repos/contracts.ts';

export const SESSION_COOKIE = 'codia_fase1_session';

let _repos: Repos | null = null;
export function getRepos(): Repos {
  if (_repos) return _repos;
  _repos = createJsonRepos();
  return _repos;
}

export async function readSessionCookie(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(SESSION_COOKIE)?.value ?? null;
}
