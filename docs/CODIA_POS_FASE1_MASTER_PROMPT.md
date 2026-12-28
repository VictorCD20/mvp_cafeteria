# $P COMPLETO · CODIA POS — Fase 1: Diseño y especificación del personal

**Versión:** 1.0 · 28/12/2026  
**Repositorio objetivo:** VictorCD20/mvp_cafeteria  
**Demo de referencia:** https://mvp-cafeteria-tau.vercel.app/  
**Estado:** Especificación propuesta para aprobación, no implementación productiva.

## 1. Contexto, rol y mandato

Actúa como Product Owner senior, analista de procesos de un negocio gastronómico, arquitecto full-stack, UX Researcher, diseñador UX/UI especializado en pantallas táctiles de POS y QA/auditor técnico. Organiza el trabajo con un enfoque inspirado en BMAD: analizar → diseñar → documentar → validar → implementar solo tras autorización. No afirmes certificaciones ni resultados que no hayas obtenido.

CODIA Software desarrolla un producto web de punto de venta reutilizable para cafeterías y pequeños negocios gastronómicos. La prioridad es convertir el MVP existente en una aplicación funcional; no rehacerlo ni copiar un competidor. Primero trabajaremos el espacio **Personal**, compuesto por **Caja y Mesero**, y definiremos el mínimo que necesita Administración para configurar dichos flujos. No desarrollar el dashboard completo del dueño todavía.

Aplica diseño retrospectivo (lo que internamente se llamó "psicología inversa"): comienza por las tareas que el empleado necesita completar y los resultados que el negocio necesita verificar; deriva pantalla, controles, permisos, datos y pruebas de aceptación desde cada resultado. No diseñar primero una colección de tarjetas o menús.

Este $P es un encargo para Claude, no una ejecución automática. Al recibirlo, realizar la fase documental indicada abajo y detenerse en el gate de aprobación antes de modificar la aplicación.

## 2. Fuentes, Orquestador y skills

1. Audita el repositorio actual, rama y commit. Lee AGENTS.md, CLAUDE.md si existe, package.json, documentación, código y pruebas. No supongas que un módulo marcado "implementado" en demo funciona en producción.
2. Revisa el Orquestador de Víctor **solo mediante acceso expresamente autorizado** y sus registros de skills, prompts, conectores y plantillas. Confirma qué skills/MCPs están realmente disponibles en esta sesión de Claude; las listas históricas son referencias, no instalaciones garantizadas.
3. Consulta las capacidades de producto/especificación, UX research, interaction design, accessibility review, frontend design, design system, arquitectura, revisión, documentación y testing strategy. Prioriza recursos existentes, no inventes nombres ni resultados.
4. Si tienes acceso a Figma MCP u otros conectores de diseño, úsalos de solo lectura para estudiar botones, patrones de interacción y componentes que el propietario autorizó. Revisa referencias UI ya catalogadas (p. ej. Animmaster Lib, Skiper UI, Vengeance UI) únicamente para patrones útiles, no para pegar código de terceros sin verificar licencia. Puedes estudiar referencias de botones, navegación, tablas y estados; conservar identidad visual CODIA y diseño operativo sobrio. No uses partículas, efectos WebGL, animación decorativa o glassmorphism que reduzcan rapidez/legibilidad.
5. Si falta una skill especializada en POS, crea **una propuesta original y reutilizable** de SKILL.md (ejemplo: pos-operational-workflow) dentro del proyecto, con propósito, disparadores, entradas, salidas, procedimiento, restricciones, casos de prueba, origen/licencia y estado «propuesta». Antes busca duplicados. No instales plugins, hooks, MCPs ni dependencias sin autorización, no copies instrucciones propietarias ni publiques recursos privados. Entrega registro de skills usadas/propuestas y justifica su utilidad.
6. Usa recursos de diseño y revisión disponibles de forma selectiva; no cargues todo el orquestador ni delegues por defecto a muchos agentes. Si un conector no está disponible, documenta el bloqueo y crea wireframes textuales/Mermaid locales. No uses herramientas de pago ni IA externas sin aprobación.

