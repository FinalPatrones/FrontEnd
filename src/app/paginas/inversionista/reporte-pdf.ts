import { formatoDinero } from '../../compartido/dinero';
import {
  OSCURO,
  VERDE,
  bloqueIndicadores,
  cargarJsPdf,
  crearLienzo,
  formateadorFecha,
  portadaInforme,
} from '../../compartido/informe-pdf';
import { numerarInformePdf } from '../../compartido/pie-informe-pdf';
import { ResumenUsuario, numero } from '../../core/reportes';

/** Un saldo o una posición también es información válida aunque no haya operaciones. */
export function tieneDatosReporte(d: ResumenUsuario): boolean {
  return (
    !!d.saldo ||
    [d.posiciones, d.transacciones, d.comisiones, d.movimientos, d.pygRealizada].some(
      (filas) => filas.length > 0,
    ) ||
    Object.values(d.totales).some((v) => numero(v) !== 0)
  );
}

/** Informe personal del contrato existente de ms10; carga las bibliotecas bajo demanda. */
export async function generarReportePersonalPdf(
  datos: ResumenUsuario,
  locale: string,
  traducir: (clave: string) => string,
): Promise<{ blob: Blob; nombre: string }> {
  if (!tieneDatosReporte(datos)) throw new Error('Sin datos financieros');
  const { jsPDF, autoTable } = await cargarJsPdf();
  const doc = new jsPDF();
  const generado = new Date();
  const t = (clave: string) => traducir(`reportes.${clave}`);
  const en = locale.startsWith('en');
  const texto = (es: string, ingles: string) => (en ? ingles : es);
  const fecha = formateadorFecha(locale);
  const monto = (v: string, moneda = 'USD') =>
    `${moneda} ${formatoDinero(locale).format(numero(v))}`;
  const cantidad = (v: string | number) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 8 }).format(numero(v));
  const sinFilas = texto('Sin registros para este periodo.', 'No records for this period.');

  portadaInforme(doc, {
    titulo: 'Informe de Accionistas',
    subtitulo: texto('Reporte financiero personal', 'Personal financial report'),
    generado: `${texto('Generado', 'Generated')}: ${fecha(generado.toISOString(), true)}`,
    periodo: `${texto('Periodo', 'Period')}: ${fecha(datos.desde)} - ${fecha(datos.hasta)}`,
  });

  const lienzo = crearLienzo(doc, autoTable);
  const { titulo, parrafo } = lienzo;
  const tabla = (cabecera: string[], filas: string[][], izquierda: number[] = [0]) =>
    lienzo.tabla(cabecera, filas, izquierda, sinFilas);
  titulo(texto('Resumen ejecutivo', 'Executive summary'));
  parrafo(
    texto(
      'Actividad financiera de su cuenta para el periodo seleccionado. Importes en USD, como en el resumen de la aplicación. El saldo muestra su moneda informada; las posiciones no representan una valoración de mercado.',
      'Financial activity for the selected period. Amounts in USD, as in the application summary. Balances use their reported currency; positions do not represent market valuations.',
    ),
  );
  parrafo(
    datos.datosHasta
      ? `${t('datosHasta')}: ${fecha(datos.datosHasta, true)}.`
      : texto('Fecha de actualización no disponible.', 'Data update time unavailable.'),
  );
  bloqueIndicadores(lienzo, [
    [t('pygRealizada'), monto(datos.totales.pygRealizada)],
    [t('transacciones'), cantidad(datos.totales.numeroTransacciones)],
    [t('compras'), monto(datos.totales.compras)],
    [t('ventas'), monto(datos.totales.ventas)],
    [t('comisiones'), monto(datos.totales.comisiones)],
    [t('depositos'), monto(datos.totales.depositos)],
  ]);
  parrafo(`${t('retiros')}: ${monto(datos.totales.retiros)}`);
  if (datos.saldo) {
    titulo(texto('Saldo de la cuenta', 'Account balance'));
    tabla(
      [texto('Concepto', 'Item'), texto('Monto', 'Amount')],
      [
        [texto('Disponible', 'Available'), monto(datos.saldo.disponible, datos.saldo.moneda)],
        [texto('Reservado', 'Reserved'), monto(datos.saldo.reservado, datos.saldo.moneda)],
      ],
    );
  }
  const barras = [
    { etiqueta: t('compras'), valor: numero(datos.totales.compras) },
    { etiqueta: t('ventas'), valor: numero(datos.totales.ventas) },
  ];
  const max = Math.max(...barras.map((b) => b.valor));
  if (max > 0 && barras.every((b) => b.valor >= 0)) {
    lienzo.espacio(48);
    titulo(texto('Compras y ventas (USD)', 'Purchases and sales (USD)'));
    for (const b of barras) {
      const y = lienzo.y();
      doc
        .setFont('helvetica', 'normal')
        .setFontSize(9)
        .setTextColor(OSCURO)
        .text(b.etiqueta, 16, y + 4);
      doc.setFillColor('#EFF7F3').rect(43, y, 83, 6, 'F');
      if (b.valor > 0) doc.setFillColor(VERDE).rect(43, y, (b.valor / max) * 83, 6, 'F');
      doc.text(monto(String(b.valor)), 194, y + 4, { align: 'right' });
      lienzo.avanzar(13);
    }
    lienzo.avanzar(8);
  }
  titulo(t('activos'));
  tabla(
    [
      t('col.ticker'),
      t('col.mercado'),
      t('col.cantidad'),
      t('col.costoPromedio'),
      t('col.costoTotal'),
    ],
    datos.posiciones.map((p) => [
      p.ticker,
      p.mercadoCodigo,
      cantidad(p.cantidad),
      monto(p.costoPromedio),
      monto(p.costoTotal),
    ]),
    [0, 1],
  );
  titulo(texto('Transacciones del periodo', 'Transactions for the period'));
  tabla(
    [
      t('col.fecha'),
      t('col.ticker'),
      t('col.mercado'),
      t('col.lado'),
      t('col.cantidad'),
      t('col.monto'),
    ],
    datos.transacciones.map((tr) => [
      fecha(tr.ejecutadaEn, true),
      tr.ticker,
      tr.mercadoCodigo,
      tr.lado === 'COMPRA' || tr.lado === 'VENTA' ? t(`lado.${tr.lado}`) : tr.lado,
      cantidad(tr.cantidad),
      monto(tr.monto),
    ]),
    [0, 1, 2, 3],
  );
  titulo(t('comisiones'));
  tabla(
    [
      t('col.fecha'),
      t('col.ticker'),
      texto('Base USD', 'Basis USD'),
      texto('Porcentaje', 'Percentage'),
      t('col.monto'),
    ],
    datos.comisiones.map((c) => [
      fecha(c.ocurridoEn, true),
      c.ticker,
      monto(c.base),
      `${formatoDinero(locale).format(numero(c.porcentaje))} %`,
      monto(c.total),
    ]),
    [0, 1],
  );
  titulo(texto('Movimientos de fondos', 'Fund movements'));
  tabla(
    [t('col.fecha'), texto('Tipo', 'Type'), t('col.monto')],
    datos.movimientos.map((m) => [fecha(m.ocurridoEn, true), m.tipo, monto(m.monto)]),
    [0, 1],
  );
  titulo(t('pygRealizada'));
  tabla(
    [t('col.fecha'), t('col.ticker'), texto('Resultado USD', 'Result USD')],
    datos.pygRealizada.map((p) => [fecha(p.ocurridoEn, true), p.ticker, monto(p.resultado)]),
    [0, 1],
  );
  numerarInformePdf(doc, fecha(generado.toISOString()));
  return {
    blob: doc.output('blob'),
    nombre: `informe-accionistas-${datos.desde.slice(0, 10)}-${datos.hasta.slice(0, 10)}.pdf`,
  };
}
