// Child que abre un turno con TxnRunner y crashea en el punto indicado.
import { readFileSync } from 'node:fs';
import { createJsonTxnRunner } from '../../src/fase1/repos/json/txnRunner.ts';
import { createCashShiftRepo } from '../../src/fase1/repos/json/cashShiftRepo.ts';
import type { Id, TurnoCaja } from '../../src/fase1/types.ts';
import type { TenancyScope } from '../../src/fase1/repos/contracts.ts';
import { cents } from '../../src/fase1/money.ts';

const dataDir = process.argv[2];
const point = process.argv[3];  // crash point o 'none'
const payloadPath = process.argv[4];

interface Payload {
  scope: TenancyScope;
  actor: Id;
  turno: TurnoCaja;
  opKey: string;
}

const payload = JSON.parse(readFileSync(payloadPath, 'utf8')) as Payload;

// Hook de crash por defecto del módulo WAL (interceptado por commitAtomic
// cuando no se le pasa crashHook explícito).
import { setDefaultCrashHook, type CrashPoint } from '../../src/fase1/repos/json/wal.ts';
if (point !== 'none') {
  setDefaultCrashHook({
    at(p: CrashPoint) {
      if (p === point) {
        process.stderr.write(`CRASHING at ${p}\n`);
        process.kill(process.pid, 'SIGKILL');
      }
    },
  });
}

const runner = createJsonTxnRunner({ dataDir });
const repo = createCashShiftRepo({ dataDir });

const turno: TurnoCaja = {
  ...payload.turno,
  fondo_inicial_centavos: cents(payload.turno.fondo_inicial_centavos as unknown as number),
};

runner.runIdempotent(payload.scope, payload.actor, payload.opKey, async (txn) => {
  repo.upsert(txn, turno);
  txn.recordOperation(payload.opKey, { entidad: 'turnos', id: turno.id });
  txn.audit({
    empresa_id: payload.scope.empresa_id,
    actor_id: payload.actor,
    entidad: 'turno_caja',
    entidad_id: turno.id,
    accion: 'abrir',
    payload: { fondo: payload.turno.fondo_inicial_centavos },
    motivo: null,
  });
  return turno;
}).then(() => process.exit(0)).catch((e) => {
  process.stderr.write(`ERR ${e?.message ?? e}\n`);
  process.exit(1);
});
