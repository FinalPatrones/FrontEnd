# Backlog — FrontEnd

Tareas propias de este repositorio. Las globales y de interoperabilidad están en `ProyectoFinal/backlog.md`.

Estados: `[ ]` pendiente · `[~]` en curso · `[x]` hecho (con fecha).

## Hecho

- [x] 25-nov · **Depósitos y retiros con Stripe (ms06 + ms11):**
  - UI-INV-13: depositar abre Stripe Checkout (`POST /api/fondos/depositos/checkout`), sin código.
  - Pantallas de regreso `fondos/deposito/exito` (consulta `GET /api/fondos/depositos/{id}` hasta que el saldo esté acreditado, o muestra si el pago falló, venció o se devolvió) y `fondos/deposito/cancelado` (con el motivo de la tarjeta rechazada si Stripe lo registró).
  - UI-INV-14: el retiro sigue con código y muestra cuánto vuelve a la tarjeta y cuánto por transferencia (`GET /api/fondos/retiros/reembolsable` y la respuesta del retiro).
  - Mensajes propios para límites del custodio, pagos no disponibles, reembolso rechazado, cuenta no activa y monto mínimo de Stripe; motivos de Stripe traducidos.
  - Rama `feat/frontend/fondos/depositos-stripe`. Apunte `2026-11-25-depositos-stripe.md`.
- [x] 24-nov · **Premium completo (AUD-203, ms11):**
  - UI-INV-16: planes de `/api/suscripciones/planes` y pago con Stripe Checkout; regreso con éxito (consulta `/me` hasta `activa` y renueva el token hasta que traiga `premium`) y regreso cancelado.
  - UI-INV-17: estado, cancelar la renovación con confirmación (conserva Premium hasta `periodo_fin`), portal de Stripe e historial de pagos paginado; pestaña "Suscripción" en el perfil.
  - Registro: elección del plan (básico, mensual o anual), que se paga tras iniciar sesión desde UI-PUB-04 o `/app/premium?plan=`. La landing lleva el plan elegido al registro.
  - Si ms11 rechaza las URL de regreso (entrada por otra dirección que `APP_URL`), se usan sus URL por defecto y el perfil redirige `?suscripcion=exito|cancelada`.
  - Rama `feat/frontend/premium/planes-checkout-suscripcion`. Apunte `2026-11-24-premium-checkout.md`.
- [x] 18-nov · **Dashboard de la junta completo (escenario 9) y UI-JUN-02:** registrados frente a activos, ingresos por fuente (con/sin comisionista, suscripciones), comisiones por mercado, tendencias por mercado y sector, niveles de experiencia, usuarios con comisionista, transacciones por mercado de cada grupo, intereses con los nuevos del trimestre, exportación CSV. Rama `feat/frontend/junta/dashboard-completo`. Apunte `2026-11-18-dashboard-junta-completo.md`.
- [x] 19-nov · **Reparto real de la comisión** (ms12 `comision`) en las órdenes firmadas y **selectores propios en todas las pantallas**: `aud-selector` con búsqueda, pipe `opciones`, los 20 `<select>` restantes y `aud-selector-accion` en el formulario de alertas. Rama `feat/frontend/asesoria/reparto-real-y-selectores`. Apunte `2026-11-19-reparto-real-y-selectores.md`.
- [x] 18-nov · **Revisión de la interfaz** (inversionista y comisionista): menú lateral contraíble y por roles, listas emergentes en la capa superior, lenguaje formal, inicio con portafolio y watchlist, botón flotante de chat (por `/ws` con respaldo cada 15 s), Operar con histórico real y tooltips de tipos de orden, fechas propias en Órdenes/Reportes/PyG, portafolio con precio de compra y desglose, tabla de Fondos, watchlist con selector de acción, comisionista con selector, panel lateral del gráfico y reparto de la comisión. Rama `feat/frontend/interfaz/revision-usuario-accionista-comisionista`. Apunte `2026-11-18-revision-interfaz.md`.

