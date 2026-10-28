import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RUTA_INICIAL, Sesion } from '../../core/sesion';

/**
 * Pantallas de sistema UI-SIS-01 a 05 (404, 403, sesión expirada, error y cuenta
 * restringida). Una sola pantalla: el contenido llega por el `data` de la ruta.
 */
@Component({
  selector: 'aud-pagina-sistema',
  imports: [RouterLink],
  template: `
    <section class="tarjeta">
      <div class="codigo">{{ codigo() }}</div>
      <h1>{{ titulo() }}</h1>
      <p class="texto-suave">{{ mensaje() }}</p>
      @if (codigo() === '401') {
        <a class="boton boton--primario" routerLink="/login" [queryParams]="{ destino: destino() }"
          >Iniciar sesión</a
        >
      } @else {
        <a class="boton boton--primario" [routerLink]="inicio()">Volver al inicio</a>
      }
    </section>
  `,
  styles: `
    :host {
      display: grid;
      place-items: center;
      min-height: 100vh;
      padding: 16px;
    }
    section {
      max-width: 480px;
      text-align: center;
      padding: 40px 32px;
    }
    .codigo {
      font-size: 3rem;
      font-weight: 800;
      color: var(--texto-suave);
    }
    p {
      margin: 12px 0 24px;
    }
  `,
})
export class PaginaSistema {
  readonly codigo = input('404');
  readonly titulo = input('No encontramos esta página');
  readonly mensaje = input('');
  /** Ruta a la que vuelve tras iniciar sesión (UI-SIS-03). */
  readonly destino = input<string>();

  private readonly sesion = inject(Sesion);
  protected readonly inicio = computed(() => {
    const usuario = this.sesion.usuario();
    return usuario ? RUTA_INICIAL[usuario.rol] : '/';
  });
}
