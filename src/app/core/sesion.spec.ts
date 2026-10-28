import { TestBed } from '@angular/core/testing';
import { tokenDePrueba } from '../pruebas/tokens';
import { Sesion, rutaTrasIniciar } from './sesion';

describe('Sesion', () => {
  let sesion: Sesion;

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    sesion = TestBed.inject(Sesion);
  });

  afterEach(() => vi.useRealTimers());

  it('inicia con el token de ms01 y lo entrega solo como cabecera', () => {
    const token = tokenDePrueba();
    const usuario = sesion.iniciarConToken(token);

    expect(usuario.rol).toBe('inversionista');
    expect(sesion.activa()).toBe(true);
    expect(sesion.autorizacion()).toBe(`Bearer ${token}`);
  });

  it('nunca guarda el token en el almacenamiento del navegador', () => {
    const token = tokenDePrueba();
    sesion.iniciarConToken(token);

    const guardado = JSON.stringify({ ...sessionStorage }) + JSON.stringify({ ...localStorage });
    expect(guardado).not.toContain(token.split('.')[1]);
  });

  it('rechaza un token vencido', () => {
    expect(() => sesion.iniciarConToken(tokenDePrueba({ exp: 1 }))).toThrow();
    expect(sesion.activa()).toBe(false);
  });

  it('cierra la sesión y avisa cuando vence el token', () => {
    vi.useFakeTimers();
    const vencio = vi.fn();
    sesion.cuandoVenza(vencio);
    sesion.iniciarConToken(tokenDePrueba({ exp: Math.floor(Date.now() / 1000) + 60 }));

    vi.advanceTimersByTime(61_000);

    expect(sesion.activa()).toBe(false);
    expect(sesion.autorizacion()).toBeNull();
    expect(vencio).toHaveBeenCalledOnce();
  });

  it('cerrar borra usuario y token', () => {
    sesion.iniciarConToken(tokenDePrueba());
    sesion.cerrar();
    expect(sesion.usuario()).toBeNull();
    expect(sesion.autorizacion()).toBeNull();
  });

  it('el acceso de demostración no tiene token', () => {
    sesion.iniciar({ nombre: 'Demo', rol: 'junta', premium: false });
    expect(sesion.activa()).toBe(true);
    expect(sesion.autorizacion()).toBeNull();
  });

  it('solo respeta destinos de la propia división', () => {
    expect(rutaTrasIniciar('inversionista', '/app/portafolio')).toBe('/app/portafolio');
    expect(rutaTrasIniciar('inversionista', '/admin/usuarios')).toBe('/app/inicio');
    expect(rutaTrasIniciar('inversionista', 'https://malo.com/app/')).toBe('/app/inicio');
    expect(rutaTrasIniciar('administrador', undefined)).toBe('/admin/inicio');
  });
});
