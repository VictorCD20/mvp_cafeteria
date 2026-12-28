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

- **Corrección A.1:** el repositorio es **privado**, no público. Requiere credenciales/OAuth para leer, no autorizadas en esta sesión.
- `CLAUDE.md` global recuerda: _"Antes de crear una skill nueva en cualquier proyecto de CODIA: verificar `registry/claude-skills.md` para evitar duplicados y usar `templates/SKILL-TEMPLATE.md`."_
- Víctor contrastó manualmente las tres propuestas con el catálogo y **no encontró esos nombres exactos**.

## 4. Propuesta consolidada de skill CODIA (A.1)

Siguiendo la recomendación de Víctor, se **consolidan** las tres propuestas iniciales en una sola skill y se **reutilizan** las existentes de accesibilidad y UX táctil.

### 4.1 `codia-pos-operational` (única skill nueva propuesta)
- **Propósito:** generar flujo, matriz de permisos (UI / API / RLS) y matriz de pruebas de aceptación para módulos POS CODIA.
- **Disparadores:** "pos", "pedido", "comanda", "cobro", "corte de caja", "permisos POS".
- **Entradas:** rol, canal, método de pago, políticas de descuento y promoción, política de inventario.
- **Salidas:** diagrama Mermaid de estados, mapa de navegación por rol, ficha de pantalla, tabla rol × acción × enforcement, snippet RLS candidato, batería de pruebas (unit + integración + E2E).
- **Restricciones:** no persistir PAN/CVV; no reemplazar terminal certificada; confirmar atomicidad e idempotencia perpetua.
- **Origen:** derivada del master prompt CODIA Fase 1, sin copia de propiedad intelectual de terceros.
- **Estado:** propuesta — crear en `orquestador_victor` tras verificar duplicados en `registry/claude-skills.md`.

### 4.2 Skills a reutilizar (no se duplican)
- `design-skills:accessibility-audit` — WCAG 2.2 AA, teclado, contraste, lector de pantalla.
- `design-skills:interaction-design` — estados de botón, microinteracciones táctiles.
- `design-skills:ux-writing` — microcopy POS en español, moneda MXN.
- `design-skills:design-critique` — revisión heurística de wireframes antes del Gate B.
- `engineering:architecture`, `engineering:testing-strategy` — ADR y estrategia de pruebas.

### 4.3 Propuestas retiradas en A.1
- `pos-permissions-matrix` y `touch-ui-safe-defaults` se absorben en `codia-pos-operational` y en la reutilización de las skills anteriores. Esta decisión evita duplicidad en el catálogo del orquestador.
