import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { EstadoBroker } from '../../core/trading';
import { InicioAdministrador, estadoDelBroker } from './inicio';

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
    expect(texto).toContain('2 de 2 sanas');
    expect(texto).toContain('320 ms');
    expect(texto).toContain('1 cuentas rechazadas por el bróker');
    expect(texto).toContain('1 transferencias pendientes');
    expect(texto).toContain('Aún no implementado');
  });

  it('si ms05 no responde el bróker queda caído y hay una alarma crítica', async () => {
    const fixture = TestBed.createComponent(InicioAdministrador);
    responder(null, true);
    await fixture.whenStable();
    const texto = (fixture.nativeElement as HTMLElement).textContent!;
    expect(texto).toContain('Caído');
    expect(texto).toContain('no logra conectarse');
    expect(texto).toContain('desactualizadas');
    expect(texto).toContain('0 de 2 sanas');
  });

  it('decide el estado del bróker por credenciales, conexión y latencia', () => {
    expect(estadoDelBroker(BROKER)).toBe('Operativo');
    expect(estadoDelBroker({ ...BROKER, latenciaMs: 2500 })).toBe('Degradado');
    expect(estadoDelBroker({ ...BROKER, conectado: false })).toBe('Caído');
    expect(estadoDelBroker({ ...BROKER, credencialesConfiguradas: false })).toBe('Caído');
  });
});
