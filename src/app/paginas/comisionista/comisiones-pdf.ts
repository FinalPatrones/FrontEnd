import { formatoDinero } from '../../compartido/dinero';
import { numerarInformePdf } from '../../compartido/pie-informe-pdf';
import { ComisionesComisionista } from '../../core/asesoria';

/** Decimal del contrato → número (0 si falta o no es válido). */
function numero(valor: string | number | null | undefined): number {
  const n = typeof valor === 'number' ? valor : Number(valor);
  return Number.isFinite(n) ? n : 0;
}

/** Hay algo que informar si firmó al menos una orden en el periodo. */
export function tieneDatosComisiones(d: ComisionesComisionista): boolean {
  return d.ordenes.length > 0 || d.total.ordenes > 0;
}

/**
 * Reporte del comisionista (HU-56 · RF-30 · RF-12 · CU-18 · UI-COM-06) en PDF, con el
 * mismo formato del informe del inversionista (`reporte-pdf.ts`): encabezado corporativo,
 * indicadores, desgloses por cliente y por mes, y el detalle por orden. Carga jsPDF bajo
 * demanda. Solo incluye las órdenes de los clientes asociados, que es lo que entrega ms12.
 */
export async function generarComisionesPdf(
  datos: ComisionesComisionista,
  locale: string,
  traducir: (clave: string) => string,
): Promise<{ blob: Blob; nombre: string }> {
  if (!tieneDatosComisiones(datos)) throw new Error('Sin comisiones');
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const doc = new jsPDF();
  const verde = '#087F5B';
  const oscuro = '#10251F';
  const generado = new Date();
  const t = (clave: string) => traducir(`comisionesAsesor.${clave}`);
  const en = locale.startsWith('en');
  const texto = (es: string, ingles: string) => (en ? ingles : es);
  const fecha = (valor: string | null, hora = false) => {
    if (!valor) return '-';
    const civil = /^\d{4}-\d{2}-\d{2}$/.test(valor) ? `${valor}T00:00:00` : valor;
    const f = new Date(civil);
    return Number.isNaN(f.getTime())
      ? '-'
      : new Intl.DateTimeFormat(
          locale,
          hora ? { dateStyle: 'short', timeStyle: 'short' } : { dateStyle: 'medium' },
        ).format(f);
  };
  const monto = (v: string | number) => `USD ${formatoDinero(locale).format(numero(v))}`;
  const lado = (valor: string) =>
    valor === 'COMPRA' || valor === 'VENTA'
      ? traducir(valor === 'COMPRA' ? 'revisionAsesor.compra' : 'revisionAsesor.venta')
      : valor;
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
      parrafo(texto('Sin órdenes para este periodo.', 'No orders for this period.'));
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

  doc.setProperties({
    title: texto('Reporte del comisionista', 'Broker report'),
    author: 'Acciones UD',
  });
  doc.setFillColor(oscuro).rect(0, 0, 210, 83, 'F');
  doc.setFillColor(verde).rect(0, 83, 210, 3, 'F');
  doc
    .setTextColor('#64F5C0')
    .setFont('helvetica', 'bold')
    .setFontSize(12)
    .text('ACCIONES UD', 16, 21);
  doc
    .setTextColor('#FFFFFF')
    .setFontSize(25)
    .text(texto('Reporte del comisionista', 'Broker report'), 16, 39);
  doc
    .setFont('helvetica', 'normal')
    .setFontSize(11)
    .text(
      texto('Comisiones de sus clientes asociados', 'Commissions from your associated clients'),
      16,
      50,
    );
  doc
    .setFontSize(9)
    .text(`${texto('Generado', 'Generated')}: ${fecha(generado.toISOString(), true)}`, 16, 62);
  doc.text(
    `${texto('Periodo', 'Period')}: ${fecha(datos.desde)} - ${datos.hasta ? fecha(datos.hasta) : texto('hoy', 'today')}`,
    16,
    71,
  );

  titulo(texto('Resumen ejecutivo', 'Executive summary'));
  parrafo(
    texto(
      'Lo que le corresponde de cada orden que firmó, según el reparto que Acciones UD cobró al ejecutarla. Importes en USD. Incluye únicamente las órdenes de los clientes asociados a usted.',
      'Your share of each order you signed, based on the split Acciones UD charged on execution. Amounts in USD. Includes only orders from clients associated with you.',
    ),
  );

  const indicadores = [
    [t('porLiquidar'), monto(datos.total.porLiquidar)],
    [t('liquidado'), monto(datos.total.liquidado)],
    [t('paraUsted'), monto(datos.total.parteComisionista)],
    [t('comision'), monto(datos.total.comisionTotal)],
    [
      t('ordenes'),
      `${datos.total.cobradas} / ${datos.total.ordenes} ${texto('cobradas', 'charged')}`,
    ],
    [texto('Clientes', 'Clients'), String(datos.porCliente.length)],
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
  parrafo(t('notaLiquidacion'));

  titulo(t('porCliente'));
  tabla(
    [texto('Cliente', 'Client'), t('ordenes'), t('comision'), t('paraUsted')],
    datos.porCliente.map((c) => [
      c.clienteNombre ?? c.clienteId,
      String(c.ordenes),
      monto(c.comisionTotal),
      monto(c.parteComisionista),
    ]),
    [0],
  );

  titulo(t('porMes'));
  tabla(
    [t('periodo'), t('ordenes'), t('comision'), t('paraUsted')],
    datos.porMes.map((m) => [
      m.periodo,
      String(m.ordenes),
      monto(m.comisionTotal),
      monto(m.parteComisionista),
    ]),
    [0],
  );

  titulo(t('detalle'));
  tabla(
    [
      t('fecha'),
      texto('Cliente', 'Client'),
      t('orden'),
      t('comision'),
      t('paraUsted'),
      texto('Estado', 'Status'),
    ],
    datos.ordenes.map((o) => [
      fecha(o.firmadaEn, true),
      o.clienteNombre ?? o.clienteId,
      `${lado(o.lado)} ${o.cantidad} ${o.ticker}`,
      o.comision ? monto(o.comision.total) : '—',
      o.comision ? monto(o.comision.parteComisionista) : '—',
      traducir(`comisionesAsesor.liquidacion.${o.liquidacion}`),
    ]),
    [0, 1, 2, 5],
  );

  numerarInformePdf(doc, fecha(generado.toISOString()));
  return {
    blob: doc.output('blob'),
    nombre: `comisiones-acciones-ud-${(datos.desde ?? 'inicio').slice(0, 10)}-${(datos.hasta ?? 'hoy').slice(0, 10)}.pdf`,
  };
}