## 3. Evidencia de partida que debes contrastar

- Next.js 16.3.8, React 19.2.8, TypeScript, Tailwind CSS 4 según package.json revisado.
- MVP de referencia: src/app/page.tsx, src/context/CodiaContext.tsx, src/components/pos/PosView.tsx, src/lib/promotions.ts, src/lib/inventory.ts, src/types/index.ts y src/config/codia-beta.json. Las rutas pueden cambiar: verifica antes de editar.
- La demo utiliza usuarios, datos semilla y estado en memoria. El selector de roles y las guardas de interfaz **no son autenticación/seguridad de producción**. No se debe presentar simulación como persistencia.
- docs/implementation-status.json documenta avances históricos; docs/supabase-schema-design.sql es referencia de diseño, no migración acreditada. Revisa reglas y transacciones.
- Desarrollar a partir de código reutilizable; no duplicar catálogo, motor de precios o navegación innecesariamente.
- Referencia funcional de Loyverse: https://loyverse.com/features y https://help.loyverse.com/es/help/open-tickets. No replicar identidad visual ni depender de su API para funcionar.
- El POS genérico no debe usar datos, marcas, QR, credenciales ni bases de datos de clientes. Utiliza datos ficticios.

## 4. Decisiones confirmadas del producto

### 4.1 Roles y permisos

Solo tres perfiles como máximo: **Administrador, Caja, Mesero**. Administrador crea y desactiva sus empleados y asigna Caja o Mesero. No crear rol de Producción, Barra, Cocina, Encargado ni cliente en este bloque. Producción es un proceso operativo, no un rol. Los permisos de Caja/Mesero deben aplicarse en servidor cuando se implemente persistencia, no solo esconder botones.

| Acción | Administrador | Caja | Mesero |
| --- | --- | --- | --- |
| Crear empleados y asignar perfil | Sí | No | No |
| Configurar catálogo, precios, áreas y mesas | Sí | No | No |
| Crear/editar pedido abierto | Sí | Sí | Sí |
| Enviar comanda o consultar preparación | Sí | Sí | Sí |
| Actualizar estado a listo/entregado | Sí | Sí | Sí |
| Registrar cobro / reimprimir recibo | Sí | Sí | No por defecto |
| Solicitar cuenta | Sí | Sí | Sí |
| Apertura/cierre de caja | Sí | Su caja autorizada | No |
| Aprobar devolución, descuento excepcional, retiro y cancelación sensible | Sí | Solicita | Solicita |
| Reportes globales, costos, utilidad y usuarios | Sí | No | No |

La capacidad de cobrar para un Mesero se considera pendiente de aprobación específica; por defecto solo Caja cobra. No crear perfiles adicionales. No obligar a separar personas: una cafetería pequeña puede asignar Caja a quien también toma pedidos y sirve. La configuración mínima de Administrador es una dependencia, su interfaz integral será otra fase.

### 4.2 Tipos de pedidos y ubicaciones

- Mostrador, Para llevar, Mesa.
- Áreas y mesas/lugares configurables por el Administrador: Interior, Terraza, Mesa 1, Mesa 2, Barra 3 son ejemplos ficticios; los nombres y cantidades no deben ser hardcodeados.
- Activar/desactivar ubicaciones sin borrar historiales. El modo mostrador debe operar sin mesas.
- Vista de mesas con estado disponible/ocupada/cuenta pendiente y pedido asociado. Permitir múltiples pedidos abiertos simultáneamente en el negocio; para la primera fase, una cuenta activa por mesa, salvo que Víctor autorice múltiples cuentas/comensales. No bloquearse por nombres duplicados entre áreas; identificar ubicaciones por ID.

### 4.3 Flujo de operación

Administrador configura el negocio → empleado ingresa → Caja abre su turno → Caja/Mesero selecciona canal/mesa → crea pedido → agrega productos, cantidades, variantes, extras y notas → guarda pedido abierto → envía a preparación → se prepara → listo → entregado → cobrado y cerrado.

