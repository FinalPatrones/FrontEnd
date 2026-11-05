import { DOCUMENT } from '@angular/common';
import {
  EnvironmentProviders,
  Injectable,
  computed,
  effect,
  inject,
  isDevMode,
} from '@angular/core';
import {
  Translation,
  TranslocoLoader,
  TranslocoMissingHandler,
  TranslocoService,
  provideTransloco,
  provideTranslocoMissingHandler,
} from '@jsverse/transloco';
import { provideTranslocoLocale } from '@jsverse/transloco-locale';
import { ES } from '../i18n/es';
import { recordarIdioma } from '../i18n/traducir';

export type CodigoIdioma = 'es' | 'en';

export const IDIOMAS: readonly CodigoIdioma[] = ['es', 'en'];

/** Formato de números y fechas de cada idioma: "12.480,50" o "12,480.50". */
export const LOCALES: Record<CodigoIdioma, string> = { es: 'es-CO', en: 'en-US' };

const CLAVE = 'ud_idioma';

function esIdioma(valor: unknown): valor is CodigoIdioma {
  return IDIOMAS.includes(valor as CodigoIdioma);
}

/** El idioma guardado; si no hay, el del navegador (en* → inglés); si no, español. */
export function idiomaInicial(): CodigoIdioma {
  try {
    const guardado = localStorage.getItem(CLAVE);
    if (esIdioma(guardado)) {
      return guardado;
    }
  } catch {
    // Sin localStorage (modo privado estricto): se usa el del navegador.
  }
  return typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('en')
    ? 'en'
    : 'es';
}

/** Español viene en el bundle principal; inglés se descarga solo cuando se elige. */
@Injectable({ providedIn: 'root' })
export class CargadorIdioma implements TranslocoLoader {
  getTranslation(lang: string): Promise<Translation> {
    return lang === 'en' ? import('../i18n/en').then((m) => m.EN) : Promise.resolve(ES);
  }
}

/**
 * Idioma activo de la aplicación. Envuelve a Transloco: guarda la elección y
 * mantiene el atributo lang del documento (lectores de pantalla y traductores).
 */
@Injectable({ providedIn: 'root' })
export class Idioma {
  private readonly transloco = inject(TranslocoService);
  private readonly documento = inject(DOCUMENT);

  readonly actual = computed(() => {
    const idioma = this.transloco.activeLang() as CodigoIdioma;
    recordarIdioma(idioma);
    return idioma;
  });
  readonly locale = computed(() => LOCALES[this.actual()]);

  constructor() {
    effect(() => {
      const idioma = this.actual();
      this.documento.documentElement.lang = idioma;
      try {
        localStorage.setItem(CLAVE, idioma);
      } catch {
        // Sin localStorage: el cambio vale solo para esta visita.
      }
    });
  }

  cambiar(idioma: CodigoIdioma): void {
    this.transloco.setActiveLang(idioma);
  }

  /** Carga los textos del idioma inicial antes de mostrar la primera pantalla. */
  precargar(): Promise<unknown> {
    return new Promise((listo) =>
      this.transloco.load(this.actual()).subscribe({ complete: () => listo(null), error: listo }),
    );
  }
}

/** Forma de una clave: "login.titulo", "cat.pais.COL". Un texto con espacios no lo es. */
const FORMA_CLAVE = /^[a-zA-Z][\w-]*(\.[\w-]+)+$/;

/**
 * Lo que no está en el diccionario se muestra tal cual. Así `| transloco` sirve
 * también para mensajes que ya vienen redactados (los `detail` del backend); solo
 * avisa en desarrollo cuando lo que falta parece una clave.
 */
@Injectable()
export class ManejadorFaltantes implements TranslocoMissingHandler {
  handle(clave: string): string {
    if (isDevMode() && FORMA_CLAVE.test(clave)) {
      console.warn(`[i18n] Falta la clave "${clave}"`);
    }
    return clave;
  }
}

export function proveerIdioma(): EnvironmentProviders[] {
  return [
    ...provideTransloco({
      config: {
        availableLangs: [...IDIOMAS],
        defaultLang: idiomaInicial(),
        fallbackLang: 'es',
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
        missingHandler: { logMissingKey: false, useFallbackTranslation: true },
      },
      loader: CargadorIdioma,
    }),
    provideTranslocoMissingHandler(ManejadorFaltantes),
    ...provideTranslocoLocale({ langToLocaleMapping: LOCALES }),
  ];
}
