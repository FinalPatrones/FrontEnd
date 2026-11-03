import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { Sesion } from './core/sesion';

describe('Rutas', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
  });

  it('muestra la landing en /', async () => {
    const harness = await RouterTestingHarness.create('/');
    expect(harness.routeNativeElement?.textContent).toContain('Invierte en NYSE y NASDAQ');
  });

  it('pide sesión para entrar a una división y conserva el destino', async () => {
    const harness = await RouterTestingHarness.create('/app/portafolio');
    expect(TestBed.inject(Sesion).activa()).toBe(false);
    expect(harness.routeNativeElement?.textContent).toContain('Iniciar sesión');
    expect(TestBed.inject(Router).url).toBe('/login?destino=%2Fapp%2Fportafolio');
  });

  it('manda al 403 a un rol que no corresponde', async () => {
    TestBed.inject(Sesion).iniciar({ nombre: 'Ana', rol: 'junta', premium: false });
    const harness = await RouterTestingHarness.create('/admin/usuarios');
    expect(harness.routeNativeElement?.textContent).toContain('No tienes acceso');
  });

  it('muestra la pantalla de usuarios internos y roles en /admin/usuarios', async () => {
    TestBed.inject(Sesion).iniciar({ nombre: 'Ana', rol: 'administrador', premium: false });
    const harness = await RouterTestingHarness.create('/admin/usuarios');
    expect(TestBed.inject(Router).url).toBe('/admin/usuarios');
    expect(harness.routeNativeElement?.textContent).toContain('Usuarios internos y roles');
    expect(harness.routeNativeElement?.textContent).toContain('Nuevo usuario interno');
  });

  it('da a los roles internos su "Mi cuenta" y avisa si la cuenta está restringida', async () => {
    TestBed.inject(Sesion).iniciar({
      nombre: 'Ana',
      rol: 'oficial',
      premium: false,
      estado: 'OPERACIONES_RESTRINGIDAS',
    });
    const harness = await RouterTestingHarness.create('/cumplimiento/perfil');
    expect(harness.routeNativeElement?.textContent).toContain('Mi cuenta');
    expect(harness.routeNativeElement?.textContent).toContain('Cambiar contraseña');
    expect(harness.fixture.nativeElement.textContent).toContain('operaciones restringidas');
  });

  it('las pantallas de ms01 del inversionista ya no están en construcción', async () => {
    TestBed.inject(Sesion).iniciar({ nombre: 'Ana', rol: 'inversionista', premium: false });
    const harness = await RouterTestingHarness.create();
    for (const ruta of ['/app/perfil', '/app/perfil/preferencias', '/app/perfil/seguridad']) {
      await harness.navigateByUrl(ruta);
      expect(harness.routeNativeElement?.textContent).not.toContain('Pantalla pendiente');
    }
  });

  it('UI-PUB-07 y UI-PUB-04 tienen pantalla', async () => {
    const harness = await RouterTestingHarness.create('/recuperar?correo=ana@x.co');
    expect(harness.routeNativeElement?.textContent).toContain('Recuperar contraseña');
    await harness.navigateByUrl('/registro/estado');
    expect(harness.routeNativeElement?.textContent).toContain('Inicia sesión para ver');
  });

  it('responde 404 a una ruta inexistente', async () => {
    const harness = await RouterTestingHarness.create('/no-existe');
    expect(harness.routeNativeElement?.textContent).toContain('No encontramos esta página');
  });
});
