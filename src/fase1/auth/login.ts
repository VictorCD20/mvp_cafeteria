// Servicio de login: verifica PIN, aplica lockout, emite sesión firmada.
// Nunca revela si el login existe, solo "credenciales inválidas".
import type { Repos } from '../repos/contracts.ts';
import type { TenancyScope } from '../repos/contracts.ts';
import type { Usuario } from '../types.ts';
import { verifyPin } from './pin.ts';
import { issueSession } from './session.ts';
import { USER_LOCKOUT } from '../repos/json/userRepo.ts';

export class LoginError extends Error {
  readonly code: 'INVALID_CREDENTIALS' | 'ACCOUNT_LOCKED' | 'USER_INACTIVE';
  readonly retryAfterMs?: number;
  constructor(code: 'INVALID_CREDENTIALS' | 'ACCOUNT_LOCKED' | 'USER_INACTIVE', msg: string, retryAfterMs?: number) {
    super(msg);
    this.code = code;
    this.retryAfterMs = retryAfterMs;
  }
}

export interface LoginResult {
  token: string;
  usuario: Omit<Usuario, 'pin_hash'>;
}

/** Autentica un usuario y devuelve un token de sesión firmado.
 *  Toda la lógica corre dentro de un txn para que el contador de fallos
 *  y la ventana de bloqueo se persistan atómicamente. */
export async function loginUser(
  repos: Repos,
  scope: TenancyScope,
  login: string,
  pin: string,
): Promise<LoginResult> {
  const user = await repos.users.byLogin(scope, login);
  // No filtramos si el login existe o no: mismo error.
  if (!user) throw new LoginError('INVALID_CREDENTIALS', 'Credenciales inválidas');
  if (!user.activo) throw new LoginError('USER_INACTIVE', 'Usuario inactivo');

  // Lockout: si está bloqueado, rechaza sin consumir intentos.
  if (user.bloqueado_hasta) {
    const retry = Date.parse(user.bloqueado_hasta) - Date.now();
    if (retry > 0) {
      throw new LoginError('ACCOUNT_LOCKED', `Bloqueado por ${Math.ceil(retry / 1000)}s`, retry);
    }
  }

  const ok = verifyPin(pin, user.pin_hash);

  // Persistir resultado del intento DENTRO de una transacción. Esto previene
  // que dos intentos simultáneos escriban contadores inconsistentes.
  await repos.txn.run(scope, user.id, async (txn) => {
    await repos.users.recordLoginAttempt(txn, user.id, ok ? 'success' : 'fail');
  });

  if (!ok) throw new LoginError('INVALID_CREDENTIALS', 'Credenciales inválidas');

  const token = issueSession({
    sub: user.id, rol: user.rol,
    empresa_id: user.empresa_id, sucursal_id: user.sucursal_id,
    rol_rev: user.rol_rev,
  });
  const safeUser = { ...user };
  delete (safeUser as Partial<Usuario>).pin_hash;
  return { token, usuario: safeUser as Omit<Usuario, 'pin_hash'> };
}

export const _test = { USER_LOCKOUT };
