# 2026-11-05 · Comprar y vender, fondos y portafolio con datos reales (S4-11)

- **`core/trading.ts`**: clientes de ms04 (`/api/ordenes`, previsualizar, crear con
  `Idempotency-Key`, detalle, estados, cancelar) y de ms06 (`/api/fondos`, OTP, depósitos,
  retiros, movimientos con desglose y `/api/portafolio`). Errores RFC 9457: `detail` y `codigo`.
- **Operar (UI-INV-04)**: el diseño no cambia; saldo y acciones libres salen de ms06, el catálogo
  de ms02 y "Revisar orden" llama a la previsualización de ms04. El modal de confirmación muestra
  valor, comisión y total del servidor, y solo pide confirmar el encolado si el mercado está
  cerrado. Al confirmar se crea la orden y se abre su detalle.
- **Detalle de la orden (UI-INV-07)**: estado real, línea de tiempo, lo ejecutado, precio promedio
  e historial de transiciones; se actualiza cada 3 s hasta un estado final.
- **Mis órdenes (UI-INV-06)**: lista real de ms04; activas e historial; cancelación de las que
  aún no llegaron al broker.
- **Portafolio (UI-INV-12)** y **Fondos (UI-INV-13/14)**: pantallas nuevas en lugar de los
  marcadores "en construcción". Depósito y retiro en dos pasos: código por el canal del MFA
  (ms01, vía ms06) atado al monto, y confirmación.
- Textos nuevos en `es.ts` y `en.ts` (`portafolio`, `fondos` y claves sueltas de operar, órdenes y
  confirmación). Las validaciones de Operar ahora reciben el faltante y las acciones disponibles.

Verificado: `make calidad DOCKER=1` (tsc, ESLint, Prettier, 230 pruebas, cobertura 87 %, build).

## Corrección pedida por SonarQube (PR #13)
`claveIdempotencia()` tenía un respaldo con `Math.random()` (generador no criptográfico, CWE-338).
Ahora arma un UUID v4 con `crypto.getRandomValues`, que es seguro y, a diferencia de
`crypto.randomUUID`, existe también fuera de HTTPS (la app se sirve hoy por la IP con HTTP).
La prueba verifica el formato v4. `make calidad DOCKER=1` en verde (230 pruebas).

## Corrección (5-nov): Operar vacío al entrar desde el menú
Con `withComponentInputBinding`, un parámetro que no está en la URL llega al input como
`undefined` (no toma el valor por defecto de `input('AAPL')`). Al entrar a Operar desde el menú,
`ticker().toUpperCase()` lanzaba `TypeError` y la pantalla quedaba a medias (lista de acciones
vacía); desde Mercados funcionaba porque el enlace trae `?ticker=`. Lo mismo pasaba en Orden
condicional (`ticker`) y en Fondos (`operacion` de los datos de la ruta). Ahora los tres inputs
admiten `undefined` y usan su valor por defecto. `entrada-directa.spec.ts` reproduce el error
(falla con el código anterior) y pasa con la corrección. `make calidad DOCKER=1`: 233 pruebas.

## Pantallas del backend ya hecho que faltaban (AUD-225, 6-nov)
- **UI-INV-15 Ganancias y pérdidas** (`/app/portafolio/pyg`): realizada del periodo y no realizada
  (ms06 `GET /api/pyg`), con enlace desde el portafolio.
- **UI-ADM-04 Parámetros de comisión** (`/admin/comisiones`): porcentaje por mercado y división
  60/40, con cambio que rige desde ahora (ms06 `/api/admin/comisiones/parametros`).
- **UI-ADM-08 Integraciones** (`/admin/integraciones`): estado de Alpaca Broker API (ms05
  `/api/admin/broker/estado`: credenciales configuradas, conexión, latencia, cuentas, órdenes y
  transferencias) y de Alpaca Market Data (ms03, última cotización). Las API keys nunca se muestran.

## `main` no pasaba sus pruebas tras "Actualización de lenguaje formal"
Ese commit (directo a `main`, sin PR) pasó los textos a "usted" y dejó 26 pruebas esperando los
textos anteriores. Se actualizaron las aserciones al texto formal vigente de `es.ts`, sin tocar
pantallas ni textos. `make calidad`: 237 pruebas, cobertura 89,7 %, build OK.

## Merge con "Agregado lo de politicas" (6-nov): el registro estaba roto en producción
El commit agregó la casilla `autorizaTratamientoDatos` (paso 4) y su validación, pero no la
registró en `PASO_DE` de `registro.ts`. Un error sin paso cae en el paso 1, así que el paso 1
quedaba inválido hasta marcar una casilla del paso 4: **nadie podía pasar del primer paso del
registro**. Se agregó `autorizaTratamientoDatos: 3`. Además: `es.ts` venía con finales de línea
CRLF y `registro.ts`, `es.ts` y `en.ts` sin formatear (Prettier fallaba en `main`); la prueba de
autenticación tenía 20 fallas en `main` (12 de textos y 8 del registro). `make calidad`: 237 pruebas.