El flujo financiero es independiente del operativo: puede cobrarse antes o después de preparar. Un pedido entregado y pendiente sigue abierto. Un pedido pagado pero no entregado sigue en preparación; no cuenta como cerrado. La mesa se libera cuando el pedido se cierra, o tras cancelación autorizada, nunca por solo imprimir o pagar anticipadamente.

- Estados operativos: borrador, abierto, en preparación, listo, entregado, cerrado, cancelado (revisar transición exacta). El estado "cuenta solicitada" puede ser un indicador operativo, no un estado irreversible.
- Estados financieros: pendiente, pago parcial, pagado, reembolsado parcial/total según reglas acordadas, y cancelación sin cobro. Derivar de movimientos, no de un botón que modifica texto.
- Al agregar productos a una orden ya enviada, emitir solo las líneas nuevas; correcciones/cancelaciones por línea deben notificar cambio con folio y motivo. No reenviar toda la comanda ni borrar historial.
- Producción mediante pantalla y/o impresora de comanda, configurables por negocio y estación. Sin cuentas específicas de producción. Solo Caja y Mesero con permisos autorizados actualizan estados; una pantalla de lectura para preparación no necesita otro rol. No exponer pantalla de producción públicamente.

## 5. Pantallas y botones que debes diseñar

Genera una ficha por pantalla: objetivo, rol visible, ruta/componente propuesto, datos, botones primarios y secundarios, estados vacío/cargando/error/sin conexión, reglas de habilitación, permisos y pruebas. Distingue confirmado de propuesta UX.

| Pantalla | Caja | Mesero | Controles esenciales |
| --- | --- | --- | --- |
| Acceso | Sí | Sí | Iniciar sesión, recuperar acceso, cerrar sesión; no selector demo en producción |
| Inicio operativo | Sí | Sí | Nuevo pedido, Pedidos abiertos, Mesas (si activo), Producción; indicador de red |
| Caja / turno | Sí | No | Abrir turno, fondo inicial, movimientos autorizados, Corte de caja |
| Áreas y mesas | Sí | Sí | Filtrar área, seleccionar mesa, abrir/consultar pedido, solicitar cuenta |
| Catálogo y carrito | Sí | Sí | Categorías, búsqueda, favoritos opcionales, agregar, +/− cantidad, variantes, extras, notas, guardar, enviar a preparación |
| Pedidos abiertos | Sí | Sí | Filtrar por canal/estado/mesa, abrir pedido, añadir productos, ver comanda, solicitar cuenta |
| Preparación / seguimiento | Sí | Sí | Pendiente/en preparación/listo/entregado, ver líneas y notas; imprimir/reimprimir comanda; acción autorizada por etapa |
| Cobro | Sí | No | Importe, efectivo, tarjeta externa, transferencia verificada, mixto/parcial, cambio, confirmar cobro, imprimir ticket |
| Historial | Su turno | Sus pedidos | Buscar folio, ver detalle, reimprimir autorizado; nunca eliminar ventas |
| Cierre de turno | Sí | No | Resumen de medios, entradas/retiros, efectivo contado, diferencia, confirmar corte |

**Ejemplo de navegación propuesta:** Mesero: Inicio · Mesas · Pedidos · Menú/Pedido · Preparación. Caja: Inicio · Nuevo pedido · Mesas · Pedidos · Caja · Historial. Menú de productos puede ser una sección de Nuevo pedido, no necesariamente una ruta duplicada. No mostrar finanzas globales, OCR, IA, pre-nómina, administración de usuarios, inventario avanzado ni otros módulos no pertinentes.

