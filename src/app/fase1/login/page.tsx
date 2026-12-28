'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const router = useRouter();
  const [login, setLogin] = useState('');
  const [pin, setPin] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setLoading(true);
    const r = await fetch('/api/fase1/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login, pin }),
    });
    setLoading(false);
    const body = await r.json();
    if (!body.ok) { setErr(body.message); return; }
    router.replace('/fase1');
  }

  return (
    <div className="min-h-screen bg-stone-950 text-amber-50 flex items-center justify-center p-6">
      <form onSubmit={onSubmit} className="w-full max-w-sm space-y-4 border border-amber-900/40 rounded-lg p-6 bg-stone-900">
        <h1 className="text-xl font-semibold">Ingreso al POS</h1>
        <label className="block">
          <span className="text-sm">Usuario</span>
          <input autoFocus value={login} onChange={(e) => setLogin(e.target.value)}
            className="w-full mt-1 rounded bg-stone-800 border border-amber-900/40 px-3 py-2"
            autoComplete="username" />
        </label>
        <label className="block">
          <span className="text-sm">PIN (4-8 dígitos)</span>
          <input value={pin} onChange={(e) => setPin(e.target.value)} type="password"
            inputMode="numeric" pattern="[0-9]*"
            className="w-full mt-1 rounded bg-stone-800 border border-amber-900/40 px-3 py-2"
            autoComplete="current-password" />
        </label>
        {err && <p className="text-red-400 text-sm">{err}</p>}
        <button disabled={loading} className="w-full rounded bg-amber-600 hover:bg-amber-500 disabled:opacity-60 py-2 font-semibold">
          {loading ? 'Entrando…' : 'Entrar'}
        </button>
        <p className="text-xs text-amber-400/70">
          Demo local: admin/1234 · caja/5678 · mesero/9999
        </p>
      </form>
    </div>
  );
}
