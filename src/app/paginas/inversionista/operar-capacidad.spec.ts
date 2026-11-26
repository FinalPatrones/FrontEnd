import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Capacidad } from '../../core/trading';
import { Operar } from './operar';

const calma = () => new Promise((r) => setTimeout(r, 350));

function capacidad(extra: Partial<Capacidad> = {}): Capacidad {
  return {
    ticker: 'AAPL',
    mercadoCodigo: 'NASDAQ',
    tipo: 'LIMIT',
    precio: 175,
    porcentajeComision: 1,
    margenPct: 0,
    saldoDisponible: 1000,
    maximoCompra: 5,
    montoMaximoCompra: 883.75,
    maximoVenta: 3,
    ...extra,
  };
}

describe('Operar · cuánto puede comprar y vender (ms04 /ordenes/capacidad)', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<Operar>;
  let el: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Operar);
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    backend.expectOne('/api/fondos/saldo').flush({ disponible: 1000, reservado: 90, total: 1090 });
    backend
      .match((r) => !r.url.includes('/capacidad'))
      .forEach((r) => r.flush(null, { status: 503, statusText: 'x' }));
    await fixture.whenStable();
  });

  const peticionCapacidad = () => backend.expectOne((r) => r.url === '/api/ordenes/capacidad');

  it('muestra los tipos de orden por sentido y vuelve a Market al comprar', async () => {
    await calma();
    peticionCapacidad().flush(capacidad({ tipo: 'MARKET' }));
    await fixture.whenStable();

    const tipos = () =>
      [...el.querySelectorAll<HTMLButtonElement>('.tipo')].map((b) =>
        b.textContent?.replace('?', '').trim(),
      );
    const sentidos = el.querySelectorAll<HTMLButtonElement>('.sentido');
    expect(tipos()).toEqual(['Market', 'Limit']);

    for (const tipo of ['Stop Loss', 'Take Profit']) {
      sentidos[1].click();
      await fixture.whenStable();
      expect(tipos()).toEqual(['Market', 'Limit', 'Stop Loss', 'Take Profit']);
      [...el.querySelectorAll<HTMLButtonElement>('.tipo')]
        .find((b) => b.textContent?.includes(tipo))!
        .click();
      await fixture.whenStable();
      expect(el.querySelector('.tipo.activo')?.textContent).toContain(tipo);

      sentidos[0].click();
      await fixture.whenStable();
      expect(tipos()).toEqual(['Market', 'Limit']);
      expect(el.querySelector('.tipo.activo')?.textContent).toContain('Market');
    }
  });

  it('muestra el máximo de compra y de venta, lo apartado y permite usar el máximo', async () => {
    await calma();
    const peticion = peticionCapacidad();
    expect(peticion.request.params.get('ticker')).toBe('AAPL');
    expect(peticion.request.params.get('tipo')).toBe('MARKET');
    expect(peticion.request.params.has('precioLimite')).toBe(false);
    peticion.flush(capacidad({ tipo: 'MARKET', precio: 200, margenPct: 0 }));
    await fixture.whenStable();

    expect(el.textContent).toContain('Puede comprar hasta 5 acciones de AAPL');
    expect(el.textContent).toContain('al precio límite');
    expect(el.textContent).toContain('Puede vender hasta 3 acciones de AAPL');
    expect(el.textContent).toMatch(/Tiene .*90.* apartados/);

    const usar = [...el.querySelectorAll<HTMLButtonElement>('.letrero button')];
    usar[0].click();
    await fixture.whenStable();
    expect(el.querySelector<HTMLInputElement>('#cantidad')!.value).toBe('5');

    usar[1].click();
    await fixture.whenStable();
    expect(el.querySelector<HTMLInputElement>('#cantidad')!.value).toBe('3');
    expect(el.querySelector('.sentido.activo')?.textContent).toContain('Vender');
  });

  it('a mercado vuelve a preguntar y explica el margen del 2 %', async () => {
    await calma();
    peticionCapacidad().flush(capacidad());
    await fixture.whenStable();

    const limite = [...el.querySelectorAll<HTMLButtonElement>('.tipo')].find((b) =>
      b.textContent?.includes('Limit'),
    )!;
    limite.click();
    await calma();
    peticionCapacidad().flush(capacidad({ tipo: 'LIMIT' }));
    await fixture.whenStable();

    [...el.querySelectorAll<HTMLButtonElement>('.tipo')]
      .find((b) => b.textContent?.includes('Market'))!
      .click();
    await fixture.whenStable();
    await calma();
    const peticion = peticionCapacidad();
    expect(peticion.request.params.get('tipo')).toBe('MARKET');
    expect(peticion.request.params.has('precioLimite')).toBe(false);
    peticion.flush(capacidad({ tipo: 'MARKET', margenPct: 2, maximoCompra: 0, maximoVenta: 0 }));
    await fixture.whenStable();

    expect(el.textContent).toContain('margen de 2 %');
    expect(el.textContent).toContain('Puede comprar hasta 0 acciones');
    expect(el.querySelectorAll('.letrero button').length).toBe(0);
  });

  it('si ms04 no responde, no muestra el letrero', async () => {
    await calma();
    peticionCapacidad().flush(null, { status: 503, statusText: 'x' });
    await fixture.whenStable();
    expect(el.querySelector('.letrero')).toBeNull();
  });
});
