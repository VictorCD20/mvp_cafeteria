// Importes en centavos enteros. Sin decimales. Toda aritmética se hace aquí.
import type { Centavos } from './types.ts';

export function cents(n: number): Centavos {
  if (!Number.isInteger(n)) throw new Error(`cantidad no entera: ${n}`);
  return n as Centavos;
}

export function addC(a: Centavos, b: Centavos): Centavos {
  return cents((a as number) + (b as number));
}

export function subC(a: Centavos, b: Centavos): Centavos {
  return cents((a as number) - (b as number));
}

export function mulC(a: Centavos, factor: number): Centavos {
  if (!Number.isInteger(factor)) throw new Error('factor debe ser entero');
  return cents((a as number) * factor);
}

export function sumC(xs: ReadonlyArray<Centavos>): Centavos {
  let acc = 0;
  for (const x of xs) acc += x as number;
  return cents(acc);
}

/** Formato MXN sin cálculo; solo presentación. */
export function formatMXN(c: Centavos): string {
  const n = (c as number) / 100;
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n);
}

export const ZERO: Centavos = cents(0);
