import { formatoDinero } from '../../compartido/dinero';
import {
  bloqueIndicadores,
  cargarJsPdf,
  crearLienzo,
  formateadorFecha,
  portadaInforme,
} from '../../compartido/informe-pdf';
import { numerarInformePdf } from '../../compartido/pie-informe-pdf';
import { ClaveMetrica, METRICAS, Reporte } from '../../core/reportes-auditoria';

/** El periodo llega como [desde, hasta): el último día incluido es el anterior a `hasta`. */
function ultimoDia(hasta: string): string {
  const dia = new Date(`${hasta.slice(0, 10)}T00:00:00Z`);
  dia.setUTCDate(dia.getUTCDate() - 1);
  return dia.toISOString().slice(0, 10);
}

/**
 * Reporte de auditoría (UI-OFC-05) en PDF con el mismo formato que el informe del
 * inversionista: portada corporativa, indicadores, tablas y pie numerado. Se arma con el
 * `contenido` guardado por ms09 (el mismo que respalda la huella SHA-256), así que volver a
 * descargarlo entrega las mismas cifras. Carga jsPDF bajo demanda.
 */
export async function generarReporteAuditoriaPdf(
  r: Reporte,
  locale: string,
  traducir: (clave: string) => string,
): Promise<{ blob: Blob; nombre: string }> {
  const { jsPDF, autoTable } = await cargarJsPdf();
  const doc = new jsPDF();
  const c = r.contenido;
  const en = locale.startsWith('en');
  const texto = (es: string, ingles: string) => (en ? ingles : es);
  const t = (clave: string) => traducir(`reportesAuditoria.${clave}`);
  /** Texto traducido si la clave existe; si no, el valor tal cual (p. ej. un estado nuevo). */
  const opcional = (clave: string, respaldo: string) => {
    const valor = traducir(clave);
    return valor && valor !== clave ? valor : respaldo;
  };
  const fecha = formateadorFecha(locale);
  const cantidad = (v: number | string | null | undefined) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(Number(v ?? 0));
  const monto = (v: number | string | null | undefined) =>
    `USD ${formatoDinero(locale).format(Number(v ?? 0))}`;
  const metrica = (m: ClaveMetrica, v: number | string | null | undefined) =>
    m.startsWith('monto') ? monto(v) : cantidad(v);
  const veces = (v: number | null | undefined) => (v == null ? '-' : `${cantidad(v)}×`);
  const etiqueta = (m: ClaveMetrica) => traducir(`metricas.${m}`);
  const corto = (id: string) => id.slice(0, 8);
  const sinFilas = texto('Sin registros para este periodo.', 'No records for this period.');

  const alcance = c.usuario
    ? `${texto('Usuario', 'User')} ${corto(c.usuario.usuarioId)}` +
      (c.usuario.numeroDocumento
        ? ` · ${texto('cédula', 'national ID')} ${c.usuario.numeroDocumento}`
        : '')
    : t('plataforma');
  const desde = c.periodo.desde.slice(0, 10);
  const hasta = ultimoDia(c.periodo.hasta);

  portadaInforme(doc, {
    titulo: texto('Reporte de auditoría', 'Audit report'),
    subtitulo: `${texto('Reporte N.º', 'Report No.')} ${r.numero} · ${alcance}`,
    generado: `${texto('Generado', 'Generated')}: ${fecha(r.generadoEn, true)}`,
    periodo: `${texto('Periodo', 'Period')}: ${fecha(desde)} - ${fecha(hasta)}`,
  });

  const lienzo = crearLienzo(doc, autoTable);
  const { titulo, parrafo } = lienzo;
  const tabla = (
    cabecera: string[],
    filas: string[][],
    izquierda: number[] = [0],
    vacio = sinFilas,
  ) => lienzo.tabla(cabecera, filas, izquierda, vacio);

  titulo(texto('Resumen ejecutivo', 'Executive summary'));
  parrafo(
    c.usuario
      ? texto(
          'Actividad del usuario en el periodo, comparada con el promedio por usuario activo de la plataforma, y las operaciones anómalas, casos de fraude y restricciones que lo involucran. Importes en USD.',
          "The user's activity for the period, compared with the platform average per active user, and the anomalous operations, fraud cases and restrictions involving them. Amounts in USD.",
        )
      : texto(
          'Actividad de toda la plataforma en el periodo, los usuarios con más monto ejecutado frente al promedio, y las operaciones anómalas, casos de fraude y restricciones registrados. Importes en USD.',
          'Platform-wide activity for the period, the users with the largest amount executed against the average, and the anomalous operations, fraud cases and restrictions recorded. Amounts in USD.',
        ),
  );
  bloqueIndicadores(lienzo, [
    [t('usuariosActivos'), cantidad(c.resumen.usuariosActivos)],
    [etiqueta('ordenes'), cantidad(c.resumen.ordenes)],
    [etiqueta('ejecuciones'), cantidad(c.resumen.ejecuciones)],
    [etiqueta('montoEjecutado'), monto(c.resumen.montoEjecutado)],
    [t('anomalias'), cantidad(c.anomalias.total)],
    [texto('Casos de fraude abiertos', 'Fraud cases opened'), cantidad(c.casosFraude.total)],
  ]);

  titulo(t('resumen'));
  tabla(
    [texto('Métrica', 'Metric'), texto('Valor', 'Value')],
    [
      [t('usuariosActivos'), cantidad(c.resumen.usuariosActivos)],
      ...METRICAS.map((m) => [etiqueta(m), metrica(m, c.resumen[m])]),
    ],
  );

  titulo(t('comparacion'));
  const suyas = c.comparacion.usuario;
  if (suyas) {
    tabla(
      [
        texto('Métrica', 'Metric'),
        texto('Usuario', 'User'),
        texto('Promedio', 'Average'),
        texto('Veces el promedio', 'Times the average'),
      ],
      METRICAS.map((m) => [
        etiqueta(m),
        metrica(m, suyas[m]),
        metrica(m, c.comparacion.promedio[m]),
        veces(c.comparacion.factores?.[m]),
      ]),
    );
  } else {
    parrafo(
      `${texto(
        'Promedio de monto ejecutado por usuario activo',
        'Average amount executed per active user',
      )}: ${monto(c.comparacion.promedio.montoEjecutado)}.`,
    );
    tabla(
      [
        texto('Usuario', 'User'),
        etiqueta('ordenes'),
        etiqueta('ejecuciones'),
        etiqueta('montoEjecutado'),
        texto('Veces el promedio', 'Times the average'),
      ],
      c.comparacion.destacados.map((x) => [
        corto(x.usuarioId),
        cantidad(x.ordenes),
        cantidad(x.ejecuciones),
        monto(x.montoEjecutado),
        veces(x.vecesElPromedio),
      ]),
      [0],
      t('sinActividad'),
    );
  }

  const estadoAnomalia = (e: string) => opcional(`anomalias.estado.${e}`, e);
  titulo(t('anomalas'));
  tabla(
    [texto('Estado', 'Status'), texto('Cantidad', 'Count')],
    Object.entries(c.anomalias.porEstado).map(([e, n]) => [estadoAnomalia(e), cantidad(n)]),
    [0],
    t('sinAnomalias'),
  );
  if (c.anomalias.porRegla.length > 0) {
    titulo(texto('Anomalías por regla', 'Anomalies by rule'));
    tabla(
      [t('regla'), t('total'), t('confirmadas')],
      c.anomalias.porRegla.map((x) => [x.nombre, cantidad(x.total), cantidad(x.confirmadas)]),
    );
  }
  if (c.anomalias.detalle.length > 0) {
    const nombreRegla = new Map(c.anomalias.porRegla.map((x) => [x.regla, x.nombre]));
    titulo(texto('Detalle de las anomalías', 'Anomaly details'));
    tabla(
      [
        texto('Detectada', 'Detected'),
        texto('Usuario', 'User'),
        t('regla'),
        texto('Estado', 'Status'),
        texto('Explicación', 'Explanation'),
      ],
      c.anomalias.detalle.map((a) => [
        fecha(a.detectadaEn, true),
        corto(a.usuarioId),
        nombreRegla.get(a.regla) ?? a.regla,
        estadoAnomalia(a.estado),
        a.explicacion,
      ]),
      [0, 1, 2, 3, 4],
    );
  }

  titulo(texto('Casos de fraude y restricciones', 'Fraud cases and restrictions'));
  tabla(
    [
      texto('Concepto', 'Item'),
      texto('Estado u origen', 'Status or origin'),
      texto('Cantidad', 'Count'),
    ],
    [
      [
        texto('Casos de fraude abiertos', 'Fraud cases opened'),
        texto('Total', 'Total'),
        cantidad(c.casosFraude.total),
      ],
      ...Object.entries(c.casosFraude.porEstado).map(([e, n]) => [
        texto('Casos de fraude', 'Fraud cases'),
        opcional(`casosFraude.estado.${e}`, e),
        cantidad(n),
      ]),
      [
        texto('Restricciones impuestas', 'Restrictions imposed'),
        texto('Total', 'Total'),
        cantidad(c.restricciones.total),
      ],
      ...Object.entries(c.restricciones.porOrigen).map(([o, n]) => [
        texto('Restricciones', 'Restrictions'),
        o === 'FRAUDE'
          ? texto('Fraude confirmado', 'Confirmed fraud')
          : opcional(`usuarios.origenes.${o}`, o),
        cantidad(n),
      ]),
    ],
    [0, 1],
  );

  titulo(texto('Integridad del reporte', 'Report integrity'));
  parrafo(
    texto(
      'ms09 guardó el contenido de este reporte al generarlo. La huella SHA-256 permite comprobar que las cifras no cambiaron desde entonces.',
      'ms09 stored the content of this report when it was generated. The SHA-256 fingerprint lets you verify that the figures have not changed since.',
    ),
  );
  parrafo(`${t('huella')}: ${r.huella}`);
  parrafo(
    `${texto('Generado por', 'Generated by')}: ${r.generadoPor}` +
      (r.generadoRoles.length ? ` (${r.generadoRoles.join(', ')})` : ''),
  );

  numerarInformePdf(
    doc,
    fecha(new Date().toISOString()),
    texto('Reporte de auditoría', 'Audit report'),
  );
  return { blob: doc.output('blob'), nombre: `reporte-auditoria-${r.numero}.pdf` };
}
