import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { METRICAS, Reporte, ResumenReporte } from '../../core/reportes-auditoria';
import { Sesion } from '../../core/sesion';
import { asentar, teclear } from '../../pruebas/asesoria';
import { boton, texto } from '../../pruebas/formularios';
import { tokenDePrueba } from '../../pruebas/tokens';
import { ReportesAuditoria } from './reportes-auditoria';

const YO = '33333333-3333-4333-8333-333333333333';
const OTRO = '44444444-4444-4444-8444-444444444444';
const USUARIO = '11111111-1111-4111-8111-111111111111';
const RUTA = '/api/auditoria/reportes';

const cero = Object.fromEntries(METRICAS.map((m) => [m, 0])) as Record<
  (typeof METRICAS)[number],
  number
>;
const promedio = Object.fromEntries(METRICAS.map((m) => [m, '0.00'])) as Record<
  (typeof METRICAS)[number],
  string
>;

function resumen(extra: Partial<ResumenReporte> = {}): ResumenReporte {
  return {
    id: 'r1',
    numero: 1,
    generadoPor: YO,
    generadoRoles: ['OFICIAL_CUMPLIMIENTO'],
    generadoEn: '2026-11-27T15:00:00Z',
    periodo: { desde: '2026-10-29T00:00:00Z', hasta: '2026-11-28T00:00:00Z', dias: 30 },
    usuario: null,
    ordenes: 5,
    montoEjecutado: '31000.00',
    anomalias: 1,
    huella: 'abc123',
    ...extra,
  };
}

function reporte(usuario = false): Reporte {
  return {
    ...resumen(usuario ? { usuario: { usuarioId: USUARIO, numeroDocumento: '1012345678' } } : {}),
    contenido: {
      periodo: { desde: '2026-10-29T00:00:00Z', hasta: '2026-11-28T00:00:00Z', dias: 30 },
      usuario: usuario ? { usuarioId: USUARIO, numeroDocumento: '1012345678' } : null,
      resumen: { ...cero, ordenes: 5, montoEjecutado: '31000.00', usuariosActivos: 3 },
      comparacion: usuario
        ? {
            usuario: { ...cero, ordenes: 4 },
            promedio: { ...promedio, ordenes: '1.67' },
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
            promedio: { ...promedio, montoEjecutado: '10333.33' },
            factores: null,
            destacados: [
              {
                usuarioId: USUARIO,
                ordenes: 4,
                ejecuciones: 3,
                montoEjecutado: '30000.00',
                vecesElPromedio: 2.9,
              },
              {
                usuarioId: OTRO,
                ordenes: 1,
                ejecuciones: 1,
                montoEjecutado: '1000.00',
                vecesElPromedio: null,
              },
            ],
          },
      anomalias: usuario
        ? { total: 0, porEstado: {}, porRegla: [], detalle: [] }
        : {
            total: 1,
            porEstado: { CONFIRMADA: 1 },
            porRegla: [
              {
                regla: 'ORDEN_MONTO_ELEVADO',
                nombre: 'Orden de monto elevado',
                total: 1,
                confirmadas: 1,
              },
            ],
            detalle: [],
          },
      casosFraude: { total: 1, porEstado: { ABIERTO: 1 } },
      restricciones: { total: 1, porOrigen: { MANUAL: 1 } },
    },
  };
}

