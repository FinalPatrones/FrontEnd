# 04-nov-2026 · Dashboard con cotizaciones reales (ms03), catálogo (ms02) e intereses (ms01)

Rama: `feat/frontend/mercado/cotizaciones-ms03`. Tareas: S3-12 (dashboard por intereses, HU-22), consumo de S3-11 (ms03, HU-20) y S3-10 (ms02).

## Qué cambió

- **`core/cotizaciones.ts`** dejó de simular precios. Ahora consulta `GET /api/cotizaciones?tickers=` (ms03):
  - cada pantalla **sigue** los tickers que muestra mientras vive (conteo por referencias con `DestroyRef`), y el servicio los pide todos juntos;
  - lotes de 50 (máximo de ms03), cada **15 s** (HU-22 CA2: respaldo de /ws hasta que exista ms13), y nada con la pestaña oculta;
  - si nadie sigue tickers, se detiene.
- **Formato de ms03 → modelo de la interfaz** (`aCotizacion`): montos de texto (`"227.48"`) a número solo para mostrar, horas RFC 3339 a `Date`.
  - El modelo `Cotizacion` ahora admite nulos en `bid`, `ask`, `spread`, `cierreAnterior` y `variacionPct`: fuera de horario IEX no tiene ofertas.
  - Suma `variacionPct` (calculada por ms03), `obtenido` (cuándo ms03 consultó al proveedor) y `fuente`.
- **HU-20 CA3:** con un 503 de ms03 (`proveedor_no_disponible`) se conservan los últimos precios marcados como desactualizados y el estado pasa a `proveedor-caido`. Un error de red o de inf01 da `error`. Los dos tienen aviso en el dashboard.
- **`core/catalogo-acciones.ts`** (nuevo): catálogo de ms02 (`GET /api/mercados` y `GET /api/mercados/{codigo}/acciones`).
  - Recorre las páginas con `?page=N`, porque el `next` de DRF trae la ruta interna sin `/api`.
  - Deja solo las habilitadas y se pide una vez por sesión; si falla, el siguiente intento lo vuelve a pedir.
- **UI-INV-01 (`paginas/inversionista/inicio.ts`):**
  - sectores de interés del usuario (`GET /api/usuarios/me/intereses`, ms01), con hasta 6 acciones por sector del catálogo de ms02;
  - sin intereses: Tecnología y Finanzas, con un enlace a elegirlos;
  - si ms02 no responde: la lista fija de antes, con aviso, para que el dashboard siga teniendo precios;
  - cada tarjeta sin precio dice "Cargando precio…" o "Sin cotización en el proveedor" (`noEncontrados` de ms03);
  - nota al pie sobre IEX.
- **CMP-07 (`compartido/cotizacion-en-vivo.ts`):**
  - usa la variación de ms03 (y la oculta sin cierre anterior);
  - muestra "—" en las ofertas nulas y el spread de ms03;
  - agrega "Último trade HH:MM ET";
  - el aviso de dato viejo usa la hora en que ms03 obtuvo el dato.

## Interoperabilidad (pendiente fuera de este repo)

- **Códigos de sector:** el registro y el perfil (`catalogos-registro.ts`, guardados en ms01) usan `FINANZAS`; ms02 usa `FINANCIERO`. Mientras no se unifiquen, `sectorMs02()` traduce `FINANZAS` → `FINANCIERO`.
- **Sectores sin acciones:** `INDUSTRIA`, `COMUNICACIONES` e `INMOBILIARIO` existen en el registro pero no en ms02, así que el dashboard los omite.
- La propuesta es que el registro y el perfil tomen los sectores de ms02 (anotado en el backlog global).

## Verificación

- `make calidad DOCKER=1` (Node 24): `tsc`, ESLint, Prettier, **184 pruebas** (21 archivos) con cobertura total del 94,5 % (`cotizaciones.ts` 98,5 % de líneas, `inicio.ts` 96 %), y `ng build`.
- Pruebas nuevas:
  - **traducción de ms03:** montos, horas y nulos;
  - **ciclo de consulta:** una llamada por lote, cada 15 s, se detiene al cerrar la pantalla y se mantiene si otra pantalla sigue el ticker;
  - **fallos y casos de borde:** 503 con respaldo y recuperación, error de red, `noEncontrados`, lotes de 50, nombre de empresa antes o después del precio, pestaña oculta;
  - **catálogo:** paginación, habilitadas, caché y reintento;
  - **dashboard:** intereses con `FINANZAS`, sin intereses, y ms02 caído con proveedor caído;
  - **CMP-07:** baja en negativo, nulos con guiones, hora del dato viejo.
- **Navegador real** (Playwright 1.55 + `ng serve` + ms03 real de `main` contra Alpaca sandbox, con las credenciales de Infisical `/ms03`; ms01 y ms02 simulados por un gateway de prueba con el catálogo real de las migraciones de ms02):
  - "Tus sectores de interés: Tecnología, Finanzas" y 12 tarjetas con precio real y nombre de empresa;
  - una consulta con los 12 tickers y la siguiente a los 15,0 s;
  - nota de IEX visible;
  - en la consola, solo el `POST` de renovación de sesión que el gateway de prueba no implementa.

## Corrección pedida por SonarQube (PR #7)

- Tres pruebas solo verificaban con `expectOne` o `expectNone` de `HttpTestingController`, que Sonar no cuenta como aserción. Ahora tienen `expect` explícitos, que además comprueban más:
  - con otra pantalla siguiendo el ticker, el estado sigue en `listo` y llega el precio nuevo; al cerrar ambas, `inactivo`;
  - con la pestaña oculta no sale ninguna petición en dos ciclos, y al mostrarla llega el precio;
  - la segunda suscripción al catálogo recibe el mismo arreglo sin otra petición.
- `sort()` de los tickers ahora usa `localeCompare`.
- Se revisó que las 27 pruebas de los archivos tocados tengan al menos un `expect`. `make calidad DOCKER=1`: 184 pruebas en verde, cobertura del 94,5 %.
