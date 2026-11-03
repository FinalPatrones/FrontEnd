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
