import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Navegador } from '../../core/suscripciones';
import { Fondos } from './fondos';
import { Portafolio } from './portafolio';

describe('Portafolio y Fondos (UI-INV-12, 13 y 14)', () => {
  let backend: HttpTestingController;
  let navegador: { irA: ReturnType<typeof vi.fn>; origen: () => string };

  beforeEach(() => {
    navegador = { irA: vi.fn(), origen: () => 'https://accionesud.online' };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: Navegador, useValue: navegador },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('muestra las posiciones valorizadas', async () => {
    const fixture = TestBed.createComponent(Portafolio);
    backend.expectOne('/api/portafolio').flush({
      posiciones: [
        {
          ticker: 'AAPL',
          mercadoCodigo: 'NASDAQ',
          cantidad: 10,
          cantidadReservada: 2,
          costoPromedio: 200,
          costo: 2000,
          precioActual: 220,
          valorActual: 2200,
          pyg: 200,
          pygPct: 10,
          precioDesactualizado: false,
        },
      ],
      valorActual: 2200,
      costo: 2000,
      pygNoRealizada: 200,
      pygPct: 10,
      saldo: { disponible: 960, reservado: 0, total: 960, moneda: 'USD', actualizadoEn: '' },
      patrimonio: 3160,
    });
    await fixture.whenStable();
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('AAPL');
    expect(texto).toContain('2 en órdenes de venta');
    expect(texto).toContain('3.160,00');
    expect(texto).toContain('Precio de compra');
    expect(texto).toMatch(/\+10[.,]00\s*%/);

    // Desglose: cada compra con su precio y su variación frente al precio actual.
    const boton = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((b) =>
      b.textContent!.includes('Desglose'),
    )!;
    boton.click();
    fixture.detectChanges();
    const compras = backend.expectOne((r) => r.url === '/api/fondos/movimientos');
    expect(compras.request.params.get('tipo')).toBe('COMPRA');
    expect(compras.request.params.get('ticker')).toBe('AAPL');
    compras.flush([
      {
        id: 'c1',
        tipo: 'COMPRA',
        monto: -1100,
        ordenId: null,
        ticker: 'AAPL',
        cantidad: 5,
        precio: 220,
        ocurridoEn: '2026-11-10T15:00:00Z',
      },
      {
        id: 'c2',
        tipo: 'COMPRA',
        monto: -900,
        ordenId: null,
        ticker: 'AAPL',
        cantidad: 5,
        precio: 180,
        ocurridoEn: '2026-11-01T15:00:00Z',
      },
      {
        id: 'v1',
        tipo: 'COMPRA',
        monto: -10,
        ordenId: null,
        ticker: 'MSFT',
        cantidad: 1,
        precio: 10,
        ocurridoEn: '2026-11-01T15:00:00Z',
      },
    ]);
    await fixture.whenStable();
    fixture.detectChanges();
    const desglose = (fixture.nativeElement as HTMLElement).querySelector('.subtabla')!;
    expect(desglose.querySelectorAll(':scope > tbody > tr').length).toBe(2);
    expect(desglose.textContent).toMatch(/\+22[.,]22\s*%/);
    expect(desglose.textContent).toMatch(/0[.,]00\s*%/);
    boton.click();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.subtabla')).toBeNull();
  });

  it('portafolio vacío: invita a la primera compra', async () => {
    const fixture = TestBed.createComponent(Portafolio);
    backend.expectOne('/api/portafolio').flush({
      posiciones: [],
      valorActual: 0,
      costo: 0,
      pygNoRealizada: 0,
      pygPct: 0,
      saldo: { disponible: 0, reservado: 0, total: 0, moneda: 'USD', actualizadoEn: '' },
      patrimonio: 0,
    });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Su portafolio está vacío');
    expect(fixture.nativeElement.textContent).toContain('Realizar la primera compra');
  });

  it('avisa si el portafolio no carga', async () => {
    const fixture = TestBed.createComponent(Portafolio);
    backend.expectOne('/api/portafolio').flush(null, { status: 503, statusText: 'x' });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('No fue posible cargar el portafolio');
  });

  /** Crea la pantalla de Fondos y atiende sus tres consultas iniciales. */
  async function fondos(
    operacion?: 'DEPOSITO' | 'RETIRO',
    reembolsable: number | null = 0,
    movimientos: unknown[] = [],
  ) {
    const fixture = TestBed.createComponent(Fondos);
    if (operacion) fixture.componentRef.setInput('operacion', operacion);
    backend.expectOne('/api/fondos/saldo').flush({ disponible: 500, reservado: 0, total: 500 });
    backend.expectOne((r) => r.url === '/api/fondos/movimientos').flush(movimientos);
    const r = backend.expectOne('/api/fondos/retiros/reembolsable');
    if (reembolsable === null) r.flush(null, { status: 503, statusText: 'x' });
    else r.flush({ reembolsableTarjeta: reembolsable });
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('deposita con tarjeta: abre Stripe Checkout sin pedir código', async () => {
    const { el } = await fondos();
    expect(el.textContent).toContain('Aún no hay movimientos');
    expect(el.textContent).toContain('4242 4242 4242 4242');

    (el.querySelector('[data-prueba="pagar-stripe"]') as HTMLButtonElement).click();
    const checkout = backend.expectOne('/api/fondos/depositos/checkout');
    expect(checkout.request.body).toEqual({ monto: 100 });
    checkout.flush({ depositoId: 'd-1', url: 'https://checkout.stripe.com/c/pay/cs_1' });
    expect(navegador.irA).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_1');
    backend.expectNone('/api/fondos/otp');
  });

  it('explica por qué no se pudo abrir el pago', async () => {
    const { fixture, el } = await fondos();
    const pagar = () =>
      (el.querySelector('[data-prueba="pagar-stripe"]') as HTMLButtonElement).click();
    const casos: [object, number, string][] = [
      [{ codigo: 'LIMITE_OPERACIONES' }, 409, 'Ya hizo una operación de este tipo hoy'],
      [
        { codigo: 'LIMITE_DIARIO', detail: 'hoy le quedan USD 10.00.' },
        409,
        'hoy le quedan USD 10.00',
      ],
      [{ codigo: 'PAGOS_NO_DISPONIBLES' }, 503, 'Los pagos no están disponibles'],
      [{}, 403, 'Su cuenta debe estar activa'],
      [{}, 400, 'el mínimo para pagar con tarjeta es USD 0,50'],
      [{}, 502, 'Los pagos no están disponibles'],
      [{ detail: 'Algo raro' }, 500, 'Algo raro'],
    ];
    for (const [cuerpo, estado, texto] of casos) {
      pagar();
      backend
        .expectOne('/api/fondos/depositos/checkout')
        .flush(cuerpo, { status: estado, statusText: 'x' });
      await fixture.whenStable();
      expect(el.textContent).toContain(texto);
    }
    expect(navegador.irA).not.toHaveBeenCalled();
  });

  it('retira con el código y muestra cuánto vuelve a la tarjeta', async () => {
    const { fixture, el } = await fondos('RETIRO', 60, [
      {
        id: 'm-2',
        tipo: 'COMPRA',
        monto: -204,
        ticker: 'AAPL',
        cantidad: 1,
        precio: 200,
        ocurridoEn: '2026-11-05T15:00:00Z',
      },
    ]);
    const desglose = el.querySelector('[data-prueba="desglose-retiro"]') as HTMLElement;
    expect(desglose.textContent).toContain('USD 60,00');
    expect(desglose.textContent).toContain('USD 40,00');

    (el.querySelector('.formulario .boton--primario') as HTMLButtonElement).click();
    const otp = backend.expectOne('/api/fondos/otp');
    expect(otp.request.body).toEqual({ operacion: 'RETIRO', monto: 100 });
    otp.flush({ canal: 'correo', destino: 'a***@x.com', expiraEn: 300 });
    await fixture.whenStable();
    expect(el.textContent).toContain('a***@x.com');

    const codigo = el.querySelector('#codigo') as HTMLInputElement;
    codigo.value = '123456';
    codigo.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    (el.querySelector('.acciones .boton--primario') as HTMLButtonElement).click();
    const retiro = backend.expectOne('/api/fondos/retiros');
    expect(retiro.request.body).toEqual({ monto: 100, codigo: '123456' });
    retiro.flush({ id: 'r-1', tipo: 'RETIRO', monto: -100, aTarjeta: 60, porTransferencia: 40 });
    backend.expectOne('/api/fondos/saldo').flush({ disponible: 400, reservado: 0, total: 400 });
    backend.expectOne((r) => r.url === '/api/fondos/movimientos').flush([]);
    backend.expectOne('/api/fondos/retiros/reembolsable').flush({ reembolsableTarjeta: 0 });
    await fixture.whenStable();
    expect(el.textContent).toContain('USD 60,00 vuelven a su tarjeta');
    expect(el.textContent).toContain('USD 40,00 llegan por transferencia');
  });

  it('a una cuenta de prueba sin 2FA no le pide el código y un reintento sin desglose se acepta', async () => {
    const { fixture, el } = await fondos('RETIRO', null);
    expect(el.querySelector('[data-prueba="desglose-retiro"]')).toBeNull();

    (el.querySelector('.formulario .boton--primario') as HTMLButtonElement).click();
    backend.expectOne('/api/fondos/otp').flush({ canal: 'exento', destino: '', expiraEn: 300 });
    await fixture.whenStable();

    expect(el.querySelector('#codigo')).toBeNull();
    expect(el.textContent).toContain('no necesita código');
    const confirmar = el.querySelector('.acciones .boton--primario') as HTMLButtonElement;
    expect(confirmar.disabled).toBe(false);
    confirmar.click();
    const retiro = backend.expectOne('/api/fondos/retiros');
    expect(retiro.request.body.codigo).toBe('000000');
    retiro.flush({
      id: 'r-1',
      tipo: 'RETIRO',
      monto: -100,
      aTarjeta: null,
      porTransferencia: null,
    });
    backend.expectOne('/api/fondos/saldo').flush({ disponible: 100, reservado: 0, total: 100 });
    backend.expectOne((r) => r.url === '/api/fondos/movimientos').flush([]);
    backend.expectOne('/api/fondos/retiros/reembolsable').flush({ reembolsableTarjeta: 0 });
    await fixture.whenStable();
    expect(el.textContent).toContain('Retiro registrado.');
  });

  it('si Stripe no devuelve el retiro a la tarjeta lo dice y no descuenta', async () => {
    const { fixture, el } = await fondos('RETIRO', 100);
    (el.querySelector('.formulario .boton--primario') as HTMLButtonElement).click();
    backend.expectOne('/api/fondos/otp').flush({ canal: 'exento', destino: '', expiraEn: 300 });
    await fixture.whenStable();
    (el.querySelector('.acciones .boton--primario') as HTMLButtonElement).click();
    backend
      .expectOne('/api/fondos/retiros')
      .flush({ codigo: 'REEMBOLSO_RECHAZADO' }, { status: 409, statusText: 'x' });
    await fixture.whenStable();
    expect(el.textContent).toContain('No pudimos devolver el dinero a su tarjeta');
  });

  it('muestra el error del código y cambia entre depositar y retirar', async () => {
    const fixture = TestBed.createComponent(Fondos);
    fixture.componentRef.setInput('operacion', 'RETIRO');
    backend.expectOne('/api/fondos/saldo').flush(null, { status: 500, statusText: 'x' });
    backend
      .expectOne((r) => r.url === '/api/fondos/movimientos')
      .flush(null, { status: 500, statusText: 'x' });
    backend.expectOne('/api/fondos/retiros/reembolsable').flush({ reembolsableTarjeta: 0 });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('.formulario .boton--primario') as HTMLButtonElement).click();
    backend
      .expectOne('/api/fondos/otp')
      .flush({ detail: 'Demasiados intentos' }, { status: 429, statusText: 'x' });
    await fixture.whenStable();
    expect(el.textContent).toContain('Demasiados intentos');

    (el.querySelectorAll('.sentido')[0] as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(el.querySelector('[data-prueba="pagar-stripe"]')).not.toBeNull();
    (el.querySelectorAll('.sentido')[1] as HTMLButtonElement).click();
    backend.expectOne('/api/fondos/retiros/reembolsable').flush({ reembolsableTarjeta: 5 });
    await fixture.whenStable();
    expect(el.querySelector('[data-prueba="pagar-stripe"]')).toBeNull();
  });

  it('muestra los reversos y abre el desglose de una compra', async () => {
    const { fixture, el } = await fondos(undefined, 0, [
      { id: 'm-3', tipo: 'REVERSO_DEPOSITO', monto: -10000, ocurridoEn: '2026-11-09T19:00:00Z' },
      { id: 'm-1', tipo: 'DEPOSITO', monto: 10000, ocurridoEn: '2026-11-09T03:35:00Z' },
      {
        id: 'm-2',
        tipo: 'COMPRA',
        monto: -204,
        ticker: 'AAPL',
        cantidad: 1,
        precio: 200,
        ocurridoEn: '2026-11-05T15:00:00Z',
      },
    ]);
    expect(el.textContent).toContain('Depósito revertido');
    expect(el.textContent).toContain('hasta USD 50.000 y una operación por día hábil');

    (el.querySelectorAll('tr.fila')[0] as HTMLElement).click();
    backend.expectNone('/api/fondos/movimientos/m-3');
    (el.querySelectorAll('tr.fila')[2] as HTMLElement).click();
    backend.expectOne('/api/fondos/movimientos/m-2').flush({
      movimiento: { id: 'm-2' },
      valor: 200,
      comision: { base: 200, porcentaje: 2, total: 4, parteAccionesUd: 4, parteComisionista: 0 },
      pygRealizada: null,
    });
    await fixture.whenStable();
    expect(el.textContent).toContain('Comisión (2 %)');
  });
});
