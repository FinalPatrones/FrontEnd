import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localeEsCo from '@angular/common/locales/es-CO';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { cotizacionApi, historicoApi } from '../../pruebas/mercado';
import { AccionDetalle } from './accion-detalle';

registerLocaleData(localeEsCo);

describe('AccionDetalle (UI-INV-03)', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: LOCALE_ID, useValue: 'es-CO' },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    // La tarjeta de estadísticas (ms03) se prueba en estadisticas-activo.spec.ts.
    backend
      .match((r) => r.url.endsWith('/indicadores'))
      .filter((r) => !r.cancelled)
      .forEach((r) => r.flush({ ticker: 'AAPL', estadisticas: null }));
    // ¿Está en la watchlist? (ms07). Las pruebas del botón la responden ellas mismas.
    backend
      .match('/api/watchlist')
      .filter((r) => !r.cancelled)
      .forEach((r) => r.flush({ acciones: [], maximo: 50 }));
    backend.verify();
  });

  async function crear(ticker = 'aapl', cotizacion = { desactualizado: false }) {
    const fixture = TestBed.createComponent(AccionDetalle);
    fixture.componentRef.setInput('ticker', ticker);
    await fixture.whenStable();
    backend.expectOne('/api/mercados').flush({ error: 'x' }, { status: 503, statusText: 'x' });
    const simbolo = ticker.toUpperCase();
    const lote = backend.expectOne((r) => r.url === '/api/cotizaciones');
    expect(lote.request.params.get('tickers')).toBe(simbolo);
    lote.flush({
      cotizaciones: [cotizacionApi(simbolo, cotizacion)],
      noEncontrados: [],
      noDisponibles: [],
    });
    await fixture.whenStable();
    return fixture;
  }

  const texto = (f: { nativeElement: HTMLElement }) => f.nativeElement.textContent ?? '';

  it('pide la cotización y el histórico real y muestra promedio, mínimo y máximo', async () => {
    const fixture = await crear();
    backend
      .expectOne((r) => r.url === '/api/historico/AAPL' && r.params.get('rango') === '1M')
      .flush(historicoApi());
    await fixture.whenStable();

    const t = texto(fixture);
    expect(t).toContain('USD 349,50');
    expect(t).toContain('no un valor intrínseco');
    expect(t).not.toContain('el proveedor no responde');
    expect(t).toContain('Promedio del periodo');
    expect(t).toContain('USD 335,62');
    expect(t).toContain('USD 318,50');
    expect(t).toContain('USD 354,47');
    expect(t).toContain('+7,36 % en el periodo');
    const svg = fixture.nativeElement.querySelector('aud-grafico-historico svg') as SVGElement;
    expect(svg.getAttribute('aria-label')).toContain('Promedio 335,62');
  });

  it('no inventa datos: posición, órdenes y capitalización van con raya', async () => {
    const fixture = await crear();
    backend.expectOne((r) => r.url === '/api/historico/AAPL').flush(historicoApi());
    await fixture.whenStable();
    const t = texto(fixture);
    expect(t).not.toContain('Compra Limit');
    expect(t).not.toContain('bill.');
    expect(t).toContain('— acciones');
    // Sin ms02 no se sabe el mercado ni el sector.
    expect(t).toContain('— · —');
    expect(t).toContain('AAPL');
  });

  it('toma empresa, mercado y sector del catálogo de ms02', async () => {
    const fixture = TestBed.createComponent(AccionDetalle);
    fixture.componentRef.setInput('ticker', 'AAPL');
    await fixture.whenStable();
    backend.expectOne('/api/mercados').flush([{ codigo: 'NASDAQ' }]);
    backend
      .expectOne((r) => r.url === '/api/mercados/NASDAQ/acciones')
      .flush({
        count: 1,
        next: null,
        results: [
          {
            ticker: 'AAPL',
            empresa: 'Apple Inc.',
            sector: 'TECNOLOGIA',
            codigoMercado: 'NASDAQ',
            habilitada: true,
          },
        ],
      });
    backend
      .expectOne((r) => r.url === '/api/cotizaciones')
      .flush({ cotizaciones: [cotizacionApi('AAPL')], noEncontrados: [], noDisponibles: [] });
    backend.expectOne((r) => r.url === '/api/historico/AAPL').flush(historicoApi());
    await fixture.whenStable();
    const t = texto(fixture);
    expect(t).toContain('Apple Inc.');
    expect(t).toContain('NASDAQ · Tecnología');
  });

  it('cambia de rango, pide de nuevo y avisa el histórico desactualizado', async () => {
    const fixture = await crear();
    backend.expectOne((r) => r.url === '/api/historico/AAPL').flush(historicoApi());
    await fixture.whenStable();
    const botones = [...fixture.nativeElement.querySelectorAll('.rango')] as HTMLButtonElement[];
    expect(botones.map((b) => b.textContent?.trim())).toEqual(['1D', '1S', '1M', '3M', '1A']);
    botones[3].click();
    await fixture.whenStable();
    expect(botones[3].getAttribute('aria-pressed')).toBe('true');
    backend
      .expectOne((r) => r.url === '/api/historico/AAPL' && r.params.get('rango') === '3M')
      .flush(historicoApi({ rango: '3M', desactualizado: true }));
    await fixture.whenStable();
    expect(texto(fixture)).toContain('Histórico guardado a las');
  });

  it('avisa si no hay histórico, si el proveedor no responde o si falla', async () => {
    const casos: [number, string][] = [
      [404, 'No hay histórico de MSFT'],
      [503, 'El proveedor de datos no responde'],
      [500, 'No pudimos cargar el histórico'],
    ];
    for (const [estado, mensaje] of casos) {
      const fixture = await crear('MSFT');
      backend
        .expectOne((r) => r.url === '/api/historico/MSFT')
        .flush({ error: 'x' }, { status: estado, statusText: 'x' });
      await fixture.whenStable();
      expect(texto(fixture)).toContain(mensaje);
      fixture.destroy();
    }
  });

  it('abre la alerta de precio junto a Comprar y Vender, sin pedir el catálogo otra vez', async () => {
    const fixture = await crear();
    backend.expectOne((r) => r.url === '/api/historico/AAPL').flush(historicoApi());
    await fixture.whenStable();
    const boton = [...fixture.nativeElement.querySelectorAll('.acciones button')].find((b) =>
      (b as HTMLButtonElement).textContent?.includes('Crear alerta'),
    ) as HTMLButtonElement;
    expect(boton.getAttribute('aria-expanded')).toBe('false');
    boton.click();
    await fixture.whenStable();
    expect(boton.getAttribute('aria-expanded')).toBe('true');
    const panel = fixture.nativeElement.querySelector('#panel-alerta') as HTMLElement;
    expect(panel.textContent).toContain('Alerta de precio de AAPL');
    expect(panel.textContent).toContain('USD 349,50');
    expect(panel.querySelector('select')).toBeNull();
    (panel.querySelector('button.cerrar') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('#panel-alerta')).toBeNull();
  });

  it('muestra el aviso solo con la cotización desactualizada', async () => {
    const fixture = await crear('AAPL', { desactualizado: true });
    backend.expectOne((r) => r.url === '/api/historico/AAPL').flush(historicoApi());
    await fixture.whenStable();
    expect(texto(fixture)).toContain('el proveedor no responde');
  });

  describe('botón de watchlist (ms07, AUD-168)', () => {
    const boton = (f: { nativeElement: HTMLElement }) =>
      [...f.nativeElement.querySelectorAll('button')].find((b) =>
        b.textContent?.includes('atchlist'),
      ) as HTMLButtonElement;

    async function conWatchlist(acciones: { ticker: string; agregadaEn: string }[]) {
      const fixture = await crear();
      backend.expectOne('/api/watchlist').flush({ acciones, maximo: 50 });
      backend.match((r) => r.url === '/api/historico/AAPL').forEach((r) => r.flush(historicoApi()));
      await fixture.whenStable();
      fixture.detectChanges();
      return fixture;
    }

    it('marca la acción si ya está y la quita al hacer clic', async () => {
      const f = await conWatchlist([{ ticker: 'AAPL', agregadaEn: '2026-11-12T14:00:00Z' }]);
      expect(boton(f).textContent).toContain('En su watchlist');
      boton(f).click();
      backend
        .expectOne({ method: 'DELETE', url: '/api/watchlist/AAPL' })
        .flush(null, { status: 204, statusText: '' });
      await f.whenStable();
      f.detectChanges();
      expect(boton(f).textContent).not.toContain('En su watchlist');
    });

    it('la agrega y, si ms07 exige premium, vuelve atrás', async () => {
      const f = await conWatchlist([]);
      boton(f).click();
      backend
        .expectOne({ method: 'POST', url: '/api/watchlist/AAPL' })
        .flush({ error: 'premium_requerido', mensaje: 'x' }, { status: 403, statusText: 'x' });
      await f.whenStable();
      f.detectChanges();
      expect(boton(f).textContent).not.toContain('En su watchlist');

      boton(f).click();
      backend
        .expectOne({ method: 'POST', url: '/api/watchlist/AAPL' })
        .flush({ ticker: 'AAPL', agregadaEn: '2026-11-13T15:00:00Z' });
      await f.whenStable();
      f.detectChanges();
      expect(boton(f).textContent).toContain('En su watchlist');
    });
  });
});