describe('Reportes de auditoría (UI-OFC-05, ms09)', () => {
  let backend: HttpTestingController;
  const es = (url: string) => (r: { url: string }) => r.url === url;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(Sesion).iniciarConToken(
      tokenDePrueba({ sub: YO, roles: ['OFICIAL_CUMPLIMIENTO'] }),
    );
  });

  afterEach(() => backend.verify());

  async function crear(): Promise<ComponentFixture<ReportesAuditoria>> {
    const f = TestBed.createComponent(ReportesAuditoria);
    f.detectChanges();
    backend.expectOne(es(RUTA)).flush({
      reportes: [
        resumen(),
        resumen({
          id: 'r2',
          numero: 2,
          generadoPor: OTRO,
          generadoRoles: ['ADMINISTRADOR'],
          usuario: { usuarioId: USUARIO, numeroDocumento: null },
        }),
      ],
      total: 2,
      pagina: 1,
      limite: 10,
    });
    await asentar(f);
    return f;
  }

  it('genera el reporte de la plataforma y muestra destacados y anomalías', async () => {
    const f = await crear();
    expect(texto(f)).toContain('Usted');
    expect(texto(f)).toContain('44444444');
    expect(texto(f)).toContain('2026-10-29 – 2026-11-27');

    await boton(f, 'Generar reporte');
    const r = backend.expectOne(es(RUTA));
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toEqual({});
    r.flush(reporte());
    backend.expectOne(es(RUTA)).flush({ reportes: [resumen()], total: 1, pagina: 1, limite: 10 });
    await asentar(f);
    const t = texto(f);
    expect(t).toContain('Reporte N.º 1');
    expect(t).toContain('Toda la plataforma');
    expect(t).toContain('2.9×');
    expect(t).toContain('Orden de monto elevado');
    expect(t).toContain('Casos ABIERTO · 1');
    expect(t).toContain('Restricciones MANUAL · 1');
    expect(t).toContain('abc123');
  });

  it('valida el usuario, genera el de un usuario y lo descarga en CSV y PDF', async () => {
    const f = await crear();
    await teclear(f, 'rep-usuario', 'no-es-uuid');
    expect(texto(f)).toContain('No es un UUID válido.');
    await teclear(f, 'rep-usuario', USUARIO);
    await boton(f, 'Generar reporte');
    const r = backend.expectOne(es(RUTA));
    expect(r.request.body).toEqual({ usuarioId: USUARIO });
    r.flush(reporte(true));
    backend.expectOne(es(RUTA)).flush({ reportes: [], total: 0, pagina: 1, limite: 10 });
    await asentar(f);
    expect(texto(f)).toContain('1012345678');
    expect(texto(f)).toContain('2.4×');
    expect(texto(f)).toContain('No se detectaron anomalías');
    expect(texto(f)).toContain('Aún no se ha generado ningún reporte.');

    const crearUrl = vi.fn<(blob: Blob) => string>(() => 'blob:x');
    const revocar = vi.fn();
    Object.assign(URL, { createObjectURL: crearUrl, revokeObjectURL: revocar });
    const descargas: string[] = [];
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      descargas.push(this.download);
    });
    // El CSV sigue saliendo de ms09.
    await boton(f, 'CSV');
    const d = backend.expectOne(es(`${RUTA}/r1`));
    expect(d.request.params.get('formato')).toBe('csv');
    expect(d.request.responseType).toBe('blob');
    d.flush(new Blob(['x']));
    // El PDF se arma en el navegador con el contenido ya cargado: no llama a ms09.
    await boton(f, 'PDF');
    await vi.waitFor(() => expect(descargas).toContain('reporte-auditoria-1.pdf'), {
      timeout: 5000,
    });
    backend.expectNone(es(`${RUTA}/r1`));
    const pdf = crearUrl.mock.calls.at(-1)![0];
    expect(pdf.type).toBe('application/pdf');
    expect(revocar).toHaveBeenCalledWith('blob:x');
    clic.mockRestore();
  });

  it('filtra por cédula, sin el texto de ayuda, y explica cuando ms09 la rechaza', async () => {
    const f = await crear();
    expect(texto(f)).not.toContain('vacío para toda la plataforma');
    await teclear(f, 'rep-cedula', '1*2');
    expect(texto(f)).toContain('Use de 4 a 20 letras o números.');
    await teclear(f, 'rep-cedula', '999999');
    await boton(f, 'Generar reporte');
    const r = backend.expectOne(es(RUTA));
    expect(r.request.body).toEqual({ cedula: '999999' });
    r.flush(
      { error: 'DATOS_INVALIDOS', campos: { cedula: 'no hay un usuario con esa cédula' } },
      { status: 400, statusText: 'B' },
    );
    await asentar(f);
    expect(texto(f)).toContain('No hay un usuario con esa cédula.');
    expect(texto(f)).not.toContain('No fue posible generar el reporte');
    // Al corregirla se quita el aviso y el reporte sale del usuario que la tiene.
    await teclear(f, 'rep-cedula', '1012345678');
    expect(texto(f)).not.toContain('No hay un usuario con esa cédula.');
    await boton(f, 'Generar reporte');
    const ok = backend.expectOne(es(RUTA));
    expect(ok.request.body).toEqual({ cedula: '1012345678' });
    ok.flush(reporte(true));
    backend.expectOne(es(RUTA)).flush({ reportes: [], total: 0, pagina: 1, limite: 10 });
    await asentar(f);
    expect(texto(f)).toContain('1012345678');
  });

  it('el PDF de una fila del historial pide el detalle y avisa si falla', async () => {
    const f = await crear();
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() });
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const pdfs = () =>
      [...(f.nativeElement as HTMLElement).querySelectorAll('td button')].filter(
        (b) => b.textContent?.trim() === 'PDF',
      ) as HTMLButtonElement[];
    pdfs()[0].click();
    backend.expectOne(es(`${RUTA}/r1`)).flush(reporte());
    await vi.waitFor(() => expect(clic).toHaveBeenCalled(), { timeout: 5000 });
    pdfs()[1].click();
    backend.expectOne(es(`${RUTA}/r2`)).flush(null, { status: 503, statusText: 'NA' });
    await vi.waitFor(() => {
      f.detectChanges();
      expect(texto(f)).toContain('No fue posible generar el PDF');
    });
    clic.mockRestore();
  });

  it('abre un reporte del historial, pagina y avisa los errores', async () => {
    const f = TestBed.createComponent(ReportesAuditoria);
    f.detectChanges();
    backend.expectOne(es(RUTA)).flush({ reportes: [resumen()], total: 25, pagina: 1, limite: 10 });
    await asentar(f);

    await boton(f, 'Ver');
    backend.expectOne(es(`${RUTA}/r1`)).flush(reporte());
    await asentar(f);
    expect(texto(f)).toContain('Reporte N.º 1');

    await boton(f, 'Siguiente');
    const p = backend.expectOne(es(RUTA));
    expect(p.request.params.get('pagina')).toBe('2');
    p.flush({ reportes: [resumen()], total: 25, pagina: 2, limite: 10 });
    await asentar(f);
    await boton(f, 'Anterior');
    backend.expectOne(es(RUTA)).flush(null, { status: 503, statusText: 'NA' });
    await asentar(f);
    expect(texto(f)).toContain('El servicio de auditoría no está disponible');

    await boton(f, 'Ver');
    backend.expectOne(es(`${RUTA}/r1`)).flush(null, { status: 503, statusText: 'NA' });
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const csv = [...(f.nativeElement as HTMLElement).querySelectorAll('td button')].find(
      (b) => b.textContent?.trim() === 'CSV',
    ) as HTMLButtonElement;
    csv.click();
    backend.expectOne(es(`${RUTA}/r1`)).flush(new Blob(), { status: 503, statusText: 'NA' });
    clic.mockRestore();

    await boton(f, 'Generar reporte');
    backend.expectOne(es(RUTA)).flush(null, { status: 400, statusText: 'B' });
    await asentar(f);
    expect(texto(f)).toContain('No fue posible generar el reporte');
  });
});
