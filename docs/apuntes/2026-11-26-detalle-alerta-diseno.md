# Rediseño del detalle de una alerta de cumplimiento (26-nov)

Pantalla `/cumplimiento/alertas` (UI-OFC-01), bloque que se abre con "Revisar".

## Qué se veía mal

- Las métricas iban en una lista sin bordes y con la clave cruda de ms09 (`ordenes`, `umbral`).
- "Abrir caso de fraude" ocupaba todo el ancho y debajo venía un formulario angosto (`max-width: 560px`).
- "Ver sus eventos en la auditoría" era un enlace subrayado suelto.
- "Revisar/Cerrar" era un botón de texto perdido entre el aviso y el detalle.

## Qué se hizo

Solo cambió `alertas-cumplimiento.ts` y las traducciones; la lógica es la misma.

- **"Revisar/Cerrar"** pasa a la cabecera de la alerta, alineado a la derecha, con una flecha que gira. La flecha va en `::after`: el texto del botón no cambia.
- **El detalle se divide en dos paneles**, lado a lado desde unos 640 px y uno debajo del otro en pantallas angostas:
  - **Datos del análisis:**
    - la ventana analizada;
    - las métricas en tarjetas con su nombre traducido (`anomalias.metrica.*`), los montos en USD y "veces el promedio" con `×`, con el formato del idioma activo; una métrica desconocida se muestra con su clave;
    - la última revisión;
    - al pie, "Ver sus eventos en la auditoría →" como botón y "Abrir caso de fraude" como botón de advertencia, ambos de su tamaño.
  - **Investigación:** el resultado, la nota (con texto de ayuda) y "Guardar revisión" alineado a la derecha.

## Verificación

En `node:24-slim`:

- `tsc` sin errores;
- ESLint sin hallazgos;
- Prettier sin cambios pendientes;
- `ng test`: 605 pruebas pasan, con una nueva para el formato de las métricas;
- cobertura de líneas: 90 %;
- `ng build`: compila.
