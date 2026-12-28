// Resolución segura de rutas dentro de CODIA_DATA_DIR.
import path from 'node:path';

export function getDataDir(): string {
  const env = process.env.CODIA_DATA_DIR?.trim();
  if (env) return path.resolve(env);
  return path.resolve(process.cwd(), 'data');
}

export function safeJoin(base: string, ...segments: string[]): string {
  const resolved = path.resolve(base, ...segments);
  const baseResolved = path.resolve(base);
  if (!resolved.startsWith(baseResolved + path.sep) && resolved !== baseResolved) {
    throw new Error(`Path traversal rechazado: ${segments.join('/')}`);
  }
  return resolved;
}

export function hashPath(p: string): string {
  // Hash corto, suficiente para nombres de archivo únicos de staging/lock.
  let h = 2166136261;
  for (let i = 0; i < p.length; i++) {
    h ^= p.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
