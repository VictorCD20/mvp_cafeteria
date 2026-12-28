import test from 'node:test';
import assert from 'node:assert/strict';
import { can, assertCan, PermissionDeniedError } from '../../src/fase1/permissions.ts';

test('mesero NO puede cobrar ni reimprimir recibo (decisión A.1)', () => {
  assert.equal(can('mesero', 'pago.registrar'), false);
  assert.equal(can('mesero', 'pago.reimprimir_recibo'), false);
});

test('caja y administrador SÍ cobran', () => {
  assert.equal(can('caja', 'pago.registrar'), true);
  assert.equal(can('administrador', 'pago.registrar'), true);
});

test('solo administrador configura catálogo y usuarios', () => {
  assert.equal(can('administrador', 'admin.config.catalog'), true);
  assert.equal(can('caja', 'admin.config.catalog'), false);
  assert.equal(can('mesero', 'admin.config.usuarios'), false);
});

test('los tres roles crean y envían comanda', () => {
  for (const rol of ['administrador', 'caja', 'mesero'] as const) {
    assert.equal(can(rol, 'pedido.crear'), true);
    assert.equal(can(rol, 'pedido.enviar_comanda'), true);
    assert.equal(can(rol, 'pedido.solicitar_cuenta'), true);
  }
});

test('assertCan lanza PermissionDeniedError para mesero cobrando', () => {
  assert.throws(
    () => assertCan('mesero', 'pago.registrar'),
    (e: Error) => e instanceof PermissionDeniedError,
  );
});

test('descuento excepcional solo lo autoriza administrador', () => {
  assert.equal(can('administrador', 'descuento.aplicar_excepcional'), true);
  assert.equal(can('caja', 'descuento.aplicar_excepcional'), false);
  assert.equal(can('mesero', 'descuento.aplicar_excepcional'), false);
});
