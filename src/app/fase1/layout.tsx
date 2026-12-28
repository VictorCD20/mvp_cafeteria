import Link from 'next/link';

export default function Fase1Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-stone-950 text-amber-50">
      <header className="border-b border-amber-900/40 px-6 py-3 flex gap-6 items-center">
        <span className="font-semibold">CODIA · Fase 1</span>
        <nav className="flex gap-4 text-sm">
          <Link className="hover:text-amber-400" href="/fase1">Inicio</Link>
          <Link className="hover:text-amber-400" href="/fase1/admin/empleados">Empleados</Link>
          <Link className="hover:text-amber-400" href="/fase1/admin/areas">Áreas y mesas</Link>
          <Link className="hover:text-amber-400" href="/fase1/admin/catalogo">Catálogo</Link>
        </nav>
        <form action="/api/fase1/logout" method="POST" className="ml-auto">
          <button className="text-sm underline" type="submit">Cerrar sesión</button>
        </form>
      </header>
      <main className="p-6">{children}</main>
    </div>
  );
}
