import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Fondos } from './fondos';
import { Operar } from './operar';
import { OrdenCondicional } from './orden-condicional';

/**
 * Entrar desde el menú (sin ?ticker= ni datos de la ruta): con withComponentInputBinding
 * los inputs llegan como undefined y las pantallas deben usar sus valores por defecto.
 */
describe('Entrada directa sin parámetros en la URL', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  it('Operar muestra la lista de acciones y AAPL por defecto', async () => {
    const fixture = TestBed.createComponent(Operar);
    fixture.componentRef.setInput('ticker', undefined);
    fixture.componentRef.setInput('lado', undefined);
    await fixture.whenStable();
    backend.match(() => true).forEach((r) => r.flush(null, { status: 503, statusText: 'x' }));
    await fixture.whenStable();
    const entrada = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '#activo',
    )!;
    expect(entrada.value).toBe('AAPL');
    entrada.click();
    fixture.detectChanges();
    const opciones = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '#activo-lista [role=option]',
    );
    expect(opciones.length).toBeGreaterThan(0);
  });

  it('Orden condicional no se rompe sin ticker', async () => {
    const fixture = TestBed.createComponent(OrdenCondicional);
    fixture.componentRef.setInput('ticker', undefined);
    await fixture.whenStable();
    backend.match(() => true).forEach((r) => r.flush(null, { status: 503, statusText: 'x' }));
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('AAPL');
  });

  it('Fondos sin operación en la ruta abre el depósito con Stripe', async () => {
    const fixture = TestBed.createComponent(Fondos);
    fixture.componentRef.setInput('operacion', undefined);
    backend.expectOne('/api/fondos/saldo').flush({ disponible: 0, reservado: 0, total: 0 });
    backend.expectOne((r) => r.url === '/api/fondos/movimientos').flush([]);
    backend
      .expectOne('/api/fondos/retiros/disponible')
      .flush({ disponible: 0, retirable: 0, enLiquidacion: 0 });
    await fixture.whenStable();
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.formulario .boton--primario')!
      .click();
    expect(backend.expectOne('/api/fondos/depositos/checkout').request.body).toEqual({
      monto: 100,
    });
  });
});
