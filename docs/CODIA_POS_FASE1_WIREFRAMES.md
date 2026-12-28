# CODIA POS · Fase 1 — Wireframes de baja fidelidad

**Versión:** 1.0 (propuesta Gate A) · **Fecha:** 2026-12-28
Wireframes en Markdown/Mermaid. Datos ficticios. No se generan recursos externos ni se usa Figma en este Gate (no autorizado).

## 1. Acceso

```
┌──────────────────────────────────────┐
│           CODIA POS · Acceso         │
│                                      │
│   [ Usuario o PIN ]                  │
│   [ Contraseña  ]                    │
│                                      │
│   ( Iniciar sesión )                 │
│                                      │
│   Recuperar acceso                   │
└──────────────────────────────────────┘
```

## 2. Inicio — Caja (tableta)

```
┌──────────────────── CODIA POS · Caja · Victoria ────────────────────┐
│ Turno abierto · Fondo $500.00          [● En línea]                │
│ ─────────────────────────────────────────────────────────────────── │
│ KPIs rápidos                                                        │
│  Pedidos abiertos: 4   Cuentas solicitadas: 2   Mesas ocupadas: 6   │
│ ─────────────────────────────────────────────────────────────────── │
│ [ + Nuevo pedido ]   [ Mesas ]   [ Pedidos ]   [ Historial ]        │
│ ─────────────────────────────────────────────────────────────────── │
│ Pedidos abiertos                                                    │
│  #A-021 · Mesa 3 · $240 · Entregado · ⏳ cuenta solicitada          │
│  #A-022 · Mostrador · $85 · En preparación                          │
│  #A-023 · Para llevar · $120 · Listo                                │
└─────────────────────────────────────────────────────────────────────┘
```

## 3. Mesas (tableta)

```
Área: [ Interior ▾ ]   [ Terraza ]   [ Barra ]

┌───────────┬───────────┬───────────┬───────────┐
│  Mesa 1   │  Mesa 2   │  Mesa 3   │  Mesa 4   │
│  Libre    │  Ocupada  │  Cuenta   │  Libre    │
│           │  $185     │  solicit. │           │
└───────────┴───────────┴───────────┴───────────┘
┌───────────┬───────────┬───────────┬───────────┐
│  Mesa 5   │  Mesa 6   │  Barra 1  │  Barra 2  │
│  Libre    │  Pago     │  Libre    │  Ocupada  │
│           │  parcial  │           │  $60      │
└───────────┴───────────┴───────────┴───────────┘
```

Códigos de color por estado (no depender solo de color): texto adicional + icono.

## 4. Pedido (catálogo + carrito, tableta horizontal)

```
┌──────────── Categorías ──────────┬──────── Pedido #A-024 · Mesa 3 ────────┐
│ [ Café ] [ Postres ] [ Desayuno] │  1 × Capuchino grande        $55.00    │
│ ────────────────────────────── │  1 × Croissant              $35.00    │
│  ┌──────┐ ┌──────┐ ┌──────┐     │  + Leche de avena           $10.00    │
│  │Latte │ │Moka  │ │Espres│     │  Nota: sin azúcar                     │
│  │$50   │ │$55   │ │$40   │     │                                        │
│  └──────┘ └──────┘ └──────┘     │  ────────────────────────────────      │
│  ┌──────┐ ┌──────┐ ┌──────┐     │  Subtotal                   $100.00    │
│  │Flat  │ │Matcha│ │Choco │     │  Promos                      -$0.00    │
│  │$55   │ │$60   │ │$55   │     │  Total                      $100.00    │
│  └──────┘ └──────┘ └──────┘     │                                        │
│                                 │  [ Guardar ] [ Enviar a preparación ]  │
└──────────────────────────────────┴────────────────────────────────────────┘
Indicadores: red (verde/rojo), folio provisional antes de envío.
```

## 5. Preparación (pantalla estación)

```
Estación: Barra         Hora: 10:42
┌──────────────────────────────────────────────┐
│ #A-022 · Mostrador · 10:38                  │
│  2 × Americano grande                        │
│  1 × Latte deslactosado · nota: poca espuma  │
│  [ En preparación ]  [ Listo ]               │
├──────────────────────────────────────────────┤
│ #A-024 · Mesa 3 · 10:41                     │
│  1 × Capuchino grande                        │
│  1 × Croissant                               │
│  [ En preparación ]                          │
└──────────────────────────────────────────────┘
```

## 6. Cobro (tableta)

```
Pedido #A-021 · Mesa 3                  Total   $240.00
                                        Saldo   $240.00

Método de pago:
 ( ) Efectivo   ( ) Tarjeta externa   ( ) Transferencia   (•) Mixto

Mixto:
  Efectivo recibido:  [ $150.00 ]
  Tarjeta externa:    [ $90.00 ]  Ref: ********1234

Cambio: $0.00

[ Cancelar ]                 [ Confirmar cobro ]   [ Imprimir ticket ]
```

Bloqueo anti-doble-clic: tras el primer tap, botón en estado "Procesando…" y desactivado.

## 7. Cierre de turno

```
Resumen del turno · Victoria · 07:00–15:00
  Efectivo esperado           $2,450.00
  Tarjeta                     $1,320.00
  Transferencia                 $480.00
  Entradas                     +$100.00
  Retiros                       -$80.00

  Efectivo contado           [ $2,440.00 ]
  Diferencia                      -$10.00  ⚠

[ Reimprimir reporte ]            [ Confirmar corte ]
```

## 8. Administración mínima — áreas y mesas

```
Áreas
 • Interior   [activa]   [desactivar]   [editar]
 • Terraza    [activa]   [desactivar]   [editar]
 • Barra      [inactiva] [activar]      [editar]

Mesas de Interior
 Mesa 1  [activa]
 Mesa 2  [activa]
 Mesa 3  [activa]
 [ + Agregar mesa ]
```

## 9. Estados globales

- Red: badge superior derecho verde/ámbar/rojo con texto.
- Modo offline: cualquier acción con efectos muestra "Pendiente de sincronizar" y no declara éxito.
- Error: toast + detalle expandible; nunca borrar el carrito del usuario.
