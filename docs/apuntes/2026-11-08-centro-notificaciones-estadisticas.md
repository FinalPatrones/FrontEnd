# Centro de notificaciones y estadísticas del activo

8-nov-2026 · AUD-201 (S5-10b, épicas AUD-95 y AUD-92) · rama `feat/frontend/notificaciones/centro-y-estadisticas`

## Qué se hizo

- **UI-INV-20 · Centro de notificaciones** (`paginas/inversionista/notificaciones.ts`, ruta `/app/notificaciones`; antes era "en construcción").
  - Consume `GET /api/notificaciones` de ms08, páginas de 20.
  - Filtro de no leídas, "Marcar como leída", "Marcar todas" y "Ver", que lleva al enlace del aviso (orden, fondos, mercados, acción) y lo marca como leído.
  - Por cada aviso muestra el estado de entrega por canal (correo, SMS, WhatsApp, Telegram), con el motivo cuando no se envió.
  - Fechas con el `fecha` pipe en la zona del navegador.
- **Barra superior:** el botón "Avisos" con contador fijo en 0 ahora es un enlace al centro, con el conteo real de no leídas. Se pide cada minuto y solo para el inversionista. El tiempo real (ms13) queda pendiente.
- **Estadísticas del activo** (`compartido/estadisticas-activo.ts`, en el detalle de la acción):
  - Consume `GET /api/acciones/{ticker}/indicadores?ventana=` de ms03.
  - Selector de ventana 1M, 3M, 6M y 1A.
  - Muestra media, desviación, varianza, volatilidad diaria y anual, entropía con barra 0–1, SMA 20/50/200 y comportamiento medio.
- **Gráfico del histórico:** el resumen del periodo suma desviación, volatilidad por barra y entropía cuando ms03 las envía. Los campos son opcionales: con un ms03 viejo no aparecen.
- **Preferencias:** la pantalla de preferencias de notificación (`/app/perfil/preferencias`, ms01) ya existía con datos reales; solo se enlaza desde el centro.

## Cómo se verificó

`tsc` (app y specs), ESLint, Prettier, 282 pruebas en 41 archivos (cobertura de líneas 89,4 %) y `ng build`, todo en `node:24-slim`.

Pruebas nuevas:
- `notificaciones.spec.ts`: lista y entregas, marcar una y todas, filtro, paginación, enlace y error de ms08.
- `estadisticas-activo.spec.ts`: valores formateados, cambio de ventana, aviso de desactualizadas, sin datos, 404 y error.

`accion-detalle.spec.ts` responde la petición de la tarjeta de estadísticas en el `afterEach`.

No se probó en el navegador contra ms03 y ms08 reales (falta desplegar sus ramas). La prueba manual del gráfico con varios rangos queda pendiente para cuando estén arriba.
