import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DashboardJunta, Trimestre } from '../../core/reportes';
import { DashboardJuntaPagina, barras } from './dashboard';

const URL = '/api/reportes/junta/dashboard';
const URL_GLOBAL = globalThis.URL;

function trimestre(
  t: string,
  volumen: string,
  activos: number,
  extra: Partial<Trimestre> = {},
): Trimestre {
  return {
    trimestre: t,
    desde: '2026-01-01',
    hasta: '2026-03-31',
    usuariosRegistrados: 40,
    usuariosNuevos: 12,
    usuariosActivos: activos,
    transacciones: 120,
    volumen,
    ingresos: { comisiones: '1500.00', suscripciones: '300.00', total: '1800.00' },
    porMercado: [],
    porSector: [],
    tiposUsuario: { premium: 5, basico: 35, porRol: { INVERSIONISTA: 40 } },
    intereses: { mercados: [], sectores: [] },
    variacionVolumenPct: null,
    variacionActivosPct: null,
    ...extra,
  };
}

const DATOS: DashboardJunta = {
  datosHasta: '2026-11-12T02:00:00Z',
  incluyeSembrados: true,
  trimestres: [
    trimestre('2026-T2', '50000', 10),
    trimestre('2026-T3', '80000', 18),
    trimestre('2026-T4', '120000', 25, {
      variacionVolumenPct: 50,
      variacionActivosPct: -5.5,
      porMercado: [
        { mercado: 'NASDAQ', transacciones: 80, volumen: '90000', comisiones: '1000' },
        { mercado: 'NYSE', transacciones: 40, volumen: '30000', comisiones: '500' },
      ],
      porSector: [{ sector: 'TECNOLOGIA', transacciones: 60, volumen: '70000' }],
      intereses: { mercados: [], sectores: [{ codigo: 'SALUD', usuarios: 9 }] },
    }),
  ],
};

