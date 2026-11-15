import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ComisionesAdmin } from '../administrador/comisiones';
import { Integraciones } from '../administrador/integraciones';
import { Pyg } from './pyg';

describe('PyG, comisiones e integraciones (UI-INV-15, UI-ADM-04, UI-ADM-08)', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('muestra la PyG realizada, no realizada y total del periodo', async () => {
    const fixture = TestBed.createComponent(Pyg);
    const peticion = backend.expectOne((r) => r.url === '/api/pyg');
    expect(peticion.request.params.get('desde')).toBeTruthy();
    peticion.flush({ desde: '', hasta: '', realizada: 70.4, noRealizada: -20 });
    await fixture.whenStable();
    const texto = (fixture.nativeElement as HTMLElement).textContent!;
    expect(texto).toContain('70,40');
    expect(texto).toContain('50,40');

    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.boton--primario')!
      .click();
    backend.expectOne((r) => r.url === '/api/pyg').flush(null, { status: 503, statusText: 'x' });
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('No se pudo consultar');
  });

  async function comisiones() {
    const fixture = TestBed.createComponent(ComisionesAdmin);
    backend.expectOne('/api/admin/comisiones/parametros').flush({
      comisiones: [{ mercadoCodigo: '*', porcentaje: 2, vigenteDesde: '2026-01-01T00:00:00Z' }],
      pctAccionesUd: 60,
      pctComisionista: 40,
    });
    const mercado = (codigo: string, nombre: string) => ({
      codigo,
      nombre,
      zonaHoraria: 'America/New_York',
      moneda: 'USD',
      estado: 'abierto',
      apertura: '09:30:00',
      cierre: '16:00:00',
      proximaApertura: null,
      proximoCierre: null,
    });
    backend
      .expectOne('/api/mercados')
      .flush([mercado('NYSE', 'New York Stock Exchange'), mercado('NASDAQ', 'Nasdaq')]);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  const botonCon = (el: HTMLElement, texto: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes(texto),
    )!;

  it('lista los mercados con su comisión y cambia la de todos los mercados', async () => {
    const { fixture, el } = await comisiones();
    expect(el.textContent).toContain('Todos los mercados');
    expect(el.textContent).toContain('NYSE');
    expect(el.textContent).toContain('usa el de todos los mercados');
    expect(el.textContent).toContain('se cobrarían USD 20.00');

    const porcentaje = el.querySelector<HTMLInputElement>('#porcentaje')!;
    porcentaje.value = '1.5';
    porcentaje.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(el.textContent).toContain('se cobrarían USD 15.00');
    botonCon(el, 'Guardar comisión').click();
    const put = backend.expectOne('/api/admin/comisiones/parametros');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ mercadoCodigo: '*', porcentaje: 1.5, pctAccionesUd: null });
    put.flush({
      comisiones: [{ mercadoCodigo: '*', porcentaje: 1.5, vigenteDesde: '2026-11-08T00:00:00Z' }],
      pctAccionesUd: 60,
      pctComisionista: 40,
    });
    await fixture.whenStable();
    expect(el.textContent).toContain('Parámetros actualizados');
  });

  it('fija la comisión de un mercado concreto y muestra el error de ms06', async () => {
    const { fixture, el } = await comisiones();
    botonCon(el, 'NASDAQ').click();
    await fixture.whenStable();
    expect(el.textContent).toContain('Nuevo porcentaje · NASDAQ');
    const porcentaje = el.querySelector<HTMLInputElement>('#porcentaje')!;
    expect(porcentaje.value).toBe('2');

    porcentaje.value = '12';
    porcentaje.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(botonCon(el, 'Guardar comisión').disabled).toBe(true);

    porcentaje.value = '3';
    porcentaje.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    botonCon(el, 'Guardar comisión').click();
    const put = backend.expectOne('/api/admin/comisiones/parametros');
    expect(put.request.body).toEqual({
      mercadoCodigo: 'NASDAQ',
      porcentaje: 3,
      pctAccionesUd: null,
    });
    put.flush(
      { detail: 'El porcentaje de comisión debe estar entre 0 y 10' },
      { status: 422, statusText: 'x' },
    );
    await fixture.whenStable();
    expect(el.textContent).toContain('entre 0 y 10');
  });

  it('el reparto con el comisionista siempre suma 100 % y se guarda solo', async () => {
    const { fixture, el } = await comisiones();
    expect(el.textContent).toContain('60 %');
    expect(el.textContent).toContain('40 %');
    expect(botonCon(el, 'Guardar reparto').disabled).toBe(true);

    const deslizador = el.querySelector<HTMLInputElement>('#ud')!;
    deslizador.value = '70';
    deslizador.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(el.textContent).toContain('30 %');
    expect(el.textContent).toContain('USD 14.00 para Acciones UD y USD 6.00');

    botonCon(el, 'Guardar reparto').click();
    const put = backend.expectOne('/api/admin/comisiones/parametros');
    expect(put.request.body).toEqual({ mercadoCodigo: null, porcentaje: null, pctAccionesUd: 70 });
    put.flush({ comisiones: [], pctAccionesUd: 70, pctComisionista: 30 });
    await fixture.whenStable();
    expect(el.textContent).toContain('Parámetros actualizados');
  });

  it('muestra el estado de todas las integraciones sin credenciales', async () => {
    const fixture = TestBed.createComponent(Integraciones);
    backend.expectOne('/api/admin/broker/estado').flush({
      proveedor: 'Alpaca Broker API',
      entorno: 'sandbox',
      backend: 'alpaca',
      credencialesConfiguradas: true,
      conectado: true,
      latenciaMs: 180,
      detalle: 'ok',
      cuentas: { ACTIVA: 2 },
      ordenes: {},
      transferenciasPendientes: 1,
      consultadoEn: '',
    });
    backend
      .expectOne((r) => r.url === '/api/cotizaciones')
      .flush({
        cotizaciones: [
          { fuente: 'alpaca-iex', obtenidoEn: '2026-11-05T15:00:00Z', desactualizado: false },
        ],
      });
    backend.expectOne('/api/admin/conexiones').flush({
      disponible: true,
      sockets: 4,
      usuarios: 3,
      dependencias: { estado: 'ok', dependencias: { db04: { estado: 'ok' } } },
      consultadoEn: '',
    });
    backend.expectOne('/api/suscripciones/admin/estado').flush({
      pasarela: {
        proveedor: 'Stripe',
        modo: 'test',
        estado: 'OPERATIVO',
        latencia_ms: 210,
        detalle: 'Cuenta en modo de prueba',
        webhook_configurado: true,
      },
      suscripciones: { activa: 1 },
      vigentes: 1,
      ultimo_evento_stripe: null,
      consultado_en: '',
    });
    backend.expectOne('/api/admin/envios/proveedores').flush({
      modo: 'twilio',
      proveedores: [
        {
          proveedor: 'Resend',
          canales: ['correo'],
          estado: 'OPERATIVO',
          latenciaMs: 90,
          detalle: 'Llave de solo envío aceptada',
        },
        {
          proveedor: 'Twilio',
          canales: ['sms', 'whatsapp'],
          estado: 'OPERATIVO',
          latenciaMs: 120,
          detalle: 'Trial active',
        },
        {
          proveedor: 'Telegram',
          canales: ['telegram'],
          estado: 'APAGADO',
          latenciaMs: null,
          detalle: 'TELEGRAM_ACTIVO=false',
        },
      ],
      consultadoEn: '',
    });
    backend.expectOne('/api/admin/tuberia/respaldos').flush({
      disponible: true,
      resultado: 'error',
      etapa: 'azure',
      azure: 'error',
      tamano: '3.4M',
      terminadoEn: '2026-11-14T08:20:00Z',
      detalle: 'Falló en la etapa azure (código 22).',
      atrasado: false,
    });
    await fixture.whenStable();
    const texto = (fixture.nativeElement as HTMLElement).textContent!;
    expect(texto).toContain('180 ms');
    expect(texto).toContain('sandbox · alpaca');
    expect(texto).toContain('alpaca-iex');
    expect(texto).toContain('Conexiones abiertas 4');
    expect(texto).toContain('Cuenta en modo de prueba');
    expect(texto).toContain('Llave de solo envío aceptada');
    expect(texto).toContain('Trial active');
    expect(texto).toContain('Apagado');
    expect(texto).toContain('Falló en la etapa azure');
    expect(texto).toContain('6 de 8 operativas');
    expect(texto).toContain('1 con problemas');
    const azure = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-integracion="azureBlob"]',
    );
    expect(azure?.textContent).toContain('Caído');
  });

  it('avisa si los servicios no responden y vuelve a consultar', async () => {
    const fixture = TestBed.createComponent(Integraciones);
    const fallar = () => {
      for (const url of [
        '/api/admin/broker/estado',
        '/api/admin/conexiones',
        '/api/suscripciones/admin/estado',
        '/api/admin/envios/proveedores',
        '/api/admin/tuberia/respaldos',
      ]) {
        backend.expectOne(url).flush(null, { status: 503, statusText: 'x' });
      }
      backend
        .expectOne((r) => r.url === '/api/cotizaciones')
        .flush(null, { status: 503, statusText: 'x' });
    };
    fallar();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Sin respuesta');
    expect(el.textContent).toContain('8 con problemas');
    (
      Array.from(el.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Actualizar'),
      ) as HTMLButtonElement
    ).click();
    fallar();
    await fixture.whenStable();
  });
});
