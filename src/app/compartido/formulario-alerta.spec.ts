import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ReglaAlerta } from '../core/alertas';
import { ES } from '../i18n/es';
import { cotizacionApi } from '../pruebas/mercado';
import { FormularioAlerta } from './formulario-alerta';

const regla: ReglaAlerta = {
  id: 'r-1',
  ticker: 'AAPL',
  direccion: 'SOBRE',
  umbral: '384.45',
  recurrente: false,
  estado: 'ACTIVA',
  creadaEn: '2026-11-09T14:00:00Z',
  actualizadaEn: '2026-11-09T14:00:00Z',
  ultimoDisparoEn: null,
  disparos: 0,
};

describe('FormularioAlerta', () => {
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

  const texto = (f: ComponentFixture<FormularioAlerta>) =>
    (f.nativeElement as HTMLElement).textContent ?? '';
  const boton = (f: ComponentFixture<FormularioAlerta>, contenido: string) =>
    [...(f.nativeElement as HTMLElement).querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === contenido || b.textContent?.includes(contenido),
    ) as HTMLButtonElement;

  /** Responde las cotizaciones pendientes: 349,50 o, con caido, 503. */
  function precios(caido = false) {
    for (const r of backend.match((r) => r.url === '/api/cotizaciones')) {
      if (caido) {
        r.flush({ error: 'x' }, { status: 503, statusText: 'x' });
        continue;
      }
      const tickers = (r.request.params.get('tickers') ?? '').split(',');
      r.flush({
        cotizaciones: tickers.map((t) => cotizacionApi(t)),
        noEncontrados: [],
        noDisponibles: [],
      });
    }
  }

  function catalogo(ok = true) {
    const mercados = backend.expectOne('/api/mercados');
    if (!ok) {
      mercados.flush({ error: 'x' }, { status: 503, statusText: 'x' });
      return;
    }
    mercados.flush([{ codigo: 'NASDAQ' }]);
    backend
      .expectOne((r) => r.url === '/api/mercados/NASDAQ/acciones')
      .flush({
        count: 2,
        next: null,
        results: [
          {
            ticker: 'MSFT',
            empresa: 'Microsoft Corp.',
            sector: 'TECNOLOGIA',
            codigoMercado: 'NASDAQ',
            habilitada: true,
          },
          {
            ticker: 'AAPL',
            empresa: 'Apple Inc.',
            sector: 'TECNOLOGIA',
            codigoMercado: 'NASDAQ',
            habilitada: true,
          },
        ],
      });
  }

  async function crear(entradas: Record<string, unknown> = {}) {
    const f = TestBed.createComponent(FormularioAlerta);
    for (const [k, v] of Object.entries(entradas)) {
      f.componentRef.setInput(k, v);
    }
    f.detectChanges();
    await f.whenStable();
    return f;
  }

  async function estable(f: ComponentFixture<FormularioAlerta>, caido = false) {
    await f.whenStable();
    precios(caido);
    await f.whenStable();
  }

  it('elige la acción del catálogo y pone el umbral con un atajo de +10 %', async () => {
    const f = await crear();
    catalogo();
    await f.whenStable();
    // CMP-28: selector de acción con búsqueda; sin elegir muestra la invitación.
    const entrada = f.nativeElement.querySelector('#alerta-accion') as HTMLInputElement;
    expect(entrada.placeholder).toBe(ES.alertas.elegirAccion);
    entrada.click();
    f.detectChanges();
    const opciones = [...f.nativeElement.querySelectorAll('[role=option] .ticker')].map((o) =>
      (o as HTMLElement).textContent!.trim(),
    );
    expect(opciones).toEqual(['AAPL', 'MSFT']);
    expect(f.nativeElement.querySelector('[role=option]').textContent).toContain('Apple Inc.');
    expect(f.nativeElement.querySelector('input[name="umbral"]')).toBeNull();

    (f.nativeElement.querySelectorAll('[role=option]')[0] as HTMLElement).click();
    await estable(f);
    expect(texto(f)).toContain('Precio actual de AAPL');
    expect(texto(f)).toContain('USD 349,50');
    expect(boton(f, 'Crear alerta').disabled).toBe(true);

    boton(f, '+10 %').click();
    await f.whenStable();
    expect(texto(f)).toContain(
      'Le avisaremos cuando AAPL suba a USD 384,45 (+10,0 % sobre el actual).',
    );
    expect(boton(f, '+10 %').classList).toContain('activo');

    const creadas: ReglaAlerta[] = [];
    f.componentInstance.creada.subscribe((r) => creadas.push(r));
    boton(f, 'Crear alerta').click();
    const req = backend.expectOne((r) => r.method === 'POST' && r.url === '/api/alertas');
    expect(req.request.body).toEqual({
      ticker: 'AAPL',
      direccion: 'SOBRE',
      umbral: '384.45',
      recurrente: false,
    });
    req.flush(regla);
    await f.whenStable();
    expect(creadas).toEqual([regla]);
    expect(texto(f)).toContain('Alerta creada');
    expect(texto(f)).not.toContain('Ver mis alertas');
  });

  it('con un umbral por debajo del precio la alerta es "baje a", también con el deslizador', async () => {
    const f = await crear({ ticker: 'aapl' });
    catalogo(false);
    await estable(f);
    // Sin ms02, el selector usa la lista de respaldo.
    (f.nativeElement.querySelector('#alerta-accion') as HTMLInputElement).click();
    f.detectChanges();
    expect(f.nativeElement.querySelectorAll('[role=option]').length).toBe(6);
    (f.nativeElement.querySelector('#alerta-accion') as HTMLInputElement).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape' }),
    );
    f.detectChanges();

    boton(f, '-10 %').click();
    await f.whenStable();
    expect(texto(f)).toContain('AAPL baje a USD 314,55 (-10,0 % bajo el actual)');

    const deslizador = f.nativeElement.querySelector('input[type="range"]') as HTMLInputElement;
    deslizador.value = '4';
    deslizador.dispatchEvent(new Event('input'));
    await f.whenStable();
    expect(texto(f)).toContain('AAPL suba a USD 363,48');

    const umbral = f.nativeElement.querySelector('input[name="umbral"]') as HTMLInputElement;
    umbral.value = '349.5';
    umbral.dispatchEvent(new Event('input'));
    await f.whenStable();
    expect(texto(f)).toContain('ya cumple la condición');

    umbral.value = '';
    umbral.dispatchEvent(new Event('input'));
    await f.whenStable();
    expect(texto(f)).not.toContain('Le avisaremos');
  });

  it('en el detalle (fijo) sin precio pide elegir si sube o baja y repite el aviso', async () => {
    const f = await crear({ ticker: 'MSFT', fijo: true, enfriamientoMinutos: 30 });
    await estable(f, true);
    expect(f.nativeElement.querySelector('#alerta-accion')).toBeNull();
    expect(texto(f)).toContain('Aún no tenemos el precio de MSFT');
    expect(texto(f)).toContain('como máximo cada 30 min');

    const umbral = f.nativeElement.querySelector('input[name="umbral"]') as HTMLInputElement;
    umbral.value = '400';
    umbral.dispatchEvent(new Event('input'));
    boton(f, 'Baje a').click();
    (f.nativeElement.querySelector('input[name="recurrente"]') as HTMLInputElement).click();
    await f.whenStable();
    expect(texto(f)).toContain('Le avisaremos cuando MSFT baje a USD 400,00.');

    boton(f, 'Crear alerta').click();
    const req = backend.expectOne((r) => r.method === 'POST');
    expect(req.request.body).toEqual({
      ticker: 'MSFT',
      direccion: 'BAJO',
      umbral: '400',
      recurrente: true,
    });
    req.flush({ ...regla, ticker: 'MSFT' });
    await f.whenStable();
    expect(texto(f)).toContain('Ver mis alertas');
  });

  it('traduce los errores de ms07 y avisa si exige premium', async () => {
    const f = await crear({ ticker: 'AAPL', fijo: true });
    await estable(f);
    let premium = 0;
    f.componentInstance.premiumRequerido.subscribe(() => premium++);
    const casos: [string, string, string][] = [
      ['ticker_no_encontrado', 'x', 'No encontramos esa acción'],
      ['limite_reglas', 'x', 'Llegó al máximo de alertas activas'],
      ['datos_invalidos', 'umbral con más de 4 decimales', 'umbral con más de 4 decimales'],
      ['otro', 'x', 'No pudimos guardar el cambio'],
    ];
    for (const [codigo, mensaje, esperado] of casos) {
      boton(f, '+2 %').click();
      await f.whenStable();
      boton(f, 'Crear alerta').click();
      backend
        .expectOne((r) => r.method === 'POST')
        .flush({ error: codigo, mensaje }, { status: 400, statusText: 'x' });
      await f.whenStable();
      expect(texto(f)).toContain(esperado);
    }
    boton(f, '+2 %').click();
    await f.whenStable();
    boton(f, 'Crear alerta').click();
    backend
      .expectOne((r) => r.method === 'POST')
      .flush({ error: 'premium_requerido', mensaje: 'x' }, { status: 403, statusText: 'x' });
    await f.whenStable();
    expect(premium).toBe(1);
  });
});