- [x] 15-nov · Escenario 6 con la foto de perfil (AUD-232): catálogo, perfil, cartera, ficha, chat y vista previa del perfil público pasan `avatar` a `aud-avatar`; antes solo el id y siempre salía el ícono de color.
- [x] 15-nov · **Escenario 6 y fondo de Acciones UD** (AUD-213). Inversionista: *Mi comisionista* (`/app/comisionista`, UI-INV-26/27) con catálogo de comisionistas certificados (avatar de ícono sobre su color, titular, estilo, certificación, estadísticas), perfil completo en modal, elección con monto de libre manejo y aceptación de reglas; ya asociado: autorizado/usado/disponible con barra, cambiar monto, terminar, planes que exceden el monto (aprobar o rechazar con motivo), órdenes firmadas con su estado de ms04, chat y bitácora. Comisionista: cartera (`/asesor/clientes`, solo sus clientes), ficha del cliente con orden que se firma si cabe en el monto o se vuelve plan, plan de varias órdenes, chat y bitácora; planes enviados con filtro y retiro; perfil público con vista previa (`/asesor/perfil-publico`). Administrador y junta: *Fondo de Acciones UD* (`/admin/fondo`, `/junta/fondo`) con saldo, totales del periodo, entradas por mes, libro paginado con origen de cada entrada, verificación del libro y CSV. Rama `feat/frontend/asesoria/escenario-6-y-fondo`. Apunte `2026-11-15-escenario-6-y-fondo.md`.
- [x] 15-nov · Alarmas técnicas (UI-ADM-07) con lo de S6-10b (AUD-207): nuevos en db06 y repetidos, alarmas enviadas a ms08 y pendientes, estado de envío por alarma (enviada, pendiente, solo panel), ráfaga de errores y su umbral, origen de cada ejecución (manual o automática), ejecución automática cada 15 min y errores de db06 o inf02. Rama `feat/frontend/administracion/tuberia-indexacion-alarmas`.
- [x] 15-nov · **Subir y quitar la foto de perfil** (AUD-232, HU-13 CA5): `aud-editor-avatar` en Perfil (UI-INV-22) y Mi cuenta con "Cambiar foto" (PNG, JPG o WebP) y "Quitar foto". La imagen se recorta en el navegador (`recortarEnCirculo`: cuadrado central, orientación EXIF, canvas de 256 × 256 con círculo transparente → PNG ≤ 256 KB), se muestra como vista previa y se sube al confirmar. Estado compartido `AvatarActual`: la barra se actualiza sin recargar; mientras carga la foto se ve el ícono de color. Rama `feat/frontend/perfil/subir-foto`. Apunte `2026-11-15-subir-foto.md`.
- [x] 14-nov · **Formularios reutilizables e integraciones/notificaciones del administrador.** `compartido/formulario/` (campo, texto, área de texto, selector, casilla, interruptor, fecha con calendario propio, hora, fecha y hora, modal). *Integraciones* (UI-ADM-08) con las 8 APIs externas (Alpaca broker y datos, WebSocket, Stripe, Resend, Twilio, Telegram, Azure Blob) y el inicio del administrador sin "aún no implementado". *Notificaciones* (UI-ADM-06): plantillas con vista previa y envíos fallidos con reintento. *Usuarios*: tabla a todo el ancho con columnas, 2FA como casilla, alta, roles, estado y restricción en modales; los formularios dicen qué falta al intentar guardar (restricción de 2 a 24 h según el acta del 5-nov). *Mercados* con los controles nuevos y validaciones. Rama `feat/frontend/administracion/formularios-integraciones-notificaciones`. Apunte `2026-11-14-formularios-integraciones-notificaciones.md`.
- [x] 14-nov · **Avatar en Perfil y Mi cuenta** (AUD-232): `aud-avatar` de 72 px con el nombre y el correo arriba de los datos personales, en Perfil del inversionista (UI-INV-22) y en Mi cuenta de los roles internos. Rama `feat/frontend/perfil/avatar-en-perfil`.
- [x] 14-nov · **Avatar en la barra superior** (AUD-232, HU-13 CA4): al lado del nombre se ve el ícono blanco sobre el color propio del usuario (paleta v1 de 16 colores, `PALETA[SHA-256(uuid)[0] mod 16]`, el mismo cálculo de ms01) o su foto si ms01 envía `avatar.tipo = FOTO` en `/usuarios/me`; la foto se pide con `HttpClient` (JWT) y ya llega circular y transparente. Componente `aud-avatar`, reemplaza las iniciales. Rama `feat/frontend/perfil/avatar-barra-superior`. Apunte `2026-11-14-avatar-barra-superior.md`.
- [x] 14-nov · Gráfico del detalle de la acción (CMP-08, UI-INV-03): selector **Línea y promedio / Velas**. Las velas usan la apertura, el máximo, el mínimo y el cierre que ya entrega ms03; verdes si cierran arriba de la apertura y rojas si cierran abajo, con el volumen del mismo color y la variación de la vela en el tooltip. La elección se recuerda en el navegador. Rama `feat/frontend/mercado/grafico-velas`.
- [x] 14-nov · Alarmas técnicas (UI-ADM-07): columna y tarjeta de **continuaciones** (líneas sin hora que pertenecen al registro anterior), separadas de las ilegibles, con la explicación de cada una. Depende de ms14 `feat/ms14/tuberia/formatos-infra-y-continuaciones`. Rama `feat/frontend/administracion/tuberia-continuaciones`.
- [x] 14-nov · **Usuarios de prueba sin 2FA** (ms01 `PATCH /admin/usuarios/{id}/mfa`): en *Usuarios* (UI-ADM-02) el administrador apaga o vuelve a exigir la verificación en dos pasos, también en cuentas que llenaron el registro sin confirmar el código; insignia "Sin 2FA". El login entra directo cuando ms01 responde 200 con la sesión, y en *Fondos* el depósito o retiro de una cuenta exenta (`canal: exento`) se confirma sin escribir código. Rama `feat/frontend/administracion/usuarios-sin-2fa`. Apunte `2026-11-14-usuarios-sin-2fa.md`.
- [x] 13-nov · Registro: celular con bandera e indicativo (+57 por defecto, lista de países) y formato `+57 319 207 5462`; componente `aud-campo-telefono`. Apunte `2026-11-13-celular-con-indicativo.md`.
- [x] 13-nov · **AUD-168/170/171 (pantallas de S6-02, S6-04 y S6-05):**
  - UI-INV-18 Watchlist (ms07): lista con precio y empresa, agregar con el catálogo, quitar y muro Premium;
  - el botón ☆ de la ficha de la acción ahora guarda en ms07;
  - UI-ADM-03 Configuración de mercados (ms02): horario semanal, feriados y horarios especiales, contingencias y restricciones; la consulta pasó a `/admin/mercados/consulta`;
  - UI-INV-11 Órdenes en revisión (ms04): reconfirmar o cancelar, con enlace desde Órdenes.

  Rama `feat/frontend/premium/watchlist-horarios-revision`. Apunte `2026-11-13-watchlist-horarios-revision.md`. Cubre parte de AUD-208 (watchlist) y AUD-209 (horarios y bandeja En Revisión).
