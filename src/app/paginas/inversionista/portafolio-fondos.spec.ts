import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Fondos } from './fondos';
import { Portafolio } from './portafolio';

describe('Portafolio y Fondos (UI-INV-12, 13 y 14)', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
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

  it('deposita con el código de verificación y recarga el saldo', async () => {
    const fixture = TestBed.createComponent(Fondos);
    backend.expectOne('/api/fondos/saldo').flush({ disponible: 0, reservado: 0, total: 0 });
    backend.expectOne((r) => r.url === '/api/fondos/movimientos').flush([]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Aún no hay movimientos');

    (el.querySelector('.formulario .boton--primario') as HTMLButtonElement).click();
    const otp = backend.expectOne('/api/fondos/otp');
    expect(otp.request.body).toEqual({ operacion: 'DEPOSITO', monto: 100 });
    otp.flush({ canal: 'correo', destino: 'a***@x.com', expiraEn: 300 });
    await fixture.whenStable();
    expect(el.textContent).toContain('a***@x.com');

    const codigo = el.querySelector('#codigo') as HTMLInputElement;
    codigo.value = '123456';
    codigo.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    (el.querySelector('.acciones .boton--primario') as HTMLButtonElement).click();
    backend.expectOne('/api/fondos/depositos').flush({ id: 'm-1', tipo: 'DEPOSITO', monto: 100 });
    backend.expectOne('/api/fondos/saldo').flush({ disponible: 100, reservado: 0, total: 100 });
    backend
      .expectOne((r) => r.url === '/api/fondos/movimientos')
      .flush([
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
    await fixture.whenStable();
    expect(el.textContent).toContain('Depósito registrado');

    (el.querySelector('tr.fila') as HTMLElement).click();
    backend.expectOne('/api/fondos/movimientos/m-2').flush({
      movimiento: { id: 'm-2' },
      valor: 200,
      comision: { base: 200, porcentaje: 2, total: 4, parteAccionesUd: 4, parteComisionista: 0 },
      pygRealizada: null,
    });
    await fixture.whenStable();
    expect(el.textContent).toContain('Comisión (2 %)');
  });

  it('a una cuenta de prueba sin 2FA no le pide el código', async () => {
    const fixture = TestBed.createComponent(Fondos);
    backend.expectOne('/api/fondos/saldo').flush({ disponible: 0, reservado: 0, total: 0 });
    backend.expectOne((r) => r.url === '/api/fondos/movimientos').flush([]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    (el.querySelector('.formulario .boton--primario') as HTMLButtonElement).click();
    backend.expectOne('/api/fondos/otp').flush({ canal: 'exento', destino: '', expiraEn: 300 });
    await fixture.whenStable();

    expect(el.querySelector('#codigo')).toBeNull();
    expect(el.textContent).toContain('no necesita código');
    const confirmar = el.querySelector('.acciones .boton--primario') as HTMLButtonElement;
    expect(confirmar.disabled).toBe(false);
    confirmar.click();
    const deposito = backend.expectOne('/api/fondos/depositos');
    expect(deposito.request.body.codigo).toBe('000000');
    deposito.flush({ id: 'm-1', tipo: 'DEPOSITO', monto: 100 });
    backend.expectOne('/api/fondos/saldo').flush({ disponible: 100, reservado: 0, total: 100 });
    backend.expectOne((r) => r.url === '/api/fondos/movimientos').flush([]);
  });

  it('muestra el error del código incorrecto', async () => {
    const fixture = TestBed.createComponent(Fondos);
    fixture.componentRef.setInput('operacion', 'RETIRO');
    backend.expectOne('/api/fondos/saldo').flush(null, { status: 500, statusText: 'x' });
    backend
      .expectOne((r) => r.url === '/api/fondos/movimientos')
      .flush(null, { status: 500, statusText: 'x' });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('.formulario .boton--primario') as HTMLButtonElement).click();
    backend
      .expectOne('/api/fondos/otp')
      .flush({ detail: 'Demasiados intentos' }, { status: 429, statusText: 'x' });
    await fixture.whenStable();
    expect(el.textContent).toContain('Demasiados intentos');
  });

  it('muestra el límite del custodio y los depósitos revertidos', async () => {
    const fixture = TestBed.createComponent(Fondos);
    backend.expectOne('/api/fondos/saldo').flush({ disponible: 0, reservado: 0, total: 0 });
    backend
      .expectOne((r) => r.url === '/api/fondos/movimientos')
      .flush([
        { id: 'm-2', tipo: 'REVERSO_DEPOSITO', monto: -10000, ocurridoEn: '2026-11-09T19:00:00Z' },
        { id: 'm-1', tipo: 'DEPOSITO', monto: 10000, ocurridoEn: '2026-11-09T03:35:00Z' },
      ]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Depósito rechazado por el custodio');
    expect(el.textContent).toContain('hasta USD 50.000 y una operación por día hábil');

    (el.querySelector('.formulario .boton--primario') as HTMLButtonElement).click();
    backend.expectOne('/api/fondos/otp').flush(
      {
        codigo: 'LIMITE_OPERACIONES',
        detail: 'El custodio acepta 1 depósito por día hábil y ya hizo 1 el 2026-11-09.',
      },
      { status: 409, statusText: 'x' },
    );
    await fixture.whenStable();
    expect(el.textContent).toContain('ya hizo 1 el 2026-11-09');
  });
});
