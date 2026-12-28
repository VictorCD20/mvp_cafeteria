// Store helpers compartidos por los repos JSON: lectura segura, resolución
// de paths por entidad y serialización del "envelope" versionado.
import fs from 'node:fs';
import { safeJoin, getDataDir } from './paths.ts';
import type { Id } from '../../types.ts';
import type { Versioned } from '../contracts.ts';

export interface Envelope<T> {
  schema_version: number;
  version: number;
  value: T;
  updated_at: string;
}

const SCHEMA_VERSION = 1;

export function readEnvelope<T>(relPath: string, dataDir = getDataDir()): Envelope<T> | null {
  try {
    const raw = fs.readFileSync(safeJoin(dataDir, relPath), 'utf8');
    return JSON.parse(raw) as Envelope<T>;
  } catch {
    return null;
  }
}

export function readVersioned<T>(relPath: string, dataDir = getDataDir()): Versioned<T> | null {
  const env = readEnvelope<T>(relPath, dataDir);
  return env ? { version: env.version, value: env.value } : null;
}

export function encodeEnvelope<T>(value: T, version: number): string {
  const env: Envelope<T> = {
    schema_version: SCHEMA_VERSION,
    version,
    value,
    updated_at: new Date().toISOString(),
  };
  return JSON.stringify(env);
}

export function listDir(relDir: string, dataDir = getDataDir()): string[] {
  try {
    const abs = safeJoin(dataDir, relDir);
    return fs.readdirSync(abs).filter((f) => f.endsWith('.json'));
  } catch {
    return [];
  }
}

export function readAll<T>(relDir: string, dataDir = getDataDir()): Array<Versioned<T>> {
  const out: Array<Versioned<T>> = [];
  for (const name of listDir(relDir, dataDir)) {
    const v = readVersioned<T>(`${relDir}/${name}`, dataDir);
    if (v) out.push(v);
  }
  return out;
}

export function entityPath(empresa_id: Id, sucursal_id: Id, entity: string, id?: Id): string {
  const base = `empresas/${empresa_id}/sucursales/${sucursal_id}/${entity}`;
  return id ? `${base}/${id}.json` : base;
}

export function opKeysPath(empresa_id: Id, sucursal_id: Id): string {
  return `empresas/${empresa_id}/sucursales/${sucursal_id}/operation_keys.json`;
}

export function auditPath(empresa_id: Id, yyyymm: string): string {
  return `empresas/${empresa_id}/audit/${yyyymm}.json`;
}