- [x] 13-nov · **AUD-226 · Aviso de restricción por correo:** el centro de notificaciones muestra los avisos `RESTRICCION` (lleva a `/cuenta-restringida`) y `RESTRICCION_LEVANTADA` (lleva a `/app/operar`) de ms08; al llegar por el socket se renueva el token para que el aviso de cuenta restringida aparezca o se quite al instante. El administrador puede restringir también a comisionistas, y los textos de *Usuarios* y de `/cuenta-restringida` dicen que el usuario recibe un correo. Rama `feat/frontend/cumplimiento/aviso-restriccion`.
- [x] 12-nov · **AUD-210 (S6-21)** · Reporte del inversionista (`/app/reportes`, UI-INV-21) con resumen del periodo y descarga del CSV de ms10, y dashboard de la junta (`/junta/dashboard`, UI-JUN-01) con KPIs del último trimestre y barras por trimestre, mercado, sector e intereses. Rama `feat/frontend/reportes/reporte-csv-y-dashboard-junta`.
- [x] 18-nov · UI-JUN-02 (exportaciones de la junta) en CSV con `formato=csv` de ms10. Pendiente PDF.

- [x] 12-nov · **Corrección de datos del bróker** (HU-08 CA3): pantalla `/app/perfil/datos-broker` contra `GET/PUT /api/usuarios/me/datos-broker` (ms01) con el motivo del rechazo, los campos objetados marcados, validación de símbolos y documento enmascarado; el perfil muestra el aviso y el enlace. Rama `feat/frontend/perfil/correccion-datos-broker`.
- [ ] **`make calidad DOCKER=1` no corre typecheck, lint ni pruebas:** dentro de `node:24-slim` (usuario no root, `HOME=/tmp`) `npm run …` sale con 0 sin ejecutar nada; solo `npx ng build` corre. En local con Node 22.22.2 hay que usar `npx ng test --watch=false --coverage` en Docker. Revisar la imagen o llamar a los binarios con `npx`.

