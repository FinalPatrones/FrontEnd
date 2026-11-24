import { formatoDinero } from '../../compartido/dinero';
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
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const doc = new jsPDF();
  const verde = '#087F5B';
  const oscuro = '#10251F';
  const generado = new Date();
  const t = (clave: string) => traducir(`reportes.${clave}`);
  const en = locale.startsWith('en');
  const texto = (es: string, ingles: string) => (en ? ingles : es);
  const fecha = (valor: string, hora = false) => {
    const civil = /^\d{4}-\d{2}-\d{2}$/.test(valor) ? `${valor}T00:00:00` : valor;
    const f = new Date(civil);
    return Number.isNaN(f.getTime())
      ? '-'
      : new Intl.DateTimeFormat(
          locale,
          hora ? { dateStyle: 'short', timeStyle: 'short' } : { dateStyle: 'medium' },
        ).format(f);
  };
  const monto = (v: string, moneda = 'USD') =>
    `${moneda} ${formatoDinero(locale).format(numero(v))}`;
  const cantidad = (v: string | number) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 8 }).format(numero(v));
  let y = 99;
  const espacio = (alto: number) => {
    if (y + alto > 271) {
      doc.addPage();
      y = 25;
    }
  };
  const titulo = (valor: string) => {
    espacio(38);
    doc.setFont('helvetica', 'bold').setTextColor(oscuro).setFontSize(13).text(valor, 16, y);
    y += 9;
  };
  const parrafo = (valor: string) => {
    doc.setFont('helvetica', 'normal').setFontSize(9);
    const lineas = doc.splitTextToSize(valor, 178) as string[];
    espacio(lineas.length * 5 + 5);
    doc.setTextColor('#456258').text(lineas, 16, y);
    y += lineas.length * 5 + 5;
  };
  const tabla = (cabecera: string[], filas: string[][], izquierda: number[] = [0]) => {
    if (!filas.length) {
      parrafo(texto('Sin registros para este periodo.', 'No records for this period.'));
      return;
    }
    autoTable(doc, {
      startY: y,
      head: [cabecera],
      body: filas,
      theme: 'plain',
      margin: { top: 25, bottom: 25, left: 16, right: 16 },
      rowPageBreak: 'avoid',
      showHead: 'everyPage',
      styles: {
        font: 'helvetica',
        fontSize: 8,
        cellPadding: 3,
        overflow: 'linebreak',
        halign: 'right',
        textColor: oscuro,
      },
      headStyles: { fillColor: verde, textColor: '#FFFFFF', fontStyle: 'bold' },
      alternateRowStyles: { fillColor: '#EFF7F3' },
      columnStyles: Object.fromEntries(izquierda.map((i) => [i, { halign: 'left' as const }])),
      didDrawPage: (hook) => {
        y = hook.cursor?.y ?? 25;
      },
    });
    y += 13;
  };
  doc.setProperties({ title: 'Informe de Accionistas', author: 'Acciones UD' });
  doc.setFillColor(oscuro).rect(0, 0, 210, 83, 'F');
  doc.setFillColor(verde).rect(0, 83, 210, 3, 'F');
  doc
    .setTextColor('#64F5C0')
    .setFont('helvetica', 'bold')
    .setFontSize(12)
    .text('ACCIONES UD', 16, 21);
  doc.setTextColor('#FFFFFF').setFontSize(25).text('Informe de Accionistas', 16, 39);
  doc
    .setFont('helvetica', 'normal')
    .setFontSize(11)
    .text(texto('Reporte financiero personal', 'Personal financial report'), 16, 50);
  doc
    .setFontSize(9)
    .text(`${texto('Generado', 'Generated')}: ${fecha(generado.toISOString(), true)}`, 16, 62);
  doc.text(`${texto('Periodo', 'Period')}: ${fecha(datos.desde)} - ${fecha(datos.hasta)}`, 16, 71);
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
  const indicadores = [
    [t('pygRealizada'), monto(datos.totales.pygRealizada)],
    [t('transacciones'), cantidad(datos.totales.numeroTransacciones)],
    [t('compras'), monto(datos.totales.compras)],
    [t('ventas'), monto(datos.totales.ventas)],
    [t('comisiones'), monto(datos.totales.comisiones)],
    [t('depositos'), monto(datos.totales.depositos)],
  ];
  espacio(80);
  indicadores.forEach(([etiqueta, valor], i) => {
    const x = 16 + (i % 2) * 91;
    const arriba = y + Math.floor(i / 2) * 25;
    doc.setFillColor('#EFF7F3').roundedRect(x, arriba, 86, 22, 2, 2, 'F');
    doc
      .setTextColor('#456258')
      .setFont('helvetica', 'normal')
      .setFontSize(8)
      .text(etiqueta, x + 4, arriba + 7);
    doc.setTextColor(verde).setFont('helvetica', 'bold').setFontSize(12);
    const ancho = doc.getTextWidth(valor);
    if (ancho > 78) doc.setFontSize((12 * 78) / ancho);
    doc.text(valor, x + 4, arriba + 16);
  });
  y += 83;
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
    espacio(48);
    titulo(texto('Compras y ventas (USD)', 'Purchases and sales (USD)'));
    for (const b of barras) {
      doc
        .setFont('helvetica', 'normal')
        .setFontSize(9)
        .setTextColor(oscuro)
        .text(b.etiqueta, 16, y + 4);
      doc.setFillColor('#EFF7F3').rect(43, y, 83, 6, 'F');
      if (b.valor > 0) doc.setFillColor(verde).rect(43, y, (b.valor / max) * 83, 6, 'F');
      doc.text(monto(String(b.valor)), 194, y + 4, { align: 'right' });
      y += 13;
    }
    y += 8;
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
  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    if (i > 1)
      doc
        .setFont('helvetica', 'bold')
        .setFontSize(9)
        .setTextColor(verde)
        .text('ACCIONES UD | Informe de Accionistas', 16, 14);
    doc.setDrawColor('#D7E5DE').line(16, 279, 194, 279);
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor('#456258');
    doc.text(`Acciones UD | ${fecha(generado.toISOString())}`, 16, 286);
    doc.text(`${i} / ${paginas}`, 194, 286, { align: 'right' });
  }
  return {
    blob: doc.output('blob'),
    nombre: `informe-accionistas-${datos.desde.slice(0, 10)}-${datos.hasta.slice(0, 10)}.pdf`,
  };
}
