# 27-oct-2026 · Registro con los datos del bróker y verificación del teléfono

Rama: `feat/frontend/autenticacion/registro-datos-broker-verificacion` (desde `main`, `fee013a`). S3-12 (AUD-140) · UI-PUB-02, UI-PUB-03, UI-PUB-05 · HU-06 CA1–CA3, HU-08 · RF-01, RF-02 · CU-08.

## Por qué

ms01 desplegó el contrato nuevo de `POST /auth/registro` (AUD-133, 27 oct). El frontend seguía enviando `{ nombre, apellido, correo, telefono, contrasena }` y la VPS respondía 400 porque faltaban `identificacion`, `direccion`, `origenFondos`, `declaraciones`, `perfil` y `aceptaAcuerdoCliente`. **Nadie podía registrarse desde la página.**

## Qué cambió

- **UI-PUB-02, registro por pasos:**
  1. Cuenta.
  2. Identidad y dirección: documento, nacimiento, tres países ISO alfa-3 y dirección.
  3. Perfil financiero: origen de fondos, las cuatro declaraciones sí/no con su explicación, experiencia, sectores (al menos uno) y mercados.
  4. Acuerdo de cliente de Alpaca, con enlace al PDF de alpaca.markets/disclosures.

  Comportamiento:
  - "Continuar" valida solo el paso actual con las reglas de ms01, incluido ser mayor de 18 años.
  - Las llaves de los errores son las rutas de ms01 (`identificacion.fechaNacimiento`), así un 400 se pinta en su campo y lleva al paso del primer error. Un 409 lleva al paso 1 si es el correo o al paso 2 si es el documento.
  - Las declaraciones arrancan sin responder (`null`): ms01 no acepta que falten y "no" debe ser explícito.
  - Nada va a `localStorage` ni a `sessionStorage`: los datos viven en las señales del componente. Al terminar se borran la contraseña y el número de documento.
- **UI-PUB-03, verificación del teléfono** (la ruta ya existía como "en construcción"):
  - código de 6 dígitos con reloj e intentos restantes;
  - "Enviar un código nuevo" (`/registro/reenviar`), con el mismo aviso exista o no la cuenta;
  - mensaje para el 429 del límite de envíos;
  - si se llega sin registro previo (recarga), pide el correo y envía un código.

  Al verificar lleva al login con "Tu cuenta quedó verificada".
- **UI-PUB-05, login:** un 403 (contraseña correcta pero teléfono sin verificar) lleva a `/registro/verificar?correo=…` en vez de mostrar un error.
- **`core/autenticacion.ts`:**
  - `DatosRegistro` con el contrato completo;
  - `registrar()` devuelve la verificación pendiente;
  - `verificarRegistro()`, `reenviarCodigoRegistro()` y `prepararVerificacion()`.

  El estado pendiente solo guarda correo, canal, destino enmascarado y vencimiento.
- **`core/autorizacion.ts`:** `/registro/verificar` y `/registro/reenviar` son rutas previas al token, así que no llevan `Authorization`.
- **`core/catalogos-registro.ts`:** tipos de documento, orígenes de fondos, niveles, países, sectores, mercados, textos de las declaraciones y URL del acuerdo.

## Decisiones

- **Países:** una lista corta de la región (Colombia primero, como valor por defecto). ms01 acepta cualquier código ISO alfa-3 si se amplía.
- **Sectores y mercados** quedan fijos en el frontend hasta que ms02 exponga sus catálogos (TODO en el archivo). Los códigos cumplen el patrón de ms01.
- **Vigencia del código al reenviar:** el 202 no la informa, así que se asumen los 5 min de `MS01_MFA_VIGENCIA`.
- **Input `correo` sin alias:** ESLint (`no-input-rename`) no permite alias, así que la señal del formulario se llama `correoEscrito`.

## Verificación

- `make calidad DOCKER=1` (node:24, porque Angular CLI 22 pide Node ≥ 22.22.3 y aquí hay 22.22.2):
  - `tsc` sin errores;
  - ESLint y Prettier sin errores;
  - 77 pruebas en 10 archivos (eran 57);
  - cobertura de líneas 93,19 % y de sentencias 92,34 %;
  - build: 295,59 kB iniciales.
- **Intermitencia:** en 2 de 6 corridas con cobertura, Vitest terminó con "Worker exited unexpectedly with signal SIGTERM during stopping state" en `core/jwt.spec.ts`, un archivo que esta rama no toca, antes de imprimir resultados. Las otras 4 corridas, las de cada archivo por separado y la suite sin cobertura pasaron. Una corrida de `main` con cobertura pasó. Se deja anotado: si aparece en CI, revisar el `pool` o el `teardownTimeout` de Vitest.
- **`make e2e` (Playwright)** contra inf01 local (`make gateway` de inf04), el contenedor real del frontend en 8100, ms01 de la rama `feat/ms01/registro/datos-broker-y-verificacion` con PostgreSQL 17 y Redis 7 temporales, y ms08 simulado. Flujo completo:
  1. los 4 pasos del registro;
  2. verificación con el código del buzón;
  3. login;
  4. MFA con un código incorrecto y luego el correcto;
  5. inicio del inversionista;
  6. recarga sin token y sin nada en el almacenamiento del navegador.

  Capturas en `e2e/capturas/` (ignoradas por git).

## Pendiente

- UI-PUB-04: estado de la cuenta en el bróker y corrección de datos rechazados (HU-08 CA3). Depende de `DatosIdentificacionActualizados` en ms01 y de ms05.
- Revisión de los textos de las declaraciones y del acuerdo por requerimientos (Laura y Alejandro).
- Catálogos de sectores y mercados desde ms02.
