import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { EstadoBroker } from '../../core/trading';
import { InicioAdministrador } from './inicio';

const BROKER: EstadoBroker = {
  proveedor: 'Alpaca Broker API',
  entorno: 'sandbox',
  backend: 'alpaca',
  credencialesConfiguradas: true,
  conectado: true,
  latenciaMs: 320,
  detalle: 'ok',
  cuentas: { ACTIVA: 2, RECHAZADA: 1 },
  ordenes: {},
  transferenciasPendientes: 1,
  consultadoEn: '',
};

describe('Panel de administración (UI-ADM-01) con datos reales', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  function responder(broker: EstadoBroker | null, desactualizado = false) {
    backend
      .expectOne((r) => r.url === '/api/admin/usuarios' && r.params.get('estado') === 'ACTIVO')
      .flush({ contenido: [], pagina: 0, tamano: 1, total: 7 });
    backend
      .expectOne((r) => r.url === '/api/admin/usuarios' && !r.params.has('estado'))
      .flush({ contenido: [], pagina: 0, tamano: 1, total: 9 });
    backend.expectOne('/api/mercados').flush([
      {
        codigo: 'NYSE',
        nombre: 'NYSE',
        zonaHoraria: 'America/New_York',
        moneda: 'USD',
        estado: 'abierto',
        apertura: '09:30',
        cierre: '16:00',
        proximaApertura: null,
        proximoCierre: null,
      },
    ]);
    const b = backend.expectOne('/api/admin/broker/estado');
    if (broker) {
      b.flush(broker);
    } else {
      b.flush(null, { status: 503, statusText: 'x' });
    }
    backend
      .expectOne((r) => r.url === '/api/cotizaciones')
      .flush({
        cotizaciones: [{ fuente: 'alpaca-iex', obtenidoEn: '', desactualizado }],
      });
    backend.expectOne('/api/admin/conexiones').flush({
      disponible: true,
      sockets: 3,
      usuarios: 2,
      dependencias: { estado: 'ok', dependencias: { db04: { estado: 'ok' } } },
      consultadoEn: '',
    });
    backend.expectOne('/api/suscripciones/admin/estado').flush({
      pasarela: {
        proveedor: 'Stripe',
        modo: 'test',
        estado: 'OPERATIVO',
        latencia_ms: 150,
        detalle: 'Cuenta en modo de prueba',
        webhook_configurado: true,
      },
      suscripciones: {},
      vigentes: 0,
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
          detalle: 'ok',
        },
        {
          proveedor: 'Twilio',
          canales: ['sms'],
          estado: 'OPERATIVO',
          latenciaMs: 120,
          detalle: 'ok',
        },
        {
          proveedor: 'Telegram',
          canales: ['telegram'],
          estado: 'OPERATIVO',
          latenciaMs: 80,
          detalle: 'ok',
        },
      ],
      consultadoEn: '',
    });
    backend.expectOne('/api/admin/tuberia/respaldos').flush({
      disponible: true,
      resultado: 'ok',
      azure: 'si',
      atrasado: false,
      terminadoEn: '2026-11-14T08:00:00Z',
    });
  }

  it('muestra el estado real: bróker operativo, mercados, usuarios y alarmas derivadas', async () => {
    const fixture = TestBed.createComponent(InicioAdministrador);
    responder(BROKER);
    await fixture.whenStable();
    const texto = (fixture.nativeElement as HTMLElement).textContent!;
    expect(texto).toContain('de 9 registrados');
    expect(texto).toContain('NYSE');
    expect(texto).toContain('Cierra 16:00');
    expect(texto).not.toContain('Degradado');
    expect(texto).toContain('8 de 8 sanas');
    expect(texto).toContain('320 ms');
    expect(texto).toContain('Stripe');
    expect(texto).toContain('WebSocket');
    expect(texto).toContain('Azure Blob Storage');
    expect(texto).toContain('1 cuentas rechazadas por el bróker');
    expect(texto).toContain('1 transferencias pendientes');
    expect(texto).not.toContain('Aún no implementado');
  });

  it('si ms05 no responde el bróker queda caído y hay una alarma crítica', async () => {
    const fixture = TestBed.createComponent(InicioAdministrador);
    responder(null, true);
    await fixture.whenStable();
    const texto = (fixture.nativeElement as HTMLElement).textContent!;
    expect(texto).toContain('Sin respuesta');
    expect(texto).toContain('Alpaca Broker API (ms05) no responde o está caído');
    expect(texto).toContain('Alpaca Market Data (ms03) responde con problemas');
    expect(texto).toContain('6 de 8 sanas');
  });
});
