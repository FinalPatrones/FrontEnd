import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { requiereRol } from './guardas';
import { Sesion } from './sesion';

describe('requiereRol', () => {
  const ejecutar = (url: string) =>
    TestBed.runInInjectionContext(() =>
      requiereRol('inversionista')({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
    );

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  it('sin sesión lleva a /login con el destino', () => {
    const resultado = ejecutar('/app/portafolio') as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(resultado)).toBe(
      '/login?destino=%2Fapp%2Fportafolio',
    );
  });

  it('con otro rol lleva a /403', () => {
    TestBed.inject(Sesion).iniciar({ nombre: 'Ana', rol: 'oficial', premium: false });
    const resultado = ejecutar('/app/inicio') as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(resultado)).toBe('/403');
  });

  it('con el rol correcto deja pasar', () => {
    TestBed.inject(Sesion).iniciar({ nombre: 'Ana', rol: 'inversionista', premium: false });
    expect(ejecutar('/app/inicio')).toBe(true);
  });

  it('con varios roles deja entrar a la división de cualquiera de ellos', () => {
    TestBed.inject(Sesion).iniciar({
      nombre: 'Ana',
      rol: 'comisionista',
      roles: ['inversionista', 'comisionista'],
      premium: false,
    });
    expect(ejecutar('/app/inicio')).toBe(true);
  });
});
