import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  FondosApi,
  OrdenesApi,
  PortafolioApi,
  claveIdempotencia,
  codigoError,
  detalleError,
} from './trading';

describe('trading (ms04 y ms06)', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('previsualiza y crea la orden con Idempotency-Key', () => {
    const api = TestBed.inject(OrdenesApi);
    const solicitud = {
      ticker: 'AAPL',
      lado: 'COMPRA' as const,
      tipo: 'MARKET' as const,
      cantidad: 1,
    };
    let total = 0;
    api.previsualizar(solicitud).subscribe((p) => (total = p.totalEstimado));
    backend.expectOne('/api/ordenes/previsualizar').flush({ totalEstimado: 204 });
    expect(total).toBe(204);

    let id = '';
    api.crear(solicitud, 'clave-1').subscribe((o) => (id = o.id));
    const crear = backend.expectOne('/api/ordenes');
    expect(crear.request.headers.get('Idempotency-Key')).toBe('clave-1');
    crear.flush({ id: 'o-1' });
    expect(id).toBe('o-1');
  });

  it('consulta, sigue y cancela órdenes', () => {
    const api = TestBed.inject(OrdenesApi);
    const vistos: unknown[] = [];
    api
      .historial({
        estado: 'PENDIENTE',
        ticker: ' aafl ',
        tipoOrden: 'LIMIT',
        lado: 'COMPRA',
        desde: '2026-11-01T00:00:00Z',
        hasta: '2026-11-30T23:59:59Z',
        page: 2,
        size: 10,
      })
      .subscribe((p) => vistos.push(p));
    api.detalle('o 1').subscribe((o) => vistos.push(o));
    api.estados('o-1').subscribe((e) => vistos.push(e));
    api.cancelar('o-1').subscribe((o) => vistos.push(o));
    backend
      .expectOne(
        (r) =>
          r.url === '/api/ordenes' &&
          r.params.get('estado') === 'PENDIENTE' &&
          r.params.get('ticker') === 'AAFL' &&
          r.params.get('tipoOrden') === 'LIMIT' &&
          r.params.get('lado') === 'COMPRA' &&
          r.params.get('desde') === '2026-11-01T00:00:00Z' &&
          r.params.get('hasta') === '2026-11-30T23:59:59Z' &&
          r.params.get('page') === '2' &&
          r.params.get('size') === '10',
      )
      .flush({ content: [], page: 2, size: 10, totalElements: 0, totalPages: 0 });
    backend.expectOne('/api/ordenes/o%201').flush({ id: 'o 1' });
    backend.expectOne('/api/ordenes/o-1/estados').flush({ ordenId: 'o-1', estados: [] });
    const cancelar = backend.expectOne('/api/ordenes/o-1/cancelar');
    expect(cancelar.request.method).toBe('POST');
    cancelar.flush({ id: 'o-1', estado: 'CANCELADA' });
    expect(vistos).toHaveLength(4);
  });

  it('deposita por Stripe, consulta el depósito y retira con el código', () => {
    const api = TestBed.inject(FondosApi);
    const vistos: unknown[] = [];
    api.saldo().subscribe((s) => vistos.push(s));
    api.movimientos('COMPRA').subscribe((m) => vistos.push(m));
    api.detalle('m-1').subscribe((d) => vistos.push(d));
    api.pedirCodigo('RETIRO', 150).subscribe((d) => vistos.push(d));
    api.checkoutDeposito(500).subscribe((c) => vistos.push(c));
    api.estadoDeposito('d 1').subscribe((e) => vistos.push(e));
    api.retiroDisponible().subscribe((r) => vistos.push(r));
    api.retirar(20, '123456', 'k2').subscribe((m) => vistos.push(m));
    backend.expectOne('/api/fondos/saldo').flush({ disponible: 1 });
    backend
      .expectOne((r) => r.url === '/api/fondos/movimientos' && r.params.get('tipo') === 'COMPRA')
      .flush([]);
    backend.expectOne('/api/fondos/movimientos/m-1').flush({});
    const otp = backend.expectOne('/api/fondos/otp');
    expect(otp.request.body).toEqual({ operacion: 'RETIRO', monto: 150 });
    otp.flush({ destino: 'a***@x.com' });
    const checkout = backend.expectOne('/api/fondos/depositos/checkout');
    expect(checkout.request.body).toEqual({ monto: 500 });
    checkout.flush({ depositoId: 'd', url: 'https://checkout.stripe.com/x' });
    backend.expectOne('/api/fondos/depositos/d%201').flush({ estado: 'pagado' });
    backend
      .expectOne('/api/fondos/retiros/disponible')
      .flush({ disponible: 30, retirable: 20, enLiquidacion: 10 });
    const retiro = backend.expectOne('/api/fondos/retiros');
    expect(retiro.request.headers.get('Idempotency-Key')).toBe('k2');
    expect(retiro.request.body).toEqual({ monto: 20, codigo: '123456' });
    retiro.flush({ id: 'r', tipo: 'RETIRO', monto: -20 });
    expect(vistos).toHaveLength(8);
  });

  it('lee el portafolio', () => {
    let patrimonio = 0;
    TestBed.inject(PortafolioApi)
      .portafolio()
      .subscribe((p) => (patrimonio = p.patrimonio));
    backend.expectOne('/api/portafolio').flush({ patrimonio: 3000 });
    expect(patrimonio).toBe(3000);
  });

  it('extrae detail y codigo de un problema RFC 9457', () => {
    const problema = new HttpErrorResponse({
      status: 409,
      error: { detail: 'Saldo insuficiente', codigo: 'FONDOS_INSUFICIENTES' },
    });
    expect(detalleError(problema)).toBe('Saldo insuficiente');
    expect(codigoError(problema)).toBe('FONDOS_INSUFICIENTES');
    expect(detalleError(new Error('x'))).toBeNull();
    expect(codigoError(new HttpErrorResponse({ status: 500, error: 'texto' }))).toBeNull();
    const clave = claveIdempotencia();
    expect(clave).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(claveIdempotencia()).not.toBe(clave);
  });
});
