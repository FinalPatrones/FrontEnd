# 2026-11-13 · Watchlist, administración de mercados y órdenes en revisión

Rama: `feat/frontend/premium/watchlist-horarios-revision`. Tareas de backend: AUD-168 (ms07 #2), AUD-170 (ms02 #3) y AUD-171 (ms04 #11). Pantallas de AUD-208 y AUD-209.

## Pantallas

- **UI-INV-18 · Watchlist** (`/app/watchlist`, nueva entrada en el menú del inversionista):
  - `GET /api/watchlist` da la lista; el precio y la variación del día salen de ms03 (`Cotizaciones`) y la empresa del catálogo de ms02.
  - Se agrega con un campo con autocompletado del catálogo (`POST /api/watchlist/{ticker}`) y se quita con `DELETE`.
  - Desde cada fila se puede ir a Operar y a Alerta.
  - Si ms07 responde `premium_requerido`, la pantalla muestra el muro Premium, igual que las alertas.
  - Los errores de ms07 se muestran traducidos: `limite_watchlist`, `ticker_no_encontrado`, `ticker_no_habilitado`, `datos_invalidos` y `catalogo_no_disponible`.
- **Botón ☆ Watchlist de la ficha de la acción:** antes solo cambiaba en pantalla. Ahora consulta la lista al abrir la ficha, agrega o quita en ms07 y vuelve atrás si falla; con `premium_requerido` lleva a `/app/premium`.
- **UI-ADM-03 · Configuración de mercados** (`/admin/mercados` y `/admin/mercados/:codigo`):
  - **Navegación:** pestañas por mercado (catálogo de ms02).
  - **Estado:** abierto o cerrado con motivo, incluida la suspensión por contingencia.
  - **Horario semanal:** casilla "opera" y horas por día, más un motivo.
  - **Feriados y horarios especiales:** de hoy en adelante, para agregar o quitar.
  - **Contingencias y restricciones:** una suspensión sin ticker cierra el mercado; con ticker aplica solo a esa acción.
  - **Efecto:** cada cambio recarga la vista con lo que recalcula ms02, y un aviso explica que las órdenes en cola pasan a En Revisión.
  - **Consulta:** la vista anterior, con acciones habilitadas y calendario, quedó en `/admin/mercados/consulta`.
- **UI-INV-11 · Órdenes en revisión** (`/app/ordenes/revision`, enlace en el encabezado de Órdenes):
  - `GET /api/ordenes?estado=EN_REVISION` muestra el motivo del cambio de horario, lo apartado y el vencimiento.
  - **Reconfirmar** (`POST /api/ordenes/{id}/reconfirmar`) y **Cancelar** (`POST /api/ordenes/{id}/cancelar`).
  - La bandeja se actualiza en vivo con `orden.estado` de ms13.

## Decisiones

- **Horas:** van en hora local del mercado (`HH:MM`), como las guarda ms02. Las restricciones usan `datetime-local` del navegador y se envían en UTC.
- **Errores:** los de ms02 son RFC 7807. `detalleErrorMs02` muestra el primer error de campo o el `detail`, y si no hay ninguno un mensaje genérico traducido.

## Verificación (Node 24 en Docker; el Node 22.22.2 local es menor que el que pide el CLI)

- `npm run typecheck`, `npm run lint` (ESLint + Prettier) y `npx ng build`: sin errores.
- `npx ng test --watch=false --coverage`: **54 archivos, 392 pruebas, 0 fallos**; cobertura total de líneas de 91,1 %.
- **Pruebas nuevas** (27):
  - watchlist (6);
  - órdenes en revisión (6);
  - administración de mercados (10): horario, feriado, horario especial, contingencia, restricción por acción, pestañas, errores y conversiones de fecha;
  - botón de la ficha (2), más ajustes en su spec por la consulta nueva a `/api/watchlist`.
