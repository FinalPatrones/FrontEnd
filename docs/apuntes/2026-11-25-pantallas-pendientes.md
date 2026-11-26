# 25-nov · Pantallas del escenario 6 y del oficial que eran marcadores

Cuatro rutas del menú cargaban `EnConstruccion`, que mostraba "Pantalla pendiente. Su contenido,
endpoints y trazas están en `docs/frontend/inventario-pantallas.md`…". Ahora tienen contenido.

| Pantalla | Ruta | Backend |
|---|---|---|
| UI-COM-03 · Órdenes por revisar | `/asesor/revision` | ms12 `/api/asesoria/solicitudes[/{id}/firmar\|rechazar]` |
| UI-COM-06 · Mis comisiones | `/asesor/comisiones` | ms12 `/api/asesoria/comisiones?desde=&hasta=` |
| UI-INV-24 · Perfil de inversión | `/app/perfil/inversion` | ms12 `/api/asesoria/perfil-inversion` |
| UI-OFC-06 · Panel de notificaciones | `/cumplimiento/notificaciones` | ms08 `/api/admin/plantillas`, `/api/admin/envios/fallidos` |

UI-COM-05 (operación por mandato) ya estaba hecha en `/asesor/clientes/:id/operar` (ficha del
cliente), así que no se tocó.

## Decisiones

- **Revisión (HU-62).** El cliente envía la orden desde **Operar** con "Enviar a revisión de mi
  comisionista". El botón solo aparece si `GET /api/asesoria/asociacion` dice VIGENTE; si ms12 no
  responde, no aparece y Operar sigue igual. La nota es opcional. Al enviar, lleva a Mi comisionista
  → "Enviadas a revisión", donde puede cancelarla mientras esté pendiente.
- La cola del comisionista muestra el total estimado y el reparto **estimado** 2 % · 60/40 (las
  mismas constantes de `listas-asesoria.ts`); el real lo da ms06 al ejecutarse. Para rechazar exige
  justificación de al menos 3 caracteres, como ms12. Se recarga sola con el aviso en vivo
  `asesoria.revision` (ms12 → db04 → ms13).
- **Comisiones.** Por defecto, del primer día del mes a hoy. El CSV se arma en el navegador con los
  datos ya consultados (RFC 4180, con comillas cuando hace falta). La liquidación (HU-66) no existe:
  la tarjeta "Liquidado" muestra 0 y una nota lo explica.
- **Perfil de inversión.** Es una pestaña más del perfil (`aud-pestanas-perfil`). Valida igual que
  ms12 (`erroresPerfil`) y cada guardado es una versión nueva, con el historial debajo. El formulario
  lleva `novalidate`: sin él, la validación nativa del navegador (`max=100`) bloqueaba el envío y no
  se veía el mensaje propio. El comisionista lo ve en la pestaña "Perfil de inversión" de la ficha
  del cliente, que se pide solo al abrirla.
- **UI-OFC-06.** Reutiliza `NotificacionesAdmin` con el input `soloLectura` (llega por `data` de la
  ruta): otro título, sin columna ni acción de reintentar. ms08 permite la lectura al oficial y
  responde 403 al reintento.
- Las pestañas nuevas de Mi comisionista y de la ficha del cliente piden sus datos al abrirlas, para
  no sumar peticiones a la carga inicial (y no romper las pruebas que verifican las peticiones).

## Verificación

- `npm run typecheck`, ESLint y `prettier --check .` sin errores (Node 22 local).
- `ng build` y `ng test --coverage` en `node:24-slim`: el Angular CLI exige Node ≥ 22.22.3 y el
  local es 22.22.2. Resultado: 77 archivos de prueba, todas en verde, y cobertura total de 89,5 %
  de sentencias. Por archivo: `pantallas-pendientes.spec.ts` (19 pruebas nuevas), `revision.ts`
  90,8 %, `comisiones.ts` 93,2 % y `core/asesoria.ts` 95,6 %.
- `make calidad DOCKER=1` solo ejecuta el build: los `npm run` no hacen nada dentro del contenedor.
  Ya estaba anotado en `ProyectoFinal/backlog.md`; por eso los pasos se corrieron por separado.
