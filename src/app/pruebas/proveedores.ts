import { registerLocaleData } from '@angular/common';
import localeEn from '@angular/common/locales/en';
import localeEsCo from '@angular/common/locales/es-CO';
import { importProvidersFrom } from '@angular/core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTranslocoLocale } from '@jsverse/transloco-locale';
import { IDIOMAS, LOCALES } from '../core/idioma';
import { EN } from '../i18n/en';
import { ES } from '../i18n/es';

registerLocaleData(localeEsCo);
registerLocaleData(localeEn);

/**
 * Proveedores de todas las pruebas (angular.json → test.providersFile): los textos
 * de ambos idiomas ya cargados y español por defecto, como ve la app el usuario nuevo.
 */
export default [
  importProvidersFrom(
    TranslocoTestingModule.forRoot({
      langs: { es: ES, en: EN },
      translocoConfig: {
        availableLangs: [...IDIOMAS],
        defaultLang: 'es',
        fallbackLang: 'es',
        reRenderOnLangChange: true,
      },
      preloadLangs: true,
    }),
  ),
  provideTranslocoLocale({ langToLocaleMapping: LOCALES }),
];
