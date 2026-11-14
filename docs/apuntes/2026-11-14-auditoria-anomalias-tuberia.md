# 2026-11-14 · Pantallas de auditoría, anomalías y tubería de logs (AUD-172, AUD-173, AUD-211)

## Qué se hizo

- **UI-OFC-02 · Búsqueda de auditoría:**
  - filtros por usuario, orden, acción, tipo de evento, estado de la orden y periodo;
  - «Cargar más» conserva los filtros;
  - lee `?usuario=` y `?orden=` de la URL;
  - aviso cuando el administrador ve los datos personales enmascarados;
  - los ids de orden enlazan a su traza.
- **UI-OFC-04 · Trazabilidad de una orden** (`/cumplimiento/ordenes/:ordenId`):
  - hitos (creación, validación, envío, ejecución);
  - línea de tiempo por etapa, con la transición, el actor y las condiciones de mercado de cada paso;
  - aperturas, cierres y cambios de horario del mercado mientras la orden estuvo viva;
  - los eventos crudos.
- **UI-OFC-01 · Alertas de cumplimiento:**
  - anomalías de ms09 con la explicación de por qué se marcó al usuario y su restricción automática;
  - filtros y paginación, y el contador de anomalías sin revisar;
  - la investigación (estado y notas), que solo puede guardar el oficial;
  - un enlace a los eventos del usuario en la auditoría.
- **UI-ADM-09 · Reglas de anomalía:** activar o desactivar cada regla y ajustar sus umbrales. Los campos se arman con el esquema que publica ms09, así que una regla nueva aparece sola.
- **UI-ADM-07 · Tubería de logs y alarmas técnicas:**
  - la última ejecución de ms14, con el detalle por servicio y nivel;
  - las alarmas recientes y los umbrales;
  - el historial;
  - el botón para procesar o reprocesar un día (por defecto, ayer).
- Las cuatro rutas reemplazan sus marcadores «en construcción».

## Dependencias de backend

- ms09#4 (filtros y traza) y ms09#5 (anomalías y reglas, apilado sobre #4).
- ms14#4 (estado, alarmas y permiso de administrador).
- inf01 ya enruta `/api/auditoria`, `/api/cumplimiento`, `/api/admin/reglas-anomalia` y `/api/admin/tuberia`.

## Verificación

- `npm run typecheck`, `npm run lint` (ESLint + Prettier) y `ng build` sin errores. Se corrieron en `node:24` con Docker, porque el CLI no acepta el Node 22 local.
- `ng test --watch=false --coverage`: **422 pruebas** (30 nuevas) y cobertura de líneas del **91,7 %**.
- Con la máquina cargada, la corrida con cobertura dio *timeouts* en pruebas ajenas (más de 10 s cada una). Repetida con la máquina libre, pasó completa.
