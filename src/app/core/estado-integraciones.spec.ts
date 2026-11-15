import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  EstadoIntegraciones,
  desdeBroker,
  desdeConexiones,
  desdeRespaldo,
  desdeStripe,
} from './estado-integraciones';
import { EstadoBroker } from './trading';

const BROKER: EstadoBroker = {
  proveedor: 'Alpaca Broker API',
  entorno: 'sandbox',
  backend: 'alpaca',
  credencialesConfiguradas: true,
  conectado: true,
  latenciaMs: 320,
  detalle: 'ok',
  cuentas: { ACTIVA: 2 },
  ordenes: {},
  transferenciasPendientes: 0,
  consultadoEn: '',
};

describe('EstadoIntegraciones', () => {
  it('decide el estado del bróker por credenciales, conexión y latencia', () => {
    expect(desdeBroker(BROKER).estado).toBe('OPERATIVO');
    expect(desdeBroker({ ...BROKER, latenciaMs: 2500 }).estado).toBe('DEGRADADO');
    expect(desdeBroker({ ...BROKER, conectado: false }).estado).toBe('CAIDO');
    expect(desdeBroker({ ...BROKER, credencialesConfiguradas: false }).estado).toBe(
      'NO_CONFIGURADO',
    );
  });

  it('WebSocket: caído sin db04 y degradado si falla una dependencia', () => {
    const base = {
      disponible: true,
      sockets: 1,
      usuarios: 1,
      dependencias: { estado: 'ok', dependencias: { db04: { estado: 'ok' } } },
      consultadoEn: '',
    };
    expect(desdeConexiones(base).estado).toBe('OPERATIVO');
    expect(desdeConexiones({ ...base, disponible: false }).estado).toBe('CAIDO');
    const conFalla = desdeConexiones({
      ...base,
      dependencias: { estado: 'degradado', dependencias: { inf02: { estado: 'error' } } },
    });
    expect(conFalla.estado).toBe('DEGRADADO');
    expect(conFalla.detalle).toBe('inf02');
  });

  it('respaldos: error, sin Azure, atrasado o sin datos', () => {
    expect(desdeRespaldo({ disponible: false, mensaje: 'Aún no' })).toMatchObject({
      estado: 'SIN_DATOS',
      detalle: 'Aún no',
    });
    expect(desdeRespaldo({ disponible: true, resultado: 'error', azure: 'error' }).estado).toBe(
      'CAIDO',
    );
    expect(desdeRespaldo({ disponible: true, resultado: 'ok', azure: 'no' }).estado).toBe(
      'NO_CONFIGURADO',
    );
    expect(
      desdeRespaldo({ disponible: true, resultado: 'ok', azure: 'si', atrasado: true }).estado,
    ).toBe('DEGRADADO');
    expect(
      desdeRespaldo({ disponible: true, resultado: 'ok', azure: 'si', atrasado: false }).estado,
    ).toBe('OPERATIVO');
  });

  it('Stripe toma el estado de ms11 y su latencia', () => {
    const i = desdeStripe({
      pasarela: {
        proveedor: 'Stripe',
        modo: 'test',
        estado: 'CAIDO',
        latencia_ms: null,
        detalle: 'Stripe rechazó la llave',
        webhook_configurado: false,
      },
      suscripciones: {},
      vigentes: 0,
      ultimo_evento_stripe: null,
      consultado_en: '',
    });
    expect(i).toMatchObject({ estado: 'CAIDO', detalle: 'Stripe rechazó la llave' });
  });

  it('cada servicio que no responde deja sus integraciones sin respuesta', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const backend = TestBed.inject(HttpTestingController);
    const servicio = TestBed.inject(EstadoIntegraciones);
    servicio.consultar();
    expect(servicio.integraciones().every((i) => i.estado === 'CONSULTANDO')).toBe(true);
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
      .flush(null, {
        status: 503,
        statusText: 'x',
      });
    expect(servicio.integraciones().map((i) => i.estado)).toEqual(Array(8).fill('SIN_RESPUESTA'));
    expect(servicio.broker()).toBeNull();
    servicio.detener();
    backend.verify();
  });
});
