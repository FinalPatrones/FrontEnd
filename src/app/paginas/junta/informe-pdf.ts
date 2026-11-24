import { formatoDinero } from '../../compartido/dinero';
import { SECTORES } from '../../core/catalogos-registro';
import { nombreDe } from '../../core/cuenta';
import { DashboardJunta, numero } from '../../core/reportes';

/** Generación local: recibe la misma instantánea del dashboard, sin nuevas consultas. */
export async function generarInformePdf(
  datos: DashboardJunta,
  locale: string,
  traducir: (clave: string) => string,
): Promise<{ blob: Blob; nombre: string }> {
  if (!datos.trimestres.length) throw new Error('Sin datos');
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const doc = new jsPDF();
  const verde = '#087F5B';
  const oscuro = '#10251F';
  const fecha = new Date();
  const fechaTexto = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const dia = (valor: string) => {
    // Las fechas de periodo son fechas civiles: no convertirlas a UTC.
    const civil = /^\d{4}-\d{2}-\d{2}$/.test(valor) ? `${valor}T00:00:00` : valor;
    const f = new Date(civil);
    return Number.isNaN(f.getTime()) ? valor : new Intl.DateTimeFormat(locale).format(f);
  };
  const entero = (v: number | undefined) =>
    v === undefined ? '-' : new Intl.NumberFormat(locale).format(v);
  const dinero = (v: string) => `USD ${formatoDinero(locale).format(numero(v))}`;
  const pct = (v: number | null) => (v === null ? '-' : `${formatoDinero(locale).format(v)} %`);
  const t = (clave: string) => traducir(`junta.${clave}`);
  const sector = (codigo: string) => {
    const clave = nombreDe(SECTORES, codigo);
    return clave === codigo ? codigo : traducir(clave);
  };
  const filas = datos.trimestres;
  const ultimo = filas[filas.length - 1];
  let y = 22;
  doc.setProperties({ title: 'Informe de Accionistas', author: 'Acciones UD' });
  doc.setFillColor(oscuro).rect(0, 0, 210, 83, 'F');
  doc.setFillColor(verde).rect(0, 83, 210, 3, 'F');
  doc.setTextColor('#64F5C0').setFontSize(12).text('ACCIONES UD', 16, y);
  doc.setTextColor('#FFFFFF').setFont('helvetica', 'bold').setFontSize(25);
  doc.text('Informe de Accionistas', 16, 39);
  doc.setFont('helvetica', 'normal').setFontSize(11);
  doc.text('Reporte financiero y operativo | Junta directiva', 16, 49);
  doc.setFontSize(9).text(`Generado: ${fechaTexto.format(fecha)}`, 16, 61);
  doc.text(`Periodo: ${dia(filas[0].desde)} - ${dia(ultimo.hasta)}`, 16, 69);
  doc.text(
    datos.incluyeSembrados ? 'INCLUYE DATOS DE DEMOSTRACIÓN' : 'Sin datos de demostración',
    16,
    77,
  );
  y = 99;
  const espacio = (alto: number) => {
    if (y + alto > 272) {
      doc.addPage();
      y = 25;
    }
  };
  const titulo = (texto: string) => {
    espacio(38);
    doc.setTextColor(oscuro).setFont('helvetica', 'bold').setFontSize(13).text(texto, 16, y);
    y += 8;
  };
  const parrafo = (texto: string) => {
    doc.setFont('helvetica', 'normal').setFontSize(9);
    const lineas = doc.splitTextToSize(texto, 176) as string[];
    espacio(lineas.length * 5 + 5);
    doc.setTextColor('#456258').setFont('helvetica', 'normal').setFontSize(9).text(lineas, 16, y);
    y += lineas.length * 5 + 5;
  };
  const tabla = (encabezados: string[], cuerpo: string[][]) => {
    if (!cuerpo.length) {
      parrafo(t('sinDatos'));
      return;
    }
    autoTable(doc, {
      startY: y,
      head: [encabezados],
      body: cuerpo,
      margin: { top: 25, bottom: 24, left: 16, right: 16 },
      theme: 'plain',
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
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
      columnStyles: { 0: { halign: 'left' } },
      didDrawPage: (hook) => {
        y = hook.cursor?.y ?? 25;
      },
    });
    y += 12;
  };
  titulo('Resumen ejecutivo');
  parrafo(
    `Indicadores del último trimestre: ${ultimo.trimestre}. Los importes se presentan en USD, siguiendo el dashboard. Los usuarios registrados son un acumulado y no se suman entre periodos.`,
  );
  if (datos.datosHasta)
    parrafo(`Datos actualizados hasta: ${fechaTexto.format(new Date(datos.datosHasta))}.`);
  const indicadores = [
    [t('usuariosRegistrados'), entero(ultimo.usuariosRegistrados)],
    [t('usuariosActivos'), entero(ultimo.usuariosActivos)],
    [t('transacciones'), entero(ultimo.transacciones)],
    [t('volumen'), dinero(ultimo.volumen)],
    [t('ingresos'), dinero(ultimo.ingresos.total)],
    [t('comisiones'), dinero(ultimo.ingresos.comisiones)],
  ];
  espacio(78);
  indicadores.forEach(([etiqueta, valor], i) => {
    const x = 16 + (i % 2) * 91;
    const arriba = y + Math.floor(i / 2) * 25;
    doc.setFillColor('#EFF7F3').roundedRect(x, arriba, 86, 22, 2, 2, 'F');
    doc
      .setTextColor('#456258')
      .setFontSize(8)
      .setFont('helvetica', 'normal')
      .text(etiqueta, x + 4, arriba + 7);
    doc.setTextColor(verde).setFontSize(12).setFont('helvetica', 'bold');
    const ancho = doc.getTextWidth(valor);
    if (ancho > 78) doc.setFontSize((12 * 78) / ancho);
    doc.text(valor, x + 4, arriba + 16);
  });
  y += 83;
  titulo('Evolución del volumen operado (USD)');
  const max = Math.max(0, ...filas.map((f) => numero(f.volumen)));
  for (const f of filas) {
    espacio(15);
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(oscuro);
    doc.text(f.trimestre, 16, y + 4);
    doc.setFillColor('#EFF7F3').rect(43, y, 83, 5, 'F');
    if (max > 0)
      doc.setFillColor(verde).rect(43, y, (Math.max(0, numero(f.volumen)) / max) * 83, 5, 'F');
    doc.text(dinero(f.volumen), 194, y + 4, { align: 'right' });
    y += 12;
  }
  for (const f of filas) {
    espacio(40);
    titulo(`${f.trimestre} | ${dia(f.desde)} - ${dia(f.hasta)}`);
    tabla(
      ['Indicador', 'Valor'],
      [
        [t('usuariosRegistrados'), entero(f.usuariosRegistrados)],
        [t('usuariosActivos'), entero(f.usuariosActivos)],
        ['Usuarios nuevos', entero(f.usuariosNuevos)],
        [t('transacciones'), entero(f.transacciones)],
        [t('volumen'), dinero(f.volumen)],
        [t('ingresos'), dinero(f.ingresos.total)],
        [t('comisiones'), dinero(f.ingresos.comisiones)],
        [t('suscripciones'), dinero(f.ingresos.suscripciones)],
        ['Variación de activos', pct(f.variacionActivosPct)],
        ['Variación de volumen', pct(f.variacionVolumenPct)],
      ],
    );
    if (f.ingresos.porFuente) {
      const fuente = f.ingresos.porFuente;
      titulo(t('ingresosPorFuente'));
      tabla(
        ['Fuente', 'USD'],
        [
          [t('fuente.usuarios'), dinero(fuente.usuarios)],
          [t('fuente.conComisionista'), dinero(fuente.conComisionista)],
          [t('suscripciones'), dinero(fuente.suscripciones)],
          ['Pagado a comisionistas (no es ingreso)', dinero(fuente.pagadoComisionistas)],
        ],
      );
    }
    titulo('Actividad por mercado');
    tabla(
      [t('mercado'), t('usuarios'), t('transacciones'), 'Volumen USD', 'Comisiones USD'],
      f.porMercado.map((m) => [
        m.mercado,
        entero(m.usuarios),
        entero(m.transacciones),
        dinero(m.volumen),
        dinero(m.comisiones),
      ]),
    );
    titulo('Actividad por sector');
    tabla(
      [t('sector'), t('usuarios'), t('transacciones'), 'Volumen USD'],
      f.porSector.map((s) => [
        sector(s.sector),
        entero(s.usuarios),
        entero(s.transacciones),
        dinero(s.volumen),
      ]),
    );
    titulo('Distribución de usuarios');
    tabla(
      ['Tipo / nivel', t('usuarios')],
      [
        ['Premium', entero(f.tiposUsuario.premium)],
        ['Básico', entero(f.tiposUsuario.basico)],
        ...(f.tiposUsuario.conComisionista === undefined
          ? []
          : [[t('conComisionista'), entero(f.tiposUsuario.conComisionista)]]),
        ...Object.entries(f.tiposUsuario.porNivel ?? {}).map(([nivel, n]) => [
          t(`grupo.${nivel}`),
          entero(n),
        ]),
      ],
    );
    if (f.tiposUsuario.transaccionesPorGrupo?.length) {
      titulo('Transacciones por grupo y mercado');
      tabla(
        [t('grupoUsuarios'), t('mercado'), t('transacciones')],
        f.tiposUsuario.transaccionesPorGrupo.map((g) => [
          t(`grupo.${g.grupo}`),
          g.mercado,
          entero(g.transacciones),
        ]),
      );
    }
    titulo('Intereses de usuarios');
    tabla(
      ['Interés', t('usuariosInteresados'), t('nuevosDelTrimestre')],
      (['mercados', 'sectores'] as const).flatMap((tipo) =>
        f.intereses[tipo].map((i) => [
          `${tipo === 'mercados' ? t('mercado') : t('sector')}: ${tipo === 'sectores' ? sector(i.codigo) : i.codigo}`,
          entero(i.usuarios),
          f.nuevosPorInteres
            ? entero(f.nuevosPorInteres[tipo].find((n) => n.codigo === i.codigo)?.usuarios ?? 0)
            : '-',
        ]),
      ),
    );
  }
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
    doc.text(`Acciones UD | ${dia(fecha.toISOString())}`, 16, 286);
    doc.text(`${i} / ${paginas}`, 194, 286, { align: 'right' });
  }
  return {
    blob: doc.output('blob'),
    nombre: `informe-accionistas-${fecha.toISOString().slice(0, 10)}.pdf`,
  };
}
