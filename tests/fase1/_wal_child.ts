// Child runner usado por wal-crash.test.ts para forzar un SIGKILL real.
// Protocolo por argv:
//   process.argv[2] = dataDir
//   process.argv[3] = CrashPoint ('before_commit', 'between_commit_and_first_rename', etc.) | 'none'
//   process.argv[4] = tag ('seed' | 'prepare' | 'commit' | 'apply')
// Al alcanzar el crash point configurado, el proceso se auto-mata con SIGKILL.
// Si no hay crash point, completa la operación normalmente y sale con 0.
import { commitAtomic, type CrashPoint, type CrashHook } from '../../src/fase1/repos/json/wal.ts';

const dataDir = process.argv[2];
const point = process.argv[3] as CrashPoint | 'none';
const tag = process.argv[4] ?? 'default';

function envelope(version: number, payload: unknown): string {
  return JSON.stringify({ version, data: payload });
}

function killSelf(p: CrashPoint): never {
  // En Windows, process.kill(pid, 'SIGKILL') termina el proceso sin finally.
  // En POSIX, SIGKILL no puede ser atrapado. En ambos casos es un "crash real".
  process.stderr.write(`CRASHING at ${p}\n`);
  process.kill(process.pid, 'SIGKILL');
  // Nunca llega aquí, pero TS pide un retorno.
  throw new Error('unreachable');
}

const hook: CrashHook = {
  at(p) {
    if (p === point) killSelf(p);
  },
};

const writes = [
  { relPath: `txn-${tag}-a.json`, from_version: null, to_version: 1, content: envelope(1, { tag, which: 'a' }) },
  { relPath: `txn-${tag}-b.json`, from_version: null, to_version: 1, content: envelope(1, { tag, which: 'b' }) },
  { relPath: `txn-${tag}-c.json`, from_version: null, to_version: 1, content: envelope(1, { tag, which: 'c' }) },
];

commitAtomic(writes, { dataDir, crashHook: hook })
  .then(() => process.exit(0))
  .catch((err) => {
    process.stderr.write(`ERROR: ${err?.message ?? err}\n`);
    process.exit(1);
  });
