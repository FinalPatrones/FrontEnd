import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Autenticacion } from '../../core/autenticacion';
import { Sesion } from '../../core/sesion';
import { tokenDePrueba } from '../../pruebas/tokens';
import { Login } from './login';
import { Mfa } from './mfa';
import { Registro } from './registro';

async function escribir<T>(
  fixture: ComponentFixture<T>,
  nombre: string,
  valor: string | boolean,
): Promise<void> {
  const input = fixture.nativeElement.querySelector(`[name="${nombre}"]`) as HTMLInputElement;
  if (typeof valor === 'boolean') {
    input.checked = valor;
    input.dispatchEvent(new Event('change'));
  } else {
    input.value = valor;
    input.dispatchEvent(new Event('input'));
  }
  await fixture.whenStable();
}

async function enviar<T>(fixture: ComponentFixture<T>): Promise<void> {
  (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
    new Event('submit'),
  );
  await fixture.whenStable();
}

const texto = <T>(fixture: ComponentFixture<T>) =>
  (fixture.nativeElement as HTMLElement).textContent ?? '';

describe('Páginas de autenticación', () => {
  let backend: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  afterEach(() => backend.verify());

  describe('UI-PUB-05 Login', () => {
    it('envía las credenciales y pasa al MFA conservando el destino', async () => {
      const fixture = TestBed.createComponent(Login);
      fixture.componentRef.setInput('destino', '/app/portafolio');
      await fixture.whenStable();
      await escribir(fixture, 'correo', 'ana@x.co');
      await escribir(fixture, 'contrasena', 'Secreta12345');
      await enviar(fixture);

      backend
        .expectOne('/api/auth/login')
        .flush({ canal: 'whatsapp', destino: '+57******4567', expiraEn: 300 });
      await fixture.whenStable();

      expect(router.navigate).toHaveBeenCalledWith(['/login/mfa'], {
        queryParams: { destino: '/app/portafolio' },
      });
    });

    it('muestra el error genérico de credenciales', async () => {
      const fixture = TestBed.createComponent(Login);
      await fixture.whenStable();
      await escribir(fixture, 'correo', 'ana@x.co');
      await escribir(fixture, 'contrasena', 'mala');
      await enviar(fixture);

      backend
        .expectOne('/api/auth/login')
        .flush(
          { detail: 'Correo o contraseña incorrectos' },
          { status: 401, statusText: 'Unauthorized' },
        );
      await fixture.whenStable();

      expect(texto(fixture)).toContain('Correo o contraseña incorrectos');
      expect(router.navigate).not.toHaveBeenCalled();
    });

    it('avisa que la cuenta se creó al venir del registro', async () => {
      const fixture = TestBed.createComponent(Login);
      fixture.componentRef.setInput('registrado', '1');
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Tu cuenta quedó creada');
    });
  });

  describe('UI-PUB-06 MFA', () => {
    async function conDesafio() {
      const autenticacion = TestBed.inject(Autenticacion);
      autenticacion.iniciarSesion('ana@x.co', 'Secreta12345').subscribe();
      backend
        .expectOne('/api/auth/login')
        .flush({ canal: 'whatsapp', destino: '+57******4567', expiraEn: 300 });
      const fixture = TestBed.createComponent(Mfa);
      await fixture.whenStable();
      return fixture;
    }

    it('sin paso 1 vuelve al login', async () => {
      const fixture = TestBed.createComponent(Mfa);
      await fixture.whenStable();
      expect(router.navigate).toHaveBeenCalledWith(['/login'], {
        queryParams: { destino: undefined },
      });
    });

    it('muestra el canal, el destino enmascarado y el tiempo', async () => {
      const fixture = await conDesafio();
      expect(texto(fixture)).toContain('WhatsApp');
      expect(texto(fixture)).toContain('+57******4567');
      expect(texto(fixture)).toMatch(/Vence en [45]:\d\d/);
    });

    it('con el código correcto inicia sesión y entra a la división', async () => {
      const fixture = await conDesafio();
      await escribir(fixture, 'codigo', '123456');
      await enviar(fixture);

      backend
        .expectOne('/api/auth/mfa/verificar')
        .flush({ accessToken: tokenDePrueba(), tokenType: 'Bearer', expiraEn: 900 });
      await fixture.whenStable();

      expect(TestBed.inject(Sesion).activa()).toBe(true);
      expect(router.navigateByUrl).toHaveBeenCalledWith('/app/inicio');
    });

    it('informa los intentos restantes', async () => {
      const fixture = await conDesafio();
      await escribir(fixture, 'codigo', '000000');
      await enviar(fixture);

      backend
        .expectOne('/api/auth/mfa/verificar')
        .flush(
          { detail: 'Código incorrecto', intentosRestantes: 1 },
          { status: 401, statusText: 'Unauthorized' },
        );
      await fixture.whenStable();

      expect(texto(fixture)).toContain('Te queda 1 intento');
    });

    it('al agotar los intentos bloquea y pide volver a iniciar sesión', async () => {
      const fixture = await conDesafio();
      await escribir(fixture, 'codigo', '000000');
      await enviar(fixture);

      backend
        .expectOne('/api/auth/mfa/verificar')
        .flush({ detail: 'Agotados' }, { status: 429, statusText: 'Too Many' });
      await fixture.whenStable();

      expect(texto(fixture)).toContain('Agotaste los intentos');
      expect(fixture.nativeElement.querySelector('form')).toBeNull();
      expect(TestBed.inject(Autenticacion).desafio()).toBeNull();
    });
  });

  describe('UI-PUB-02 Registro', () => {
    async function llenar(fixture: ComponentFixture<Registro>, contrasena = 'Secreta12345') {
      await escribir(fixture, 'nombre', 'Ana');
      await escribir(fixture, 'apellido', 'Pérez');
      await escribir(fixture, 'correo', 'Ana@X.co');
      await escribir(fixture, 'telefono', '+573001234567');
      await escribir(fixture, 'contrasena', contrasena);
      await escribir(fixture, 'confirmacion', contrasena);
      await escribir(fixture, 'terminos', true);
    }

    it('valida en el cliente con las reglas de ms01 sin llamar al backend', async () => {
      const fixture = TestBed.createComponent(Registro);
      await fixture.whenStable();
      await escribir(fixture, 'telefono', '3001234567');
      await escribir(fixture, 'contrasena', 'corta');
      await enviar(fixture);

      expect(texto(fixture)).toContain('formato internacional');
      expect(texto(fixture)).toContain('entre 10 y 72 caracteres');
      expect(texto(fixture)).toContain('aceptar los términos');
      backend.expectNone('/api/auth/registro');
    });

    it('registra y lleva al login', async () => {
      const fixture = TestBed.createComponent(Registro);
      await fixture.whenStable();
      await llenar(fixture);
      await enviar(fixture);

      const peticion = backend.expectOne('/api/auth/registro');
      expect(peticion.request.body).toEqual({
        nombre: 'Ana',
        apellido: 'Pérez',
        correo: 'ana@x.co',
        telefono: '+573001234567',
        contrasena: 'Secreta12345',
      });
      peticion.flush({ id: 'x' }, { status: 201, statusText: 'Created' });
      await fixture.whenStable();

      expect(router.navigate).toHaveBeenCalledWith(['/login'], {
        queryParams: { registrado: '1' },
      });
    });

    it('explica el correo repetido', async () => {
      const fixture = TestBed.createComponent(Registro);
      await fixture.whenStable();
      await llenar(fixture);
      await enviar(fixture);

      backend
        .expectOne('/api/auth/registro')
        .flush({ detail: 'Ya existe' }, { status: 409, statusText: 'Conflict' });
      await fixture.whenStable();

      expect(texto(fixture)).toContain('Ya existe una cuenta con ese correo');
    });

    it('muestra los errores por campo que devuelve ms01', async () => {
      const fixture = TestBed.createComponent(Registro);
      await fixture.whenStable();
      await llenar(fixture);
      await enviar(fixture);

      backend
        .expectOne('/api/auth/registro')
        .flush(
          { detail: 'Datos inválidos', errores: { correo: 'correo no permitido' } },
          { status: 400, statusText: 'Bad' },
        );
      await fixture.whenStable();

      expect(texto(fixture)).toContain('correo no permitido');
    });

    it('detecta contraseñas que no coinciden', async () => {
      const fixture = TestBed.createComponent(Registro);
      await fixture.whenStable();
      await llenar(fixture);
      await escribir(fixture, 'confirmacion', 'Otra123456789');
      await enviar(fixture);

      expect(texto(fixture)).toContain('no coinciden');
      backend.expectNone('/api/auth/registro');
    });
  });
});
