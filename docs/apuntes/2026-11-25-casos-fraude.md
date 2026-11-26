# 2026-11-25 · Casos de fraude en el frontend (S7-08, AUD-312)

## Qué se hizo

- `core/casos-fraude.ts`: cliente de `/api/cumplimiento/casos-fraude` (listar, detalle, abrir, acciones).
- **UI-OFC-07** `paginas/cumplimiento/casos-fraude.ts`: conteo por estado (filtra al tocarlo), filtros (estado, usuario, solo fraudulentos), tarjetas con cédula, origen y anomalías.
- **UI-OFC-08** `paginas/cumplimiento/caso-fraude.ts`: resumen, cédula, restricción (temporal o por fraude sin vencimiento), anomalías, historial (sistema o actor con sus roles) y formulario de nota / cambio de estado con advertencia al confirmar.
- Rutas `casos-fraude` y `casos-fraude/:id` en las divisiones `cumplimiento`, `admin` y `junta` con `data.zona` (arma los enlaces); entradas de menú en las tres.
- Alertas de cumplimiento: botón "Abrir caso de fraude" (si ya hay uno activo, el 409 trae `casoId` y se navega a él), reglas nuevas en el filtro, texto de la restricción por fraude.
- Reglas de anomalía: etiquetas de los parámetros nuevos. `Restriccion` admite `origen: FRAUDE`, `horas` y `venceEn` en `null`.

## Decisiones

- **Un solo componente para los tres roles**: los permisos los decide ms09 (`puedeGestionar`); la junta ve la misma información sin el formulario.
- Del usuario solo se muestra la cédula y su UUID (S7-06).

## Verificación

- `make calidad DOCKER=1` (Node 24): tsc, ESLint + Prettier, **576 pruebas** (9 nuevas en `casos-fraude.spec.ts`), cobertura 89,6 % (líneas de `casos-fraude.ts` 100 %, `caso-fraude.ts` 96 %), `ng build`.
