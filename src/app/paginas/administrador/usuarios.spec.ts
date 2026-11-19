import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { UsuarioAdmin } from '../../core/administracion';
import { Restriccion } from '../../core/cumplimiento';
import { Sesion } from '../../core/sesion';
import {
  boton,
  elegirFecha,
  elegirOpcion,
  enviar,
  escribir,
  marcar,
  quinceDelMesSiguiente,
  texto,
} from '../../pruebas/formularios';
import { tokenDePrueba } from '../../pruebas/tokens';
import { NuevoUsuario, fechaFutura } from './nuevo-usuario';
import { ESPERA_ESTADO_MS, UsuariosAdministrador } from './usuarios';

const usuario = (extra: Partial<UsuarioAdmin> = {}): UsuarioAdmin => ({
  id: 'u2',
  correo: 'camila@x.co',
  nombre: 'Camila',
  apellido: 'Díaz',
  telefono: '+573001112233',
  roles: ['OFICIAL_CUMPLIMIENTO'],
  estado: 'ACTIVO',
  creadoEn: '2026-10-30T12:00:00Z',
  ...extra,
});

const restriccion = (extra: Partial<Restriccion> = {}): Restriccion => ({
  id: 'r1',
  usuarioId: 'u2',
  origen: 'MANUAL',
  motivo: 'Volumen atípico en 10 minutos',
  horas: 6,
  restringidaPor: 'yo',
  restringidaEn: '2026-11-12T15:00:00.000000Z',
  venceEn: '2026-11-12T21:00:00.000000Z',
  vencida: false,
  vigente: true,
  eventoRestriccion: 'e1',
  levantadaEn: null,
  levantadaPor: null,
  motivoLevantamiento: null,
  eventoLevantamiento: null,
  ...extra,
});

const inversionista = (extra: Partial<UsuarioAdmin> = {}) =>
  usuario({ roles: ['INVERSIONISTA'], ...extra });

const pagina = (contenido: UsuarioAdmin[], total = contenido.length, numero = 0) => ({
  contenido,
  pagina: numero,
  tamano: 20,
  total,
});

