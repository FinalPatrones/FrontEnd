import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { IndicadoresApi, aEstadisticas } from '../core/indicadores';
import { EstadisticasActivo } from './estadisticas-activo';

export function indicadoresApi(
  extra: Partial<NonNullable<IndicadoresApi['estadisticas']>> = {},
): IndicadoresApi {
  return {
    ticker: 'AAPL',
    estadisticas: {
      ventana: '3M',
      sesiones: 63,
      desde: '2026-08-07T04:00:00Z',
      hasta: '2026-11-06T05:00:00Z',
      media: '245.14',
      varianza: '121.7153',
      desviacion: '11.03',
      volatilidadDiariaPct: '0.9152',
      volatilidadAnualPct: '14.5290',
      mediasMoviles: { sma20: '256.76', sma50: '248.17', sma200: null },
      entropia: '2.3937',
      entropiaNormalizada: '0.8526',
      comportamiento: {
        rendimientoMedioPct: '0.2513',
        cambioAbsolutoMedioPct: '0.8799',
        rangoMedioPct: '2.1000',
        volumenMedio: '2091500',
      },
      desactualizado: false,
      ...extra,
    },
  };
}

describe('Estadísticas del activo (S5-10b)', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  async function crear() {
    const f = TestBed.createComponent(EstadisticasActivo);
    f.componentRef.setInput('ticker', 'aapl');
    await f.whenStable();
    return f;
  }

  const texto = (f: { nativeElement: HTMLElement }) => f.nativeElement.textContent ?? '';
  const pedido = (ventana: string) =>
    backend.expectOne(
      (r) => r.url === '/api/acciones/AAPL/indicadores' && r.params.get('ventana') === ventana,
    );

  it('muestra media, volatilidad, medias móviles, entropía y comportamiento', async () => {
    const f = await crear();
    pedido('3M').flush(indicadoresApi());
    await f.whenStable();
    const t = texto(f);
    expect(t).toContain('63 sesiones bursátiles');
    expect(t).toContain('USD 245,14');
    expect(t).toContain('14,53 %');
    expect(t).toContain('USD 256,76');
    expect(t).toContain('0,85');
    expect(t).toContain('+0,25 %');
    expect(t).toContain('2.091.500');
    // SMA 200 sin historia suficiente.
    expect(t).toMatch(/SMA 200\s*—/);
  });

  it('cambia de ventana y avisa si los datos están desactualizados', async () => {
    const f = await crear();
    pedido('3M').flush(indicadoresApi());
    await f.whenStable();
    const boton = [...(f.nativeElement as HTMLElement).querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === '1A',
    )!;
    boton.click();
    await f.whenStable();
    pedido('1A').flush(indicadoresApi({ ventana: '1A', sesiones: 252, desactualizado: true }));
    await f.whenStable();
    expect(texto(f)).toContain('252 sesiones');
    expect(texto(f)).toContain('última serie guardada');
  });

  it('sin serie o con error lo dice', async () => {
    const f = await crear();
    pedido('3M').flush({ ticker: 'AAPL', estadisticas: null });
    await f.whenStable();
    expect(texto(f)).toContain('Todavía no hay serie diaria');

    (f.nativeElement as HTMLElement).querySelectorAll('button')[0].click();
    await f.whenStable();
    pedido('1M').flush({}, { status: 503, statusText: 'x' });
    await f.whenStable();
    expect(texto(f)).toContain('No se pudieron cargar las estadísticas');
  });

  it('404 cuenta como sin datos y los null se conservan', async () => {
    const f = await crear();
    pedido('3M').flush({}, { status: 404, statusText: 'x' });
    await f.whenStable();
    expect(texto(f)).toContain('Todavía no hay serie diaria');
    expect(aEstadisticas(indicadoresApi({ varianza: null }))?.varianza).toBeNull();
  });
});
