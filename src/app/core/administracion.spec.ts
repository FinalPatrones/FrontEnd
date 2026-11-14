import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Administracion } from './administracion';

describe('Administracion', () => {
  let admin: Administracion;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    admin = TestBed.inject(Administracion);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('lista con los filtros que tienen valor', () => {
    admin.listar({ texto: 'ana', rol: '', estado: 'ACTIVO', pagina: 0, tamano: 20 }).subscribe();
    const peticion = backend.expectOne((r) => r.url === '/api/admin/usuarios');
    expect(peticion.request.params.keys().sort()).toEqual(['estado', 'pagina', 'tamano', 'texto']);
    expect(peticion.request.params.get('pagina')).toBe('0');
    peticion.flush({ contenido: [], pagina: 0, tamano: 20, total: 0 });
  });

  it('usa las rutas del contrato para detalle, alta, roles y estado', () => {
    admin.detalle('u 1').subscribe();
    backend.expectOne({ method: 'GET', url: '/api/admin/usuarios/u%201' }).flush({});

    const datos = {
      nombre: 'Ana',
      apellido: 'Rojas',
      correo: 'ana@x.co',
      telefono: '+573001234567',
      roles: ['OFICIAL_CUMPLIMIENTO' as const],
    };
    admin.crear(datos).subscribe();
    const alta = backend.expectOne({ method: 'POST', url: '/api/admin/usuarios' });
    expect(alta.request.body).toEqual(datos);
    alta.flush({});

    admin.cambiarRoles('u1', ['ADMINISTRADOR']).subscribe();
    const roles = backend.expectOne({ method: 'PATCH', url: '/api/admin/usuarios/u1/roles' });
    expect(roles.request.body).toEqual({ roles: ['ADMINISTRADOR'] });
    roles.flush({});

    const cert = { numero: 'AMV-1234', entidad: 'AMV', vigenteHasta: '2030-01-01' };
    admin.cambiarRoles('u1', ['COMISIONISTA'], cert).subscribe();
    expect(backend.expectOne('/api/admin/usuarios/u1/roles').request.body.certificacion).toEqual(
      cert,
    );

    admin.cambiarEstado('u1', 'INACTIVO', 'Retiro voluntario').subscribe();
    const estado = backend.expectOne({ method: 'PATCH', url: '/api/admin/usuarios/u1/estado' });
    expect(estado.request.body).toEqual({ estado: 'INACTIVO', motivo: 'Retiro voluntario' });
    estado.flush({});

    admin.cambiarMfa('u1', false).subscribe();
    const mfa = backend.expectOne({ method: 'PATCH', url: '/api/admin/usuarios/u1/mfa' });
    expect(mfa.request.body).toEqual({ exigido: false });
    mfa.flush({});
  });
});
