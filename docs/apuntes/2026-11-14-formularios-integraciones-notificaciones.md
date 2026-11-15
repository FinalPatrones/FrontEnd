# Formularios reutilizables, integraciones y notificaciones del administrador (14-nov)

## Pedido

- Integraciones con el estado de todas las APIs que se consumen (Azure Blob, Resend…).
- El inicio del administrador decía que WebSocket y Stripe "aún no están implementados".
- Usuarios: alta y cambio de rol en modales, columnas, 2FA como casilla y que la restricción
  avise por qué no deja guardar (horas fuera de rango, sin motivo).
- Mercados se veía con los controles nativos de fecha y hora.
- La pestaña Notificaciones decía que no estaba lista.
- Un juego de controles de formulario reutilizable.

## Qué se hizo

- **`compartido/formulario/`** (CMP-20 a CMP-29): `aud-campo` (etiqueta, ayuda, error y
  `aria-describedby`), `aud-texto`, `aud-area-texto`, `aud-selector` (combobox de WAI-ARIA),
  `aud-casilla`, `aud-interruptor`, `aud-fecha` (calendario propio en el idioma activo, teclado
  completo, `min`/`max`), `aud-hora` (escrita o de una lista, se normaliza), `aud-fecha-hora` y
  `aud-modal` (`<dialog>` con foco atrapado). Doble enlace con `[(valor)]`; `FORMULARIO` agrupa
  todos para `imports`. Tokens `--control-fondo` y `--emergente-fondo` para los dos temas.
  El id es del control interno: el anfitrión no lo repite (`host: { '[attr.id]': 'null' }`),
  porque un `id` estático quedaba duplicado en el elemento del componente.
- **`core/estado-integraciones.ts`**: consulta en paralelo ms05, ms03, ms13
  (`/api/admin/conexiones`), ms11 (`/api/suscripciones/admin/estado`), ms08
  (`/api/admin/envios/proveedores`) y ms14 (`/api/admin/tuberia/respaldos`); cada tarjeta se pinta
  al responder su servicio y queda `SIN_RESPUESTA` si falla. Lo usan *Integraciones* y el inicio.
- **Notificaciones** (`/admin/notificaciones`): plantillas de ms08 con el mensaje y el correo en
  un iframe con `sandbox` vacío, y envíos fallidos paginados con reintento.
- **Usuarios**: tabla a todo el ancho (usuario, roles, estado, 2FA, alta, acciones); la casilla
  2FA llama a `PATCH /admin/usuarios/{id}/mfa`; alta (con `aud-campo-telefono`), roles, estado y
  restricción en modales. Los botones no se deshabilitan por validación: al intentar guardar se
  muestran los errores bajo cada campo.
- **Restricción**: se mantiene de 2 a 24 h (acta del 5-nov con el cliente; ms09 lo valida). El
  formulario explica el mínimo, el máximo, que deben ser horas enteras y que falta el motivo.
- **Mercados**: horario semanal con casillas y horas, feriados con calendario e interruptor de
  "cerrado todo el día", contingencias con selector y fecha-hora; validaciones visibles.

## Verificación

`tsc`, ESLint, Prettier y `ng build` sin errores. Las pruebas de las pantallas tocadas pasan
(usuarios, mercados, integraciones, inicio, servicio de integraciones). La corrida completa en
local tuvo tiempos agotados aleatorios por carga de la máquina (load 55 en 8 núcleos) en pruebas
que pasan solas; la corrida de referencia es la de GitHub Actions del PR.

## Dependencias

Necesita los PR de ms08, ms11, ms13, ms14 e inf05 del mismo día; sin ellos las tarjetas
correspondientes muestran "Sin respuesta" (la pantalla no se rompe).
