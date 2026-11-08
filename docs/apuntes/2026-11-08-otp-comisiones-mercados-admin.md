# 2026-11-08 · Código en 6 casillas, comisiones más claras y mercados del administrador

Rama `fix/frontend/interfaz/mfa-comisiones-mercados` (desde `origin/main`).

## 1. MFA con 6 casillas (UI-PUB-06)

- **Qué:** el campo de texto del código se cambió por `CodigoOtp` (`src/app/compartido/codigo-otp.ts`): seis casillas con la misma línea visual de los campos (borde, vidrio, brillo verde al enfocar), separador entre la 3.ª y la 4.ª, cursor parpadeante en la casilla activa y sacudida en rojo si el código es incorrecto.
- **Decisión:** debajo hay **un solo `<input>` transparente** que cubre las casillas, no seis campos. Así funcionan sin código extra pegar el código, el autocompletado del SMS/WhatsApp (`autocomplete="one-time-code"`), el teclado numérico del celular y los lectores de pantalla; y se conserva `name="codigo"` (las pruebas y `make e2e` siguen igual).
- **Envío automático:** al llegar a 6 dígitos el componente emite `completo` y la pantalla llama a `verificar()`, que ahora ignora llamadas repetidas mientras hay una en curso (el botón "Verificar" se conserva). Tras un código incorrecto se limpia y vuelve el foco a la primera casilla.
- Respeta `prefers-reduced-motion`.

## 2. Parámetros de comisión (UI-ADM-04)

Antes: tres campos sueltos ("Mercado (vacío o * = por defecto)", "Porcentaje (0 a 10)", "Parte de Acciones UD con comisionista (%)") y un solo "Guardar".

Ahora, dos tarjetas:

- **Comisión por operación:** lista seleccionable con "Todos los mercados" (el `*` de ms06) y cada mercado del catálogo de ms02, con su porcentaje vigente o "usa el de todos los mercados". Se elige uno, se escribe el porcentaje (con sufijo `%`, validación 0–10 y borde rojo) y se ve el ejemplo "En una operación de USD 1.000 se cobrarían USD X".
- **Reparto con el comisionista:** deslizador (pasos de 5 %) con las dos cifras, barra de colores que siempre suma 100 % y el ejemplo en dólares.
- Cada tarjeta envía **solo lo suyo** al `PUT /api/admin/comisiones/parametros`; ms06 deja igual lo que llega en `null` (verificado en `ComisionesServicio.actualizar`). Sin cambios en el contrato.
- Si `/api/mercados` falla, la lista queda con los mercados que ya conoce ms06.

## 3. `/admin/mercados` salía vacío

- **Causa:** la ruta era el marcador `EnConstruccion` de UI-ADM-03 (S6); ms02 aún no tiene `/admin/mercados/*`.
- **¿Es reutilizable UI-INV-02?** Sí en datos (`CatalogoMercados`, `CotizacionesApi`) y la pantalla completa sirve con un ajuste: tenía el botón "Operar" hacia `/app/operar`, que el administrador no puede abrir (`requiereRol('inversionista')`). Se agregó el input `soloConsulta` (dato de la ruta) que oculta esa columna, y `codigo` (parámetro `:codigo`) para abrir el mercado pedido.
- `/admin/mercados` y `/admin/mercados/:codigo` cargan `MercadosInversionista` con `data: { soloConsulta: true }` y un aviso de que la edición llega con los endpoints de administración de ms02. inf01 solo exige JWT en `/api/mercados` y ms02 no filtra por rol, así que el administrador lee lo mismo que el inversionista.
- No se extrajeron subcomponentes: con dos usos, el input basta. Si cumplimiento o junta la necesitan, conviene sacar la tabla y las tarjetas a `compartido/` (backlog).

## Verificación

En `node:24-slim` (el Node local es 22.22.2 y Angular CLI 22 pide ≥ 22.22.3): `npm run typecheck`, `npm run lint` (ESLint + Prettier), `ng test --coverage` (37 archivos, 268 pruebas, 88,72 % de líneas) y `ng build`, sin errores.

Observación: `make pruebas DOCKER=1` terminó con código 0 sin imprimir nada en esta máquina; se corrió el mismo comando con `docker run` directo. Revisar si el contenedor queda sin salida por cómo `make` hereda la terminal.
