import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Sesion } from '../../core/sesion';
import { boton, elegir, enviar, escribir, pulsar, texto } from '../../pruebas/formularios';
import { tokenDePrueba } from '../../pruebas/tokens';
import { Perfil } from '../inversionista/perfil';
import { Preferencias, dosDecimales, montoValido } from '../inversionista/preferencias';
import { Seguridad } from './seguridad';

const YO = {
  id: 'u1',
  correo: 'ana@x.co',
  nombre: 'Ana',
  apellido: 'Pérez',
  telefono: '+573001234567',
  roles: ['INVERSIONISTA'],
  estado: 'ACTIVO',
  creadoEn: '2026-10-27T15:00:00Z',
  premium: false,
  perfil: {
    nivelExperiencia: 'PRINCIPIANTE',
    interesesMercado: ['NASDAQ'],
    interesesSector: ['TECNOLOGIA'],
  },
};

describe('Pantallas de la cuenta (ms01)', () => {
  let backend: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    TestBed.inject(Sesion).iniciarConToken(tokenDePrueba());
  });

  afterEach(() => backend.verify());

  describe('UI-INV-22 Perfil', () => {
    async function abrir(yo: object = YO) {
      const fixture = TestBed.createComponent(Perfil);
      await fixture.whenStable();
      backend.expectOne('/api/usuarios/me').flush(yo);
      await fixture.whenStable();
      return fixture;
    }

    it('muestra los datos, el plan y el estado del custodio', async () => {
      const fixture = await abrir({
        ...YO,
        premium: true,
        perfil: {
          ...YO.perfil,
          premiumHasta: '2026-12-01T00:00:00Z',
          cuentaBrokerEstado: 'ACTIVE',
        },
      });
      expect(texto(fixture)).toContain('Ana Pérez');
      expect(texto(fixture)).toContain('+573001234567');
      expect(texto(fixture)).toContain('Premium');
      expect(texto(fixture)).toContain('está lista');
    });

    it('guarda el nivel con PATCH /usuarios/me', async () => {
      const fixture = await abrir();
      await elegir(fixture, 'nivel', 'AVANZADO');
      await enviar(fixture, 0);
      const peticion = backend.expectOne({ method: 'PATCH', url: '/api/usuarios/me' });
      expect(peticion.request.body).toEqual({ nivelExperiencia: 'AVANZADO' });
      peticion.flush({ ...YO, perfil: { ...YO.perfil, nivelExperiencia: 'AVANZADO' } });
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Guardamos su nivel');
    });

    it('informa si no pudo guardar el nivel', async () => {
      const fixture = await abrir();
      await elegir(fixture, 'nivel', 'INTERMEDIO');
      await enviar(fixture, 0);
      backend
        .expectOne('/api/usuarios/me')
        .flush({ detail: 'Solo los inversionistas' }, { status: 409, statusText: 'Conflict' });
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Solo los inversionistas');
    });

    it('guarda los intereses y exige al menos un sector', async () => {
      const fixture = await abrir();
      await pulsar(fixture, 'sector-TECNOLOGIA');
      expect(texto(fixture)).toContain('Seleccione al menos un sector');
      await pulsar(fixture, 'sector-SALUD');
      await pulsar(fixture, 'mercado-NYSE');
      await enviar(fixture, 1);
      const peticion = backend.expectOne({ method: 'PUT', url: '/api/usuarios/me/intereses' });
      expect(peticion.request.body).toEqual({
        interesesMercado: ['NASDAQ', 'NYSE'],
        interesesSector: ['SALUD'],
      });
      peticion.flush({ interesesMercado: ['NASDAQ', 'NYSE'], interesesSector: ['SALUD'] });
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Guardamos sus intereses');
    });

    it('informa el error del PUT de intereses y el de la carga', async () => {
      const fixture = await abrir();
      await enviar(fixture, 1);
      backend
        .expectOne('/api/usuarios/me/intereses')
        .flush({ detail: 'Datos inválidos' }, { status: 400, statusText: 'Bad' });
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Datos inválidos');

      const otra = TestBed.createComponent(Perfil);
      await otra.whenStable();
      backend.expectOne('/api/usuarios/me').flush(null, { status: 503, statusText: 'x' });
      await otra.whenStable();
      expect(texto(otra)).toContain('No fue posible enviar');
    });
  });

  describe('UI-INV-23 Preferencias', () => {
    async function abrir(pestana?: string) {
      const fixture = TestBed.createComponent(Preferencias);
      if (pestana) {
        fixture.componentRef.setInput('pestana', pestana);
      }
      await fixture.whenStable();
      backend.expectOne('/api/usuarios/me/preferencias/notificaciones').flush({
        personalizadas: false,
        notificaciones: [
          { evento: 'ORDEN_EJECUTADA', canales: ['EMAIL'] },
          { evento: 'ALERTA_PRECIO', canales: ['EMAIL'] },
        ],
      });
      backend.expectOne('/api/usuarios/me/preferencias/operaciones').flush({
        tipoOrdenDefecto: 'MERCADO',
        limiteDiarioUsd: null,
        dobleAutorizacion: false,
        umbralDobleAutUsd: null,
      });
      backend.expectOne('/api/usuarios/me/preferencias/visualizacion').flush({
        tipoVista: 'GRAFICO',
        orden: 'PESO',
        ocultarMenorPeso: false,
        umbralPesoPct: null,
      });
      await fixture.whenStable();
      return fixture;
    }

    it('guarda la matriz evento × canal con los ocho eventos', async () => {
      const fixture = await abrir();
      expect(texto(fixture)).toContain('predeterminadas');
      await pulsar(fixture, 'ORDEN_EJECUTADA-WHATSAPP');
      await pulsar(fixture, 'ALERTA_PRECIO-EMAIL');
      await enviar(fixture);
      const peticion = backend.expectOne({
        method: 'PUT',
        url: '/api/usuarios/me/preferencias/notificaciones',
      });
      const lista = peticion.request.body.notificaciones;
      expect(lista).toHaveLength(8);
      expect(lista[0]).toEqual({ evento: 'ORDEN_EJECUTADA', canales: ['EMAIL', 'WHATSAPP'] });
      expect(lista.find((n: { evento: string }) => n.evento === 'ALERTA_PRECIO').canales).toEqual(
        [],
      );
      peticion.flush({ personalizadas: true, notificaciones: lista });
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Se guardaron sus notificaciones');
      expect(texto(fixture)).not.toContain('predeterminadas');
    });

    it('valida y guarda las preferencias de operación', async () => {
      const fixture = await abrir('operaciones');
      await elegir(fixture, 'tipoOrdenDefecto', 'LIMITE');
      await pulsar(fixture, 'conLimite');
      await escribir(fixture, 'limiteDiarioUsd', '1000');
      await pulsar(fixture, 'dobleAutorizacion');
      await escribir(fixture, 'umbralDobleAutUsd', '2000');
      expect(texto(fixture)).toContain('No puede superar su límite diario');
      await escribir(fixture, 'umbralDobleAutUsd', '500.5');
      await enviar(fixture);
      const peticion = backend.expectOne({
        method: 'PUT',
        url: '/api/usuarios/me/preferencias/operaciones',
      });
      expect(peticion.request.body).toEqual({
        tipoOrdenDefecto: 'LIMITE',
        limiteDiarioUsd: 1000,
        dobleAutorizacion: true,
        umbralDobleAutUsd: 500.5,
      });
      peticion.flush(peticion.request.body);
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Se guardaron sus preferencias de operación');
    });

    it('guarda la visualización y muestra los errores por campo de ms01', async () => {
      const fixture = await abrir('visualizacion');
      await pulsar(fixture, 'ocultarMenorPeso');
      await escribir(fixture, 'umbralPesoPct', '80');
      expect(texto(fixture)).toContain('Entre 0,1 % y 50 %');
      await escribir(fixture, 'umbralPesoPct', '2.5');
      await enviar(fixture);
      const peticion = backend.expectOne('/api/usuarios/me/preferencias/visualizacion');
      expect(peticion.request.body).toEqual({
        tipoVista: 'GRAFICO',
        orden: 'PESO',
        ocultarMenorPeso: true,
        umbralPesoPct: 2.5,
      });
      peticion.flush(
        { detail: 'Datos inválidos', errores: { umbralPesoPct: 'admite hasta 2 decimales' } },
        { status: 400, statusText: 'Bad' },
      );
      await fixture.whenStable();
      expect(texto(fixture)).toContain('admite hasta 2 decimales');
    });

    it('una pestaña desconocida abre la de notificaciones', async () => {
      const fixture = await abrir('otra');
      expect(texto(fixture)).toContain('¿Qué desea recibir y por qué canal?');
    });

    it('valida montos con dos decimales sin errores de redondeo', () => {
      expect(dosDecimales(2.55)).toBe(true);
      expect(dosDecimales(2.555)).toBe(false);
      expect(montoValido(1)).toBe(true);
      expect(montoValido(0.5)).toBe(false);
      expect(montoValido(1_000_001)).toBe(false);
      expect(montoValido(null)).toBe(false);
    });
  });

  describe('UI-INV-25 Seguridad y sesión', () => {
    it('cambia la contraseña, cierra la sesión y vuelve al login', async () => {
      const fixture = TestBed.createComponent(Seguridad);
      await fixture.whenStable();
      await escribir(fixture, 'contrasenaActual', 'Vieja123456');
      await escribir(fixture, 'contrasenaNueva', 'Vieja123456');
      expect(texto(fixture)).toContain('Debe ser distinta de la actual');
      await escribir(fixture, 'contrasenaNueva', 'Nueva123456');
      await escribir(fixture, 'confirmacion', 'Nueva123456');
      await enviar(fixture);
      const peticion = backend.expectOne('/api/usuarios/me/contrasena');
      expect(peticion.request.body).toEqual({
        contrasenaActual: 'Vieja123456',
        contrasenaNueva: 'Nueva123456',
      });
      peticion.flush(null, { status: 204, statusText: 'No Content' });
      await fixture.whenStable();
      expect(TestBed.inject(Sesion).activa()).toBe(false);
      expect(router.navigate).toHaveBeenCalledWith(['/login'], {
        queryParams: { aviso: 'contrasena' },
      });
    });

    it('muestra el error de la contraseña actual que da ms01', async () => {
      const fixture = TestBed.createComponent(Seguridad);
      await fixture.whenStable();
      await escribir(fixture, 'contrasenaActual', 'Mala1234567');
      await escribir(fixture, 'contrasenaNueva', 'Nueva123456');
      await escribir(fixture, 'confirmacion', 'Nueva123456');
      await enviar(fixture);
      backend
        .expectOne('/api/usuarios/me/contrasena')
        .flush(
          { detail: 'Datos inválidos', errores: { contrasenaActual: 'no coincide' } },
          { status: 400, statusText: 'Bad' },
        );
      await fixture.whenStable();
      expect(texto(fixture)).toContain('no coincide');
      expect(TestBed.inject(Sesion).activa()).toBe(true);
    });

    it('cierra sesión con el logout de ms01', async () => {
      const fixture = TestBed.createComponent(Seguridad);
      await fixture.whenStable();
      await boton(fixture, 'Cerrar sesión');
      backend.expectOne('/api/auth/logout').flush(null, { status: 204, statusText: 'No Content' });
      await fixture.whenStable();
      expect(router.navigate).toHaveBeenCalledWith(['/login'], {
        queryParams: { aviso: 'salida' },
      });
    });

    it('como "Mi cuenta" de un rol interno muestra sus datos', async () => {
      const fixture = TestBed.createComponent(Seguridad);
      fixture.componentRef.setInput('conDatos', true);
      await fixture.whenStable();
      backend
        .expectOne('/api/usuarios/me')
        .flush({ ...YO, roles: ['ADMINISTRADOR', 'COMISIONISTA'], perfil: undefined });
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Mi cuenta');
      expect(texto(fixture)).toContain('Administrador, Comisionista');
      expect(texto(fixture)).toContain('Activo');
    });

    it('como "Mi cuenta" informa si no pudo cargar los datos', async () => {
      const fixture = TestBed.createComponent(Seguridad);
      fixture.componentRef.setInput('conDatos', true);
      await fixture.whenStable();
      backend.expectOne('/api/usuarios/me').flush(null, { status: 502, statusText: 'x' });
      await fixture.whenStable();
      expect(texto(fixture)).toContain('no está disponible');
    });
  });
});
