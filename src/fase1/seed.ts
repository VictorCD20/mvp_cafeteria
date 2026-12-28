// Semillas ficticias para la demo local.
// Ejecutar con: CODIA_SESSION_SECRET=... CODIA_DEVOLUCION_SECRET=... npx tsx src/fase1/seed.ts
// (o cualquier runtime TS strip-only equivalente: node --experimental-strip-types).
import fs from 'node:fs';
import path from 'node:path';
import { createJsonRepos } from './repos/json/index.ts';
import { commitAtomic } from './repos/json/wal.ts';
import { encodeEnvelope } from './repos/json/store.ts';
import { newId } from './ids.ts';
import { cents } from './money.ts';
import { hashPin } from './auth/pin.ts';
import type { Id, Empresa, Sucursal, Usuario, Area, Mesa, CajaFisica, Categoria, Producto, ProductoPrecio, IsoDateTime } from './types.ts';

const DATA_DIR = process.env.CODIA_DATA_DIR ?? path.join(process.cwd(), 'data');

function iso(d = new Date()): IsoDateTime {
  return d.toISOString() as IsoDateTime;
}

async function seed(): Promise<void> {
  // Clean start si ya existía data/.
  if (fs.existsSync(DATA_DIR)) fs.rmSync(DATA_DIR, { recursive: true, force: true });
  fs.mkdirSync(DATA_DIR, { recursive: true });

  const empresa_id = newId();
  const sucursal_id = newId();

  const empresa: Empresa = {
    id: empresa_id, nombre: 'Cafetería CODIA',
    zona_horaria: 'America/Mexico_City', created_at: iso(),
  };
  const sucursal: Sucursal = {
    id: sucursal_id, empresa_id, nombre: 'Matriz', activa: true,
  };

  const admin: Usuario = {
    id: newId(), empresa_id, sucursal_id, rol: 'administrador',
    nombre: 'Víctor Admin', login: 'admin', pin_hash: hashPin('1234'),
    activo: true, created_at: iso(), rol_rev: 1,
    fallos_consecutivos: 0, bloqueado_hasta: null,
  };
  const caja: Usuario = {
    id: newId(), empresa_id, sucursal_id, rol: 'caja',
    nombre: 'Kevin Caja', login: 'caja', pin_hash: hashPin('5678'),
    activo: true, created_at: iso(), rol_rev: 1,
    fallos_consecutivos: 0, bloqueado_hasta: null,
  };
  const mesero: Usuario = {
    id: newId(), empresa_id, sucursal_id, rol: 'mesero',
    nombre: 'Ana Mesera', login: 'mesero', pin_hash: hashPin('9999'),
    activo: true, created_at: iso(), rol_rev: 1,
    fallos_consecutivos: 0, bloqueado_hasta: null,
  };

  const cajaFisica: CajaFisica = {
    id: newId(), sucursal_id, nombre: 'Caja 1', activa: true,
  };

  const areaInterior: Area = { id: newId(), sucursal_id, nombre: 'Interior', orden: 1, activa: true };
  const areaTerraza: Area = { id: newId(), sucursal_id, nombre: 'Terraza', orden: 2, activa: true };
  const mesas: Mesa[] = [
    { id: newId(), area_id: areaInterior.id, nombre: 'Mesa 1', activa: true },
    { id: newId(), area_id: areaInterior.id, nombre: 'Mesa 2', activa: true },
    { id: newId(), area_id: areaTerraza.id,  nombre: 'Terraza A', activa: true },
  ];

  const catBebidas: Categoria = { id: newId(), sucursal_id, nombre: 'Bebidas', orden: 1, activa: true };
  const catPanes: Categoria   = { id: newId(), sucursal_id, nombre: 'Panadería', orden: 2, activa: true };

  const prods: Array<{ p: Producto; precio: number }> = [
    { p: { id: newId(), categoria_id: catBebidas.id, nombre: 'Café americano', sku: 'CAF-AME', activo: true }, precio: 4500 },
    { p: { id: newId(), categoria_id: catBebidas.id, nombre: 'Latte',          sku: 'CAF-LAT', activo: true }, precio: 5500 },
    { p: { id: newId(), categoria_id: catPanes.id,   nombre: 'Concha',         sku: 'PAN-CON', activo: true }, precio: 3000 },
    { p: { id: newId(), categoria_id: catPanes.id,   nombre: 'Croissant',      sku: 'PAN-CRO', activo: true }, precio: 3500 },
  ];
  const precios: ProductoPrecio[] = prods.map(({ p, precio }) => ({
    id: newId(), producto_id: p.id, importe_centavos: cents(precio),
    vigente_desde: iso(), vigente_hasta: null,
  }));

  // Volcar todo con commitAtomic.
  const envWrite = <T>(rel: string, value: T) => ({
    relPath: rel, from_version: null as null, to_version: 1,
    content: encodeEnvelope(value, 1),
  });

  const sucPrefix = `empresas/${empresa_id}/sucursales/${sucursal_id}`;
  await commitAtomic([
    envWrite(`empresas/${empresa_id}/_root.json`, empresa),
    envWrite(`empresas/${empresa_id}/sucursales/${sucursal_id}.json`, sucursal),
    envWrite(`${sucPrefix}/usuarios/${admin.id}.json`, admin),
    envWrite(`${sucPrefix}/usuarios/${caja.id}.json`, caja),
    envWrite(`${sucPrefix}/usuarios/${mesero.id}.json`, mesero),
    envWrite(`${sucPrefix}/cajas/${cajaFisica.id}.json`, cajaFisica),
    envWrite(`${sucPrefix}/areas/${areaInterior.id}.json`, areaInterior),
    envWrite(`${sucPrefix}/areas/${areaTerraza.id}.json`, areaTerraza),
    ...mesas.map((m) => envWrite(`${sucPrefix}/mesas/${m.id}.json`, m)),
    envWrite(`${sucPrefix}/categorias/${catBebidas.id}.json`, catBebidas),
    envWrite(`${sucPrefix}/categorias/${catPanes.id}.json`, catPanes),
    ...prods.map(({ p }) => envWrite(`${sucPrefix}/productos/${p.id}.json`, p)),
    ...precios.map((pp) => envWrite(`${sucPrefix}/producto_precios/${pp.id}.json`, pp)),
  ], { dataDir: DATA_DIR });

  // Marcador de empresa para byId y listados globales.
  await commitAtomic([
    envWrite(`empresas/${empresa_id}.json`, { id: empresa_id, nombre: empresa.nombre }),
  ], { dataDir: DATA_DIR });

  // Smoke de la fábrica para detectar roturas tempranas.
  createJsonRepos({ dataDir: DATA_DIR });
  console.log('Semilla OK en', DATA_DIR);
  console.log('empresa_id  =', empresa_id);
  console.log('sucursal_id =', sucursal_id);
  console.log('Usuarios (login / PIN):');
  console.log('  admin  / 1234  (Administrador)');
  console.log('  caja   / 5678  (Caja)');
  console.log('  mesero / 9999  (Mesero)');
}

seed().catch((e) => { console.error(e); process.exit(1); });

function _unused(id: Id): Id { return id; }
void _unused;
