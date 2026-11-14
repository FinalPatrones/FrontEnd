import { COLOR_AVATAR_SIN_ID, PALETA_AVATAR_V1, colorAvatar, sha256 } from './avatar';

const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

describe('avatar', () => {
  it('sha256 coincide con los vectores conocidos (un bloque y varios)', () => {
    const texto = new TextEncoder();
    expect(hex(sha256(texto.encode('abc')))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(hex(sha256(texto.encode('a'.repeat(1000))))).toBe(
      '41edece42d63e8d9bf515a9ba6932e1c20cbc9f5a5d134645adb5db1b9737ea3',
    );
  });

  it('da el mismo color que ms01 y el backfill en SQL (calculado con hashlib)', () => {
    expect(colorAvatar('6f1c2b7e-0d4a-4c1e-9a3b-2f5e8d7c6b5a')).toBe('#6E6E00');
    expect(colorAvatar('00000000-0000-4000-8000-000000000000')).toBe('#4A64AE');
    expect(colorAvatar('C0FFEE00-1234-4ABC-8DEF-0123456789AB')).toBe('#6E6E00');
  });

  it('sin id usa el color de reserva y siempre devuelve uno de la paleta', () => {
    expect(colorAvatar(undefined)).toBe(COLOR_AVATAR_SIN_ID);
    expect(colorAvatar('  ')).toBe(COLOR_AVATAR_SIN_ID);
    expect(PALETA_AVATAR_V1).toContain(colorAvatar(crypto.randomUUID()));
  });
});