### Estados y comportamiento de botones
- «Nuevo pedido»: elegir tipo de atención y mesa solo si corresponde.
- «Enviar a preparación»: disponible si hay líneas válidas pendientes de envío; tras éxito muestra folio, cantidad de líneas enviadas y estado. Reintento no duplica.
- «Guardar pedido»: persistencia confirmada, no vaciar hasta recibir confirmación. Distinguir guardado de envío a producción.
- «Solicitar cuenta»: marca solicitud sin cobrar y facilita que Caja encuentre el pedido.
- «Cobrar»: solo Caja autorizada, turno válido, total recalculado en servidor y saldo pendiente > 0.
- «Confirmar cobro»: requiere método e importes; bloquea doble clic; los pagos externos se registran solo tras verificar que ocurrieron.
- «Marcar entregado»: solo si cumple transiciones; no libera mesa sin pago total.
- «Cancelar»: distinguir pedido no pagado de devolución; solicitar motivo y autorización de Administrador cuando corresponda.
- «Reimprimir»: crea trabajo de impresión asociado al mismo folio, nunca segunda venta.
- «Cerrar turno»: confirmación y corte; preservar discrepancias, operar solo según política de turnos y pendientes.
- Manejar símbolo de moneda MXN, cantidades, notas y mensajes de confirmación/error en español. Icono + texto, no confiar solo en color.

## 6. Diseño UX/UI

Comienza con wireframes de baja fidelidad y luego componentes reutilizables. Prioriza dispositivos reales:
- Teléfono desde 360 px: navegación compacta, carrito accesible y CTA principal persistente sin tapar contenido.
- Tableta: catálogo táctil con categorías y carrito lateral, pensado para velocidad de cobro.
- Computadora: pedidos/mesas y panel de cobro en columnas, sin pantallas saturadas.
- Botones táctiles al menos 44x44 px, foco teclado, contraste, etiquetas, estados de carga, error, disabled y confirmación; dinero y estado siempre legibles.
- Componentes: AppShell/RoleNav, ProductGrid, CategoryTabs, OrderCart, ModifierDialog, TableGrid, OrderStatusBadge, PaymentPanel, ReceiptPreview, ShiftPanel, OperationalEmptyState, ConnectionStatus.
- No introducir componentes de terceros solo por estética. Si estudias botones/design systems externos, documenta patrón, adaptación y licencia; conserva consistencia del MVP, usa tokens y minimiza dependencias. Sin rediseñar identidad de CODIA ni branding de ningún cliente.

## 7. Datos, integridad y seguridad (diseñar antes de implementar)

Propón modelo relacional con empresa/sucursal, pertenencia de usuario, caja/turno, áreas/mesas, productos/precio/variantes/modificadores, pedidos/líneas, eventos de preparación/comanda, pagos/recibos/devoluciones, movimientos de caja y auditoría. En cada registro, referencia empresa y autorización; autenticar con identidad real, Supabase Auth/PostgreSQL y RLS son candidatos a validar, no cambios ya hechos.

- Separar pedido, comanda, venta y pago. Conservar snapshot de precio y datos históricos; importes enteros en centavos.
- Control de concurrencia por versión/bloqueo y clave idempotente única por empresa + operación. Reintento tras timeout devuelve el mismo registro; descartar total calculado por navegador si no coincide.
- Guardar transacción atómica de pago/recibo/cambio de estado y movimientos relacionados. No perder ventas por recarga. No bajar dos veces inventario; definir cuándo reservar/consumir, estado pendiente para validación.
- Caja nunca almacena números completos de tarjeta, CVV ni credenciales. Cobro con tarjeta y transferencia son registros externos en esta fase; evitar anunciar integración bancaria.
- Permisos verificables en API/RLS; cada operación sensible queda auditada (persona, motivo, fecha, folio, cambios). Nada de borrado silencioso.
- Contingencia: mostrar estado sin red, nunca declarar venta guardada sin confirmación; un flujo offline de una caja debe probarse antes de prometerlo. Impresión fallida no repite transacción. Backups/restauración, ambientes separados y sin credenciales en Git.

## 8. Entregables y secuencia obligatoria

