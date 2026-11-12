import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DashboardJunta, Trimestre } from '../../core/reportes';
import { DashboardJuntaPagina, barras } from './dashboard';

const URL = '/api/reportes/junta/dashboard';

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
    // 3 trimestres × 3 gráficos + 2 mercados + 1 sector + 1 interés.
    expect(el.querySelectorAll('.barra')).toHaveLength(13);
    const anchos = [...el.querySelectorAll<HTMLElement>('.barra')].map((b) => b.style.width);
    expect(anchos.slice(0, 3)).toEqual(['42%', '67%', '100%']);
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
