'use client';
import { useEffect, useState } from 'react';

type Categoria = { id: string; nombre: string; orden: number; activa: boolean };
type Producto = { id: string; categoria_id: string; nombre: string; sku: string; activo: boolean };
type ProductoPrecio = { id: string; producto_id: string; importe_centavos: number; vigente_desde: string; vigente_hasta: string | null };

export default function CatalogoPage() {
  const [cats, setCats] = useState<Categoria[]>([]);
  const [prods, setProds] = useState<Producto[]>([]);
  const [precios, setPrecios] = useState<ProductoPrecio[]>([]);
  const [cat, setCat] = useState<{ nombre: string; orden: number; activa: boolean }>({ nombre: '', orden: 1, activa: true });
  const [prod, setProd] = useState<{ id?: string; categoria_id: string; nombre: string; sku: string; activo: boolean; precio_centavos: number }>({ categoria_id: '', nombre: '', sku: '', activo: true, precio_centavos: 0 });
  const [err, setErr] = useState<string | null>(null);

  /* eslint-disable react-hooks/set-state-in-effect */
  async function reload() {
    const r = await fetch('/api/fase1/admin/catalogo');
    const b = await r.json();
    if (b.ok) { setCats(b.data.categorias); setProds(b.data.productos); setPrecios(b.data.precios); }
  }
  useEffect(() => { reload(); /* eslint-disable-line react-hooks/exhaustive-deps */ }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  async function saveCat(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch('/api/fase1/admin/catalogo', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tipo: 'categoria', value: cat }),
    });
    const b = await r.json(); if (!b.ok) { setErr(b.message); return; }
    setCat({ nombre: '', orden: cats.length + 1, activa: true }); reload();
  }

  async function saveProd(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch('/api/fase1/admin/catalogo', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tipo: 'producto', value: prod }),
    });
    const b = await r.json(); if (!b.ok) { setErr(b.message); return; }
    setProd({ categoria_id: '', nombre: '', sku: '', activo: true, precio_centavos: 0 }); reload();
  }

  function precioVigente(pid: string): number | null {
    const p = precios.find((pp) => pp.producto_id === pid && pp.vigente_hasta === null);
    return p?.importe_centavos ?? null;
  }

  return (
    <div className="space-y-8 max-w-3xl">
      <section>
        <h2 className="text-xl font-semibold mb-3">Categorías</h2>
        <form onSubmit={saveCat} className="flex gap-2 mb-3">
          <input placeholder="Nombre" value={cat.nombre} onChange={(e) => setCat({ ...cat, nombre: e.target.value })} className="bg-stone-800 px-2 py-1 rounded flex-1" required />
          <input type="number" value={cat.orden} onChange={(e) => setCat({ ...cat, orden: Number(e.target.value) })} className="bg-stone-800 px-2 py-1 rounded w-20" />
          <button className="bg-amber-600 hover:bg-amber-500 rounded px-3">Añadir</button>
        </form>
        <ul className="text-sm">{cats.sort((a, b) => a.orden - b.orden).map((c) => <li key={c.id}>#{c.orden} {c.nombre}</li>)}</ul>
      </section>

      <section>
        <h2 className="text-xl font-semibold mb-3">Productos</h2>
        <form onSubmit={saveProd} className="grid grid-cols-6 gap-2 mb-3">
          <select value={prod.categoria_id} onChange={(e) => setProd({ ...prod, categoria_id: e.target.value })} className="bg-stone-800 px-2 py-1 rounded col-span-2" required>
            <option value="">— Categoría —</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
          <input placeholder="Nombre" value={prod.nombre} onChange={(e) => setProd({ ...prod, nombre: e.target.value })} className="bg-stone-800 px-2 py-1 rounded col-span-2" required />
          <input placeholder="SKU" value={prod.sku} onChange={(e) => setProd({ ...prod, sku: e.target.value })} className="bg-stone-800 px-2 py-1 rounded" />
          <input placeholder="Precio (¢)" type="number" value={prod.precio_centavos} onChange={(e) => setProd({ ...prod, precio_centavos: Number(e.target.value) })} className="bg-stone-800 px-2 py-1 rounded" />
          <button className="col-span-6 bg-amber-600 hover:bg-amber-500 rounded py-1.5">{prod.id ? 'Guardar' : 'Añadir producto'}</button>
        </form>
        <table className="w-full text-sm">
          <thead className="text-amber-400 text-left"><tr><th>Categoría</th><th>Nombre</th><th>SKU</th><th>Precio vigente</th><th></th></tr></thead>
          <tbody>
            {prods.map((p) => {
              const c = cats.find((x) => x.id === p.categoria_id);
              const centavos = precioVigente(p.id);
              return (
                <tr key={p.id} className="border-t border-amber-900/20">
                  <td className="py-1">{c?.nombre ?? '?'}</td>
                  <td>{p.nombre}</td>
                  <td>{p.sku}</td>
                  <td>{centavos != null ? `$${(centavos / 100).toFixed(2)}` : '—'}</td>
                  <td><button className="underline" onClick={() => setProd({ id: p.id, categoria_id: p.categoria_id, nombre: p.nombre, sku: p.sku, activo: p.activo, precio_centavos: centavos ?? 0 })}>editar</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {err && <p className="text-red-400 text-sm">{err}</p>}
    </div>
  );
}
