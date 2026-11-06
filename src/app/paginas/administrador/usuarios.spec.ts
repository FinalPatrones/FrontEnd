import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { UsuarioAdmin } from '../../core/administracion';
import { Sesion } from '../../core/sesion';
import { boton, elegir, enviar, escribir, pulsar, texto } from '../../pruebas/formularios';
import { tokenDePrueba } from '../../pruebas/tokens';
import { NuevoUsuario, fechaFutura } from './nuevo-usuario';
import { UsuariosAdministrador } from './usuarios';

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
    await elegir(fixture, 'rol', 'COMISIONISTA');
    const porRol = lista();
    expect(porRol.request.params.get('rol')).toBe('COMISIONISTA');
    expect(porRol.request.params.get('pagina')).toBe('0');
    porRol.flush(pagina([]));
    await fixture.whenStable();
    expect(texto(fixture)).toContain('No hay usuarios con esos filtros');

    await elegir(fixture, 'estado', 'INACTIVO');
    expect(lista().request.params.get('estado')).toBe('INACTIVO');
  });

  it('busca por texto cuando se deja de escribir', async () => {
    const fixture = await abrir();
    vi.useFakeTimers();
    const input = fixture.nativeElement.querySelector('[name="texto"]') as HTMLInputElement;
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
    await pulsar(fixture, 'editar-OFICIAL_CUMPLIMIENTO');
    await pulsar(fixture, 'editar-COMISIONISTA');
    expect(texto(fixture)).toContain('necesita una certificación vigente');
    await escribir(fixture, 'certNumero', 'AMV-2026-0001');
    await escribir(fixture, 'certEntidad', 'AMV');
    await escribir(fixture, 'certVigencia', '2099-12-31');
    await enviar(fixture, 0);
    const peticion = backend.expectOne('/api/admin/usuarios/u2/roles');
    expect(peticion.request.body).toEqual({
      roles: ['COMISIONISTA'],
      certificacion: { numero: 'AMV-2026-0001', entidad: 'AMV', vigenteHasta: '2099-12-31' },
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
    await escribir(fixture, 'motivo', 'abc');
    expect(
      (fixture.nativeElement.querySelector('button[type=submit]') as HTMLButtonElement).disabled,
    ).toBe(true);
    await escribir(fixture, 'motivo', 'Terminó su contrato');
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
    await escribir(fixture, 'motivo', 'Prueba de bloqueo');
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
    expect(texto(fixture)).toContain('Nuevo usuario interno');
  });

  describe('alta de usuarios internos', () => {
    async function llenar(fixture: ComponentFixture<NuevoUsuario>) {
      await escribir(fixture, 'nombre', 'Andrés');
      await escribir(fixture, 'apellido', 'Rojas');
      await escribir(fixture, 'correo', 'Andres@X.co');
      await escribir(fixture, 'telefono', '+573001234567');
    }

    it('crea un comisionista con certificación y explica cómo define su contraseña', async () => {
      const fixture = TestBed.createComponent(NuevoUsuario);
      const creados: UsuarioAdmin[] = [];
      fixture.componentInstance.alCrear.subscribe((u) => creados.push(u));
      await fixture.whenStable();
      await llenar(fixture);
      const crear = fixture.nativeElement.querySelector('button[type=submit]') as HTMLButtonElement;
      expect(crear.disabled).toBe(true);
      await escribir(fixture, 'certNumero', 'AMV-2026-0002');
      await escribir(fixture, 'certEntidad', 'AMV');
      await escribir(fixture, 'certVigencia', '2099-01-01');
      await enviar(fixture);
      const peticion = backend.expectOne({ method: 'POST', url: '/api/admin/usuarios' });
      expect(peticion.request.body).toEqual({
        nombre: 'Andrés',
        apellido: 'Rojas',
        correo: 'andres@x.co',
        telefono: '+573001234567',
        roles: ['COMISIONISTA'],
        certificacion: { numero: 'AMV-2026-0002', entidad: 'AMV', vigenteHasta: '2099-01-01' },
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
      await pulsar(fixture, 'rol-COMISIONISTA');
      await pulsar(fixture, 'rol-OFICIAL_CUMPLIMIENTO');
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
      await escribir(fixture, 'telefono', '3001234567');
      expect(texto(fixture)).toContain('Formato internacional');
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
