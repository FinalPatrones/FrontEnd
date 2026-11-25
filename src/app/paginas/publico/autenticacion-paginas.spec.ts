import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ErrorHandler } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Autenticacion } from '../../core/autenticacion';
import { Sesion } from '../../core/sesion';
import { guardarPlanPendiente, planPendiente } from '../../core/suscripciones';
import { registroDePrueba } from '../../pruebas/registro';
import { elegir as elegirCampo } from '../../pruebas/formularios';
import { tokenDePrueba } from '../../pruebas/tokens';
import { Login } from './login';
import { Mfa } from './mfa';
import { Registro, esMayorDeEdad } from './registro';
import { VerificarRegistro } from './verificar-registro';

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

/** Listas: `aud-selector` (CMP-23) o un select nativo. */
async function elegir<T>(
  fixture: ComponentFixture<T>,
  nombre: string,
  valor: string,
): Promise<void> {
  await elegirCampo(fixture, nombre, valor);
}

/** Casillas y radios; `indice` elige entre los del mismo nombre (0 = Sí, 1 = No). */
async function marcar<T>(fixture: ComponentFixture<T>, nombre: string, indice = 0): Promise<void> {
  const opciones = fixture.nativeElement.querySelectorAll(`[name="${nombre}"]`);
  (opciones[indice] as HTMLInputElement).click();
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

    it('sin 2FA entra directo, sin pasar por el código', async () => {
      const fixture = TestBed.createComponent(Login);
      fixture.componentRef.setInput('destino', '/app/portafolio');
      await fixture.whenStable();
      await escribir(fixture, 'correo', 'prueba@x.co');
      await escribir(fixture, 'contrasena', 'Secreta12345');
      await enviar(fixture);

      backend
        .expectOne('/api/auth/login')
        .flush({ accessToken: tokenDePrueba(), tokenType: 'Bearer', expiraEn: 900 });
      await fixture.whenStable();

      expect(router.navigate).not.toHaveBeenCalledWith(['/login/mfa'], expect.anything());
      expect(router.navigateByUrl).toHaveBeenCalledWith('/app/portafolio');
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

    it('con la cuenta sin verificar lleva a verificar el teléfono', async () => {
      const fixture = TestBed.createComponent(Login);
      await fixture.whenStable();
      await escribir(fixture, 'correo', 'Ana@X.co');
      await escribir(fixture, 'contrasena', 'Secreta12345');
      await enviar(fixture);

      backend
        .expectOne('/api/auth/login')
        .flush({ detail: 'Verifique su teléfono' }, { status: 403, statusText: 'Forbidden' });
      await fixture.whenStable();

      expect(router.navigate).toHaveBeenCalledWith(['/registro/verificar'], {
        queryParams: { correo: 'ana@x.co' },
      });
    });

    it('con la cuenta inactiva lo dice y no lleva a verificar', async () => {
      const fixture = TestBed.createComponent(Login);
      await fixture.whenStable();
      await escribir(fixture, 'correo', 'ana@x.co');
      await escribir(fixture, 'contrasena', 'Secreta12345');
      await enviar(fixture);
      backend
        .expectOne('/api/auth/login')
        .flush(
          { detail: 'La cuenta está inactiva; comuníquese con un administrador' },
          { status: 403, statusText: 'Forbidden' },
        );
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Su cuenta está inactiva');
      expect(router.navigate).not.toHaveBeenCalled();
    });

    it('con el login bloqueado dice cuánto esperar', async () => {
      const fixture = TestBed.createComponent(Login);
      await fixture.whenStable();
      await escribir(fixture, 'correo', 'ana@x.co');
      await escribir(fixture, 'contrasena', 'mala');
      await enviar(fixture);
      backend
        .expectOne('/api/auth/login')
        .flush(
          { detail: 'Bloqueado', reintentarEn: 840 },
          { status: 429, statusText: 'Too Many Requests' },
        );
      await fixture.whenStable();
      expect(texto(fixture)).toContain('en 14 min');
    });

    it('muestra el aviso al volver de cerrar sesión o cambiar la contraseña', async () => {
      const fixture = TestBed.createComponent(Login);
      fixture.componentRef.setInput('aviso', 'contrasena');
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Ha cambiado su contraseña');
      fixture.componentRef.setInput('aviso', 'desconocido');
      await fixture.whenStable();
      expect(texto(fixture)).not.toContain('Cambiaste');
    });

    it('avisa que la cuenta se creó al venir del registro', async () => {
      const fixture = TestBed.createComponent(Login);
      fixture.componentRef.setInput('registrado', '1');
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Su cuenta ha sido verificada');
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

    it('dice "por correo a" cuando el código va al correo', async () => {
      const autenticacion = TestBed.inject(Autenticacion);
      autenticacion.iniciarSesion('ana@x.co', 'Secreta12345').subscribe();
      backend
        .expectOne('/api/auth/login')
        .flush({ canal: 'correo', destino: 'an***@x.co', expiraEn: 300 });
      const fixture = TestBed.createComponent(Mfa);
      await fixture.whenStable();

      expect(texto(fixture)).toContain('por correo a an***@x.co');
      expect(texto(fixture)).not.toContain('sandbox');
    });

    it('pide esperar 60 s antes de reenviar y luego reenvía el código', async () => {
      const fixture = await conDesafio();
      expect(texto(fixture)).toMatch(/Puede solicitar otro en \d+ s/);

      const ahora = Date.now();
      vi.spyOn(Date, 'now').mockReturnValue(ahora + 61_000);
      (fixture.componentInstance as unknown as { ahora: { set(v: number): void } }).ahora.set(
        ahora + 61_000,
      );
      await fixture.whenStable();
      const boton = [...fixture.nativeElement.querySelectorAll('button')].find((b: Element) =>
        b.textContent?.includes('Enviar un código nuevo'),
      ) as HTMLButtonElement;
      boton.click();
      const peticion = backend.expectOne('/api/auth/mfa/reenviar');
      expect(peticion.request.body).toEqual({ correo: 'ana@x.co' });
      peticion.flush(null, { status: 202, statusText: 'Accepted' });
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Le enviamos un código nuevo');
      expect(texto(fixture)).toMatch(/Puede solicitar otro en/);
      vi.restoreAllMocks();
    });

    it('si ms01 pide esperar más, lo respeta', async () => {
      const fixture = await conDesafio();
      const ahora = Date.now();
      (fixture.componentInstance as unknown as { ahora: { set(v: number): void } }).ahora.set(
        ahora + 61_000,
      );
      await fixture.whenStable();
      const boton = [...fixture.nativeElement.querySelectorAll('button')].find((b: Element) =>
        b.textContent?.includes('Enviar un código nuevo'),
      ) as HTMLButtonElement;
      boton.click();
      backend
        .expectOne('/api/auth/mfa/reenviar')
        .flush({ reintentarEn: 30 }, { status: 429, statusText: 'Too Many Requests' });
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Espere 30 s');
    });

    it('un Enter durante la verificación o mientras se navega no vuelve a verificar', async () => {
      const errores = vi.spyOn(TestBed.inject(ErrorHandler), 'handleError');
      const fixture = await conDesafio();
      const otp = fixture.nativeElement.querySelector('aud-codigo-otp input') as HTMLInputElement;
      otp.value = '123456';
      otp.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      // El sexto dígito ya envió; el Enter con la petición en vuelo no envía otra.
      await enviar(fixture);
      const peticion = backend.expectOne('/api/auth/mfa/verificar');
      peticion.flush({ accessToken: tokenDePrueba(), tokenType: 'Bearer', expiraEn: 900 });
      await fixture.whenStable();
      expect(router.navigateByUrl).toHaveBeenCalledTimes(1);

      // Ya con sesión, mientras se descarga la pantalla siguiente: otro Enter.
      await enviar(fixture);
      backend.expectNone('/api/auth/mfa/verificar');
      const boton = fixture.nativeElement.querySelector('button[type=submit]') as HTMLButtonElement;
      expect(boton.disabled).toBe(true);
      expect(texto(fixture)).not.toContain('venció');
      // Antes se lanzaba "No hay un inicio de sesión en curso" y la pantalla quedaba colgada.
      expect(errores).not.toHaveBeenCalled();
    });

    it('si no se puede cargar la pantalla siguiente, la carga completa', async () => {
      vi.mocked(router.navigateByUrl).mockRejectedValueOnce(new Error('ChunkLoadError'));
      const fixture = await conDesafio();
      const cargar = vi
        .spyOn(
          fixture.componentInstance as unknown as { cargarCompleta(r: string): void },
          'cargarCompleta',
        )
        .mockImplementation(() => undefined);
      const otp = fixture.nativeElement.querySelector('aud-codigo-otp input') as HTMLInputElement;
      otp.value = '123456';
      otp.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      backend
        .expectOne('/api/auth/mfa/verificar')
        .flush({ accessToken: tokenDePrueba(), tokenType: 'Bearer', expiraEn: 900 });
      await fixture.whenStable();
      await new Promise((r) => setTimeout(r));
      expect(cargar).toHaveBeenCalledWith(expect.stringMatching(/^\/app/));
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

    it('al llenar la sexta casilla verifica solo, sin pulsar el botón', async () => {
      const fixture = await conDesafio();
      const casillas = fixture.nativeElement.querySelectorAll('.otp__casilla');
      expect(casillas.length).toBe(6);

      await escribir(fixture, 'codigo', '12345');
      backend.expectNone('/api/auth/mfa/verificar');
      await escribir(fixture, 'codigo', '12a3456');
      expect(texto(fixture)).toContain('123456');

      backend
        .expectOne('/api/auth/mfa/verificar')
        .flush({ accessToken: tokenDePrueba(), tokenType: 'Bearer', expiraEn: 900 });
      await fixture.whenStable();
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

      expect(texto(fixture)).toContain('Le queda 1 intento');
    });

    it('al agotar los intentos bloquea y pide volver a iniciar sesión', async () => {
      const fixture = await conDesafio();
      await escribir(fixture, 'codigo', '000000');
      await enviar(fixture);

      backend
        .expectOne('/api/auth/mfa/verificar')
        .flush({ detail: 'Agotados' }, { status: 429, statusText: 'Too Many' });
      await fixture.whenStable();

      expect(texto(fixture)).toContain('Ha agotado los intentos');
      expect(fixture.nativeElement.querySelector('form')).toBeNull();
      expect(TestBed.inject(Autenticacion).desafio()).toBeNull();
    });
  });

  describe('UI-PUB-02 Registro', () => {
    async function paso1(fixture: ComponentFixture<Registro>, contrasena = 'Secreta12345') {
      await escribir(fixture, 'nombre', 'Ana');
      await escribir(fixture, 'apellido', 'Pérez');
      await escribir(fixture, 'correo', 'Ana@X.co');
      await escribir(fixture, 'telefono', '+573001234567');
      await escribir(fixture, 'contrasena', contrasena);
      await escribir(fixture, 'confirmacion', contrasena);
    }

    async function paso2(fixture: ComponentFixture<Registro>, nacimiento = '1998-04-12') {
      await elegir(fixture, 'tipoDocumento', 'CC');
      await escribir(fixture, 'numeroDocumento', '1012345678');
      await escribir(fixture, 'fechaNacimiento', nacimiento);
      await escribir(fixture, 'linea', 'Calle 40 # 8-50');
      await escribir(fixture, 'ciudad', 'Bogotá');
      await escribir(fixture, 'departamento', 'Cundinamarca');
      await escribir(fixture, 'codigoPostal', '110231');
    }

    async function paso3(fixture: ComponentFixture<Registro>, responderTodo = true) {
      await marcar(fixture, 'origen-EMPLEO');
      for (const d of ['personaControl', 'afiliadoBolsaFinra', 'politicamenteExpuesto']) {
        await marcar(fixture, `declaracion-${d}`, 1);
      }
      if (responderTodo) {
        await marcar(fixture, 'declaracion-familiarExpuesto', 1);
      }
      await marcar(fixture, 'sector-TECNOLOGIA');
    }

    /** Llena y avanza hasta el paso 4 (acuerdo). */
    async function hastaElAcuerdo() {
      const fixture = TestBed.createComponent(Registro);
      await fixture.whenStable();
      await paso1(fixture);
      await enviar(fixture);
      await paso2(fixture);
      await enviar(fixture);
      await paso3(fixture);
      await enviar(fixture);
      return fixture;
    }

    async function completo() {
      const fixture = await hastaElAcuerdo();
      await marcar(fixture, 'aceptaAcuerdoCliente');
      await marcar(fixture, 'autorizaTratamientoDatos');
      await enviar(fixture);
      return fixture;
    }

    it('valida el paso 1 con las reglas de ms01 sin avanzar ni llamar al backend', async () => {
      const fixture = TestBed.createComponent(Registro);
      await fixture.whenStable();
      // Con el +57 automático faltan dígitos: 300 123 no es un celular de Colombia.
      await escribir(fixture, 'telefono', '300123');
      await escribir(fixture, 'contrasena', 'corta');
      await enviar(fixture);

      expect(texto(fixture)).toContain('le faltan o le sobran dígitos');
      expect(texto(fixture)).toContain('entre 10 y 72 caracteres');
      expect(fixture.nativeElement.querySelector('[name="nombre"]')).not.toBeNull();
      backend.expectNone('/api/auth/registro');
    });

    it('detecta contraseñas que no coinciden', async () => {
      const fixture = TestBed.createComponent(Registro);
      await fixture.whenStable();
      await paso1(fixture);
      await escribir(fixture, 'confirmacion', 'Otra123456789');
      await enviar(fixture);

      expect(texto(fixture)).toContain('no coinciden');
    });

    it('exige ser mayor de edad en el paso 2', async () => {
      const fixture = TestBed.createComponent(Registro);
      await fixture.whenStable();
      await paso1(fixture);
      await enviar(fixture);
      const hoy = new Date();
      const menor = `${hoy.getFullYear() - 17}-01-01`;
      await paso2(fixture, menor);
      await enviar(fixture);

      expect(texto(fixture)).toContain('al menos 18 años');
      expect(fixture.nativeElement.querySelector('[name="fechaNacimiento"]')).not.toBeNull();
    });

    it('exige responder las cuatro declaraciones y elegir un sector', async () => {
      const fixture = TestBed.createComponent(Registro);
      await fixture.whenStable();
      await paso1(fixture);
      await enviar(fixture);
      await paso2(fixture);
      await enviar(fixture);
      await paso3(fixture, false);
      await marcar(fixture, 'sector-TECNOLOGIA'); // la desmarca
      await enviar(fixture);

      expect(texto(fixture)).toContain('Responda sí o no.');
      expect(texto(fixture)).toContain('al menos un sector');
      backend.expectNone('/api/auth/registro');
    });

    it('exige aceptar el acuerdo de cliente', async () => {
      const fixture = await hastaElAcuerdo();
      expect(texto(fixture)).toContain('acuerdo de cliente');
      await enviar(fixture);

      expect(texto(fixture)).toContain('autorizar el tratamiento de sus datos personales');
      backend.expectNone('/api/auth/registro');
    });

    it('exige autorizar el tratamiento de datos personales', async () => {
      const fixture = await hastaElAcuerdo();
      await marcar(fixture, 'aceptaAcuerdoCliente');
      await enviar(fixture);

      expect(texto(fixture)).toContain('Habeas Data');
      backend.expectNone('/api/auth/registro');
    });

    it('Atrás conserva lo escrito', async () => {
      const fixture = TestBed.createComponent(Registro);
      await fixture.whenStable();
      await paso1(fixture);
      await enviar(fixture);
      // "Atrás" (las listas del formulario también son botones de tipo button).
      [...fixture.nativeElement.querySelectorAll('button[type="button"]')]
        .find((b: HTMLButtonElement) => b.textContent!.includes('Atrás'))!
        .click();
      await fixture.whenStable();

      const nombre = fixture.nativeElement.querySelector('[name="nombre"]') as HTMLInputElement;
      expect(nombre.value).toBe('Ana');
    });

    it('envía el contrato completo de ms01 y pasa a verificar el teléfono', async () => {
      await completo();

      const peticion = backend.expectOne('/api/auth/registro');
      expect(peticion.request.body).toEqual(registroDePrueba());
      peticion.flush(
        {
          id: 'x',
          estado: 'PENDIENTE_VERIFICACION',
          verificacion: {
            canal: 'whatsapp',
            destino: '+57******4567',
            expiraEn: 300,
            enviado: true,
          },
        },
        { status: 201, statusText: 'Created' },
      );
      await Promise.resolve();

      expect(router.navigate).toHaveBeenCalledWith(['/registro/verificar']);
      expect(TestBed.inject(Autenticacion).verificacion()?.correo).toBe('ana@x.co');
    });

    it('guarda el plan Premium elegido para pagarlo después de iniciar sesión', async () => {
      guardarPlanPendiente(null);
      const fixture = await hastaElAcuerdo();
      expect(texto(fixture)).toContain('Elija su plan');
      await marcar(fixture, 'plan', 2);
      expect(texto(fixture)).toContain('No se cobra nada ahora');
      await marcar(fixture, 'aceptaAcuerdoCliente');
      await marcar(fixture, 'autorizaTratamientoDatos');
      await enviar(fixture);

      const peticion = backend.expectOne('/api/auth/registro');
      // El plan no viaja a ms01: se paga en ms11 con sesión.
      expect(peticion.request.body).toEqual(registroDePrueba());
      peticion.flush(
        { id: 'x', estado: 'PENDIENTE_VERIFICACION' },
        { status: 201, statusText: 'Created' },
      );
      await Promise.resolve();
      expect(planPendiente()).toBe('plan_anual');
      guardarPlanPendiente(null);
    });

    it('con el plan básico no deja nada pendiente', async () => {
      guardarPlanPendiente('plan_mensual');
      await completo();
      backend
        .expectOne('/api/auth/registro')
        .flush(
          { id: 'x', estado: 'PENDIENTE_VERIFICACION' },
          { status: 201, statusText: 'Created' },
        );
      await Promise.resolve();
      expect(planPendiente()).toBeNull();
    });

    it('lleva al paso del primer campo que rechazó ms01', async () => {
      const fixture = await completo();
      backend.expectOne('/api/auth/registro').flush(
        {
          detail: 'Datos inválidos',
          errores: { 'identificacion.numeroDocumento': 'documento no permitido' },
        },
        { status: 400, statusText: 'Bad' },
      );
      await fixture.whenStable();

      expect(texto(fixture)).toContain('documento no permitido');
      expect(fixture.nativeElement.querySelector('[name="numeroDocumento"]')).not.toBeNull();
    });

    it('explica el documento repetido y vuelve al paso 2', async () => {
      const fixture = await completo();
      backend
        .expectOne('/api/auth/registro')
        .flush(
          { detail: 'Ya existe una cuenta con ese documento de identidad' },
          { status: 409, statusText: 'Conflict' },
        );
      await fixture.whenStable();

      expect(texto(fixture)).toContain('Ya existe una cuenta con ese documento');
      expect(fixture.nativeElement.querySelector('[name="numeroDocumento"]')).not.toBeNull();
    });

    it('explica el correo repetido y vuelve al paso 1', async () => {
      const fixture = await completo();
      backend
        .expectOne('/api/auth/registro')
        .flush(
          { detail: 'Ya existe un usuario con ese correo' },
          { status: 409, statusText: 'Conflict' },
        );
      await fixture.whenStable();

      expect(texto(fixture)).toContain('Ya existe una cuenta con ese correo');
      expect(fixture.nativeElement.querySelector('[name="correo"]')).not.toBeNull();
    });

    it('calcula la mayoría de edad hasta el día', () => {
      const hoy = new Date(2026, 9, 27);
      expect(esMayorDeEdad('2008-10-27', hoy)).toBe(true);
      expect(esMayorDeEdad('2008-10-28', hoy)).toBe(false);
      expect(esMayorDeEdad('no-es-fecha', hoy)).toBe(false);
    });
  });

  describe('UI-PUB-03 Verificar el teléfono', () => {
    async function trasRegistro(enviado = true) {
      const autenticacion = TestBed.inject(Autenticacion);
      autenticacion.registrar(registroDePrueba()).subscribe();
      backend.expectOne('/api/auth/registro').flush({
        verificacion: { canal: 'whatsapp', destino: '+57******4567', expiraEn: 300, enviado },
      });
      const fixture = TestBed.createComponent(VerificarRegistro);
      await fixture.whenStable();
      return fixture;
    }

    it('muestra a dónde se envió el código y cuánto le queda', async () => {
      const fixture = await trasRegistro();
      expect(texto(fixture)).toContain('WhatsApp');
      expect(texto(fixture)).toContain('+57******4567');
      expect(texto(fixture)).toMatch(/Vence en [45]:\d\d/);
    });

    it('con el canal correo pide verificar el correo, sin aviso del sandbox', async () => {
      const autenticacion = TestBed.inject(Autenticacion);
      autenticacion.registrar(registroDePrueba()).subscribe();
      backend.expectOne('/api/auth/registro').flush({
        verificacion: { canal: 'correo', destino: 'an***@x.co', expiraEn: 300, enviado: true },
      });
      const fixture = TestBed.createComponent(VerificarRegistro);
      await fixture.whenStable();

      expect(texto(fixture)).toContain('Verifique su correo');
      expect(texto(fixture)).toContain('por correo a an***@x.co');
      expect(texto(fixture)).not.toContain('sandbox');
    });

    it('con WhatsApp pide verificar el teléfono', async () => {
      const fixture = await trasRegistro();
      expect(texto(fixture)).toContain('Verifique su teléfono');
      expect(texto(fixture)).toContain('sandbox');
    });

    it('si ms08 no envió el código lo dice', async () => {
      const fixture = await trasRegistro(false);
      expect(texto(fixture)).toContain('no pudimos enviar el código');
    });

    it('con el código correcto activa la cuenta y lleva al login', async () => {
      const fixture = await trasRegistro();
      await escribir(fixture, 'codigo', '123456');
      await enviar(fixture);

      const peticion = backend.expectOne('/api/auth/registro/verificar');
      expect(peticion.request.body).toEqual({ correo: 'ana@x.co', codigo: '123456' });
      peticion.flush({ estado: 'ACTIVO' });
      await fixture.whenStable();

      expect(router.navigate).toHaveBeenCalledWith(['/login'], {
        queryParams: { registrado: '1', destino: '/registro/estado' },
      });
    });

    it('informa los intentos restantes', async () => {
      const fixture = await trasRegistro();
      await escribir(fixture, 'codigo', '000000');
      await enviar(fixture);
      backend
        .expectOne('/api/auth/registro/verificar')
        .flush(
          { detail: 'Código incorrecto', intentosRestantes: 2 },
          { status: 401, statusText: 'Unauthorized' },
        );
      await fixture.whenStable();

      expect(texto(fixture)).toContain('Le quedan 2 intentos');
    });

    it('con el código vencido o los intentos agotados pide uno nuevo', async () => {
      const fixture = await trasRegistro();
      await escribir(fixture, 'codigo', '000000');
      await enviar(fixture);
      backend
        .expectOne('/api/auth/registro/verificar')
        .flush({ detail: 'Vencido' }, { status: 401, statusText: 'Unauthorized' });
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Solicite uno nuevo');

      await escribir(fixture, 'codigo', '000000');
      await enviar(fixture);
      backend
        .expectOne('/api/auth/registro/verificar')
        .flush({ detail: 'Agotados' }, { status: 429, statusText: 'Too Many' });
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Ha agotado los intentos');
    });

    it('reenvía el código y avisa sin revelar si la cuenta existe', async () => {
      const fixture = await trasRegistro(false);
      (fixture.nativeElement.querySelector('button.enlace') as HTMLButtonElement).click();
      await fixture.whenStable();
      backend
        .expectOne('/api/auth/registro/reenviar')
        .flush(null, { status: 202, statusText: 'Accepted' });
      await fixture.whenStable();

      expect(texto(fixture)).toContain('le enviaremos un código nuevo');
    });

    it('explica el límite de reenvíos', async () => {
      const fixture = await trasRegistro();
      (fixture.nativeElement.querySelector('button.enlace') as HTMLButtonElement).click();
      await fixture.whenStable();
      backend
        .expectOne('/api/auth/registro/reenviar')
        .flush({ detail: 'Límite' }, { status: 429, statusText: 'Too Many' });
      await fixture.whenStable();

      expect(texto(fixture)).toContain('Espere unos minutos');
    });

    it('sin registro previo pide el correo y envía un código', async () => {
      const fixture = TestBed.createComponent(VerificarRegistro);
      await fixture.whenStable();
      await escribir(fixture, 'correoVerificacion', 'Ana@X.co');
      await enviar(fixture);

      const peticion = backend.expectOne('/api/auth/registro/reenviar');
      expect(peticion.request.body).toEqual({ correo: 'ana@x.co' });
      peticion.flush(null, { status: 202, statusText: 'Accepted' });
      await fixture.whenStable();

      expect(fixture.nativeElement.querySelector('[name="codigo"]')).not.toBeNull();
    });

    it('desde el login (?correo=) ofrece pedir el código de esa cuenta', async () => {
      const fixture = TestBed.createComponent(VerificarRegistro);
      fixture.componentRef.setInput('correo', 'ana@x.co');
      await fixture.whenStable();

      expect(texto(fixture)).toContain('ana@x.co');
      expect(texto(fixture)).toContain('no está verificada');
    });
  });
});
