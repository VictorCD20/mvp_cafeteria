'use client';
import { useEffect, useState } from 'react';

type Usuario = {
  id: string; nombre: string; login: string;
  rol: 'administrador' | 'caja' | 'mesero';
  activo: boolean; rol_rev: number; bloqueado_hasta: string | null;
};

export default function EmpleadosPage() {
  const [users, setUsers] = useState<Usuario[]>([]);
  const [form, setForm] = useState<{ id?: string; nombre: string; login: string; rol: Usuario['rol']; pin: string; activo: boolean }>({
    nombre: '', login: '', rol: 'caja', pin: '', activo: true,
  });
  const [err, setErr] = useState<string | null>(null);

  /* eslint-disable react-hooks/set-state-in-effect */
  async function reload() {
    const r = await fetch('/api/fase1/admin/usuarios');
    const b = await r.json();
    if (b.ok) setUsers(b.data as Usuario[]); else setErr(b.message);
  }
  useEffect(() => { reload(); /* eslint-disable-line react-hooks/exhaustive-deps */ }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch('/api/fase1/admin/usuarios', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const b = await r.json();
    if (!b.ok) { setErr(b.message); return; }
    setForm({ nombre: '', login: '', rol: 'caja', pin: '', activo: true });
    setErr(null);
    reload();
  }

  function edit(u: Usuario) {
    setForm({ id: u.id, nombre: u.nombre, login: u.login, rol: u.rol, pin: '', activo: u.activo });
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <h1 className="text-2xl font-semibold">Empleados</h1>

      <form onSubmit={submit} className="grid grid-cols-2 gap-3 border border-amber-900/40 rounded p-4 bg-stone-900">
        <input placeholder="Nombre" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })}
          className="bg-stone-800 px-2 py-1 rounded" required />
        <input placeholder="Usuario (login)" value={form.login} onChange={(e) => setForm({ ...form, login: e.target.value })}
          className="bg-stone-800 px-2 py-1 rounded" required />
        <select value={form.rol} onChange={(e) => setForm({ ...form, rol: e.target.value as Usuario['rol'] })}
          className="bg-stone-800 px-2 py-1 rounded">
          <option value="administrador">Administrador</option>
          <option value="caja">Caja</option>
          <option value="mesero">Mesero</option>
        </select>
        <input placeholder={form.id ? 'Nuevo PIN (opcional)' : 'PIN 4-8 dígitos'} value={form.pin}
          onChange={(e) => setForm({ ...form, pin: e.target.value })}
          className="bg-stone-800 px-2 py-1 rounded" type="password" inputMode="numeric" />
        <label className="flex items-center gap-2 col-span-2">
          <input type="checkbox" checked={form.activo} onChange={(e) => setForm({ ...form, activo: e.target.checked })} />
          <span>Activo</span>
        </label>
        <button className="col-span-2 bg-amber-600 hover:bg-amber-500 rounded py-2 font-semibold">
          {form.id ? 'Guardar cambios' : 'Crear empleado'}
        </button>
        {err && <p className="col-span-2 text-red-400 text-sm">{err}</p>}
      </form>

      <table className="w-full text-sm">
        <thead className="text-amber-400 text-left">
          <tr><th>Nombre</th><th>Usuario</th><th>Rol</th><th>Estado</th><th></th></tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id} className="border-t border-amber-900/20">
              <td className="py-2">{u.nombre}</td>
              <td>{u.login}</td>
              <td>{u.rol}</td>
              <td>
                {u.activo ? <span className="text-emerald-400">activo</span>
                  : <span className="text-stone-400">inactivo</span>}
                {u.bloqueado_hasta && <span className="ml-2 text-red-400">bloqueado</span>}
              </td>
              <td><button className="underline" onClick={() => edit(u)}>editar</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-amber-300/60">
        Al cambiar rol o desactivar, las sesiones activas del empleado quedan revocadas (rol_rev avanza).
      </p>
    </div>
  );
}
