import type { jsPDF } from 'jspdf';
import type { autoTable as AutoTable } from 'jspdf-autotable';

// Andamiaje común de los informes financieros en PDF (reporte del inversionista y del
// comisionista): paleta corporativa, carga diferida de jsPDF, la portada, el bloque de
// indicadores y un «lienzo» con los ayudantes de maquetación (saltos de página, títulos,
// párrafos y tablas). Centralizarlo evita repetir el mismo armazón en cada informe. El pie
// de página corporativo vive en `pie-informe-pdf.ts`.

export const VERDE = '#087F5B';
export const OSCURO = '#10251F';
const SUAVE = '#456258';
const CLARO = '#EFF7F3';

/** jsPDF y autoTable cargados bajo demanda (no entran al bundle inicial). */
export async function cargarJsPdf(): Promise<{
  jsPDF: typeof import('jspdf').jsPDF;
  autoTable: typeof AutoTable;
}> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  return { jsPDF, autoTable };
}

/** Fecha civil (AAAA-MM-DD) o ISO con hora, formateada en el locale; «-» si no es válida. */
export function formateadorFecha(locale: string): (valor: string | null, hora?: boolean) => string {
  return (valor, hora = false) => {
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
}

/** Lienzo de un informe: el documento y los ayudantes de maquetación con su cursor `y`. */
export interface LienzoInforme {
  doc: jsPDF;
  /** Posición vertical actual del cursor. */
  y(): number;
  /** Mueve el cursor `delta` milímetros hacia abajo. */
  avanzar(delta: number): void;
  /** Reserva vertical; si no cabe, agrega una página y reinicia el cursor. */
  espacio(alto: number): void;
  titulo(texto: string): void;
  parrafo(texto: string): void;
  /**
   * Tabla con el estilo corporativo. `izquierda` son las columnas alineadas a la izquierda
   * (las demás a la derecha). Con `vacio` se escribe ese párrafo cuando no hay filas.
   */
  tabla(cabecera: string[], filas: string[][], izquierda?: number[], vacio?: string): void;
}

/** Crea el lienzo con el cursor en `yInicial` (99 tras la portada estándar). */
export function crearLienzo(doc: jsPDF, autoTable: typeof AutoTable, yInicial = 99): LienzoInforme {
  let y = yInicial;
  const espacio = (alto: number) => {
    if (y + alto > 271) {
      doc.addPage();
      y = 25;
    }
  };
  const titulo = (texto: string) => {
    espacio(38);
    doc.setFont('helvetica', 'bold').setTextColor(OSCURO).setFontSize(13).text(texto, 16, y);
    y += 9;
  };
  const parrafo = (texto: string) => {
    doc.setFont('helvetica', 'normal').setFontSize(9);
    const lineas = doc.splitTextToSize(texto, 178) as string[];
    espacio(lineas.length * 5 + 5);
    doc.setTextColor(SUAVE).text(lineas, 16, y);
    y += lineas.length * 5 + 5;
  };
  const tabla = (cabecera: string[], filas: string[][], izquierda: number[] = [0], vacio = '') => {
    if (!filas.length) {
      parrafo(vacio);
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
        textColor: OSCURO,
      },
      headStyles: { fillColor: VERDE, textColor: '#FFFFFF', fontStyle: 'bold' },
      alternateRowStyles: { fillColor: CLARO },
      columnStyles: Object.fromEntries(izquierda.map((i) => [i, { halign: 'left' as const }])),
      didDrawPage: (hook) => {
        y = hook.cursor?.y ?? 25;
      },
    });
    y += 13;
  };
  return { doc, y: () => y, avanzar: (delta) => (y += delta), espacio, titulo, parrafo, tabla };
}

/** Portada corporativa (banda oscura, marca, título, subtítulo, fecha y periodo). */
export function portadaInforme(
  doc: jsPDF,
  datos: { titulo: string; subtitulo: string; generado: string; periodo: string },
): void {
  doc.setProperties({ title: datos.titulo, author: 'Acciones UD' });
  doc.setFillColor(OSCURO).rect(0, 0, 210, 83, 'F');
  doc.setFillColor(VERDE).rect(0, 83, 210, 3, 'F');
  doc
    .setTextColor('#64F5C0')
    .setFont('helvetica', 'bold')
    .setFontSize(12)
    .text('ACCIONES UD', 16, 21);
  doc.setTextColor('#FFFFFF').setFontSize(25).text(datos.titulo, 16, 39);
  doc.setFont('helvetica', 'normal').setFontSize(11).text(datos.subtitulo, 16, 50);
  doc.setFontSize(9).text(datos.generado, 16, 62);
  doc.text(datos.periodo, 16, 71);
}

/** Rejilla de tarjetas con indicadores (etiqueta + valor), de dos en dos, y avanza el cursor. */
export function bloqueIndicadores(lienzo: LienzoInforme, indicadores: [string, string][]): void {
  const { doc } = lienzo;
  lienzo.espacio(80);
  const base = lienzo.y();
  indicadores.forEach(([etiqueta, valor], i) => {
    const x = 16 + (i % 2) * 91;
    const arriba = base + Math.floor(i / 2) * 25;
    doc.setFillColor(CLARO).roundedRect(x, arriba, 86, 22, 2, 2, 'F');
    doc
      .setTextColor(SUAVE)
      .setFont('helvetica', 'normal')
      .setFontSize(8)
      .text(etiqueta, x + 4, arriba + 7);
    doc.setTextColor(VERDE).setFont('helvetica', 'bold').setFontSize(12);
    const ancho = doc.getTextWidth(valor);
    if (ancho > 78) doc.setFontSize((12 * 78) / ancho);
    doc.text(valor, x + 4, arriba + 16);
  });
  lienzo.avanzar(83);
}
