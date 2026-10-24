# FrontEnd — Acciones UD

Aplicación web de **Acciones UD**, plataforma de day trading del proyecto final de *Diseño Arquitectural de Software y Patrones* (Universidad Distrital).

| Campo | Valor |
|---|---|
| Framework | Angular 22 (standalone, enrutamiento, SCSS) · npm |
| Node.js | ≥ 22.22.3 o ≥ 24.15 (lo exige Angular CLI 22) |
| Backend | `/api/<ruta>` y `/ws` a través de inf01 (mismo origen, sin CORS) |
| Despliegue | Contenedor `acciones-ud/frontend` en `127.0.0.1:8100`, detrás del Nginx del host |
| Estado | Base: layouts por rol, rutas de las 72 pantallas del inventario, guardas, pantallas de sistema y CMP-01, CMP-05, CMP-07 |

## Desarrollo

```bash
npm ci
npm start          # http://localhost:4200
npm test           # pruebas unitarias (Vitest)
npx ng test --watch=false   # una sola pasada (CI)
npm run build      # dist/acciones-ud/browser
```

## Estructura

Sigue `docs/frontend/inventario-pantallas.md` (IDs `UI-*` y `CMP-*`) y `docs/frontend/mockups.drawio`.

| Carpeta | Contenido |
|---|---|
| `src/app/app.routes.ts` | Todas las rutas del inventario por división (`/app`, `/asesor`, `/admin`, `/cumplimiento`, `/junta`), cada una protegida por `requiereRol`. Las pantallas sin construir usan `EnConstruccion` con su ID, título y sprint: al implementar una, se cambia su `loadComponent` y se conserva la ruta. |
| `src/app/core/` | Sesión, guardas, interceptor HTTP (401 → UI-SIS-03), menús por rol, mercados, cotizaciones, reloj y modelos. |
| `src/app/compartido/` | Componentes transversales: `barra-superior` (CMP-01), `insignia-estado-orden` (CMP-05), `cotizacion-en-vivo` (CMP-07) y el pipe `dinero` (RNF-11). |
| `src/app/layouts/` | Layout público y layout por rol (menú lateral; barra inferior en celular, RNF-08). |
| `src/app/paginas/` | Pantallas: landing (UI-PUB-01), login, inicio del inversionista (UI-INV-01), mis órdenes (UI-INV-08) y las de sistema (UI-SIS-01 a 05). |
| `src/styles.scss` | Tokens (colores, radios) y clases base (`tarjeta`, `boton`, `pastilla`, `tabla`, `cuadricula`, `aviso`). |

**Provisional hasta conectar el backend:**

- **Login de demostración:** entra con el rol elegido sin contraseña, porque ms01 aún no expone `/api/auth/login` ni el MFA. La sesión va en `sessionStorage` hasta decidir RNF-04 (cookie HttpOnly o token en memoria).
- **Cotizaciones simuladas** en `core/cotizaciones.ts` (se anuncian en pantalla); se reemplazan por `/ws` de ms13 con respaldo de `GET /api/cotizaciones` cada 15 s.
- **Estado de los mercados** calculado en el navegador (horario regular de NYSE y NASDAQ, sin feriados); se reemplaza por `GET /api/mercados` de ms02.

Convenciones: componentes standalone con signals (`input()`, `computed()`), sin zone.js; prefijo de selector `aud-`; nombres en español como en el resto del proyecto.

## Ramas

| Rama | Uso |
|---|---|
| `dev` | Integración del equipo; los PR de features van aquí. |
| `main` | Producción: cada push despliega automáticamente en la VPS. |

## Despliegue

```
push a main ──► GitHub Actions ──► runner self-hosted en la VPS (etiqueta acciones-ud)
                                      ├─ docker build -t acciones-ud/frontend:latest .
                                      ├─ docker compose -f /srv/acciones-ud/despliegue/docker-compose.yml up -d --no-deps frontend
                                      └─ curl a http://127.0.0.1:8100/salud (falla el job si no responde)
```

- La imagen compila Angular con `node:24-slim` y sirve los estáticos con `nginx-unprivileged` en el puerto 8080 ([`nginx.conf`](nginx.conf)): rutas de Angular caen en `index.html`, archivos con hash con caché de un año.
- El servicio `frontend` está declarado en el compose de **inf04-Despliegue**; el Nginx del host (rol `nginx` de **inf05-Ansible**) reenvía `location /` a `127.0.0.1:8100`. Las rutas `/api`, `/webhooks`, `/ws` y `/salud/*` tienen prefijo más largo y siguen yendo a los ms#.
- Salud pública: `/salud/frontend`.
