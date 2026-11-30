import type { jsPDF } from 'jspdf';

/** Encabezado de continuación y pie corporativo comunes a los informes financieros. */
export function numerarInformePdf(
  doc: jsPDF,
  fechaInforme: string,
  encabezado = 'Informe de Accionistas',
): void {
  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    if (i > 1)
      doc
        .setFont('helvetica', 'bold')
        .setFontSize(9)
        .setTextColor('#087F5B')
        .text(`ACCIONES UD | ${encabezado}`, 16, 14);
    doc.setDrawColor('#D7E5DE').line(16, 279, 194, 279);
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor('#456258');
    doc.text(`Acciones UD | ${fechaInforme}`, 16, 286);
    doc.text(`${i} / ${paginas}`, 194, 286, { align: 'right' });
  }
}
