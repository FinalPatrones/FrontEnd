/**
 * Correo con la forma `algo@dominio.ext`: sin espacios, una sola @ y un punto con
 * texto a ambos lados en el dominio. Sin expresión regular para evitar el
 * backtracking super-lineal de `^[^\s@]+@[^\s@]+\.[^\s@]+$` (SonarQube S5852).
 * La validación real del formato la hace ms01 (`@Email`).
 */
export function esCorreo(valor: string): boolean {
  if (valor.length === 0 || /\s/.test(valor)) {
    return false;
  }
  const partes = valor.split('@');
  if (partes.length !== 2) {
    return false;
  }
  const [local, dominio] = partes;
  return local.length > 0 && dominio.slice(1, -1).includes('.');
}

/** Reglas de identificación compartidas por registro y corrección S6-36. */
export const DOCUMENTO = /^[A-Za-z0-9-]{4,20}$/;
export const CODIGO_POSTAL = /^[A-Za-z0-9 -]{3,12}$/;
const EDAD_MINIMA = 18;

/** Cumplió EDAD_MINIMA años en hoy (fechas AAAA-MM-DD). */
export function esMayorDeEdad(nacimiento: string, hoy = new Date()): boolean {
  const [a, m, d] = nacimiento.split('-').map(Number);
  if (!a || !m || !d) {
    return false;
  }
  const cumple = new Date(Date.UTC(a + EDAD_MINIMA, m - 1, d));
  const limite = new Date(Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()));
  return cumple <= limite;
}
