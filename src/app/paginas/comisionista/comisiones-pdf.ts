import { formatoDinero } from '../../compartido/dinero';
import {
  bloqueIndicadores,
  cargarJsPdf,
  crearLienzo,
  formateadorFecha,
  portadaInforme,
} from '../../compartido/informe-pdf';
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
 * mismo formato del informe del inversionista: portada corporativa, indicadores, desgloses
 * por cliente y por mes, y el detalle por orden. El armazón común vive en
 * `compartido/informe-pdf.ts`. Solo incluye las órdenes de los clientes asociados, que es
 * lo que entrega ms12.
 */
export async function generarComisionesPdf(
  datos: ComisionesComisionista,
  locale: string,
  traducir: (clave: string) => string,
): Promise<{ blob: Blob; nombre: string }> {
  if (!tieneDatosComisiones(datos)) throw new Error('Sin comisiones');
  const { jsPDF, autoTable } = await cargarJsPdf();
  const doc = new jsPDF();
  const generado = new Date();
  const t = (clave: string) => traducir(`comisionesAsesor.${clave}`);
  const en = locale.startsWith('en');
  const texto = (es: string, ingles: string) => (en ? ingles : es);
  const fecha = formateadorFecha(locale);
  const monto = (v: string | number) => `USD ${formatoDinero(locale).format(numero(v))}`;
  const lado = (valor: string) =>
    valor === 'COMPRA' || valor === 'VENTA'
      ? traducir(valor === 'COMPRA' ? 'revisionAsesor.compra' : 'revisionAsesor.venta')
      : valor;
  const sinFilas = texto('Sin órdenes para este periodo.', 'No orders for this period.');

  portadaInforme(doc, {
    titulo: texto('Reporte del comisionista', 'Broker report'),
    subtitulo: texto(
      'Comisiones de sus clientes asociados',
      'Commissions from your associated clients',
    ),
    generado: `${texto('Generado', 'Generated')}: ${fecha(generado.toISOString(), true)}`,
    periodo: `${texto('Periodo', 'Period')}: ${fecha(datos.desde)} - ${datos.hasta ? fecha(datos.hasta) : texto('hoy', 'today')}`,
  });

  const lienzo = crearLienzo(doc, autoTable);
  const { titulo, parrafo, tabla } = lienzo;

  titulo(texto('Resumen ejecutivo', 'Executive summary'));
  parrafo(
    texto(
      'Lo que le corresponde de cada orden que firmó, según el reparto que Acciones UD cobró al ejecutarla. Importes en USD. Incluye únicamente las órdenes de los clientes asociados a usted.',
      'Your share of each order you signed, based on the split Acciones UD charged on execution. Amounts in USD. Includes only orders from clients associated with you.',
    ),
  );

  bloqueIndicadores(lienzo, [
    [t('porLiquidar'), monto(datos.total.porLiquidar)],
    [t('liquidado'), monto(datos.total.liquidado)],
    [t('paraUsted'), monto(datos.total.parteComisionista)],
    [t('comision'), monto(datos.total.comisionTotal)],
    [
      t('ordenes'),
      `${datos.total.cobradas} / ${datos.total.ordenes} ${texto('cobradas', 'charged')}`,
    ],
    [texto('Clientes', 'Clients'), String(datos.porCliente.length)],
  ]);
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
    sinFilas,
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
    sinFilas,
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
    sinFilas,
  );

  numerarInformePdf(doc, fecha(generado.toISOString()));
  return {
    blob: doc.output('blob'),
    nombre: `comisiones-acciones-ud-${(datos.desde ?? 'inicio').slice(0, 10)}-${(datos.hasta ?? 'hoy').slice(0, 10)}.pdf`,
  };
}
