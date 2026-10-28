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
import {
  Router,
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
} from '@angular/router';
import { routes } from './app.routes';
import { autorizacion } from './core/autorizacion';
import { erroresHttp } from './core/errores-http';
import { Sesion } from './core/sesion';

// Números con punto de miles y coma decimal, como en los mockups (USD 12.480,50).
registerLocaleData(localeEsCo);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: LOCALE_ID, useValue: 'es-CO' },
    provideHttpClient(withInterceptors([autorizacion, erroresHttp])),
    // Al vencer el token se va a UI-SIS-03 conservando la ruta.
    provideAppInitializer(() => {
      const router = inject(Router);
      inject(Sesion).cuandoVenza(() =>
        router.navigate(['/sesion-expirada'], { queryParams: { destino: router.url } }),
      );
    }),
    // El data y los parámetros de la ruta llegan como inputs de las pantallas.
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'enabled' }),
    ),
  ],
};