- [x] 09-nov · Fondos: tipos `REVERSO_DEPOSITO` y `REVERSO_RETIRO` (depósito o retiro rechazado por el custodio y revertido por ms06) y nota de los límites de Alpaca (USD 50.000 y una operación por día hábil). Los 409 `LIMITE_*` de ms06 se muestran con su mensaje. Rama `fix/frontend/fondos/limites-y-reversos`.
- [x] 09-nov · Alertas más fáciles de crear (`compartido/formulario-alerta.ts`): selector de acción del catálogo de ms02, precio actual grande, atajos de ±2/5/10 %, deslizador de ±20 % y dirección automática (por encima = sube a, por debajo = baja a) con una frase de resumen. Se abre en el detalle de la acción junto a Comprar y Vender ("🔔 Crear alerta") y Operar tiene un acceso directo. Apunte `2026-11-08-alertas-de-precio.md`.
- [x] 08-nov · UI-INV-19 Alertas de precio con ms07 (`/api/alertas`): crear (ticker del detalle por `?ticker=`, sube a / baja a, umbral, repetir), precio en vivo y aviso si ya se cumple, lista con cupo, pausar/reanudar/reactivar, historial de avisos y eliminar con confirmación; muro Premium ante 403 `premium_requerido`. Opción "Alertas" en el menú del inversionista. Apunte `2026-11-08-alertas-de-precio.md`.
- [x] 08-nov · Operar: letrero de cuánto puede comprar y vender (`GET /api/ordenes/capacidad` de ms04, con comisión y margen del 2 % a mercado), botón "Usar máximo" y saldo apartado; detalle de orden en cola con su vencimiento (`expiraEn`, 2 días hábiles). Apunte `2026-11-08-capacidad-saldo-apartado.md`.
- [x] 08-nov · MFA (UI-PUB-06) con el código en 6 casillas (`compartido/codigo-otp.ts`) y envío automático al llenar la sexta; UI-ADM-04 rehecha (lista de mercados con su comisión, ejemplo en USD y reparto con deslizador, cada parte se guarda sola); `/admin/mercados` reutiliza UI-INV-02 en modo consulta. Apunte `2026-11-08-otp-comisiones-mercados-admin.md`.
- [x] 05-nov · Telegram en UI-INV-23 (vincular, comprobar, desvincular y columna en la matriz) y `TELEGRAM_ACTIVO` como interruptor en tiempo de ejecución por `/config.json`. Apunte `2026-11-05-telegram-activo.md`.
- [x] 02-nov · **Todo ms01 en el frontend** (rama `feat/frontend/identidad/sesion-perfil-administracion`, sin commit; apunte `2026-11-02-identidad-sesion-perfil-administracion.md`): sesión que sobrevive a la recarga y se renueva con la cookie `ud_refresh` (refresco único por pestaña y serializado entre pestañas), reintento ante 401, logout real con cierre en todas las pestañas, reenvío del MFA, login con inactiva/bloqueo, UI-PUB-07 recuperar contraseña, UI-PUB-04 estado en custodio, UI-INV-22 perfil (nivel e intereses), UI-INV-23 preferencias (notificaciones, operaciones, visualización), UI-INV-25 seguridad, "Mi cuenta" de los roles internos, UI-ADM-02 con datos reales (filtros, paginación, alta, roles con certificación, estado con motivo), premium y estado restringido desde el token. Corrige el layout en celular. 159 pruebas, 93,7 % de líneas; `make e2e` con dos flujos contra ms01 real.
- [x] 27-oct · Canal `correo` en la verificación (UI-PUB-03) y el MFA (UI-PUB-06): "por correo a an***@…", título "Verifica tu correo" y aviso del sandbox solo con WhatsApp. Tipos y nombres de canal en `core/canales.ts`.
- [x] 27-oct · Registro por pasos con los datos del bróker, perfil e intereses (UI-PUB-02), verificación del teléfono con reenvío (UI-PUB-03) y login que lleva a verificar si la cuenta está pendiente (403). Contrato de ms01 del 27-oct.
- [x] 26-oct · Registro (UI-PUB-02, paso de datos personales), login (UI-PUB-05) y MFA (UI-PUB-06) contra ms01.
- [x] 26-oct · Sesión con token en memoria, interceptor de autorización y vencimiento a UI-SIS-03.
- [x] 26-oct · ESLint + Prettier, `Makefile`, `calidad.yml` y prueba de navegador (`make e2e`).
- [x] 04-nov · Dashboard (UI-INV-01) con cotizaciones reales de ms03 cada 15 s, catálogo de ms02 e intereses de ms01; respaldo ante 503 (HU-20 CA3). Apunte `2026-11-04-cotizaciones-ms03.md`.
- [x] 05-nov · UI-INV-03: el detalle usa el histórico real de ms03 (`GET /api/historico/{ticker}?rango=1D|1S|1M|3M|1A`) con un gráfico de línea (CMP-08, `compartido/grafico-historico.ts`) en lugar de velas simuladas: área degradada, verde o roja según el periodo, línea de promedio, puntos de mínimo y máximo, último precio, franja de volumen, cruz con tooltip (cursor y flechas) y tabla con los datos. La página sigue su ticker (antes solo tenía precio si se llegaba desde el dashboard), el aviso de proveedor caído solo sale con el dato desactualizado y rango 6M → 3M.
- [x] 05-nov · UI-INV-03 sin datos inventados: empresa, mercado y sector salen del catálogo de ms02; posición, órdenes activas y capitalización se muestran con una raya (—) hasta que ms04/ms06 y ms03 las entreguen.

