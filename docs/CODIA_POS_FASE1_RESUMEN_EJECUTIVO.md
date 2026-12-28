# CODIA POS · Fase 1 — Resumen ejecutivo para Víctor

**Rama:** `proyecto` · **Fecha:** 2026-12-28 · **Gate:** A — documental, sin cambios de código.

## 1. Qué se entrega

En `docs/` de la rama `proyecto`:

1. [`CODIA_POS_FASE1_AUDITORIA_MVP.md`](./CODIA_POS_FASE1_AUDITORIA_MVP.md) — auditoría componente por componente.
2. [`CODIA_POS_FASE1_SKILLS_INVENTARIO.md`](./CODIA_POS_FASE1_SKILLS_INVENTARIO.md) — skills y conectores reales + propuesta consolidada.
3. [`CODIA_POS_FASE1_ESPECIFICACION_OPERATIVA.md`](./CODIA_POS_FASE1_ESPECIFICACION_OPERATIVA.md) — alcance, roles, permisos, estados, navegación, fichas, botones.
4. [`CODIA_POS_FASE1_MODELO_DATOS.md`](./CODIA_POS_FASE1_MODELO_DATOS.md) — modelo relacional propuesto, invariantes, transacciones críticas.
5. [`CODIA_POS_FASE1_WIREFRAMES.md`](./CODIA_POS_FASE1_WIREFRAMES.md) — wireframes baja fidelidad en Markdown.
6. [`CODIA_POS_FASE1_BACKLOG.md`](./CODIA_POS_FASE1_BACKLOG.md) — requisitos ↔ pantallas ↔ pruebas y plan por sprint.
7. [`CODIA_POS_FASE1_GATE_A1_CHANGELOG.md`](./CODIA_POS_FASE1_GATE_A1_CHANGELOG.md) — correcciones aplicadas sobre la revisión de Víctor.
8. [`CODIA_POS_FASE1_PERSISTENCIA_JSON.md`](./CODIA_POS_FASE1_PERSISTENCIA_JSON.md) — estrategia A.2: persistencia local JSON antes de Postgres/Supabase.

## 2. Hallazgos más relevantes

- El MVP usa dos taxonomías de rol contradictorias (`Role` y `UserRole`) y expone módulos (checador, OCR, CFDI, lealtad, asistente IA, inventario avanzado, reportes dueño) que **no pertenecen a la operación de personal**. Propuesta: retirarlos de la navegación operativa, conservarlos tras flag.
- El estado del producto vive en un único `CodiaContext` de 1,373 líneas; dificulta pruebas y abre riesgo de concurrencia. Propuesta: partir por dominio (`Auth`, `Catalog`, `Order`, `CashShift`).
- Permisos sólo se aplican en UI. Fase 1 exige enforcement en API/RLS; se documenta en la matriz y modelo de datos.
- `quoteSale` de `src/lib/promotions.ts` es la referencia correcta del precio; debe ejecutarse en servidor cuando exista Supabase.
- Supabase está diseñado en `docs/supabase-schema-design.sql` pero no migrado. El modelo propuesto para Fase 1 mantiene su espíritu y se concentra en pedido/comanda/pago separados, con idempotencia.

## 3. Decisiones ya reflejadas

- 3 roles: Administrador, Caja, Mesero. Producción es un **proceso**, no un rol.
- Pedido y pago son flujos independientes; la mesa solo se libera al Cerrar o Cancelar.
- Comandas incrementales con folio único y cancelación auditada por línea.
- Dinero en centavos enteros; `operation_key` para idempotencia.
- Caja no almacena PAN/CVV; pagos externos solo registran evidencia.

## 4. Preguntas bloqueantes para Víctor y Kevin

1. **Cobro por mesero:** ¿se mantiene desactivado por defecto o se activa como flag por establecimiento?
2. **Inventario al enviar comanda:** ¿reservar o consumir en firme? Afecta devoluciones y merma.
3. **Política de descuentos:** ¿quién autoriza, en qué rango y qué motivos aceptables?
4. **Multi-cuenta por mesa:** ¿se posterga como Later o se incluye en Must?
5. **Offline mínimo tolerado:** ¿una caja debe seguir operando sin red? De ser sí, qué tiempo.
6. **Propinas e impuestos:** ¿se documenta en Fase 1 o se difiere?
7. **Hardware:** modelos de impresora y terminal objetivo.
8. **Despliegue y datos reales:** confirmación de que piloto corre con datos ficticios hasta que ambos aprueben.

## 5. Siguiente paso recomendado

- Revisar el `CODIA_POS_FASE1_GATE_A1_CHANGELOG.md` y confirmar que las correcciones responden a las 6 observaciones y las 8 preguntas.
- Autorizar formalmente el paso a **Gate B · Sprint 1** (fundaciones + Admin mínimo + aislamiento multi-tenant).
- Hasta esa autorización: ningún cambio funcional, sin merge a `main`, sin despliegues, sin migraciones.

## 6. Lo que Claude no pudo verificar

- Existencia real de proyecto Supabase, credenciales y entornos separados.
- Catálogo del orquestador: el repo es **privado**; Víctor contrastó manualmente y confirmó que no existen las propuestas con esos nombres.
- Hardware real de impresión y red interna del local.
- Resultados de `ts-prune`/`knip` (no se ejecutaron para no modificar lockfiles).

## 7. Compromiso de alcance

Este Gate A se detiene aquí. No se ha modificado `main`, no se han ejecutado migraciones ni despliegues, no se ha eliminado código, no se han publicado recursos externos. Los documentos quedan listos para revisión conjunta.
