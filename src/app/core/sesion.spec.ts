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

  it('renueva el token un minuto antes de que venza', async () => {
    vi.useFakeTimers();
    const renovar = vi.fn(() => Promise.resolve(true));
    sesion.renovarCon(renovar);
    sesion.iniciarConToken(tokenDePrueba({ exp: Math.floor(Date.now() / 1000) + 300 }));

    vi.advanceTimersByTime(239_000);
    expect(renovar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2_000);
    expect(renovar).toHaveBeenCalledOnce();
    expect(sesion.activa()).toBe(true);
  });

  it('si no logra renovar, la sesión dura hasta el vencimiento del token', async () => {
    vi.useFakeTimers();
    const vencio = vi.fn();
    sesion.cuandoVenza(vencio);
    sesion.renovarCon(() => Promise.resolve(false));
    sesion.iniciarConToken(tokenDePrueba({ exp: Math.floor(Date.now() / 1000) + 300 }));

    await vi.advanceTimersByTimeAsync(241_000);
    expect(sesion.activa()).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sesion.activa()).toBe(false);
    expect(vencio).toHaveBeenCalledOnce();
  });

  it('si la renovación falla con error, también espera al vencimiento', async () => {
    vi.useFakeTimers();
    const vencio = vi.fn();
    sesion.cuandoVenza(vencio);
    sesion.renovarCon(() => Promise.reject(new Error('sin red')));
    sesion.iniciarConToken(tokenDePrueba({ exp: Math.floor(Date.now() / 1000) + 300 }));

    await vi.advanceTimersByTimeAsync(241_000);
    expect(sesion.activa()).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sesion.activa()).toBe(false);
    expect(vencio).toHaveBeenCalledOnce();
  });

  it('con menos de un minuto de vida no intenta renovar', () => {
    vi.useFakeTimers();
    const renovar = vi.fn(() => Promise.resolve(true));
    sesion.renovarCon(renovar);
    sesion.iniciarConToken(tokenDePrueba({ exp: Math.floor(Date.now() / 1000) + 30 }));
    vi.advanceTimersByTime(31_000);
    expect(renovar).not.toHaveBeenCalled();
    expect(sesion.activa()).toBe(false);
  });

  it('lee el premium del token', () => {
    expect(sesion.iniciarConToken(tokenDePrueba({ premium: true })).premium).toBe(true);
    expect(sesion.iniciarConToken(tokenDePrueba()).premium).toBe(false);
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
    // Con varios roles vale el destino de cualquiera de sus divisiones.
    expect(
      rutaTrasIniciar('inversionista', '/asesor/clientes', ['inversionista', 'comisionista']),
    ).toBe('/asesor/clientes');
    expect(rutaTrasIniciar('inversionista', '/admin/usuarios', ['inversionista'])).toBe(
      '/app/inicio',
    );
    // UI-PUB-04 es pública, pero el inversionista vuelve a ella tras verificar.
    expect(rutaTrasIniciar('inversionista', '/registro/estado')).toBe('/registro/estado');
    expect(rutaTrasIniciar('administrador', '/registro/estado')).toBe('/admin/inicio');
  });
});
