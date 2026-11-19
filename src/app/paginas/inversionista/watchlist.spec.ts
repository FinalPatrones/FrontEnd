import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { cotizacionApi } from '../../pruebas/mercado';
import { Watchlist } from '../../core/watchlist';
import { WatchlistPagina } from './watchlist';

describe('Watchlist (UI-INV-18, AUD-168)', () => {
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

  afterEach(() => backend.verify());

  const texto = (f: ComponentFixture<WatchlistPagina>) =>
    (f.nativeElement as HTMLElement).textContent ?? '';
  const boton = (f: ComponentFixture<WatchlistPagina>, contenido: string) =>
    [...(f.nativeElement as HTMLElement).querySelectorAll('button')].find((b) =>
      b.textContent?.includes(contenido),
    ) as HTMLButtonElement;

  function precios() {
    for (const r of backend.match((r) => r.url === '/api/cotizaciones')) {
      const tickers = (r.request.params.get('tickers') ?? '').split(',');
      r.flush({
        cotizaciones: tickers.map((t) => cotizacionApi(t)),
        noEncontrados: [],
        noDisponibles: [],
      });
    }
  }

  /** Catálogo de ms02: NASDAQ con AAPL y MSFT. */
  function catalogo() {
    for (const r of backend.match('/api/mercados')) {
      r.flush([{ codigo: 'NASDAQ' }]);
    }
    for (const r of backend.match((r) => r.url === '/api/mercados/NASDAQ/acciones')) {
      r.flush({
        next: null,
        results: [
          ...['GME', 'TSLA'].map((ticker) => ({
            ticker,
            empresa: ticker,
            sector: 'CONSUMO',
            codigoMercado: 'NASDAQ',
            habilitada: true,
          })),
          {
            ticker: 'AAPL',
            empresa: 'Apple Inc.',
            sector: 'TECNOLOGIA',
            codigoMercado: 'NASDAQ',
            habilitada: true,
          },
          {
            ticker: 'MSFT',
            empresa: 'Microsoft',
            sector: 'TECNOLOGIA',
            codigoMercado: 'NASDAQ',
            habilitada: true,
          },
        ],
      });
    }
  }

  async function crear(lista: Watchlist | null, error?: { status: number; cuerpo: object }) {
    const f = TestBed.createComponent(WatchlistPagina);
    f.detectChanges();
    const r = backend.expectOne('/api/watchlist');
    if (error) {
      r.flush(error.cuerpo, { status: error.status, statusText: 'x' });
    } else {
      r.flush(lista);
    }
    catalogo();
    await f.whenStable();
    precios();
    await f.whenStable();
    f.detectChanges();
    return f;
  }

  function escribir(f: ComponentFixture<WatchlistPagina>, valor: string) {
    const input = (f.nativeElement as HTMLElement).querySelector('#wl-ticker') as HTMLInputElement;
    input.value = valor;
    input.dispatchEvent(new Event('input'));
    f.detectChanges();
    // CMP-28: se confirma la primera coincidencia del catálogo con Enter.
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    f.detectChanges();
  }

  it('lista las acciones con empresa, precio y variación', async () => {
    const f = await crear({
      acciones: [{ ticker: 'AAPL', agregadaEn: '2026-11-12T14:00:00Z' }],
      maximo: 50,
    });
    const t = texto(f);
    expect(t).toContain('AAPL');
    expect(t).toContain('Apple Inc.');
    expect(t).toContain('USD 349,50');
    expect(t).toContain('+5.37 %');
    expect(t).toContain('1 de 50');
  });

  it('agrega una acción y la quita', async () => {
    const f = await crear({ acciones: [], maximo: 50 });
    expect(texto(f)).toContain('No tiene acciones fijadas en su watchlist');

    escribir(f, 'msft');
    boton(f, 'Agregar').click();
    const alta = backend.expectOne({ method: 'POST', url: '/api/watchlist/MSFT' });
    alta.flush(
      { ticker: 'MSFT', agregadaEn: '2026-11-13T15:00:00Z' },
      { status: 201, statusText: 'Created' },
    );
    await f.whenStable();
    precios();
    f.detectChanges();
    expect(texto(f)).toContain('Microsoft');

    boton(f, 'Quitar').click();
    backend
      .expectOne({ method: 'DELETE', url: '/api/watchlist/MSFT' })
      .flush(null, { status: 204, statusText: '' });
    await f.whenStable();
    f.detectChanges();
    expect(texto(f)).toContain('No tiene acciones fijadas en su watchlist');
  });

  it('muestra el error de ms07 al agregar (acción deshabilitada o tope)', async () => {
    const f = await crear({ acciones: [], maximo: 1 });
    escribir(f, 'GME');
    boton(f, 'Agregar').click();
    backend
      .expectOne('/api/watchlist/GME')
      .flush({ error: 'ticker_no_habilitado', mensaje: 'x' }, { status: 422, statusText: 'x' });
    await f.whenStable();
    f.detectChanges();
    expect(texto(f)).toContain('deshabilitada para operar');

    escribir(f, 'TSLA');
    boton(f, 'Agregar').click();
    backend
      .expectOne('/api/watchlist/TSLA')
      .flush({ error: 'algo_nuevo', mensaje: 'x' }, { status: 500, statusText: 'x' });
    await f.whenStable();
    f.detectChanges();
    expect(texto(f)).toContain('No se pudo completar la operación');
  });

  it('un usuario no premium ve el muro Premium', async () => {
    const f = await crear(null, {
      status: 403,
      cuerpo: { error: 'premium_requerido', mensaje: 'x' },
    });
    expect(texto(f)).toContain('La watchlist es parte del plan Premium');
    expect((f.nativeElement as HTMLElement).querySelector('#wl-ticker')).toBeNull();
  });

  it('si la carga falla, permite reintentar', async () => {
    const f = await crear(null, { status: 503, cuerpo: {} });
    expect(texto(f)).toContain('No fue posible cargar su watchlist');
    boton(f, 'Reintentar').click();
    backend.expectOne('/api/watchlist').flush({ acciones: [], maximo: 50 });
    await f.whenStable();
    f.detectChanges();
    expect(texto(f)).toContain('No tiene acciones fijadas en su watchlist');
  });

  it('si al agregar ms07 dice que no es premium, muestra el muro', async () => {
    const f = await crear({ acciones: [], maximo: 50 });
    escribir(f, 'AAPL');
    boton(f, 'Agregar').click();
    backend
      .expectOne('/api/watchlist/AAPL')
      .flush({ error: 'premium_requerido', mensaje: 'x' }, { status: 403, statusText: 'x' });
    await f.whenStable();
    f.detectChanges();
    expect(texto(f)).toContain('plan Premium');
  });
});
