import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Cuenta, ESTADOS_USUARIO, faseCustodio, nombreDe } from './cuenta';

describe('Cuenta', () => {
  let cuenta: Cuenta;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    cuenta = TestBed.inject(Cuenta);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('usa las rutas y métodos del contrato de ms01', () => {
    cuenta.yo().subscribe();
    cuenta.cambiarNivel('AVANZADO').subscribe();
    cuenta.intereses().subscribe();
    cuenta.guardarIntereses({ interesesMercado: [], interesesSector: ['SALUD'] }).subscribe();
    cuenta.notificaciones().subscribe();
    cuenta.guardarNotificaciones([{ evento: 'ORDEN_EJECUTADA', canales: ['EMAIL'] }]).subscribe();
    cuenta.operaciones().subscribe();
    cuenta
      .guardarOperaciones({
        tipoOrdenDefecto: 'LIMITE',
        limiteDiarioUsd: 5000,
        dobleAutorizacion: false,
        umbralDobleAutUsd: null,
      })
      .subscribe();
    cuenta.visualizacion().subscribe();
    cuenta
      .guardarVisualizacion({
        tipoVista: 'LISTA',
        orden: 'NOMBRE',
        ocultarMenorPeso: false,
        umbralPesoPct: null,
      })
      .subscribe();

    const esperadas: [string, string][] = [
      ['GET', '/api/usuarios/me'],
      ['PATCH', '/api/usuarios/me'],
      ['GET', '/api/usuarios/me/intereses'],
      ['PUT', '/api/usuarios/me/intereses'],
      ['GET', '/api/usuarios/me/preferencias/notificaciones'],
      ['PUT', '/api/usuarios/me/preferencias/notificaciones'],
      ['GET', '/api/usuarios/me/preferencias/operaciones'],
      ['PUT', '/api/usuarios/me/preferencias/operaciones'],
      ['GET', '/api/usuarios/me/preferencias/visualizacion'],
      ['PUT', '/api/usuarios/me/preferencias/visualizacion'],
    ];
    for (const [method, url] of esperadas) {
      const peticion = backend.expectOne({ method, url });
      expect(peticion.request.method).toBe(method);
      expect(peticion.request.url).toBe(url);
      peticion.flush({});
    }
  });

  it('el PATCH solo manda el nivel y el PUT de notificaciones la lista', () => {
    cuenta.cambiarNivel('INTERMEDIO').subscribe();
    expect(backend.expectOne('/api/usuarios/me').request.body).toEqual({
      nivelExperiencia: 'INTERMEDIO',
    });
    cuenta.guardarNotificaciones([]).subscribe();
    expect(backend.expectOne('/api/usuarios/me/preferencias/notificaciones').request.body).toEqual({
      notificaciones: [],
    });
  });

  it('cambia la contraseña con la cookie (ms01 la borra)', () => {
    let listo = false;
    cuenta.cambiarContrasena('Vieja123456', 'Nueva123456').subscribe(() => (listo = true));
    const peticion = backend.expectOne('/api/usuarios/me/contrasena');
    expect(peticion.request.method).toBe('PUT');
    expect(peticion.request.withCredentials).toBe(true);
    expect(peticion.request.body).toEqual({
      contrasenaActual: 'Vieja123456',
      contrasenaNueva: 'Nueva123456',
    });
    peticion.flush(null, { status: 204, statusText: 'No Content' });
    expect(listo).toBe(true);
  });
});

describe('faseCustodio', () => {
  it('traduce el estado de Alpaca a lo que ve el usuario', () => {
    expect(faseCustodio(undefined)).toBe('pendiente');
    expect(faseCustodio(null)).toBe('pendiente');
    expect(faseCustodio('SUBMITTED')).toBe('en-proceso');
    expect(faseCustodio('APPROVAL_PENDING')).toBe('en-proceso');
    expect(faseCustodio('ACTIVE')).toBe('lista');
    expect(faseCustodio('APPROVED')).toBe('lista');
    expect(faseCustodio('REJECTED')).toBe('rechazada');
    expect(faseCustodio('ACTION_REQUIRED')).toBe('rechazada');
    expect(faseCustodio('ACCOUNT_CLOSED')).toBe('cerrada');
  });

  it('nombreDe cae en el código si no lo conoce', () => {
    expect(nombreDe(ESTADOS_USUARIO, 'ACTIVO')).toBe('cat.estadoUsuario.ACTIVO');
    expect(nombreDe(ESTADOS_USUARIO, 'OTRO')).toBe('OTRO');
    expect(nombreDe(ESTADOS_USUARIO, undefined)).toBe('—');
  });
});