- [x] 08-nov · AUD-201 (S5-10b): centro de notificaciones (UI-INV-20) con ms08, contador de avisos en la barra superior y estadísticas del activo (ms03) en el detalle. Apunte `2026-11-08-centro-notificaciones-estadisticas.md`.

- [x] 08-nov · Toast de avisos en vivo por `/ws` (ms13), panel pequeño en la barra que marca todo como leído al abrirse, y cada aviso lleva a su destino (acción, fondos, mercados o perfil). Sin sondeo. Apunte `2026-11-08-toast-y-socket.md`.

- [x] 08-nov · MFA: un Enter mientras se verificaba o se navegaba volvía a verificar sin desafío y dejaba la pantalla en "Verificando…"; si el chunk no cargaba, no se recuperaba. Apunte `2026-11-08-mfa-doble-envio.md`.

- [x] 08-nov · Tras un despliegue, una pestaña abierta pedía chunks del build anterior (404) y no navegaba: el router hace una carga completa de la URL, sin bucles. Apunte `2026-11-08-chunks-tras-despliegue.md`.

## Pendiente

- [x] 19-nov · Backend de la revisión del 18-nov en PR: chat en vivo (ms12 #6, inf05 #28, ms13 #5), rol inversionista opcional (ms01 #17), filtro `ticker` (ms06 #7) y reparto real de la comisión (ms06 #8, ms12 #7, inf04 #19).
- [ ] Probar en el navegador el panel flotante del chat y la directiva `Flotante` dentro de `aud-modal` (capa superior sobre `<dialog>`), en Chrome, Firefox y Safari.
- [x] 19-nov · `aud-selector-accion` en el formulario de alertas y `aud-selector` en los `<select>` restantes.

- [ ] Escenario 6: notificar al inversionista los planes nuevos y al comisionista las respuestas por ms08/ms13 (hoy se ven al abrir la pantalla); chat por /ws en lugar de consultar cada 5 s.
- [ ] Escenario 6: UI-COM-03 (por revisar) y UI-COM-06 (mis comisiones) siguen como "en construcción".
- [ ] AUD-232: `aud-avatar` con foto en usuarios (admin) cuando ms01 entregue `avatar` en ese listado.


- [ ] Corrección de datos rechazados por el bróker en UI-PUB-04 (HU-08 CA3); depende de `DatosIdentificacionActualizados` (ms01) y de ms05.
- [ ] Revisión de los textos de las declaraciones y del acuerdo por requerimientos.
- [ ] Sectores y mercados del registro desde los catálogos de ms02.
- [ ] Vigilar en CI la caída intermitente de Vitest con cobertura (SIGTERM al cerrar un worker); ver el apunte del 27-oct.
- [ ] Registro: notificaciones y comisionista (ms12). Los intereses ya se envían en el registro; el plan Premium se elige desde el 24-nov.
- [ ] Cambio de canal del MFA en UI-PUB-06 y UI-INV-25 cuando ms01 lo tenga por usuario (HU-12 CA3; hoy es global).
- [ ] UI-INV-22: editar correo y teléfono con código (CMP-03) y corregir los datos del bróker cuando ms01 tenga HU-13 CA3 y `DatosIdentificacionActualizados`.
- [ ] UI-PUB-04: avisar en el inicio del inversionista si la cuenta en el custodio no está lista (hoy solo en el perfil y en `/registro/estado`); confirmar con ms05 los estados de Alpaca que llegan en `CuentaBrokerCreada`.
- [ ] Revisar con requerimientos que UI-PUB-07 use código y no enlace (HU-11 CA1) y actualizar el inventario: se quitó `/recuperar/:token`; "Mi cuenta" (`/<división>/perfil`) de los roles internos no está en el inventario.
- [ ] `make e2e` exige una base nueva (el administrador inicial sin contraseña); automatizar el arranque del stack local (ms01, ms08 simulado, Postgres, Redis, inf01) en un script o compose de pruebas.
- [ ] Prueba con varias pestañas reales del refresco serializado (Web Locks) y del cierre por `BroadcastChannel`; hoy está cubierto en unitarias.
- [ ] Llevar `make e2e` a CI (necesita levantar ms01, ms08, bases e inf01 en el runner).
- [ ] Cotizaciones por /ws (ms13, `ticks.{ticker}`) cuando exista; hoy se consultan a ms03 cada 15 s.
- [ ] Registro y perfil: tomar los sectores de ms02 en lugar de `catalogos-registro.ts` (FINANZAS frente a FINANCIERO; INDUSTRIA, COMUNICACIONES e INMOBILIARIO no tienen acciones).
- [ ] UI-INV-03: llenar posición y órdenes activas (ms06, ms04) y la capitalización (ms03, `null` este sprint), hoy con raya.
- [ ] Usar `CodigoOtp` también en UI-PUB-03 (verificar registro), UI-PUB-07 (recuperar) y fondos, que siguen con un campo de texto.
- [ ] UI-ADM-03 editable (horario, feriados, restricciones, acciones habilitadas) cuando ms02 tenga `/admin/mercados/*` (S5-07, S6-04); hoy es solo consulta.
- [ ] Extraer de `paginas/inversionista/mercados.ts` la tabla de acciones y las tarjetas de estado a `compartido/` si una tercera pantalla las necesita (cumplimiento, junta).
- [ ] Operar: reemplazar la validación local de saldo (×1,02 fijo) por `maximoCompra` de la capacidad cuando ms04 esté desplegado con el endpoint.
- [ ] Probar en el navegador el centro de notificaciones y las estadísticas contra ms08 y ms03 desplegados (varios rangos y ventanas).
- [ ] Conservar los chunks del build anterior en la imagen del frontend para no depender de la recarga.
- [x] 14-nov · Filtros de auditoría y trazabilidad de una orden (UI-OFC-02, UI-OFC-04, AUD-172); alertas de cumplimiento (UI-OFC-01) y reglas de anomalía (UI-ADM-09, AUD-173); tubería de logs y alarmas técnicas (UI-ADM-07, AUD-211).
- [ ] Ficha del investigado (UI-OFC-03) con la actividad del usuario cuando ms09 publique `/auditoria/usuarios/{id}/actividad`.
