import { tokenDePrueba } from '../pruebas/tokens';
import { leerClaims, rolPrincipal, rolesConocidos, usuarioDesdeClaims } from './jwt';

describe('jwt', () => {
  it('lee los claims de ms01, incluidos caracteres no ASCII', () => {
    const claims = leerClaims(tokenDePrueba());
    expect(claims.nombre).toBe('Ana Pérez');
    expect(claims.roles).toEqual(['INVERSIONISTA']);
  });

  it('rechaza un token mal formado o sin exp', () => {
    expect(() => leerClaims('abc')).toThrow();
    expect(() => leerClaims(tokenDePrueba({ exp: undefined }))).toThrow();
  });

  it('elige el rol de mayor alcance', () => {
    expect(rolPrincipal(['INVERSIONISTA', 'ADMINISTRADOR'])).toBe('administrador');
    expect(rolPrincipal(['OFICIAL_CUMPLIMIENTO'])).toBe('oficial');
    expect(rolPrincipal(['JUNTA_DIRECTIVA'])).toBe('junta');
    expect(rolPrincipal(['DESCONOCIDO'])).toBeNull();
  });

  it('conserva todos los roles conocidos en orden de alcance', () => {
    expect(rolesConocidos(['COMISIONISTA', 'INVERSIONISTA', 'X'])).toEqual([
      'inversionista',
      'comisionista',
    ]);
    expect(rolPrincipal(['COMISIONISTA', 'INVERSIONISTA'])).toBe('inversionista');
  });

  it('arma el usuario de la sesión', () => {
    expect(usuarioDesdeClaims(leerClaims(tokenDePrueba()))).toEqual({
      id: '11111111-2222-3333-4444-555555555555',
      nombre: 'Ana Pérez',
      rol: 'inversionista',
      roles: ['inversionista'],
      estado: 'ACTIVO',
      premium: false,
    });
  });

  it('no acepta un token sin rol conocido', () => {
    expect(() => usuarioDesdeClaims(leerClaims(tokenDePrueba({ roles: [] })))).toThrow();
  });
});
