import { translate } from '@jsverse/transloco';

/**
 * Traducción desde funciones sin inyección (p. ej. errorDeAutenticacion). Idioma
 * mantiene aquí el idioma activo; sin él (pruebas de funciones puras) es español.
 */
let activo = 'es';

export function recordarIdioma(idioma: string): void {
  activo = idioma;
}

export function getTranslocoActiveLang(): string {
  return activo;
}

export { translate };
