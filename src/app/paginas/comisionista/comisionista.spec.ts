import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Sesion } from '../../core/sesion';
import {
  ID_CLIENTE,
  ID_COMISIONISTA,
  asentar,
  elegirAccion,
  asociacion,
  orden,
  plan,
  teclear,
} from '../../pruebas/asesoria';
import { boton, elegirOpcion, texto } from '../../pruebas/formularios';
import { tokenDePrueba } from '../../pruebas/tokens';
import { CarteraComisionista } from './cartera';
import { FichaCliente } from './ficha-cliente';
import { PerfilPublico, lista } from './perfil-publico';
import { PropuestasComisionista } from './propuestas';

const ruta = (url: string) => (r: { url: string }) => r.url === url;

describe('Escenario 6 · pantallas del comisionista (AUD-213)', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(Sesion).iniciarConToken(
      tokenDePrueba({ sub: ID_COMISIONISTA, roles: ['COMISIONISTA'] }),
    );
  });

  afterEach(() => {
    // Catálogo de ms02 de la ficha cuando la prueba no lo responde.
    backend.match('/api/mercados').forEach((r) => r.cancelled || r.flush([]));
    // Precios (ms03) e histórico del selector de acción: no son parte de estas pruebas.
    backend
      .match((r) => r.url.startsWith('/api/cotizaciones') || r.url.startsWith('/api/historico'))
      .forEach((r) => r.cancelled || r.flush(null, { status: 503, statusText: 'x' }));
    backend.verify();
  });

  describe('UI-COM-01 · cartera', () => {
    it('lista solo sus clientes con monto, pendientes y enlace a la ficha', async () => {
      const f = TestBed.createComponent(CarteraComisionista);
      f.detectChanges();
      backend.expectOne('/api/asesoria/clientes').flush({ clientes: [asociacion()] });
      await asentar(f);
      const t = texto(f);
      expect(t).toContain('Carlos Cliente');
      expect(t).toContain('USD 750.00');
      expect(t).toContain('1 plan(es) pendiente(s)');
      expect(t).toContain('1 mensaje(s) nuevo(s)');
      const enlace = (f.nativeElement as HTMLElement).querySelector(
        `[data-cliente="${ID_CLIENTE}"] a`,
      ) as HTMLAnchorElement;
      expect(enlace.getAttribute('href')).toBe(`/asesor/clientes/${ID_CLIENTE}`);
    });

    it('pinta la foto del cliente si ms01 dice que la tiene (AUD-232)', async () => {
      const crear = vi.fn(() => 'blob:foto');
      Object.assign(URL, { createObjectURL: crear, revokeObjectURL: vi.fn() });
      const f = TestBed.createComponent(CarteraComisionista);
      f.detectChanges();
      const url = `/api/usuarios/${ID_CLIENTE}/avatar?v=f1`;
      backend.expectOne('/api/asesoria/clientes').flush({
        clientes: [asociacion({ clienteAvatar: { tipo: 'FOTO', color: '#1F6FEB', url } })],
      });
      await asentar(f);
      const foto = backend.expectOne(url);
      expect(foto.request.responseType).toBe('blob');
      foto.flush(new Blob(['png']));
      await asentar(f);
      const img = (f.nativeElement as HTMLElement).querySelector(
        'aud-avatar img',
      ) as HTMLImageElement;
      expect(img.getAttribute('src')).toBe('blob:foto');
    });

    it('muestra el vacío y el error', async () => {
      const f = TestBed.createComponent(CarteraComisionista);
      f.detectChanges();
      backend
        .expectOne('/api/asesoria/clientes')
        .flush({ error: 'X', mensaje: 'No autorizado' }, { status: 403, statusText: 'F' });
      await asentar(f);
      expect(texto(f)).toContain('No autorizado');
      expect(texto(f)).toContain('Aún no tiene clientes asociados');
    });
  });

  describe('UI-COM-02 · ficha del cliente', () => {
    function cargar(planes = [plan()]) {
      // Catálogo de ms02 para el selector de acción (solo la primera vez).
      backend.match('/api/mercados').forEach((r) => r.flush([{ codigo: 'NYSE' }]));
      backend
        .match((r) => r.url === '/api/mercados/NYSE/acciones')
        .forEach((r) =>
          r.flush({
            count: 3,
            next: null,
            results: ['AAPL', 'MSFT', 'XOM'].map((ticker) => ({
              ticker,
              empresa: ticker + ' Inc.',
              sector: 'TECNOLOGIA',
              codigoMercado: 'NYSE',
              habilitada: true,
            })),
          }),
        );
      backend.expectOne(`/api/asesoria/clientes/${ID_CLIENTE}`).flush(asociacion());
      backend.expectOne(ruta('/api/asesoria/planes')).flush({ planes });
      backend.expectOne(ruta('/api/asesoria/ordenes')).flush({ ordenes: [orden()] });
      backend.expectOne(ruta('/api/asesoria/bitacora')).flush({ bitacora: [] });
    }

    async function crear(): Promise<ComponentFixture<FichaCliente>> {
      const f = TestBed.createComponent(FichaCliente);
      f.componentRef.setInput('id', ID_CLIENTE);
      f.detectChanges();
      cargar();
      await asentar(f);
      return f;
    }

    it('muestra el monto del cliente y valida la orden', async () => {
      const f = await crear();
      expect(texto(f)).toContain('Carlos Cliente');
      expect(texto(f)).toContain('Disponible USD 750.00');
      await teclear(f, 'o-cantidad', '0');
      await boton(f, 'Firmar o proponer');
      f.detectChanges();
      expect(texto(f)).toContain('Escriba el símbolo de la acción.');
      expect(texto(f)).toContain('Cantidad entera mayor que cero.');
    });

    it('firma la compra que cabe en el monto', async () => {
      const f = await crear();
      await elegirAccion(f, 'o-ticker', 'msft');
      await teclear(f, 'o-cantidad', '2');
      await boton(f, 'Firmar o proponer');
      const req = backend.expectOne(`/api/asesoria/clientes/${ID_CLIENTE}/ordenes`);
      expect(req.request.body).toEqual({
        ticker: 'MSFT',
        lado: 'COMPRA',
        tipo: 'MARKET',
        cantidad: 2,
      });
      req.flush({
        resultado: 'FIRMADA',
        orden: orden(),
        asociacion: asociacion({ montoDisponible: '250.00' }),
      });
      cargar();
      await asentar(f);
      expect(texto(f)).toContain('Orden de MSFT firmada y enviada.');
    });

    it('envía como plan la compra límite que excede el monto', async () => {
      const f = await crear();
      await elegirAccion(f, 'o-ticker', 'AAPL');
      await teclear(f, 'o-cantidad', '10');
      await elegirOpcion(f, 'o-tipo', 'Límite');
      f.detectChanges();
      await teclear(f, 'o-limite', '200');
      await teclear(f, 'o-justificacion', 'Buen trimestre');
      await boton(f, 'Firmar o proponer');
      const req = backend.expectOne(`/api/asesoria/clientes/${ID_CLIENTE}/ordenes`);
      expect(req.request.body).toEqual({
        ticker: 'AAPL',
        lado: 'COMPRA',
        tipo: 'LIMIT',
        cantidad: 10,
        precioLimite: '200',
        justificacion: 'Buen trimestre',
      });
      req.flush({ resultado: 'PLAN', plan: plan(), asociacion: asociacion() });
      cargar();
      await asentar(f);
      expect(texto(f)).toContain('se envió al cliente como plan');
      expect(texto(f)).toContain('Rebalanceo tecnológico');
    });

    it('muestra los errores de campo de ms12', async () => {
      const f = await crear();
      await elegirAccion(f, 'o-ticker', 'XOM');
      await boton(f, 'Firmar o proponer');
      backend
        .expectOne(`/api/asesoria/clientes/${ID_CLIENTE}/ordenes`)
        .flush(
          { error: 'ORDEN_INVALIDA', mensaje: 'Orden inválida', errores: { ticker: 'No existe' } },
          { status: 422, statusText: 'U' },
        );
      await asentar(f);
      expect(texto(f)).toContain('Orden inválida · ticker: No existe');
    });

    it('arma un plan de varias órdenes y retira el pendiente', async () => {
      const f = await crear();
      await boton(f, 'Plan de varias órdenes');
      f.detectChanges();
      await boton(f, 'Enviar plan');
      f.detectChanges();
      expect(texto(f)).toContain('Mínimo 3 caracteres.');
      expect(texto(f)).toContain('Cada orden necesita símbolo y cantidad.');

      await teclear(f, 'p-titulo', 'Diversificar');
      await elegirAccion(f, 'p-ticker-0', 'AAPL');
      await boton(f, 'Agregar orden');
      f.detectChanges();
      await elegirAccion(f, 'p-ticker-1', 'XOM');
      await teclear(f, 'p-cantidad-1', '3');
      await boton(f, 'Enviar plan');
      const req = backend.expectOne(`/api/asesoria/clientes/${ID_CLIENTE}/planes`);
      expect(req.request.body).toEqual({
        titulo: 'Diversificar',
        justificacion: '',
        items: [
          { ticker: 'AAPL', lado: 'COMPRA', tipo: 'MARKET', cantidad: 1 },
          { ticker: 'XOM', lado: 'COMPRA', tipo: 'MARKET', cantidad: 3 },
        ],
      });
      req.flush(plan());
      cargar();
      await asentar(f);
      expect(texto(f)).toContain('Plan enviado al cliente.');

      await boton(f, 'Retirar');
      backend.expectOne('/api/asesoria/planes/p1/retirar').flush(plan({ estado: 'CANCELADO' }));
      cargar([plan({ estado: 'CANCELADO' })]);
      await asentar(f);
      expect(texto(f)).toContain('Cancelado');
    });

    it('muestra el error si el cliente no es suyo', async () => {
      const f = TestBed.createComponent(FichaCliente);
      f.componentRef.setInput('id', 'otro');
      f.detectChanges();
      backend
        .expectOne('/api/asesoria/clientes/otro')
        .flush(
          { error: 'NO_ES_SU_CLIENTE', mensaje: 'No es su cliente' },
          { status: 404, statusText: 'NF' },
        );
      backend.expectOne(ruta('/api/asesoria/planes')).flush({ planes: [] });
      backend.expectOne(ruta('/api/asesoria/ordenes')).flush({ ordenes: [] });
      backend.expectOne(ruta('/api/asesoria/bitacora')).flush({ bitacora: [] });
      await asentar(f);
      expect(texto(f)).toContain('No es su cliente');
    });
  });

  describe('UI-COM-04 · planes enviados', () => {
    it('filtra por estado y retira', async () => {
      const f = TestBed.createComponent(PropuestasComisionista);
      f.detectChanges();
      backend.expectOne(ruta('/api/asesoria/planes')).flush({ planes: [plan()] });
      await asentar(f);
      expect(texto(f)).toContain('Rebalanceo tecnológico');

      await elegirOpcion(f, 'filtro-estado-plan', 'Aprobado');
      const req = backend.expectOne(ruta('/api/asesoria/planes'));
      expect(req.request.params.get('estado')).toBe('APROBADO');
      req.flush({ planes: [] });
      await asentar(f);
      expect(texto(f)).toContain('No hay planes.');

      await elegirOpcion(f, 'filtro-estado-plan', 'Todos');
      backend.expectOne(ruta('/api/asesoria/planes')).flush({ planes: [plan()] });
      await asentar(f);
      await boton(f, 'Retirar');
      backend
        .expectOne('/api/asesoria/planes/p1/retirar')
        .flush(
          { error: 'PLAN_RESPONDIDO', mensaje: 'El plan ya está aprobado' },
          { status: 409, statusText: 'C' },
        );
      await asentar(f);
      expect(texto(f)).toContain('El plan ya está aprobado');
    });
  });

  describe('perfil público', () => {
    it('separa listas por comas', () => {
      expect(lista(' a, ,b ,c')).toEqual(['a', 'b', 'c']);
    });

    it('carga, previsualiza y guarda el perfil', async () => {
      const f = TestBed.createComponent(PerfilPublico);
      f.detectChanges();
      backend.expectOne('/api/comisionistas/me/perfil').flush({
        titular: 'Renta variable',
        biografia: '',
        experienciaAnios: 4,
        estilo: 'AGRESIVO',
        especialidades: ['Energía'],
        mercados: [],
        idiomas: ['Español'],
        aceptaClientes: true,
      });
      await asentar(f);
      expect(texto(f)).toContain('Agresivo');

      await teclear(f, 'pp-titular', 'Tecnología');
      await teclear(f, 'pp-esp', 'Tecnología, Salud');
      await teclear(f, 'pp-exp', '99');
      await boton(f, 'Guardar');
      f.detectChanges();
      expect(texto(f)).toContain('Entre 0 y 60 años.');

      await teclear(f, 'pp-exp', '12');
      await boton(f, 'Guardar');
      const req = backend.expectOne('/api/comisionistas/me/perfil');
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toMatchObject({
        titular: 'Tecnología',
        experienciaAnios: 12,
        estilo: 'AGRESIVO',
        especialidades: ['Tecnología', 'Salud'],
      });
      req.flush(req.request.body);
      await asentar(f);
      expect(texto(f)).toContain('Perfil guardado.');
    });

    it('muestra los errores de validación de ms12', async () => {
      const f = TestBed.createComponent(PerfilPublico);
      f.detectChanges();
      backend
        .expectOne('/api/comisionistas/me/perfil')
        .flush({ error: 'X', mensaje: 'Sin certificación' }, { status: 403, statusText: 'F' });
      await asentar(f);
      expect(texto(f)).toContain('Sin certificación');
      await boton(f, 'Guardar');
      backend
        .expectOne('/api/comisionistas/me/perfil')
        .flush(
          { error: 'VALIDACION', mensaje: 'Datos inválidos', errores: { titular: 'Muy largo' } },
          { status: 400, statusText: 'B' },
        );
      await asentar(f);
      expect(texto(f)).toContain('Datos inválidos · titular: Muy largo');
    });
  });
});
