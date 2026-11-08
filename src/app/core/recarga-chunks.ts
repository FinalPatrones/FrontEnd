import { DOCUMENT } from '@angular/common';
import { InjectionToken, inject } from '@angular/core';
import { NavigationError } from '@angular/router';

/**
 * Tras un despliegue, una pestaña abierta desde antes sigue con el `main-*.js`
 * viejo, que pide chunks que ya no existen (404). El router no puede navegar a
 * esa pantalla. Se carga la URL completa: llega el index.html nuevo (no se
 * cachea) y la sesión vuelve sola con la cookie de refresh.
 */

const CLAVE = 'aud-recarga-chunk';
/** Si la misma URL ya se recargó hace menos de esto, no se insiste (evita un bucle). */
const VENTANA_MS = 10_000;

/** Mensajes de Chrome, Firefox y Safari al fallar un import() dinámico. */
const MENSAJES_CHUNK = [
  /Failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /Importing a module script failed/i,
  /ChunkLoadError/i,
  /Loading chunk [\w-]+ failed/i,
];

export function esErrorDeChunk(error: unknown): boolean {
  const texto =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === 'string'
        ? error
        : '';
  return MENSAJES_CHUNK.some((m) => m.test(texto));
}

interface Almacen {
  getItem(clave: string): string | null;
  setItem(clave: string, valor: string): void;
}

/** Decide si recargar `url` y deja la marca; false si ya se intentó hace poco. */
export function debeRecargar(url: string, almacen: Almacen | null, ahora = Date.now()): boolean {
  try {
    const previo = JSON.parse(almacen?.getItem(CLAVE) ?? 'null') as {
      url: string;
      en: number;
    } | null;
    if (previo && previo.url === url && ahora - previo.en < VENTANA_MS) {
      return false;
    }
    almacen?.setItem(CLAVE, JSON.stringify({ url, en: ahora }));
  } catch {
    // Sin sessionStorage (modo privado estricto) se recarga igual.
  }
  return true;
}

/** sessionStorage, o null si el navegador no deja leerlo (modo privado estricto). */
function almacenDe(ventana: VentanaRecarga): Almacen | null {
  try {
    return ventana.sessionStorage;
  } catch {
    return null;
  }
}

/** Lo que se usa de la ventana (las pruebas lo reemplazan). */
export interface VentanaRecarga {
  location: Pick<Location, 'assign'>;
  sessionStorage: Almacen;
}

export const VENTANA_RECARGA = new InjectionToken<VentanaRecarga | null>('VENTANA_RECARGA', {
  providedIn: 'root',
  factory: () => inject(DOCUMENT).defaultView,
});

/**
 * Manejador de `withNavigationErrorHandler`: el router lo ejecuta en su contexto de
 * inyección cuando una navegación falla.
 */
export function recargarSiFaltaChunk(error: NavigationError): void {
  const ventana = inject(VENTANA_RECARGA);
  if (!ventana || !esErrorDeChunk(error.error)) {
    return;
  }
  if (debeRecargar(error.url, almacenDe(ventana))) {
    ventana.location.assign(error.url);
  }
}
