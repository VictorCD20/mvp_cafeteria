'use client';
import { useEffect, useState } from 'react';

type Area = { id: string; nombre: string; orden: number; activa: boolean };
type Mesa = { id: string; area_id: string; nombre: string; activa: boolean };

export default function AreasPage() {
  const [areas, setAreas] = useState<Area[]>([]);
  const [mesas, setMesas] = useState<Mesa[]>([]);
  const [area, setArea] = useState<{ id?: string; nombre: string; orden: number; activa: boolean }>({ nombre: '', orden: 1, activa: true });
  const [mesa, setMesa] = useState<{ id?: string; area_id: string; nombre: string; activa: boolean }>({ area_id: '', nombre: '', activa: true });
  const [err, setErr] = useState<string | null>(null);

  /* eslint-disable react-hooks/set-state-in-effect */
  async function reload() {
    const [ra, rm] = await Promise.all([fetch('/api/fase1/admin/areas'), fetch('/api/fase1/admin/mesas')]);
    const [ba, bm] = await Promise.all([ra.json(), rm.json()]);
    if (ba.ok) setAreas(ba.data); if (bm.ok) setMesas(bm.data);
  }
  useEffect(() => { reload(); /* eslint-disable-line react-hooks/exhaustive-deps */ }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  async function saveArea(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch('/api/fase1/admin/areas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(area) });
    const b = await r.json(); if (!b.ok) { setErr(b.message); return; }
    setArea({ nombre: '', orden: areas.length + 1, activa: true }); reload();
  }
  async function saveMesa(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch('/api/fase1/admin/mesas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(mesa) });
    const b = await r.json(); if (!b.ok) { setErr(b.message); return; }
    setMesa({ area_id: '', nombre: '', activa: true }); reload();
  }

  return (
    <div className="space-y-8 max-w-3xl">
      <section>
        <h2 className="text-xl font-semibold mb-3">Áreas</h2>
        <form onSubmit={saveArea} className="flex gap-2 mb-3">
          <input placeholder="Nombre" value={area.nombre} onChange={(e) => setArea({ ...area, nombre: e.target.value })}
            className="bg-stone-800 px-2 py-1 rounded flex-1" required />
          <input type="number" value={area.orden} onChange={(e) => setArea({ ...area, orden: Number(e.target.value) })}
            className="bg-stone-800 px-2 py-1 rounded w-20" />
          <label className="flex items-center gap-1 text-sm">
            <input type="checkbox" checked={area.activa} onChange={(e) => setArea({ ...area, activa: e.target.checked })} />Activa
          </label>
          <button className="bg-amber-600 hover:bg-amber-500 rounded px-3">{area.id ? 'Guardar' : 'Añadir'}</button>
        </form>
        <ul className="text-sm space-y-1">
          {areas.sort((a, b) => a.orden - b.orden).map((a) => (
            <li key={a.id} className="flex gap-3">
              <button onClick={() => setArea({ id: a.id, nombre: a.nombre, orden: a.orden, activa: a.activa })} className="underline">
                #{a.orden} {a.nombre}
              </button>
              <span className={a.activa ? 'text-emerald-400' : 'text-stone-500'}>{a.activa ? 'activa' : 'inactiva'}</span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="text-xl font-semibold mb-3">Mesas</h2>
        <form onSubmit={saveMesa} className="flex gap-2 mb-3">
          <select value={mesa.area_id} onChange={(e) => setMesa({ ...mesa, area_id: e.target.value })}
            className="bg-stone-800 px-2 py-1 rounded" required>
            <option value="">— Área —</option>
            {areas.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
          </select>
          <input placeholder="Nombre de la mesa" value={mesa.nombre} onChange={(e) => setMesa({ ...mesa, nombre: e.target.value })}
            className="bg-stone-800 px-2 py-1 rounded flex-1" required />
          <label className="flex items-center gap-1 text-sm">
            <input type="checkbox" checked={mesa.activa} onChange={(e) => setMesa({ ...mesa, activa: e.target.checked })} />Activa
          </label>
          <button className="bg-amber-600 hover:bg-amber-500 rounded px-3">{mesa.id ? 'Guardar' : 'Añadir'}</button>
        </form>
        <ul className="text-sm space-y-1">
          {mesas.map((m) => {
            const a = areas.find((x) => x.id === m.area_id);
            return (
              <li key={m.id} className="flex gap-3">
                <button onClick={() => setMesa({ id: m.id, area_id: m.area_id, nombre: m.nombre, activa: m.activa })} className="underline">
                  {a?.nombre ?? '?'} · {m.nombre}
                </button>
                <span className={m.activa ? 'text-emerald-400' : 'text-stone-500'}>{m.activa ? 'activa' : 'inactiva'}</span>
              </li>
            );
          })}
        </ul>
      </section>

      {err && <p className="text-red-400 text-sm">{err}</p>}
    </div>
  );
}
