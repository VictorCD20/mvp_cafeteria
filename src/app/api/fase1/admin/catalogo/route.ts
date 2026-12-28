import { endpoint } from '../../../../../fase1/http/endpoint';
import { newId } from '../../../../../fase1/ids';
import { cents } from '../../../../../fase1/money';
import type { Categoria, Producto, ProductoPrecio, Id, IsoDateTime } from '../../../../../fase1/types';

export const GET = endpoint('admin.config.catalog', async ({ repos, scope }) => {
  const [categorias, productos, precios] = await Promise.all([
    repos.catalog.listCategorias(scope),
    repos.catalog.listProductos(scope),
    repos.catalog.listProductoPrecios(scope),
  ]);
  return { categorias, productos, precios };
});

export const POST = endpoint('admin.config.catalog', async ({ req, repos, scope, authz }) => {
  const b = (await req.json()) as
    | { tipo: 'categoria'; value: { id?: Id; nombre: string; orden: number; activa: boolean } }
    | { tipo: 'producto';  value: { id?: Id; categoria_id: Id; nombre: string; sku: string; activo: boolean; precio_centavos: number } };

  if (b.tipo === 'categoria') {
    const c: Categoria = {
      id: b.value.id ?? newId(), sucursal_id: scope.sucursal_id,
      nombre: b.value.nombre, orden: b.value.orden, activa: b.value.activa,
    };
    await repos.txn.run(scope, authz.session.sub, async (txn) => {
      await repos.catalog.upsertCategoria(txn, c);
      txn.audit({
        empresa_id: scope.empresa_id, actor_id: authz.session.sub,
        entidad: 'categoria', entidad_id: c.id, accion: b.value.id ? 'actualizar' : 'crear',
        payload: { nombre: c.nombre }, motivo: null,
      });
    });
    return c;
  }

  const p: Producto = {
    id: b.value.id ?? newId(),
    categoria_id: b.value.categoria_id,
    nombre: b.value.nombre, sku: b.value.sku, activo: b.value.activo,
  };
  // Historia de precios: al crear un producto o cambiar precio, cerramos el
  // precio vigente (vigente_hasta = now) y creamos uno nuevo.
  const now = new Date().toISOString() as IsoDateTime;
  await repos.txn.run(scope, authz.session.sub, async (txn) => {
    await repos.catalog.upsertProducto(txn, p);
    const vigentes = (await repos.catalog.listProductoPrecios(scope))
      .filter((pp) => pp.producto_id === p.id && pp.vigente_hasta === null);
    for (const prev of vigentes) {
      await repos.catalog.upsertProductoPrecio(txn, { ...prev, vigente_hasta: now });
    }
    const nuevo: ProductoPrecio = {
      id: newId(), producto_id: p.id,
      importe_centavos: cents(b.value.precio_centavos),
      vigente_desde: now, vigente_hasta: null,
    };
    await repos.catalog.upsertProductoPrecio(txn, nuevo);
    txn.audit({
      empresa_id: scope.empresa_id, actor_id: authz.session.sub,
      entidad: 'producto', entidad_id: p.id, accion: b.value.id ? 'actualizar' : 'crear',
      payload: { nombre: p.nombre, precio_centavos: b.value.precio_centavos }, motivo: null,
    });
  });
  return { producto: p };
});
