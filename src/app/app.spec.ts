import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { Sesion } from './core/sesion';

describe('Rutas', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter(routes, withComponentInputBinding())],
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

  it('responde 404 a una ruta inexistente', async () => {
    const harness = await RouterTestingHarness.create('/no-existe');
    expect(harness.routeNativeElement?.textContent).toContain('No encontramos esta página');
  });
});
