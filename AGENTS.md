# Reglas de Arquitectura del Proyecto App-Factura

## Arquitectura Domain-Driven Modular (DDM)

Toda nueva funcionalidad, refactorización o cambio de UI debe seguir estrictamente la arquitectura modular por dominios de negocio establecida en `src/modules/README.md`.

### Dirección de Dependencias Estricta

$$\text{app} \longrightarrow \text{modules} \longrightarrow \text{shared}$$

1. **`app`**: Composición global (Router, Shell, Providers globales, Navegación principal).
2. **`modules/<dominio>`**: Dominios de negocio independientes (`checkout`, `orders`, `tables`, `audit`, `accounts`, `auth`, `catalog`, `invoices`, `cash-register`, `delivery`, `kitchens`, `promotions`, `customers`, `reports`, `settings`, `devices`, `backups`, `notifications`).
   - Estructura estándar dentro de cada módulo:
     - `api/`: Comunicación HTTP, tiempo real (`Socket.IO` / `SSE`), IPC (Electron) y adaptadores de persistencia.
     - `hooks/`: Estado y orquestación con React hooks (separando consultas y comandos `hooks/commands/` cuando el módulo maneja mutaciones complejas).
     - `model/`: Definiciones de tipos TypeScript, contextos React y reglas puras de dominio.
     - `pages/`: Vistas vinculadas a rutas.
     - `ui/` (o `components/`): Componentes visuales específicos del dominio.
     - `utils/`: Utilidades exclusivas del módulo.
     - `index.ts`: **API pública (Barrel)** del módulo.
   - **Regla de Encapsulamiento**: El código externo al módulo **sólo** debe importar desde `modules/<dominio>`, utilizando su `index.ts`. Los archivos internos dentro de un módulo deben usar rutas relativas sin importar desde su propio `index.ts` (para evitar ciclos).
3. **`shared`**: Infraestructura agnóstica y Sistema de Diseño sin reglas de negocio (`api`, `format`, `theme`, `storage`, `printing`, `ui` reutilizable).
   - `shared` **NUNCA** debe importar de `modules` ni de `app`.

---

## Sistema de Diseño y UI (Exclusivamente Material UI)

- **Prohibido usar Tailwind CSS u otros frameworks CSS utilitarios**: Todo el proyecto utiliza **únicamente Material UI (`@mui/material`, `@mui/icons-material`, `@mui/x-data-grid`) con Emotion (`@emotion/react`, `@emotion/styled`)**.
- Las constantes de diseño (colores, gradientes, sombras) se definen en `src/shared/theme/themeTokens.ts`.
- La paleta y overrides globales de MUI residen en `src/shared/theme/appTheme.ts`.
- Componentes visuales 100% genéricos (sin lógica de negocio) van en `src/shared/ui/`.
- Componentes visuales con lógica de dominio van en `src/modules/<dominio>/ui/`.
- No colocar estilos inline o colores HEX duros; utilizar los tokens de `theme` y props de MUI (`sx`, `styled`).

---

## Recomendaciones Esenciales de Operación y Estado

1. **Separación de Comandos y Consultas (CQS)**:
   - En dominios transaccionales como `orders` y `checkout`, separa consultas y mutaciones. Para órdenes, usa `useOrderQueries` para lecturas y `useOrderCommands` para acciones. Los comandos se implementan en `hooks/commands/`, como `useOrderCollectionCommands` y `useOrderTableCommands`.
   - Los componentes de UI no deben contener lógica matemática de impuestos, descuentos, redondeos o armado de payloads HTTP; eso pertenece a `model/` o `hooks/commands/`.
2. **Sincronización HTTP + Tiempo Real (`Socket.IO` / `SSE`)**:
   - Al reconciliar respuestas HTTP con estado en vivo, verifica siempre `updatedAt` y las operaciones en vuelo para que una respuesta HTTP antigua nunca sobrescriba un evento más reciente de `Socket.IO`.
   - Si el servidor devuelve `linkedTables: []` (arreglo vacío explícito), limpia las mesas vinculadas en lugar de conservar el valor previo.
   - En actualizaciones optimistas, conserva el estado anterior y la referencia insertada por el comando. Revierte solo mientras ese comando siga siendo el vigente. Aplica la respuesta si sigue siendo el mismo comando y su versión es válida. Reutiliza [la reconciliación de comandos de órdenes](./src/modules/orders/model/orderCommandReconciliation.ts).
3. **Autenticación, Renovación y Temporizador de Inactividad**:
   - Desde [`src/shared/api`](./src/shared/api/index.ts), usa `apiClient` para consumir respuestas y `validateResponse` en contratos críticos. Usa `authorizedFetch` cuando necesites la respuesta HTTP directamente. La autenticación y renovación usan [el almacén de tokens](./src/shared/api/accessTokenStore.ts).
   - No actives `trackUserActivity: true` en peticiones automáticas o de polling en segundo plano, para no impedir el bloqueo automático por inactividad (`useInactivityTimer`).
4. **Impresión Térmica y Periféricos (`Electron`)**:
   - La comunicación de escritorio con impresoras o gaveta pasa por `window.printAPI`, expuesto en [el preload](./electron/preload.ts) y coordinado por [printerDispatcherService](./src/modules/devices/services/printerDispatcherService.ts).
   - Nunca reportes `success: true` si una impresora requerida falló o fue omitida; conserva los `pendingJobs` / `printedJobIds` para permitir reintentar únicamente los tickets pendientes sin duplicar impresiones.
5. **Arranque de Electron y política de seguridad**:
   - Cuando cambies `vite.config.ts`, `index.html`, `electron/main.ts`, `electron/ipcSecurity.ts`, el preload o la carga inicial de React, verifica el arranque real de Electron en desarrollo y comprueba que se renderice la pantalla inicial. Una compilación o una respuesta HTTP correcta no demuestra que React haya arrancado.
   - Si aparece una pantalla blanca, revisa errores del renderer, carga de módulos y recursos, URL de Vite y las políticas CSP aplicadas por encabezados y por `index.html`. En desarrollo, React Fast Refresh puede inyectar un script inline que la CSP bloquee.
   - Conserva la CSP y el aislamiento de Electron en producción. La configuración actual desactiva HMR en desarrollo para evitar ese conflicto; no lo vuelvas a activar sin comprobar el arranque con la CSP vigente. Documenta cualquier cambio de comportamiento de recarga y las pruebas realizadas.

## Verificación de cambios

- Para cambios de código en `App-Factura`, ejecuta `npm test`. Si afectan TypeScript o sus tipos, verifica también con `npx --no-install tsc --noEmit`.
- [La suite de arquitectura y contratos](./tests/architecture-and-contracts.test.mjs) comprueba fronteras de módulos y contratos específicos. Para un contrato compartido modificado, verifica también el backend. Para un cambio documental, comprueba enlaces, comandos y coherencia con el código.
