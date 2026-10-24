# FrontEnd — Acciones UD

Aplicación web de **Acciones UD**, plataforma de day trading del proyecto final de *Diseño Arquitectural de Software y Patrones* (Universidad Distrital).

| Campo | Valor |
|---|---|
| Framework | Angular 22 (standalone, enrutamiento, SCSS) · npm |
| Node.js | ≥ 22.22.3 o ≥ 24.15 (lo exige Angular CLI 22) |
| Backend | `/api/<ruta>` y `/ws` a través de inf01 (mismo origen, sin CORS) |
| Despliegue | Contenedor `acciones-ud/frontend` en `127.0.0.1:8100`, detrás del Nginx del host |
| Estado | Esqueleto del framework inicializado; pantallas por definir con los casos de uso |

## Desarrollo

```bash
npm ci
npm start          # http://localhost:4200
npm test           # pruebas unitarias (Vitest)
npm run build      # dist/acciones-ud/browser
```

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
