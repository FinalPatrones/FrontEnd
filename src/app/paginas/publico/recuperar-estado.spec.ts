import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Sesion } from '../../core/sesion';
import { ES } from '../../i18n/es';
import { boton, enviar, escribir, texto } from '../../pruebas/formularios';
import { tokenDePrueba } from '../../pruebas/tokens';
import { CONSULTAS_MAXIMAS, EstadoCuenta, INTERVALO_CONSULTA_MS } from './estado-cuenta';
import { Recuperar } from './recuperar';

describe('UI-PUB-07 y UI-PUB-04', () => {
  let backend: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  afterEach(() => {
    backend?.verify();
    vi.useRealTimers();
  });

  describe('UI-PUB-07 Recuperar contraseña', () => {
    async function enPaso2() {
      const fixture = TestBed.createComponent(Recuperar);
      fixture.componentRef.setInput('correo', 'ana@x.co');
      await fixture.whenStable();
      await enviar(fixture);
      backend
        .expectOne('/api/auth/contrasena/recuperar')
        .flush(null, { status: 202, statusText: 'Accepted' });
      await fixture.whenStable();
      return fixture;
    }

    it('pide el código con un mensaje neutro y pasa al paso 2', async () => {
      const fixture = await enPaso2();
      expect(texto(fixture)).toContain('Si el correo pertenece a una cuenta');
      expect(texto(fixture)).toContain('Nueva contraseña');
      expect(texto(fixture)).toContain('ana@x.co');
    });

    it('valida la contraseña nueva y la confirmación antes de enviar', async () => {
      const fixture = await enPaso2();
      await escribir(fixture, 'codigo', '123456');
      await escribir(fixture, 'contrasenaNueva', 'corta');
      expect(texto(fixture)).toContain('Debe tener entre 10 y 72');
      await escribir(fixture, 'contrasenaNueva', 'Nueva123456');
      await escribir(fixture, 'confirmacion', 'Otra123456');
      expect(texto(fixture)).toContain('no coinciden');
      const guardar = fixture.nativeElement.querySelector('button[type=submit]');
      expect(guardar.disabled).toBe(true);
    });

    it('restablece la contraseña y vuelve al login con aviso', async () => {
      const fixture = await enPaso2();
      await escribir(fixture, 'codigo', '123456');
      await escribir(fixture, 'contrasenaNueva', 'Nueva123456');
      await escribir(fixture, 'confirmacion', 'Nueva123456');
      await enviar(fixture);
      const peticion = backend.expectOne('/api/auth/contrasena/restablecer');
      expect(peticion.request.body).toEqual({
        correo: 'ana@x.co',
        codigo: '123456',
        contrasenaNueva: 'Nueva123456',
      });
      peticion.flush(null, { status: 204, statusText: 'No Content' });
      await fixture.whenStable();
      expect(router.navigate).toHaveBeenCalledWith(['/login'], {
        queryParams: { aviso: 'restablecida' },
      });
    });

    it('informa el código incorrecto, el vencido y el error de la contraseña', async () => {
      const fixture = await enPaso2();
      const intentar = async (cuerpo: object, status: number) => {
        await escribir(fixture, 'codigo', '123456');
        await escribir(fixture, 'contrasenaNueva', 'Nueva123456');
        await escribir(fixture, 'confirmacion', 'Nueva123456');
        await enviar(fixture);
        backend.expectOne('/api/auth/contrasena/restablecer').flush(cuerpo, {
          status,
          statusText: 'x',
        });
        await fixture.whenStable();
      };
      await intentar({ intentosRestantes: 1 }, 401);
      expect(texto(fixture)).toContain('Le queda 1 intento');
      await intentar({ detail: 'vencido' }, 401);
      expect(texto(fixture)).toContain('venció o ya se usó');
      await intentar({}, 429);
      expect(texto(fixture)).toContain('Ha agotado los intentos');
      await intentar({ errores: { contrasenaNueva: 'débil' } }, 400);
      expect(texto(fixture)).toContain('débil');
      await intentar({ detail: 'Servicio caído' }, 500);
      expect(texto(fixture)).toContain('Servicio caído');
    });

    it('respeta la espera de ms01 al pedir el código', async () => {
      const fixture = TestBed.createComponent(Recuperar);
      await fixture.whenStable();
      await escribir(fixture, 'correo', 'ana@x.co');
      await enviar(fixture);
      backend
        .expectOne('/api/auth/contrasena/recuperar')
        .flush({ reintentarEn: 45 }, { status: 429, statusText: 'Too Many Requests' });
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Espere 45 s');
      expect(texto(fixture)).toContain('Recuperar contraseña');
    });

    it('permite cambiar el correo y volver al paso 1', async () => {
      const fixture = await enPaso2();
      await boton(fixture, 'Cambiar');
      expect(fixture.nativeElement.querySelector('[name="correo"]')).not.toBeNull();
    });
  });

  describe('UI-PUB-04 Estado de la cuenta en custodio', () => {
    it('sin sesión invita a iniciar sesión y volver aquí', async () => {
      const fixture = TestBed.createComponent(EstadoCuenta);
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Inicie sesión para ver');
    });

    it('con la cuenta lista lo dice sin volver a consultar', async () => {
      TestBed.inject(Sesion).iniciarConToken(tokenDePrueba());
      const fixture = TestBed.createComponent(EstadoCuenta);
      await fixture.whenStable();
      backend.expectOne('/api/usuarios/me').flush({ perfil: { cuentaBrokerEstado: 'ACTIVE' } });
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Su cuenta en el bróker está lista');
      expect(texto(fixture)).toContain('ACTIVE');
    });

    it('con cuenta activa consulta una sola vez por ciclo hasta sincronizar los datos', () => {
      vi.useFakeTimers();
      TestBed.inject(Sesion).iniciarConToken(tokenDePrueba());
      const fixture = TestBed.createComponent(EstadoCuenta);
      fixture.detectChanges();
      backend.expectOne('/api/usuarios/me').flush({
        perfil: { cuentaBrokerEstado: 'ACTIVE' },
        sincronizacionBroker: { versionDatos: 2, estado: 'PENDIENTE' },
      });
      fixture.detectChanges();
      expect(texto(fixture)).toContain(ES.sincronizacion.PENDIENTE);
      vi.advanceTimersByTime(INTERVALO_CONSULTA_MS);
      backend.expectOne('/api/usuarios/me').flush({
        perfil: { cuentaBrokerEstado: 'ACTIVE' },
        sincronizacionBroker: { versionDatos: 2, estado: 'SINCRONIZADO' },
      });
      fixture.detectChanges();
      expect(texto(fixture)).toContain('Tus datos están sincronizados');
      vi.advanceTimersByTime(INTERVALO_CONSULTA_MS * 3);
      backend.expectNone('/api/usuarios/me');
      fixture.destroy();
    });

    it('cancela la consulta pendiente al salir de la pantalla', () => {
      vi.useFakeTimers();
      TestBed.inject(Sesion).iniciarConToken(tokenDePrueba());
      const fixture = TestBed.createComponent(EstadoCuenta);
      fixture.detectChanges();
      backend.expectOne('/api/usuarios/me').flush({
        perfil: { cuentaBrokerEstado: 'ACTIVE' },
        sincronizacionBroker: { versionDatos: 2, estado: 'PENDIENTE' },
      });
      fixture.destroy();
      vi.advanceTimersByTime(INTERVALO_CONSULTA_MS * 3);
      backend.expectNone('/api/usuarios/me');
    });

    it('mientras ms05 la crea consulta cada 5 s y se detiene al quedar lista', async () => {
      vi.useFakeTimers();
      TestBed.inject(Sesion).iniciarConToken(tokenDePrueba());
      const fixture = TestBed.createComponent(EstadoCuenta);
      fixture.detectChanges();
      backend.expectOne('/api/usuarios/me').flush({ perfil: {} });
      fixture.detectChanges();
      expect(texto(fixture)).toContain('Creando su cuenta en el bróker');
      expect(texto(fixture)).toContain('Consultando de nuevo');

      vi.advanceTimersByTime(INTERVALO_CONSULTA_MS);
      backend.expectOne('/api/usuarios/me').flush({ perfil: { cuentaBrokerEstado: 'APPROVED' } });
      fixture.detectChanges();
      expect(texto(fixture)).toContain('está lista');
      vi.advanceTimersByTime(INTERVALO_CONSULTA_MS * 3);
      backend.expectNone('/api/usuarios/me');
    });

    it('deja de consultar tras dos minutos y ofrece hacerlo a mano', async () => {
      vi.useFakeTimers();
      TestBed.inject(Sesion).iniciarConToken(tokenDePrueba());
      const fixture = TestBed.createComponent(EstadoCuenta);
      fixture.detectChanges();
      for (let i = 0; i < CONSULTAS_MAXIMAS; i++) {
        backend
          .expectOne('/api/usuarios/me')
          .flush({ perfil: { cuentaBrokerEstado: 'SUBMITTED' } });
        vi.advanceTimersByTime(INTERVALO_CONSULTA_MS);
      }
      backend.expectNone('/api/usuarios/me');
      fixture.detectChanges();
      expect(texto(fixture)).toContain('El proceso continúa');
      (
        [...fixture.nativeElement.querySelectorAll('button')].find((b: Element) =>
          b.textContent?.includes('Consultar de nuevo'),
        ) as HTMLButtonElement
      ).click();
      backend.expectOne('/api/usuarios/me').flush({ perfil: { cuentaBrokerEstado: 'REJECTED' } });
      fixture.detectChanges();
      expect(texto(fixture)).toContain('no aceptó sus datos');
    });

    it('si ms01 falla, permite reintentar', async () => {
      TestBed.inject(Sesion).iniciarConToken(tokenDePrueba());
      const fixture = TestBed.createComponent(EstadoCuenta);
      await fixture.whenStable();
      backend.expectOne('/api/usuarios/me').flush(null, { status: 502, statusText: 'Bad' });
      await fixture.whenStable();
      expect(texto(fixture)).toContain('No fue posible consultar');
      await boton(fixture, 'Reintentar');
      backend.expectOne('/api/usuarios/me').flush({ perfil: { cuentaBrokerEstado: 'ACTIVE' } });
      await fixture.whenStable();
      expect(texto(fixture)).toContain('está lista');
    });
  });
});
