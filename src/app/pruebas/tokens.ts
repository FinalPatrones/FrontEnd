// Tokens con la forma de los de ms01 para las pruebas (la firma no se valida en el frontend).
function base64url(texto: string): string {
  const bytes = new TextEncoder().encode(texto);
  return btoa(String.fromCharCode(...bytes))
    .replace(/=+$/, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

export function tokenDePrueba(claims: Record<string, unknown> = {}): string {
  const carga = {
    sub: '11111111-2222-3333-4444-555555555555',
    nombre: 'Ana Pérez',
    roles: ['INVERSIONISTA'],
    estado: 'ACTIVO',
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 900,
    ...claims,
  };
  return [
    base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' })),
    base64url(JSON.stringify(carga)),
    'firma',
  ].join('.');
}
