# 2026-11-02 · Todo ms01 en el frontend: sesión, perfil, preferencias y administración

Rama `feat/frontend/identidad/sesion-perfil-administracion` (desde `main` con los PR #4 y #5). Contrato: `ms01-IdentidadPerfil/contratos.md` del 2 nov (rama `feat/ms01/identidad/sesion-perfil-administracion-eventos`) y `ProyectoFinal/docs/apuntes/2026-11-02-ms01-interoperabilidad.md`.

## Qué se hizo

| Endpoint de ms01 | Dónde se usa |
|---|---|
| `POST /auth/token/refrescar` | `core/renovacion.ts`: al cargar la app (la sesión sobrevive a la recarga), 60 s antes de que venza el token y ante un 401 de cualquier `/api/*`. |
| `POST /auth/logout` | `Autenticacion.cerrarSesion()` (barra superior y UI-INV-25). |
| `POST /auth/mfa/reenviar` | UI-PUB-06: botón tras 60 s; respeta el `Retry-After` del 429. |
| `POST /auth/contrasena/{recuperar,restablecer}` | UI-PUB-07 (`/recuperar`), en dos pasos. |
| `GET /usuarios/me` | UI-INV-22, UI-PUB-04 (`perfil.cuentaBrokerEstado`), "Mi cuenta" de los roles internos. |
| `PATCH /usuarios/me` · `GET, PUT /usuarios/me/intereses` | UI-INV-22: nivel bursátil e intereses. |
| `PUT /usuarios/me/contrasena` | UI-INV-25 y "Mi cuenta" (`compartido/cambio-contrasena.ts`). |
| `GET, PUT /usuarios/me/preferencias/{notificaciones,operaciones,visualizacion}` | UI-INV-23 (`/app/perfil/preferencias?pestana=`). |
| `GET, POST /admin/usuarios` · `GET /admin/usuarios/{id}` · `PATCH …/roles` · `PATCH …/estado` | UI-ADM-02 (`/admin/usuarios` y `/admin/usuarios/nuevo`). Reemplaza los datos de ejemplo de la pantalla del PR #4. |
| Claims `premium` y `estado` | `premium` sale del token (antes siempre `false`); `OPERACIONES_RESTRINGIDAS` muestra un aviso en el layout (UI-SIS-05). |

Además: login con mensaje de cuenta inactiva (403) y de bloqueo con el tiempo de espera (429), enlace "¿Olvidaste tu contraseña?" y avisos `?aviso=salida|contrasena|restablecida`.

## Decisiones

- **Refresh rotativo y reuso.** ms01 revoca todas las sesiones si llega un refresh ya rotado. Por eso hay un solo refresco en curso por pestaña (los 401 simultáneos lo comparten) y entre pestañas se serializa con la Web Locks API (`navigator.locks`, candado `acciones-ud-refresco`): la segunda pestaña espera y sale con la cookie ya rotada. Sin Web Locks se hace sin candado.
- **El refresco no pasa por los interceptores** (`HttpBackend`): no lleva `Authorization` y su 401 no dispara otro refresco.
- **Las rutas `/api/auth/` no se reintentan** ante un 401: es una respuesta del flujo (contraseña o código), no un token vencido.
- **Cierre en todas las pestañas** con `BroadcastChannel('acciones-ud-sesion')` al cerrar sesión o cambiar la contraseña. ms01 solo revoca el `jti` actual en el logout, así que sin esto las otras pestañas seguían con su token hasta 15 min.
- **El access token sigue solo en memoria** (RNF-04/RNF-10). Lo que persiste es la cookie HttpOnly, que el JavaScript no lee (verificado en el navegador).
- **Recuperación con código, no con enlace.** ms01 manda un código; la ruta `/recuperar/:token` del inventario se quitó. Está pendiente en el backlog de ms01 revisar HU-11 CA1 con requerimientos.
- **"Mi cuenta" para los roles internos** (`/asesor|admin|cumplimiento|junta/perfil`): es UI-INV-25 con sus datos de `/usuarios/me`. El inventario no tenía pantalla para que un usuario interno cambie su contraseña o cierre sesión desde el perfil. El menú suma "Mi cuenta" y el avatar de la barra lleva ahí.
- **Alta de internos sin contraseña:** el mensaje de éxito explica que la persona la define con "¿Olvidaste tu contraseña?". También lo hace el primer administrador (`MS01_ADMIN_INICIAL_CORREO`).
- **UI-PUB-04** necesita sesión: tras verificar el registro, el login lleva a `/registro/estado` (`rutaTrasIniciar` lo permite solo al inversionista). Consulta cada 5 s durante 2 min. Los estados de Alpaca se agrupan en pendiente, en proceso, lista, rechazada y cerrada (`faseCustodio`). La corrección de datos rechazados no existe aún (HU-08 CA3).
- **Lo que no se puede editar todavía:** correo, teléfono y datos del bróker (HU-13 CA3, pendiente en ms01) se muestran de solo lectura, con una nota. El canal del MFA es global (`MS01_MFA_CANAL`), así que UI-INV-25 solo lo informa.
- **Pestaña "Reportes automáticos" de UI-INV-23:** no tiene endpoint en ms01. El resumen diario es un evento más de la matriz de notificaciones.

## Correcciones

- **Layout en celular (hallazgo, venía de `main`):** `:host` de `layout-rol` es un flex en fila; en ≤768 px la barra inferior (`.inferior`, sticky) quedaba como una columna al lado del contenido y lo aplastaba a ~80 px. Ahora va en columna en ≤768 px.
- Montos con 2 decimales: `Math.round(v*100) === v*100` falla con valores como 2,55 (redondeo binario). Ahora la validación usa una tolerancia (`dosDecimales`).
- `flujo-autenticacion.mjs` esperaba que recargar cerrara la sesión. Ahora verifica lo contrario y busca el código también por correo.
- Campos de formularios dentro de tarjetas: clase global `.campos` con el estilo de `.formulario` (antes salían con el estilo del navegador).

## Verificación

- `make calidad DOCKER=1`: `tsc` OK · ESLint 0 problemas · Prettier OK · **159 pruebas** · **cobertura de líneas 93,7 %** (umbral 80 %) · `ng build` OK.
- **Navegador contra ms01 real** (Playwright; inf01 local `make gateway` + ms01 de la rama del 2 nov con Postgres y Redis temporales + ms08 simulado + build de producción servido por nginx-unprivileged). Los dos scripts pasan:
  - `flujo-autenticacion.mjs`: registro → verificación → login → UI-PUB-04 → inicio → la recarga conserva la sesión → almacenamiento vacío.
  - `flujo-identidad.mjs`: el administrador inicial define su contraseña por recuperación → login + MFA → recarga con sesión → cookie `ud_refresh` HttpOnly, SameSite=Strict, Path=/api/auth y no legible por `document.cookie` → alta de un oficial → el inversionista guarda nivel, intereses y las tres pestañas de preferencias (persisten al recargar) → el administrador lo restringe → al recargar el inversionista ve el aviso (el refresco trae el `estado` nuevo) → cambia la contraseña (sale) → entra con la nueva → "Mi cuenta" → cerrar sesión (la recarga ya no entra). Perfil, preferencias y usuarios caben en 390 px sin scroll horizontal.
- Ojo al repetir `flujo-identidad.mjs` contra la misma base: el administrador ya tendrá contraseña y la recuperación puede dar 429 por la ventana de envíos. Usar una base y un Redis nuevos.

## Correcciones de SonarQube (PR, 2-nov)

El análisis del PR marcó 4 problemas en código nuevo; quedaron corregidos sin commit sobre `4c582eb`:

| Archivo | Regla | Corrección |
|---|---|---|
| `core/sesion.ts` L99 | Promesa sin manejo de rechazo | `renovar().then(ok, falla)`: si la renovación se rechaza, la sesión dura hasta el `exp` (igual que con `false`). Prueba nueva. |
| `paginas/administrador/nuevo-usuario.ts` L13 y `paginas/publico/recuperar.ts` L12 | S5852, regex con backtracking super-lineal (`^[^\s@]+@[^\s@]+\.[^\s@]+$`) | `esCorreo()` en `core/validacion.ts`, sin regex de ese tipo; se usa también en `registro.ts` y `verificar-registro.ts`, que tenían la misma expresión. Pruebas con los mismos casos que aceptaba/rechazaba la regex y una entrada de 50 000 caracteres. |
| `core/cuenta.spec.ts` L20 | Prueba sin aserciones | Cada petición esperada verifica método y URL con `expect`. |

`make calidad DOCKER=1`: 163 pruebas en verde, líneas 93,73 %, ESLint y Prettier sin problemas, build OK.
