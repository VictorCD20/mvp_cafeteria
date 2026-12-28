// UUID v7: ordenado por tiempo. Implementación mínima sin dependencias.
// Formato: 48 bits de ms unix | 4 bits versión (7) | 12 bits rand | 2 bits variante | 62 bits rand.
import { randomFillSync } from 'node:crypto';
import type { Id } from './types.ts';

export function newId(): Id {
  const ms = Date.now();
  const rand = Buffer.alloc(10);
  randomFillSync(rand);

  // Construir el buffer de 16 bytes.
  const b = Buffer.alloc(16);
  // 48-bit timestamp
  b[0] = (ms / 2 ** 40) & 0xff;
  b[1] = (ms / 2 ** 32) & 0xff;
  b[2] = (ms / 2 ** 24) & 0xff;
  b[3] = (ms / 2 ** 16) & 0xff;
  b[4] = (ms / 2 ** 8) & 0xff;
  b[5] = ms & 0xff;
  // 4-bit version 7 en bits altos, luego 12 bits aleatorios.
  b[6] = 0x70 | (rand[0] & 0x0f);
  b[7] = rand[1];
  // 2-bit variante 10, 62 bits aleatorios.
  b[8] = 0x80 | (rand[2] & 0x3f);
  b[9] = rand[3];
  b[10] = rand[4];
  b[11] = rand[5];
  b[12] = rand[6];
  b[13] = rand[7];
  b[14] = rand[8];
  b[15] = rand[9];

  const hex = b.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}` as Id;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isId(value: string): value is Id {
  return UUID_RE.test(value);
}

export function asId(value: string): Id {
  if (!isId(value)) throw new Error(`id inválido: ${value}`);
  return value as Id;
}
