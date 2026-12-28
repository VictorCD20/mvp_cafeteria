'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

type Me = { usuario: { nombre: string; rol: string; login: string }; scope: { empresa_id: string; sucursal_id: string } } | null;

export default function Fase1Home() {
  const router = useRouter();
  const [me, setMe] = useState<Me>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    fetch('/api/fase1/me').then(async (r) => {
      if (r.status === 401) { router.replace('/fase1/login'); return; }
      const body = await r.json();
      if (body.ok) setMe(body.data); else setErr(body.message);
    });
  }, [router]);
  if (err) return <p className="text-red-400">{err}</p>;
  if (!me) return <p>Cargando…</p>;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Bienvenido, {me.usuario.nombre}</h1>
      <p className="text-amber-200">Rol: <strong>{me.usuario.rol}</strong></p>
      <p className="text-sm text-amber-400/70">empresa: {me.scope.empresa_id}</p>
      <p className="text-sm text-amber-400/70">sucursal: {me.scope.sucursal_id}</p>
      <p className="mt-6 text-sm text-amber-200/80">
        Usa el menú superior para configurar empleados, áreas, mesas y catálogo.
      </p>
    </div>
  );
}
