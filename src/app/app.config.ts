import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  LOCALE_ID,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeEsCo from '@angular/common/locales/es-CO';
import localeEn from '@angular/common/locales/en';
import {
  Router,
  TitleStrategy,
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
  withNavigationErrorHandler,
} from '@angular/router';
import { routes } from './app.routes';
import { Autenticacion } from './core/autenticacion';
import { autorizacion } from './core/autorizacion';
import { ConfiguracionPublica } from './core/configuracion-publica';
import { recargarSiFaltaChunk } from './core/recarga-chunks';
import { erroresHttp } from './core/errores-http';
import { Idioma, proveerIdioma } from './core/idioma';
import { Renovacion } from './core/renovacion';
import { Sesion } from './core/sesion';
import { TituloTraducido } from './core/titulo';

// Números con punto de miles y coma decimal, como en los mockups (USD 12.480,50).
// En inglés, coma de miles y punto decimal (USD 12,480.50).
registerLocaleData(localeEsCo);
registerLocaleData(localeEn);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: LOCALE_ID, useValue: 'es-CO' },
    provideHttpClient(withInterceptors([autorizacion, erroresHttp])),
    // Español / inglés con Transloco; el idioma elegido se guarda en el navegador.
    proveerIdioma(),
    // El token se renueva antes de vencer con la cookie ud_refresh; si no se puede,
    // UI-SIS-03 conservando la ruta. Al cargar, la sesión vuelve si la cookie sigue
    // vigente (antes de la primera navegación, para que las guardas la vean).
    provideAppInitializer(() => {
      const router = inject(Router);
      const sesion = inject(Sesion);
      const renovacion = inject(Renovacion);
      sesion.renovarCon(() => renovacion.intentar());
      sesion.cuandoVenza(() =>
        router.navigate(['/sesion-expirada'], { queryParams: { destino: router.url } }),
      );
      inject(Autenticacion).alCerrarEnOtraPestana(() =>
        router.navigate(['/login'], { queryParams: { aviso: 'salida' } }),
      );
      const idioma = inject(Idioma).precargar();
      const configuracion = inject(ConfiguracionPublica).cargar();
      return Promise.all([renovacion.restaurar(), idioma, configuracion]).then(() => undefined);
    }),
    // El data y los parámetros de la ruta llegan como inputs de las pantallas.
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'enabled' }),
      // Tras un despliegue, una pestaña vieja pide chunks que ya no existen: se recarga.
      withNavigationErrorHandler(recargarSiFaltaChunk),
    ),
    // Títulos de pestaña traducidos (las rutas traen claves).
    { provide: TitleStrategy, useClass: TituloTraducido },
  ],
};