describe('Dashboard de la junta (UI-JUN-01 · AUD-210)', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('pide tres trimestres y muestra KPIs, variaciones y gráficos', async () => {
    const fixture = TestBed.createComponent(DashboardJuntaPagina);
    const req = backend.expectOne((r) => r.url === URL);
    expect(req.request.params.get('trimestres')).toBe('3');
    req.flush(DATOS);
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const texto = el.textContent ?? '';
    expect(texto).toContain('Último trimestre · 2026-T4');
    expect(texto).toContain('Incluye datos de demostración');
    expect(texto).toContain('▲ +50.0 %');
    expect(texto).toContain('▼ -5.5 %');
    expect(texto).toContain('NASDAQ');
    expect(texto).toContain('Tecnología');
    const anchos = [
      ...el.querySelectorAll<HTMLElement>('[aria-label="Volumen operado por trimestre"] .barra'),
    ].map((b) => b.style.width);
    expect(anchos).toEqual(['42%', '67%', '100%']);
    // Registrados frente a activos: dos barras por trimestre con la misma escala.
    expect(
      el.querySelectorAll('[aria-label="Usuarios registrados frente a activos"] .barra'),
    ).toHaveLength(6);
    // Sin los campos nuevos de ms10, el dashboard sigue mostrando comisiones y suscripciones.
    expect(texto).toContain('Comisiones');
    expect(texto).toContain('Salud');
  });

  it('escenario 9: ingresos por fuente, tendencias, niveles, grupos e intereses de los nuevos', async () => {
    const fixture = TestBed.createComponent(DashboardJuntaPagina);
    const completo: DashboardJunta = {
      ...DATOS,
      trimestres: [
        ...DATOS.trimestres.slice(0, 2),
        trimestre('2026-T4', '120000', 25, {
          ingresos: {
            comisiones: '1500.00',
            suscripciones: '300.00',
            total: '1800.00',
            porFuente: {
              usuarios: '1100.00',
              conComisionista: '400.00',
              suscripciones: '300.00',
              pagadoComisionistas: '266.67',
            },
          },
          porMercado: [
            {
              mercado: 'NASDAQ',
              transacciones: 80,
              volumen: '90000',
              comisiones: '1000',
              usuarios: 14,
            },
          ],
          porSector: [{ sector: 'TECNOLOGIA', transacciones: 60, volumen: '70000', usuarios: 11 }],
          tiposUsuario: {
            premium: 5,
            basico: 35,
            porRol: { INVERSIONISTA: 40 },
            porNivel: { PRINCIPIANTE: 20, INTERMEDIO: 12, AVANZADO: 6, SIN_DATO: 2 },
            conComisionista: 7,
            transaccionesPorGrupo: [
              { grupo: 'PRINCIPIANTE', mercado: 'NASDAQ', transacciones: 30 },
              { grupo: 'PRINCIPIANTE', mercado: 'NYSE', transacciones: 5 },
              { grupo: 'CON_COMISIONISTA', mercado: 'NASDAQ', transacciones: 9 },
            ],
          },
          intereses: {
            mercados: [{ codigo: 'NYSE', usuarios: 21 }],
            sectores: [{ codigo: 'SALUD', usuarios: 9 }],
          },
          nuevosPorInteres: {
            mercados: [{ codigo: 'NYSE', usuarios: 4 }],
            sectores: [],
          },
        }),
      ],
    };
    backend.expectOne((r) => r.url === URL).flush(completo);
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const texto = el.textContent ?? '';
    expect(texto).toContain('Usuarios sin comisionista');
    expect(texto).toContain('se pagaron');
    expect(texto).toContain('Con comisionista');
    expect(texto).toContain('Tendencias por mercado y sector · 2026-T4');
    expect(texto).toContain('Usuarios por nivel de experiencia');
    expect(texto).toContain('Sin dato de nivel');
    // Tabla grupo × mercado: principiantes 30 + 5 = 35.
    const filas = [...el.querySelectorAll('tbody tr')].map((f) =>
      f.textContent!.replace(/\s+/g, ' '),
    );
    expect(filas.some((f) => f.includes('Principiantes') && f.includes('35'))).toBe(true);
    // NYSE: 21 interesados, 4 nuevos; Salud: 9 interesados, 0 nuevos.
    expect(filas.some((f) => f.includes('NYSE') && f.includes('21') && f.includes('4'))).toBe(true);
    expect(filas.some((f) => f.includes('Salud') && f.includes('9') && f.includes('0'))).toBe(true);
    // Ingresos apilados por fuente: tres tramos en el último trimestre.
    expect(el.querySelectorAll('.apilada')[2].querySelectorAll('.tramo')).toHaveLength(3);
  });

  it('exporta el dashboard en CSV', async () => {
    const fixture = TestBed.createComponent(DashboardJuntaPagina);
    backend.expectOne((r) => r.url === URL && !r.params.has('formato')).flush(DATOS);
    await fixture.whenStable();
    fixture.detectChanges();
    const crear = vi.spyOn(URL_GLOBAL, 'createObjectURL').mockReturnValue('blob:x');
    vi.spyOn(URL_GLOBAL, 'revokeObjectURL').mockImplementation(() => undefined);
    const boton = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((b) =>
      b.textContent!.includes('Exportar CSV'),
    )!;
    boton.click();
    const req = backend.expectOne((r) => r.url === URL && r.params.get('formato') === 'csv');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['a;b']), {
      headers: {
        'Content-Disposition': 'attachment; filename="dashboard-junta-acciones-ud-2026-T4.csv"',
      },
    });
    expect(crear).toHaveBeenCalled();
    boton.click();
    backend
      .expectOne((r) => r.params.get('formato') === 'csv')
      .flush(null, { status: 500, statusText: 'x' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No fue posible generar la exportación');
    vi.restoreAllMocks();
  });

  it('a quien no es de la junta le muestra el acceso denegado (403)', async () => {
    const fixture = TestBed.createComponent(DashboardJuntaPagina);
    backend.expectOne((r) => r.url === URL).flush(null, { status: 403, statusText: 'x' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Solo la junta directiva');
  });

  it('avisa si ms10 falla y muestra trimestres vacíos sin romperse', async () => {
    const fixture = TestBed.createComponent(DashboardJuntaPagina);
    backend.expectOne((r) => r.url === URL).flush(null, { status: 503, statusText: 'x' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No fue posible cargar las métricas');

    const otro = TestBed.createComponent(DashboardJuntaPagina);
    backend.expectOne((r) => r.url === URL).flush({ ...DATOS, trimestres: [], datosHasta: null });
    await otro.whenStable();
    otro.detectChanges();
    expect(otro.nativeElement.textContent).toContain('Sin datos en este trimestre');
  });

  it('las barras son proporcionales al mayor y nunca invisibles', () => {
    expect(
      barras([
        { etiqueta: 'a', valor: 1 },
        { etiqueta: 'b', valor: 200 },
      ]).map((b) => b.pct),
    ).toEqual([2, 100]);
    expect(barras([{ etiqueta: 'a', valor: 0 }]).map((b) => b.pct)).toEqual([0]);
  });
});
