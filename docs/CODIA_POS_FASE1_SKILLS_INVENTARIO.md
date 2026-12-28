# CODIA POS · Fase 1 — Inventario de skills y conectores

**Rama:** `proyecto` · **Fecha:** 2026-12-28

Este documento cumple el punto §8.2 del master prompt. Solo registra skills y conectores **efectivamente disponibles** en esta sesión. Listas históricas del orquestador no se instalan automáticamente.

## 1. Skills reutilizables detectadas en la sesión

| Skill | Origen | Uso en Fase 1 | Estado |
|---|---|---|---|
| `design-skills:design-elevation` | Anthropic | Pulido visual de pantallas POS, mantener consistencia con tokens V12 | Disponible |
| `design-skills:design-critique` | Anthropic | Revisión heurística de wireframes antes del Gate B | Disponible |
| `design-skills:accessibility-audit` | Anthropic | WCAG 2.2 AA en POS táctil, foco y contraste | Disponible |
| `design-skills:interaction-design` | Anthropic | Estados de botón: enviando, enviado, error, offline | Disponible |
| `design-skills:ux-writing` | Anthropic | Microcopy de confirmaciones, errores y recibos en MXN | Disponible |
| `product-management:write-spec` | Anthropic | Plantilla para ficha por pantalla | Disponible |
| `engineering:architecture` | Anthropic | ADR para split de contextos y motor de precios servidor | Disponible |
| `engineering:testing-strategy` | Anthropic | Casos de aceptación Gate B | Disponible |
| `postman:api-engineer` | Postman | Diseño HTTP cuando llegue el backend | Disponible (no usada aún) |
| `vercel:vercel-functions`, `vercel:ai-sdk` | Vercel | Deploy futuro; no usar en Fase 1 | Disponibles |
| `next-dev-loop` (Next.js skills) | Vercel | Loop local; sin cambios funcionales en Fase 1 | No instalado |

## 2. Conectores MCP y su estado

| Conector | Útil para | Estado |
|---|---|---|
| Figma | Patrones y tokens de diseño (solo lectura) | Requiere OAuth (`/mcp`), no autorizado |
| GitHub | Lectura del orquestador | Requiere OAuth, no autorizado |
| Supabase | Ejecutar esquema cuando se apruebe | Disponible por tools; no se usa en Gate A |
| Vercel | Deploy, logs | Conectado; no se usa en Gate A |
| Postman | Monitoreo y colecciones | Conectado; no se usa en Gate A |
| Notion / Google Workspace / Slack | Difusión de documentos | Disponibles; no se usan sin orden |
| Granola / Gong | Investigación de llamadas | Autenticación pendiente |

## 3. Orquestador `VictorCD20/orquestador_victor`

- Repositorio público; `CLAUDE.md` global recuerda: _"Antes de crear una skill nueva en cualquier proyecto de CODIA: verificar `registry/claude-skills.md` para evitar duplicados y usar `templates/SKILL-TEMPLATE.md`."_
- No se realizó clonación ni fetch desde esta sesión para no tocar credenciales ni descargar archivos sin autorización explícita.
- Acción recomendada a Víctor: abrir el orquestador y confirmar si existen las skills nuevas propuestas en §4; si existen, reutilizarlas.

## 4. Propuestas de skills nuevas CODIA (estado **propuesta**)

Antes de crear, abrir rama `feat/skill-<nombre>` en `orquestador_victor` y verificar `registry/claude-skills.md`. Si ya existe, reutilizar.

### 4.1 `pos-operational-workflow`
- **Propósito:** Plantilla y checklist para diseñar flujos POS (pedido abierto, preparación, cobro, cierre) con psicología inversa.
- **Disparadores:** "pos", "pedido", "comanda", "cobro", "corte de caja".
- **Entradas:** rol, canal (mostrador/para llevar/mesa), tipo de pago, políticas de descuento.
- **Salidas:** diagrama Mermaid de estados, ficha de pantalla, pruebas de aceptación.
- **Restricciones:** no persistir PAN/CVV; no reemplazar una terminal certificada; confirmar atomicidad.
- **Origen:** derivada del master prompt CODIA, sin copia de propiedad intelectual de terceros.
- **Estado:** propuesta.

### 4.2 `pos-permissions-matrix`
- **Propósito:** Generar y verificar la matriz rol × acción × enforcement (UI / API / RLS).
- **Entradas:** enumeración de acciones, roles autorizados.
- **Salidas:** tabla, pruebas de permiso cruzado, snippet RLS candidato.
- **Estado:** propuesta.

### 4.3 `touch-ui-safe-defaults`
- **Propósito:** Checklist WCAG 2.2 AA + hit target 44 px + estados de red para pantallas táctiles POS.
- **Salidas:** informe heurístico y set de pruebas E2E.
- **Estado:** propuesta.

Ninguna de estas skills se crea en este Gate A; quedan listadas para decisión de Víctor.