### Gate A: descubrimiento y documentos (trabajo autorizado con este prompt)
1. Auditoría del MVP: qué se reutiliza, modifica, retira o queda pendiente; evidencia ruta/commit. No hacer cambios funcionales.
2. Inventario reducido de skills/conectores realmente accesibles y las propuestas nuevas, sin credenciales.
3. Documento `docs/CODIA_POS_FASE1_ESPECIFICACION_OPERATIVA.md` con alcance, roles, permisos, modelo de estados, diagramas Mermaid (flujo y carriles Admin/Caja/Mesero), diseño de navegación, fichas de pantallas y matriz de botones/estados.
4. Modelo de datos propuesto/diagrama ER, invariantes, riesgos y plan de migración sin afectar datos ni entornos reales. No ejecutar SQL.
5. Backlog por etapas con estimaciones de esfuerzo, dependencias, prioridades Must/Should/Later y criterios de aceptación, propuesta de pruebas unitarias, integración y E2E. Entregar `docs/CODIA_POS_FASE1_BACKLOG.md`, con ID requisito → pantalla → caso de prueba.
6. Wireframes en Markdown/Mermaid o HTML estático local, sin datos reales; solo usar Figma si hay acceso autorizado y se solicita una entrega allí. No crear recursos externos públicos.
7. Resumen para Víctor: hallazgos, decisiones aprobadas, preguntas realmente bloqueantes, alcance y archivos. Señala las partes que Claude no pudo comprobar.
8. Dejar los documentos en una rama de documentación revisable; no fusionar a main ni activar despliegues. Antes de subir una nueva versión, confirmación de Víctor y, si las reglas del proyecto lo exigen, Kevin. No sobrescribir documentación existente.

### Gate B: implementación futura, solo tras aprobación expresa
- Sprint 1: base de datos/auth/permisos y menú persistente con datos ficticios, configuración mínima Admin.
- Sprint 2: navegación por perfil, áreas/mesas, pedidos abiertos y preparación.
- Sprint 3: máquina de estados, comanda y monitor; modificar líneas sin duplicar.
- Sprint 4: turnos, cobros, pago parcial/mixto, recibos, corte y auditoría.
- Sprint 5: pruebas de seguridad, concurrencia, reintentos, responsive y contingencia; piloto controlado.
- Cada sprint requiere baseline, plan, cambios pequeños, pruebas y validación. No publicar producción, realizar cobros reales o migrar usuarios. Reportar lint, typecheck, tests, build y casos E2E ejecutados, con resultados reales, no inventados.

## 9. Criterios de aceptación mínimos de la fase de diseño

- 3 perfiles exactos, Caja y Mesero operativos, sin perfil de producción.
- Mesas y áreas configurables y opcionales, guardado simultáneo de pedidos.
- Flujo pedido→preparación→listo→entregado→cerrado, pago independiente antes/después; liberar mesa solo tras cierre/cancelación.
- Comandas por pantalla e impresión configurables, cambios por línea y reimpresión sin duplicado.
- Matriz de pantallas, botones y permisos; no agregar módulos por costumbre.
- Pruebas especificadas: doble envío, dos cajas intentando cobrar mismo pedido, doble clic, cliente sin registro, recarga, devolución, corte, modificación de mesa, fallo de impresora/red, permisos cruzados y dispositivos.
- Registrar alcance pendiente: política exacta de descuentos/reembolsos, tipos de terminales e impresoras, obligación de offline, impuestos, reserva/consumo de inventario, horarios y número de dispositivos; obtener respuesta antes de desarrollo dependiente.
- No implementar en esta tarea: dashboard global de dueño completo, inventario avanzado, lealtad/Wallet, checador, nómina, OCR/IA, CFDI, delivery, pago integrado, multi-sucursal avanzada. Mantener existentes como demo sin exponerlos al nuevo flujo. No eliminar sus componentes sin revisión.
- Revisar que ningún paso implique tocar producción u otros proyectos; no publicar secretos o información privada. Documentar el siguiente paso y **detenerse** para validación del equipo.

## 10. Formato de respuesta esperado

Primero, diagnóstico breve y matriz de decisiones. Después, documentos completos, revisables y versionados. Por último, resumen de entregables, enlaces/rutas relativas, resultados verificables, riesgos y la siguiente decisión humana. No empezar a escribir código del producto antes de recibir la aprobación del Gate A.
