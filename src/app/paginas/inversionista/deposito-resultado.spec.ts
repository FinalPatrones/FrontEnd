import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { EstadoDeposito, motivoPago } from '../../core/trading';
import {
  CONSULTAS_DEPOSITO,
  DepositoCancelado,
  DepositoExito,
  INTERVALO_DEPOSITO_MS,
} from './deposito-resultado';

const URL = '/api/fondos/depositos/d-1';

function estado(cambios: Partial<EstadoDeposito> = {}): EstadoDeposito {
  return {
    depositoId: 'd-1',
    estado: 'pagado',
    monto: 100,
    motivoFallo: null,
    acreditado: false,
    ...cambios,
  };
}

describe('Regreso de Stripe en los depósitos (UI-INV-13)', () => {
  let backend: HttpTestingController;
  let consulta: Record<string, string>;

  beforeEach(() => {
    consulta = { deposito: 'd-1' };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: LOCALE_ID, useValue: 'es-CO' },
        {
          provide: ActivatedRoute,
          // Getter: cada componente lee la consulta vigente (se cambia dentro de una prueba).
          useValue: {
            snapshot: {
              get queryParamMap() {
                return convertToParamMap(consulta);
              },
            },
          },
        },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    backend.verify();
    vi.useRealTimers();
  });

  const texto = <T>(f: ComponentFixture<T>) => (f.nativeElement as HTMLElement).textContent ?? '';

  it('traduce los motivos conocidos y usa uno genérico para los demás', () => {
    expect(motivoPago('insufficient_funds')).toBe('fondos.motivos.insufficient_funds');
    expect(motivoPago('LIMITE_OPERACIONES')).toBe('fondos.motivos.LIMITE_OPERACIONES');
    expect(motivoPago('algo_nuevo')).toBe('fondos.motivos.otro');
    expect(motivoPago(null)).toBe('fondos.motivos.otro');
  });

  it('espera el webhook y confirma el depósito acreditado', async () => {
    vi.useFakeTimers();
    const f = TestBed.createComponent(DepositoExito);
    f.detectChanges();
    expect(texto(f)).toContain('Confirmando su pago');
    backend.expectOne(URL).flush(estado({ estado: 'pendiente' }));
    await vi.advanceTimersByTimeAsync(INTERVALO_DEPOSITO_MS);
    backend.expectOne(URL).flush(estado());
    await vi.advanceTimersByTimeAsync(INTERVALO_DEPOSITO_MS);
    backend.expectOne(URL).flush(estado({ acreditado: true }));
    f.detectChanges();
    expect(texto(f)).toContain('Su depósito está disponible');
    expect(texto(f)).toContain('USD 100,00');
    f.destroy();
  });

  it('un pago fallido o vencido dice el motivo y que no hubo cobro', () => {
    const f = TestBed.createComponent(DepositoExito);
    f.detectChanges();
    backend.expectOne(URL).flush(estado({ estado: 'fallido', motivoFallo: 'insufficient_funds' }));
    f.detectChanges();
    expect(texto(f)).toContain('La tarjeta no tiene fondos suficientes');
    expect(texto(f)).toContain('No se hizo ningún cobro');
    expect(texto(f)).toContain('Intentar de nuevo');
  });

  it('un depósito devuelto por el límite del custodio lo explica', () => {
    const f = TestBed.createComponent(DepositoExito);
    f.detectChanges();
    backend
      .expectOne(URL)
      .flush(estado({ estado: 'rechazado', motivoFallo: 'LIMITE_OPERACIONES' }));
    f.detectChanges();
    expect(texto(f)).toContain('Su pago fue devuelto');
    expect(texto(f)).toContain('acepta uno por día hábil');
  });

  it('si tarda demasiado avisa que no vuelva a pagar y deja consultar de nuevo', async () => {
    vi.useFakeTimers();
    const f = TestBed.createComponent(DepositoExito);
    f.detectChanges();
    for (let i = 0; i < CONSULTAS_DEPOSITO; i++) {
      const r = backend.expectOne(URL);
      if (i % 2) r.flush(estado({ estado: 'pendiente' }));
      else r.flush(null, { status: 503, statusText: 'x' });
      await vi.advanceTimersByTimeAsync(INTERVALO_DEPOSITO_MS);
    }
    f.detectChanges();
    expect(texto(f)).toContain('No vuelva a pagar');
    (
      [...(f.nativeElement as HTMLElement).querySelectorAll('button')].find((b) =>
        b.textContent?.includes('Consultar de nuevo'),
      ) as HTMLButtonElement
    ).click();
    backend.expectOne(URL).flush(estado({ acreditado: true }));
    f.detectChanges();
    expect(texto(f)).toContain('Su depósito está disponible');
    f.destroy();
  });

  it('un depósito que no existe o sin id muestra que no se encontró', () => {
    const f = TestBed.createComponent(DepositoExito);
    f.detectChanges();
    backend.expectOne(URL).flush(null, { status: 404, statusText: 'x' });
    f.detectChanges();
    expect(texto(f)).toContain('No encontramos ese depósito');

    consulta = {};
    const sinId = TestBed.createComponent(DepositoExito);
    sinId.detectChanges();
    expect(texto(sinId)).toContain('No encontramos ese depósito');
  });

  it('cancelado: muestra el motivo del rechazo si Stripe lo registró', () => {
    const f = TestBed.createComponent(DepositoCancelado);
    f.detectChanges();
    backend.expectOne(URL).flush(estado({ estado: 'pendiente', motivoFallo: 'card_declined' }));
    f.detectChanges();
    expect(texto(f)).toContain('No se pudo procesar el pago');
    expect(texto(f)).toContain('Su banco rechazó la tarjeta');
    expect(texto(f)).toContain('No se hizo ningún cobro');
  });

  it('cancelado sin motivo o sin depósito solo dice que no hubo cobro', () => {
    const f = TestBed.createComponent(DepositoCancelado);
    f.detectChanges();
    backend.expectOne(URL).flush(estado({ estado: 'pendiente' }));
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).querySelector('[data-prueba="motivo"]')).toBeNull();

    const conError = TestBed.createComponent(DepositoCancelado);
    conError.detectChanges();
    backend.expectOne(URL).flush(null, { status: 500, statusText: 'x' });
    conError.detectChanges();
    expect(texto(conError)).toContain('No se hizo ningún cobro');

    consulta = {};
    const sinId = TestBed.createComponent(DepositoCancelado);
    sinId.detectChanges();
    expect(texto(sinId)).toContain('No se hizo ningún cobro');
  });
});