describe('UI-ADM-02 Usuarios internos y roles', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(Sesion).iniciarConToken(tokenDePrueba({ sub: 'yo', roles: ['ADMINISTRADOR'] }));
  });

  afterEach(() => {
    backend.verify();
    vi.useRealTimers();
  });

  const lista = () =>
    backend.expectOne((r) => r.url === '/api/admin/usuarios' && r.method === 'GET');

  async function abrir(contenido = [usuario()], total?: number) {
    const fixture = TestBed.createComponent(UsuariosAdministrador);
    await fixture.whenStable();
    lista().flush(pagina(contenido, total));
    await fixture.whenStable();
    return fixture;
  }

  it('lista los usuarios de ms01 con su rol, su estado y el propio marcado', async () => {
    const fixture = await abrir([
      usuario(),
      usuario({ id: 'yo', nombre: 'Admin', roles: ['ADMINISTRADOR'] }),
      usuario({
        id: 'u3',
        nombre: 'Pedro',
        estado: 'PENDIENTE_VERIFICACION',
        roles: ['INVERSIONISTA'],
      }),
    ]);
    expect(texto(fixture)).toContain('Camila Díaz');
    expect(texto(fixture)).toContain('Oficial de cumplimiento');
    expect(texto(fixture)).toContain('(cuenta actual)');
    expect(texto(fixture)).toContain('Sin verificar');
    expect(texto(fixture)).toContain('1–3 de 3');
  });

  it('filtra por rol y estado desde la primera página', async () => {
    const fixture = await abrir();
    await elegirOpcion(fixture, 'filtro-rol', 'Comisionista');
    const porRol = lista();
    expect(porRol.request.params.get('rol')).toBe('COMISIONISTA');
    expect(porRol.request.params.get('pagina')).toBe('0');
    porRol.flush(pagina([]));
    await fixture.whenStable();
    expect(texto(fixture)).toContain('No hay usuarios con esos filtros');

    await elegirOpcion(fixture, 'filtro-estado', 'Inactivo');
    expect(lista().request.params.get('estado')).toBe('INACTIVO');
  });

  it('busca por texto cuando se deja de escribir', async () => {
    const fixture = await abrir();
    vi.useFakeTimers();
    const input = fixture.nativeElement.querySelector('#filtro-texto') as HTMLInputElement;
    input.value = 'cam';
    input.dispatchEvent(new Event('input'));
    backend.expectNone((r) => r.url === '/api/admin/usuarios');
    vi.advanceTimersByTime(300);
    expect(lista().request.params.get('texto')).toBe('cam');
  });

  it('pagina hacia adelante y atrás', async () => {
    const fixture = await abrir([usuario()], 45);
    await boton(fixture, 'Siguiente');
    const segunda = lista();
    expect(segunda.request.params.get('pagina')).toBe('1');
    segunda.flush(pagina([usuario()], 45, 1));
    await fixture.whenStable();
    expect(texto(fixture)).toContain('21–21 de 45');
    await boton(fixture, 'Anterior');
    expect(lista().request.params.get('pagina')).toBe('0');
  });

  it('un 403 dice que ya no es administrador', async () => {
    const fixture = TestBed.createComponent(UsuariosAdministrador);
    await fixture.whenStable();
    lista().flush({ detail: 'x' }, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    expect(texto(fixture)).toContain('ya no tiene el rol de administrador');
  });

  it('cambia los roles a comisionista con su certificación', async () => {
    const fixture = await abrir();
    await boton(fixture, 'Cambiar rol');
    await marcar(fixture, 'editar-OFICIAL_CUMPLIMIENTO');
    await marcar(fixture, 'editar-COMISIONISTA');
    // Sin certificación no envía y dice qué falta en cada campo.
    await enviar(fixture, 0);
    expect(texto(fixture)).toContain('El número de certificación tiene de 4 a 40');
    expect(texto(fixture)).toContain('Elija una fecha de vigencia posterior a hoy');
    const vigencia = quinceDelMesSiguiente();
    await escribir(fixture, 'cert-numero', 'amv-2026-0001');
    await escribir(fixture, 'cert-entidad', 'AMV');
    await elegirFecha(fixture, 'cert-vigencia', vigencia);
    await enviar(fixture, 0);
    const peticion = backend.expectOne('/api/admin/usuarios/u2/roles');
    expect(peticion.request.body).toEqual({
      roles: ['COMISIONISTA'],
      certificacion: { numero: 'AMV-2026-0001', entidad: 'AMV', vigenteHasta: vigencia },
    });
    peticion.flush(usuario({ roles: ['COMISIONISTA'] }));
    await fixture.whenStable();
    lista().flush(pagina([usuario({ roles: ['COMISIONISTA'] })]));
    await fixture.whenStable();
    expect(texto(fixture)).toContain('Actualizamos los roles de Camila');
  });

  it('al editar un comisionista trae su certificación y conserva INVERSIONISTA', async () => {
    const fixture = await abrir([usuario({ roles: ['COMISIONISTA', 'INVERSIONISTA'] })]);
    await boton(fixture, 'Cambiar rol');
    backend.expectOne('/api/admin/usuarios/u2').flush(
      usuario({
        roles: ['COMISIONISTA', 'INVERSIONISTA'],
        certificacion: { numero: 'AMV-9999', entidad: 'AMV', vigenteHasta: '2099-01-01' },
      }),
    );
    await fixture.whenStable();
    expect(texto(fixture)).toContain('nace con el registro');
    await enviar(fixture, 0);
    const peticion = backend.expectOne('/api/admin/usuarios/u2/roles');
    expect(peticion.request.body.roles).toEqual(['INVERSIONISTA', 'COMISIONISTA']);
    expect(peticion.request.body.certificacion.numero).toBe('AMV-9999');
    peticion.flush(
      { detail: 'No se puede quitar el rol al último administrador' },
      { status: 409, statusText: 'Conflict' },
    );
    await fixture.whenStable();
    expect(texto(fixture)).toContain('último administrador');
  });

  it('desactiva con motivo y avisa', async () => {
    const fixture = await abrir();
    await boton(fixture, 'Desactivar');
    expect(texto(fixture)).toContain('no puede iniciar sesión');
    await escribir(fixture, 'motivo-estado', 'abc');
    await enviar(fixture, 0);
    backend.expectNone('/api/admin/usuarios/u2/estado');
    expect(texto(fixture)).toContain('El motivo debe tener al menos 5 caracteres');
    await escribir(fixture, 'motivo-estado', 'Terminó su contrato');
    await enviar(fixture, 0);
    const peticion = backend.expectOne('/api/admin/usuarios/u2/estado');
    expect(peticion.request.body).toEqual({ estado: 'INACTIVO', motivo: 'Terminó su contrato' });
    peticion.flush(usuario({ estado: 'INACTIVO' }));
    await fixture.whenStable();
    lista().flush(pagina([usuario({ estado: 'INACTIVO' })]));
    await fixture.whenStable();
    expect(texto(fixture)).toContain('Camila quedó inactivo');
  });

  it('muestra el 409 al intentar desactivarse a sí mismo y permite cancelar', async () => {
    const fixture = await abrir([usuario({ id: 'yo', roles: ['ADMINISTRADOR'] })]);
    await boton(fixture, 'Desactivar');
    await escribir(fixture, 'motivo-estado', 'Prueba de bloqueo');
    await enviar(fixture, 0);
    backend
      .expectOne('/api/admin/usuarios/yo/estado')
      .flush(
        { detail: 'No puede desactivarse a sí mismo' },
        { status: 409, statusText: 'Conflict' },
      );
    await fixture.whenStable();
    expect(texto(fixture)).toContain('No puede desactivarse a sí mismo');
    await boton(fixture, 'Cancelar');
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
  });

  it('la casilla 2FA apaga el código a una cuenta sin verificar y lo vuelve a exigir', async () => {
    const pendiente = inversionista({ estado: 'PENDIENTE_VERIFICACION' });
    const fixture = await abrir([pendiente]);
    const casilla = () => fixture.nativeElement.querySelector('#mfa-u2') as HTMLInputElement;
    expect(casilla().checked).toBe(true);
    await marcar(fixture, 'mfa-u2');
    const apagar = backend.expectOne({ method: 'PATCH', url: '/api/admin/usuarios/u2/mfa' });
    expect(apagar.request.body).toEqual({ exigido: false });
    const exento = inversionista({ estado: 'ACTIVO', mfaExento: true });
    apagar.flush(exento);
    await fixture.whenStable();
    lista().flush(pagina([exento]));
    await fixture.whenStable();
    expect(texto(fixture)).toContain('Camila ya no necesita el código');
    expect(casilla().checked).toBe(false);

    await marcar(fixture, 'mfa-u2');
    const exigir = backend.expectOne('/api/admin/usuarios/u2/mfa');
    expect(exigir.request.body).toEqual({ exigido: true });
    exigir.flush({ detail: 'ms01 caído' }, { status: 503, statusText: 'x' });
    await fixture.whenStable();
    expect(texto(fixture)).toContain('ms01 caído');
    lista().flush(pagina([exento]));
    await fixture.whenStable();
  });

  it('no deja cambiar su propio 2FA', async () => {
    const fixture = await abrir([usuario({ id: 'yo', roles: ['ADMINISTRADOR'] })]);
    expect((fixture.nativeElement.querySelector('#mfa-yo') as HTMLInputElement).disabled).toBe(
      true,
    );
  });

  describe('restricción de un inversionista o comisionista (ms09, S5-16)', () => {
    const ruta = '/api/cumplimiento/usuarios/u2';

    it('solo se ofrece para inversionistas activos o restringidos', async () => {
      const fixture = await abrir([usuario(), inversionista({ id: 'u3', estado: 'INACTIVO' })]);
      expect(texto(fixture)).not.toContain('Restringir');
      expect(texto(fixture)).not.toContain('Levantar restricción');
    });

    it('también se ofrece para comisionistas y avisa que el usuario recibe un correo', async () => {
      const fixture = await abrir([usuario({ roles: ['COMISIONISTA'] })]);
      await boton(fixture, 'Restringir');
      expect(texto(fixture)).toContain('Le enviamos un correo con el motivo y el plazo');
    });

    it('restringe de 2 a 24 horas con motivo y avisa que el estado cambia en unos segundos', async () => {
      const fixture = await abrir([inversionista()]);
      await boton(fixture, 'Restringir');
      expect(texto(fixture)).toContain('Restricción de Camila');
      expect(texto(fixture)).toContain('no crear órdenes');
      // Cada intento inválido explica por qué y no envía nada.
      await escribir(fixture, 'horas', '25');
      await enviar(fixture, 0);
      expect(texto(fixture)).toContain('máximo 24 horas');
      expect(texto(fixture)).toContain('Escriba el motivo');
      await escribir(fixture, 'horas', '1');
      await enviar(fixture, 0);
      expect(texto(fixture)).toContain('mínimo 2 horas');
      await escribir(fixture, 'horas', '2.5');
      await enviar(fixture, 0);
      expect(texto(fixture)).toContain('número entero');
      backend.expectNone(`${ruta}/restringir`);
      await escribir(fixture, 'motivo-restriccion', 'Volumen atípico en 10 minutos');
      await escribir(fixture, 'horas', '6');

      await enviar(fixture, 0);
      const peticion = backend.expectOne({ method: 'POST', url: `${ruta}/restringir` });
      expect(peticion.request.body).toEqual({ motivo: 'Volumen atípico en 10 minutos', horas: 6 });
      peticion.flush(restriccion(), { status: 201, statusText: 'Created' });
      await fixture.whenStable();
      lista().flush(pagina([inversionista()]));
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Restringimos a Camila');
    });

    it('vuelve a listar pasados unos segundos para ver el estado que aplicó ms01', async () => {
      const fixture = await abrir([inversionista()]);
      await boton(fixture, 'Restringir');
      await escribir(fixture, 'motivo-restriccion', 'Volumen atípico');
      vi.useFakeTimers();
      (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
        new Event('submit'),
      );
      backend.expectOne(`${ruta}/restringir`).flush(restriccion({ horas: 2 }));
      lista().flush(pagina([inversionista()]));
      backend.expectNone('/api/admin/usuarios');
      vi.advanceTimersByTime(ESPERA_ESTADO_MS);
      lista().flush(pagina([inversionista({ estado: 'OPERACIONES_RESTRINGIDAS' })]));
    });

    it('un 409 dice que ya tiene una restricción vigente', async () => {
      const fixture = await abrir([inversionista()]);
      await boton(fixture, 'Restringir');
      await escribir(fixture, 'motivo-restriccion', 'Volumen atípico');
      await enviar(fixture, 0);
      backend
        .expectOne(`${ruta}/restringir`)
        .flush(
          { error: 'YA_RESTRINGIDO', restriccion: restriccion() },
          { status: 409, statusText: 'Conflict' },
        );
      await fixture.whenStable();
      expect(texto(fixture)).toContain('ya tiene una restricción vigente');
    });

    it('muestra la restricción vencida y la levanta con motivo', async () => {
      const fixture = await abrir([inversionista({ estado: 'OPERACIONES_RESTRINGIDAS' })]);
      await boton(fixture, 'Levantar restricción');
      expect(texto(fixture)).toContain('Cargando');
      backend
        .expectOne({ method: 'GET', url: `${ruta}/restriccion` })
        .flush(restriccion({ vencida: true }));
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Volumen atípico en 10 minutos');
      expect(texto(fixture)).toContain('6 h');
      expect(texto(fixture)).toContain('venció el');
      expect(texto(fixture)).toContain('Manual');
      expect(texto(fixture)).toContain('ya se cumplió');

      await escribir(fixture, 'motivo-levantar', 'ab');
      await enviar(fixture, 0);
      expect(texto(fixture)).toContain('al menos 5 caracteres');
      await escribir(fixture, 'motivo-levantar', 'Investigación cerrada sin hallazgos');
      await enviar(fixture, 0);
      const peticion = backend.expectOne({ method: 'POST', url: `${ruta}/levantar-restriccion` });
      expect(peticion.request.body).toEqual({ motivo: 'Investigación cerrada sin hallazgos' });
      peticion.flush({
        usuarioId: 'u2',
        eventId: 'e2',
        levantadaEn: '2026-11-12T22:00:00Z',
        restriccion: restriccion({ vigente: false }),
      });
      await fixture.whenStable();
      lista().flush(pagina([inversionista({ estado: 'OPERACIONES_RESTRINGIDAS' })]));
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Se levantó la restricción de Camila');
    });

    it('sin restricción en ms09 (se puso desde el estado) permite levantarla sin motivo', async () => {
      const fixture = await abrir([inversionista({ estado: 'OPERACIONES_RESTRINGIDAS' })]);
      await boton(fixture, 'Levantar restricción');
      backend
        .expectOne(`${ruta}/restriccion`)
        .flush({ error: 'SIN_RESTRICCION' }, { status: 404, statusText: 'Not Found' });
      await fixture.whenStable();
      expect(texto(fixture)).toContain('no tiene registrada esta restricción');
      await enviar(fixture, 0);
      const peticion = backend.expectOne(`${ruta}/levantar-restriccion`);
      expect(peticion.request.body).toEqual({});
      peticion.flush({}, { status: 503, statusText: 'Unavailable' });
      await fixture.whenStable();
      expect(texto(fixture)).toContain('servicio de auditoría no respondió');
    });

    it('si ms09 no responde al consultar, lo dice', async () => {
      const fixture = await abrir([inversionista({ estado: 'OPERACIONES_RESTRINGIDAS' })]);
      await boton(fixture, 'Levantar restricción');
      backend.expectOne(`${ruta}/restriccion`).flush({}, { status: 403, statusText: 'Forbidden' });
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Solo el administrador o el oficial de cumplimiento');
    });
  });

  describe('alta de usuarios internos', () => {
    async function llenar(fixture: ComponentFixture<NuevoUsuario>) {
      await escribir(fixture, 'nombre', 'Andrés');
      await escribir(fixture, 'apellido', 'Rojas');
      await escribir(fixture, 'correo', 'Andres@X.co');
      await escribir(fixture, 'telefono', '3001234567');
    }

    it('crea un comisionista con certificación y explica cómo define su contraseña', async () => {
      const fixture = TestBed.createComponent(NuevoUsuario);
      const creados: UsuarioAdmin[] = [];
      fixture.componentInstance.alCrear.subscribe((u) => creados.push(u));
      await fixture.whenStable();
      await llenar(fixture);
      await enviar(fixture);
      backend.expectNone('/api/admin/usuarios');
      expect(texto(fixture)).toContain('Escriba la entidad que certificó');
      const vigencia = quinceDelMesSiguiente();
      await escribir(fixture, 'certNumero', 'AMV-2026-0002');
      await escribir(fixture, 'certEntidad', 'AMV');
      await elegirFecha(fixture, 'nu-cert-vigencia', vigencia);
      await enviar(fixture);
      const peticion = backend.expectOne({ method: 'POST', url: '/api/admin/usuarios' });
      expect(peticion.request.body).toEqual({
        nombre: 'Andrés',
        apellido: 'Rojas',
        correo: 'andres@x.co',
        telefono: '+573001234567',
        roles: ['COMISIONISTA'],
        certificacion: { numero: 'AMV-2026-0002', entidad: 'AMV', vigenteHasta: vigencia },
      });
      peticion.flush(usuario({ nombre: 'Andrés', apellido: 'Rojas', correo: 'andres@x.co' }));
      await fixture.whenStable();
      expect(texto(fixture)).toContain('¿Olvidó su contraseña?');
      expect(creados).toHaveLength(1);
    });

    it('un oficial no lleva certificación; muestra el correo repetido y los errores por campo', async () => {
      const fixture = TestBed.createComponent(NuevoUsuario);
      await fixture.whenStable();
      await llenar(fixture);
      await marcar(fixture, 'rol-COMISIONISTA');
      await marcar(fixture, 'rol-OFICIAL_CUMPLIMIENTO');
      await enviar(fixture);
      const peticion = backend.expectOne('/api/admin/usuarios');
      expect(peticion.request.body.certificacion).toBeUndefined();
      expect(peticion.request.body.roles).toEqual(['OFICIAL_CUMPLIMIENTO']);
      peticion.flush(
        { detail: 'Ya existe un usuario con ese correo' },
        { status: 409, statusText: 'Conflict' },
      );
      await fixture.whenStable();
      expect(texto(fixture)).toContain('Ya existe un usuario con ese correo');

      await enviar(fixture);
      backend
        .expectOne('/api/admin/usuarios')
        .flush(
          { detail: 'Datos inválidos', errores: { telefono: 'formato E.164', roles: 'inválido' } },
          { status: 400, statusText: 'Bad' },
        );
      await fixture.whenStable();
      expect(texto(fixture)).toContain('formato E.164');
      expect(texto(fixture)).toContain('roles: inválido');
    });

    it('valida el teléfono E.164 y la vigencia futura', async () => {
      const fixture = TestBed.createComponent(NuevoUsuario);
      fixture.componentRef.setInput('pagina', true);
      await fixture.whenStable();
      await enviar(fixture);
      expect(texto(fixture)).toContain('Escriba el nombre.');
      expect(texto(fixture)).toContain('Escriba un correo válido');
      expect(texto(fixture)).toContain('Volver a usuarios');
      expect(fechaFutura('2000-01-01')).toBe(false);
      expect(fechaFutura('2099-01-01')).toBe(true);
      expect(fechaFutura('mañana')).toBe(false);
      const hoy = new Date(2026, 10, 2);
      expect(fechaFutura('2026-11-02', hoy)).toBe(false);
      expect(fechaFutura('2026-11-03', hoy)).toBe(true);
    });
  });
});
