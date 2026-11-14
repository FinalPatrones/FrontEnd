# Usuarios de prueba sin 2FA en el frontend (14-nov)

Acompaña a ms01 `feat/ms01/identidad/usuarios-sin-2fa` (`PATCH /admin/usuarios/{id}/mfa`).

## Qué cambia

- **Administración › Usuarios (UI-ADM-02):** botón *Apagar 2FA* / *Exigir 2FA* en cada fila (menos
  la propia) y también en las cuentas *Sin verificar*. El panel explica el efecto: sin código en el
  login ni en depósitos y retiros; si la cuenta no confirmó el código del registro, queda activa;
  al exigirlo de nuevo se cierran sus sesiones. Insignia *Sin 2FA* junto al estado.
- **Login (UI-PUB-05):** `Autenticacion.iniciarSesion` devuelve `ResultadoLogin`. Si ms01 responde
  con `accessToken` (usuario exento), se abre la sesión y se navega a la ruta del rol sin pasar por
  `/login/mfa`. La petición va con `withCredentials` para recibir la cookie `ud_refresh`.
- **Fondos (UI-INV-13/14):** si el desafío llega con `canal: "exento"`, no se muestra el campo del
  código y la operación se confirma enviando `000000` (ms06 exige 6 dígitos; ms01 no lo mira).
- Textos en `es` y `en`.

## Flujo de prueba

1. Registrarse en `/registro` y salir cuando pida el código.
2. Como administrador, *Usuarios* → la cuenta aparece *Sin verificar* → *Apagar 2FA*.
3. La cuenta entra en `/login` sin código y deposita o retira sin código.
4. *Exigir 2FA*: la sesión de la cuenta se cierra y el siguiente login pide el código.

## Verificación

`make calidad DOCKER=1` (Node 24): tsc, ESLint y Prettier sin hallazgos; 60 archivos y
438 pruebas en verde, cobertura de líneas 91,8 %; `ng build` correcto.
