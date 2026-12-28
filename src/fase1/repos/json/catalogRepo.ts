// Repositorio JSON de catálogo + topología (areas, mesas, cajas).
import type {
  Area, Mesa, CajaFisica, Categoria, Producto, ProductoPrecio,
  Variante, VariantePrecio, Extra, ExtraPrecio,
} from '../../types.ts';
import type { CatalogRepo, TenancyScope, Txn } from '../contracts.ts';
import { readAll } from './store.ts';
import { getDataDir } from './paths.ts';

export function createCatalogRepo(opts: { dataDir?: string } = {}): CatalogRepo {
  const dataDir = opts.dataDir ?? getDataDir();

  const dir = (scope: TenancyScope, entity: string): string =>
    `empresas/${scope.empresa_id}/sucursales/${scope.sucursal_id}/${entity}`;

  async function list<T>(scope: TenancyScope, entity: string): Promise<T[]> {
    return readAll<T>(dir(scope, entity), dataDir).map((v) => v.value);
  }

  async function up<T extends { id: string }>(txn: Txn, entity: string, value: T): Promise<void> {
    const prev = await txn.read<T>(entity, value.id as import('../../types.ts').Id);
    txn.stage(entity, value.id as import('../../types.ts').Id, prev, value);
  }

  return {
    listAreas: (s) => list<Area>(s, 'areas'),
    upsertArea: (t, a) => up(t, 'areas', a),
    listMesas: (s) => list<Mesa>(s, 'mesas'),
    upsertMesa: (t, m) => up(t, 'mesas', m),
    listCajas: (s) => list<CajaFisica>(s, 'cajas'),
    upsertCaja: (t, c) => up(t, 'cajas', c),
    listCategorias: (s) => list<Categoria>(s, 'categorias'),
    upsertCategoria: (t, c) => up(t, 'categorias', c),
    listProductos: (s) => list<Producto>(s, 'productos'),
    upsertProducto: (t, p) => up(t, 'productos', p),
    listProductoPrecios: (s) => list<ProductoPrecio>(s, 'producto_precios'),
    upsertProductoPrecio: (t, pp) => up(t, 'producto_precios', pp),
    listVariantes: (s) => list<Variante>(s, 'variantes'),
    listVariantePrecios: (s) => list<VariantePrecio>(s, 'variante_precios'),
    listExtras: (s) => list<Extra>(s, 'extras'),
    listExtraPrecios: (s) => list<ExtraPrecio>(s, 'extra_precios'),
  };
}
