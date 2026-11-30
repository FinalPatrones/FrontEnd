import { METRICAS, Reporte } from '../../core/reportes-auditoria';
import { generarReporteAuditoriaPdf } from './reporte-auditoria-pdf';

const USUARIO = '11111111-1111-4111-8111-111111111111';
const cero = Object.fromEntries(METRICAS.map((m) => [m, 0])) as Record<
  (typeof METRICAS)[number],
  number
>;
const promedio = Object.fromEntries(METRICAS.map((m) => [m, '1.00'])) as Record<
  (typeof METRICAS)[number],
  string
>;

function reporte(usuario: boolean): Reporte {
  return {
    id: 'r7',
    numero: 7,
    generadoPor: '33333333-3333-4333-8333-333333333333',
    generadoRoles: ['OFICIAL_CUMPLIMIENTO'],
    generadoEn: '2026-11-30T15:00:00Z',
    periodo: { desde: '2026-11-01T00:00:00Z', hasta: '2026-12-01T00:00:00Z', dias: 30 },
    usuario: usuario ? { usuarioId: USUARIO, numeroDocumento: '1012345678' } : null,
    ordenes: 5,
    montoEjecutado: '31000.00',
    anomalias: 2,
    huella: 'f00dcafe',
    contenido: {
      periodo: { desde: '2026-11-01T00:00:00Z', hasta: '2026-12-01T00:00:00Z', dias: 30 },
      usuario: usuario ? { usuarioId: USUARIO, numeroDocumento: '1012345678' } : null,
      resumen: { ...cero, ordenes: 5, montoEjecutado: '31000.00', usuariosActivos: 3 },
      comparacion: usuario
        ? {
            usuario: { ...cero, ordenes: 4 },
            promedio,
            factores: {
              ...(Object.fromEntries(METRICAS.map((m) => [m, null])) as Record<
                (typeof METRICAS)[number],
                null
              >),
              ordenes: 2.4,
            },
            destacados: [],
          }
        : {
            usuario: null,
            promedio,
            factores: null,
            destacados: [
              {
                usuarioId: USUARIO,
                ordenes: 4,
                ejecuciones: 3,
                montoEjecutado: '30000.00',
                vecesElPromedio: 2.9,
              },
            ],
          },
      anomalias: {
        total: 2,
        porEstado: { NUEVA: 1, CONFIRMADA: 1 },
        porRegla: [
          { regla: 'RAFAGA_ORDENES', nombre: 'Rafaga de ordenes', total: 2, confirmadas: 1 },
        ],
        detalle: [
          {
            id: 'a1',
            usuarioId: USUARIO,
            regla: 'RAFAGA_ORDENES',
            nombreRegla: '',
            estado: 'NUEVA',
            detectadaEn: '2026-11-20T10:00:00Z',
            explicacion: 'Cancelo 5 ordenes en 30 minutos',
          },
        ],
      },
      casosFraude: { total: 1, porEstado: { ABIERTO: 1 } },
      restricciones: { total: 1, porOrigen: { FRAUDE: 1 } },
    },
  };
}

/** Texto plano del PDF (jsPDF no comprime los flujos por defecto). */
async function contenidoPdf(blob: Blob): Promise<string> {
  return new TextDecoder('latin1').decode(await blob.arrayBuffer());
}

describe('PDF del reporte de auditoría', () => {
  const traducir = (clave: string) =>
    ({
      'reportesAuditoria.plataforma': 'Toda la plataforma',
      'reportesAuditoria.huella': 'Huella SHA-256',
      'anomalias.estado.NUEVA': 'Nueva',
    })[clave] ?? clave;

  it('arma el informe de la plataforma con el formato corporativo', async () => {
    const { blob, nombre } = await generarReporteAuditoriaPdf(reporte(false), 'es-CO', traducir);
    expect(nombre).toBe('reporte-auditoria-7.pdf');
    expect(blob.type).toBe('application/pdf');
    const pdf = await contenidoPdf(blob);
    expect(pdf.startsWith('%PDF-')).toBe(true);
    for (const parte of [
      'ACCIONES UD',
      'Toda la plataforma',
      'Resumen ejecutivo',
      '11111111',
      'Rafaga de ordenes',
      'Cancelo 5 ordenes en 30 minutos',
      'Nueva',
      'f00dcafe',
    ]) {
      expect(pdf).toContain(parte);
    }
    // Un estado sin traducción se muestra tal cual en lugar de la clave.
    expect(pdf).toContain('CONFIRMADA');
    expect(pdf).not.toContain('anomalias.estado.CONFIRMADA');
    expect(pdf).toContain('Fraude confirmado');
  });

  it('el de un usuario muestra su cédula y la comparación con el promedio', async () => {
    const { blob } = await generarReporteAuditoriaPdf(reporte(true), 'en-US', traducir);
    const pdf = await contenidoPdf(blob);
    expect(pdf).toContain('Audit report');
    expect(pdf).toContain('1012345678');
    expect(pdf).toContain('Times the average');
  });
});
