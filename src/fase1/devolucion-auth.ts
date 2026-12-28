// Firma y verificación HMAC de autorizaciones de devolución.
// El servidor (NUNCA el cliente) firma el token tras login de Administrador
// y lo verifica antes de ejecutar la devolución. Vincula autorizador + empresa
// + pedido + pago + importe máximo + ts para que no se pueda reusar en otra
// operación ni elevar el alcance.
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { DevolucionAuthorization } from './permissions.ts';

const SECRET_ENV = 'CODIA_DEVOLUCION_SECRET';

export class InvalidAuthorizationError extends Error {
  readonly code = 'INVALID_AUTHORIZATION';
  readonly reason: string;
  constructor(reason: string) {
    super(`Autorización de devolución inválida: ${reason}`);
    this.reason = reason;
  }
}

function getSecret(): Buffer {
  const raw = process.env[SECRET_ENV];
  if (!raw || raw.length < 32) {
    throw new Error(`${SECRET_ENV} no configurado (mínimo 32 bytes). Requerido para firmar devoluciones.`);
  }
  return Buffer.from(raw, 'utf8');
}

/**
 * Canonicaliza el payload para que firmante y verificador generen el mismo hash.
 * El orden y separadores son fijos: cualquier campo distinto cambia la firma.
 */
function canonicalize(payload: Omit<DevolucionAuthorization, 'signature'> & { empresa_id: string }): string {
  return [
    'v1',
    payload.empresa_id,
    payload.autorizador_id,
    payload.pedido_id,
    payload.pago_id_original,
    String(payload.importe_max_centavos),
    payload.ts,
  ].join('|');
}

/** Firma una autorización. Lo hace SOLO el servidor tras verificar que
 *  el autorizador es Admin de la empresa y que los parámetros vienen de él. */
export function signDevolucionAuthorization(params: {
  empresa_id: string;
  autorizador_id: string;
  pedido_id: string;
  pago_id_original: string;
  importe_max_centavos: number;
}, now: () => Date = () => new Date()): DevolucionAuthorization {
  const ts = now().toISOString();
  const canon = canonicalize({ ...params, ts });
  const signature = createHmac('sha256', getSecret()).update(canon).digest('base64url');
  return {
    autorizador_id: params.autorizador_id,
    pedido_id: params.pedido_id,
    pago_id_original: params.pago_id_original,
    importe_max_centavos: params.importe_max_centavos,
    ts,
    signature,
  };
}

/** Verifica una autorización en servidor. Rechaza:
 *  - firma inválida (manipulada o emitida con otro secreto / otra versión)
 *  - firma emitida para otra empresa, pedido, pago o importe_max
 *  - firma caducada (> maxAgeMs desde ts)
 */
export function verifyDevolucionAuthorization(params: {
  auth: DevolucionAuthorization;
  empresa_id: string;
  pedido_id: string;
  pago_id_original: string;
  importe_solicitado_centavos: number;
  maxAgeMs?: number;
}, now: () => Date = () => new Date()): void {
  const { auth, empresa_id, pedido_id, pago_id_original, importe_solicitado_centavos } = params;
  const maxAgeMs = params.maxAgeMs ?? 30 * 60_000;  // 30 min por defecto

  if (auth.pedido_id !== pedido_id) throw new InvalidAuthorizationError('pedido_id no coincide');
  if (auth.pago_id_original !== pago_id_original) throw new InvalidAuthorizationError('pago_id_original no coincide');
  if (auth.importe_max_centavos < importe_solicitado_centavos) {
    throw new InvalidAuthorizationError('importe solicitado excede importe_max');
  }

  const tsMs = Date.parse(auth.ts);
  if (!Number.isFinite(tsMs)) throw new InvalidAuthorizationError('ts no parseable');
  const age = now().getTime() - tsMs;
  if (age < 0 || age > maxAgeMs) throw new InvalidAuthorizationError(`token fuera de ventana (${age}ms)`);

  const canon = canonicalize({
    empresa_id,
    autorizador_id: auth.autorizador_id,
    pedido_id: auth.pedido_id,
    pago_id_original: auth.pago_id_original,
    importe_max_centavos: auth.importe_max_centavos,
    ts: auth.ts,
  });
  const expected = createHmac('sha256', getSecret()).update(canon).digest('base64url');

  // timingSafeEqual requiere misma longitud; si no, la firma es inválida sin filtrar info.
  const a = Buffer.from(auth.signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new InvalidAuthorizationError('firma no coincide');
  }
}
