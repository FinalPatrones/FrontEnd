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

  async function crear(reglas: ReglaAlerta[] = [], ticker?: string) {
    const fixture = TestBed.createComponent(Alertas);
    if (ticker) {
      fixture.componentRef.setInput('ticker', ticker);
    }
    fixture.detectChanges();
    backend.expectOne('/api/alertas').flush(lista(reglas));
    precios();
    await fixture.whenStable();
    return fixture;
  }

  async function escribir(f: ComponentFixture<Alertas>, nombre: string, valor: string) {
    const input = (f.nativeElement as HTMLElement).querySelector(
      `input[name="${nombre}"]`,
    ) as HTMLInputElement;
    input.value = valor;
    input.dispatchEvent(new Event('input'));
    await f.whenStable();
    precios();
    await f.whenStable();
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
    await f.whenStable();
    expect(texto(f)).toContain('No pudimos cargar sus alertas.');
    boton(f, 'Reintentar').click();
    backend.expectOne('/api/alertas').flush(lista([]));
    await f.whenStable();
    expect(texto(f)).toContain('Aún no tiene alertas');
  });

  it('crea una alerta con el ticker del detalle y avisa si ya se cumple', async () => {
    const f = await crear([], 'aapl');
    const crearBtn = boton(f, 'Crear alerta');
    expect(crearBtn.disabled).toBe(true);
    expect(texto(f)).not.toContain('ya cumple');

    await escribir(f, 'umbral', '300');
    expect(texto(f)).toContain('Precio actual: USD 349,50');
    expect(texto(f)).toContain('El precio actual ya cumple la condición');

    boton(f, 'Baje a').click();
    await f.whenStable();
    expect(texto(f)).not.toContain('ya cumple');

    (f.nativeElement.querySelector('input[name="recurrente"]') as HTMLInputElement).click();
    await f.whenStable();
    expect(texto(f)).toContain('como máximo cada 15 min');

    boton(f, 'Crear alerta').click();
    const req = backend.expectOne((r) => r.method === 'POST' && r.url === '/api/alertas');
    expect(req.request.body).toEqual({
      ticker: 'AAPL',
      direccion: 'BAJO',
      umbral: '300',
      recurrente: true,
    });
    req.flush(regla({ id: 'nueva', direccion: 'BAJO', umbral: '300', recurrente: true }));
    await f.whenStable();
    expect(texto(f)).toContain('Alerta creada');
    expect(f.nativeElement.querySelector('tr[data-regla="nueva"]')).toBeTruthy();
  });

  it('traduce los errores de ms07', async () => {
    const f = await crear();
    await escribir(f, 'ticker', 'zzzz');
    await escribir(f, 'umbral', '10');
    const casos: [string, string, string][] = [
      ['ticker_no_encontrado', 'x', 'No encontramos esa acción'],
      ['limite_reglas', 'x', 'Llegó al máximo de alertas activas'],
      ['datos_invalidos', 'umbral con más de 4 decimales', 'umbral con más de 4 decimales'],
      ['otro', 'x', 'No pudimos guardar el cambio'],
    ];
    for (const [codigo, mensaje, esperado] of casos) {
      boton(f, 'Crear alerta').click();
      backend
        .expectOne((r) => r.method === 'POST')
        .flush({ error: codigo, mensaje }, { status: 400, statusText: 'x' });
      await f.whenStable();
      expect(texto(f)).toContain(esperado);
    }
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
    await f.whenStable();
    expect(texto(f)).toContain('Las alertas de precio son parte de Premium');
    expect(f.nativeElement.querySelector('a[href="/app/premium"]')).toBeTruthy();
  });

  it('lee el código y el mensaje solo de errores HTTP de ms07', () => {
    expect(errorAlertas(new Error('x'))).toEqual({ codigo: null, mensaje: null });
  });
});
