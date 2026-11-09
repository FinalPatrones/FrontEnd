import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ListaAlertas, ReglaAlerta, errorAlertas } from '../../core/alertas';
import { cotizacionApi } from '../../pruebas/mercado';
import { Alertas } from './alertas';

function regla(extra: Partial<ReglaAlerta> = {}): ReglaAlerta {
  return {
    id: 'r-1',
    ticker: 'AAPL',
    direccion: 'SOBRE',
    umbral: '360',
    recurrente: false,
    estado: 'ACTIVA',
    creadaEn: '2026-11-09T14:00:00Z',
    actualizadaEn: '2026-11-09T14:00:00Z',
    ultimoDisparoEn: null,
    disparos: 0,
    ...extra,
  };
}

function lista(reglas: ReglaAlerta[]): ListaAlertas {
  return { reglas, maximoActivas: 50, enfriamientoSegundos: 900 };
}

describe('Alertas (UI-INV-19)', () => {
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

  const texto = (f: ComponentFixture<Alertas>) =>
    (f.nativeElement as HTMLElement).textContent ?? '';
  const boton = (f: ComponentFixture<Alertas>, contenido: string) =>
    [...(f.nativeElement as HTMLElement).querySelectorAll('button')].find((b) =>
      b.textContent?.includes(contenido),
    ) as HTMLButtonElement;

  /** Responde las cotizaciones pendientes con un precio de 349,50. */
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

  /** El formulario embebido pide el catálogo de ms02: se responde con un 503 (usa el respaldo). */
  function catalogo() {
    for (const r of backend.match('/api/mercados')) {
      r.flush({ error: 'x' }, { status: 503, statusText: 'x' });
    }
  }

  async function crear(reglas: ReglaAlerta[] = [], ticker?: string) {
    const fixture = TestBed.createComponent(Alertas);
    if (ticker) {
      fixture.componentRef.setInput('ticker', ticker);
    }
    fixture.detectChanges();
    backend.expectOne('/api/alertas').flush(lista(reglas));
    catalogo();
    await fixture.whenStable();
    precios();
    await fixture.whenStable();
    return fixture;
  }

  it('lista las alertas con su precio actual, estado y cupo', async () => {
    const f = await crear([
      regla(),
      regla({
        id: 'r-2',
        ticker: 'MSFT',
        direccion: 'BAJO',
        umbral: '400',
        estado: 'PAUSADA',
        recurrente: true,
      }),
      regla({
        id: 'r-3',
        estado: 'DISPARADA',
        ultimoDisparoEn: '2026-11-09T15:00:00Z',
        disparos: 1,
      }),
    ]);
    const t = texto(f);
    expect(t).toContain('Suba a');
    expect(t).toContain('USD 360,00');
    expect(t).toContain('Baje a');
    expect(t).toContain('USD 349,50');
    expect(t).toContain('Pausada');
    expect(t).toContain('Cumplida');
    expect(t).toContain('Se repite');
    expect(t).toContain('1 veces');
    expect(t).toContain('1 de 50 activas');
    expect(boton(f, 'Reactivar')).toBeTruthy();
  });

  it('muestra el estado vacío y reintenta si la carga falla', async () => {
    const f = TestBed.createComponent(Alertas);
    f.detectChanges();
    backend.expectOne('/api/alertas').flush({}, { status: 500, statusText: 'x' });
    catalogo();
    await f.whenStable();
    expect(texto(f)).toContain('No pudimos cargar sus alertas.');
    boton(f, 'Reintentar').click();
    backend.expectOne('/api/alertas').flush(lista([]));
    await f.whenStable();
    expect(texto(f)).toContain('Aún no tiene alertas');
  });

  it('agrega a la lista la alerta creada con el formulario (ticker del detalle)', async () => {
    const f = await crear([], 'aapl');
    expect(texto(f)).toContain('Precio actual de AAPL');
    boton(f, '+5 %').click();
    await f.whenStable();
    boton(f, 'Crear alerta').click();
    const req = backend.expectOne((r) => r.method === 'POST' && r.url === '/api/alertas');
    expect(req.request.body.ticker).toBe('AAPL');
    req.flush(regla({ id: 'nueva', umbral: '366.97' }));
    await f.whenStable();
    precios();
    await f.whenStable();
    expect(f.nativeElement.querySelector('tr[data-regla="nueva"]')).toBeTruthy();
    expect(texto(f)).toContain('1 de 50 activas');
  });

  it('pasa al muro Premium si el formulario recibe premium_requerido', async () => {
    const f = await crear([], 'AAPL');
    boton(f, '+5 %').click();
    await f.whenStable();
    boton(f, 'Crear alerta').click();
    backend
      .expectOne((r) => r.method === 'POST')
      .flush({ error: 'premium_requerido', mensaje: 'x' }, { status: 403, statusText: 'x' });
    await f.whenStable();
    expect(texto(f)).toContain('Las alertas de precio son parte de Premium');
  });

  it('pausa, reanuda, muestra el historial y elimina con confirmación', async () => {
    const f = await crear([regla({ ultimoDisparoEn: '2026-11-09T15:00:00Z', disparos: 2 })]);

    boton(f, 'Pausar').click();
    let req: TestRequest = backend.expectOne((r) => r.method === 'PATCH');
    expect(req.request.url).toBe('/api/alertas/r-1');
    expect(req.request.body).toEqual({ estado: 'PAUSADA' });
    req.flush(regla({ estado: 'PAUSADA', ultimoDisparoEn: '2026-11-09T15:00:00Z', disparos: 2 }));
    await f.whenStable();
    expect(texto(f)).toContain('Pausada');

    boton(f, 'Reanudar').click();
    req = backend.expectOne((r) => r.method === 'PATCH');
    expect(req.request.body).toEqual({ estado: 'ACTIVA' });
    req.flush({ error: 'limite_reglas', mensaje: 'x' }, { status: 409, statusText: 'x' });
    await f.whenStable();
    expect(texto(f)).toContain('Llegó al máximo');

    boton(f, '2 veces').click();
    backend.expectOne('/api/alertas/r-1/historial').flush({
      reglaId: 'r-1',
      disparos: [{ id: 'd', precio: '361.2', ocurridoEn: '2026-11-09T15:00:00Z' }],
    });
    await f.whenStable();
    expect(texto(f)).toContain('Avisos enviados');
    expect(texto(f)).toContain('USD 361,20');
    boton(f, '2 veces').click();
    await f.whenStable();
    expect(texto(f)).not.toContain('Avisos enviados');

    boton(f, 'Eliminar').click();
    await f.whenStable();
    boton(f, 'No').click();
    await f.whenStable();
    expect(texto(f)).not.toContain('¿Eliminar?');
    boton(f, 'Eliminar').click();
    await f.whenStable();
    boton(f, 'Sí').click();
    backend.expectOne((r) => r.method === 'DELETE' && r.url === '/api/alertas/r-1').flush(null);
    await f.whenStable();
    expect(texto(f)).toContain('Aún no tiene alertas');
  });

  it('muestra el muro Premium si ms07 exige premium', async () => {
    const f = TestBed.createComponent(Alertas);
    f.detectChanges();
    backend
      .expectOne('/api/alertas')
      .flush({ error: 'premium_requerido', mensaje: 'x' }, { status: 403, statusText: 'x' });
    catalogo();
    await f.whenStable();
    expect(texto(f)).toContain('Las alertas de precio son parte de Premium');
    expect(f.nativeElement.querySelector('a[href="/app/premium"]')).toBeTruthy();
  });

  it('lee el código y el mensaje solo de errores HTTP de ms07', () => {
    expect(errorAlertas(new Error('x'))).toEqual({ codigo: null, mensaje: null });
  });
});
