# MFA: Enter mientras se verifica dejaba la pantalla colgada

8-nov-2026 · rama `fix/frontend/autenticacion/mfa-doble-envio`

## Síntoma

Al llenar el sexto dígito (envío automático) y dar Enter mientras se verificaba, la app intentaba cargar el chunk de la pantalla siguiente, no entraba y se quedaba en "Verificando…".

## Causa

1. Al responder ms01, `verificar()` ponía `enviando` en `false` y empezaba a navegar. La navegación a una ruta *lazy* tarda: tiene que descargar el chunk.
2. En ese intervalo el formulario volvía a estar habilitado con el código lleno. El Enter (`ngSubmit`) llamaba otra vez a `verificar()`.
3. El desafío ya se había borrado al iniciar la sesión, así que `verificarCodigo` lanzaba `No hay un inicio de sesión en curso`. Eso pasaba después de `enviando.set(true)`, así que la pantalla quedaba bloqueada en "Verificando…". El error iba al `ErrorHandler` y no se veía.
4. Si además fallaba la descarga del chunk (por ejemplo, tras un despliegue con chunks nuevos), la promesa de la navegación se rechazaba sin manejo y la pantalla quedaba igual.

## Corrección

- Tras un código correcto `enviando` queda en `true`: el formulario sigue bloqueado hasta salir de la página.
- `verificar()` no hace nada si ya no hay desafío.
- Si `navigateByUrl` falla, se carga la ruta completa (`location.assign`). Al arrancar, la sesión se recupera con la cookie `ud_refresh`.

## Verificación

- Dos pruebas nuevas en `autenticacion-paginas.spec.ts`. Las dos **fallan con el código anterior** y pasan con el arreglo:
  - Sexto dígito, Enter con la petición en vuelo, éxito y otro Enter: una sola petición y ningún error en el `ErrorHandler`.
  - Navegación rechazada (simula el `ChunkLoadError`): se hace la carga completa.
- tsc, ESLint, Prettier, 302 pruebas (89,6 % de líneas) y `ng build`.
