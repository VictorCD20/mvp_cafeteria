// Hash y verificación de PIN con scrypt. argon2id sería preferible pero exige
// dependencia nativa; scrypt viene en node:crypto con parámetros equivalentes
// en coste y resistencia a GPU para un PIN de 4-8 dígitos.
import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';

const N = 2 ** 14;  // costo CPU (dentro del maxmem default de Node)
const r = 8;
const p = 1;
const KEY_LEN = 32;
const SALT_LEN = 16;
const MAXMEM = 128 * N * r * 2;  // margen 2× sobre el mínimo requerido

export function hashPin(pin: string): string {
  if (!/^\d{4,8}$/.test(pin)) throw new Error('PIN inválido: 4-8 dígitos');
  const salt = randomBytes(SALT_LEN);
  const key = scryptSync(pin, salt, KEY_LEN, { N, r, p, maxmem: MAXMEM });
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

export function verifyPin(pin: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, Ns, rs, ps, saltB64, keyB64] = parts;
  try {
    const salt = Buffer.from(saltB64, 'base64url');
    const expected = Buffer.from(keyB64, 'base64url');
    if (expected.length === 0) return false;
    const Nn = Number(Ns), rn = Number(rs), pn = Number(ps);
    if (!Number.isFinite(Nn) || !Number.isFinite(rn) || !Number.isFinite(pn)) return false;
    const got = scryptSync(pin, salt, expected.length, { N: Nn, r: rn, p: pn, maxmem: 128 * Nn * rn * 2 });
    return got.length === expected.length && timingSafeEqual(got, expected);
  } catch {
    // Parámetros de scrypt corruptos, salt/key inválidos, etc. → hash no válido.
    return false;
  }
}
