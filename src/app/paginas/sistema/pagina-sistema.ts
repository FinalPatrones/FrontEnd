import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RUTA_INICIAL, Sesion } from '../../core/sesion';

@Component({
  selector: 'aud-pagina-sistema',
  imports: [RouterLink],
  template: `
    <header class="cabecera">
      <a class="logo" [routerLink]="inicio()">
        <img
          class="logo-img"
          src="assets/identidad/acciones-ud-logo-medianoche-esmeralda.png"
          alt="Acciones UD"
        />
      </a>
    </header>
    <section class="contenido">
      <div class="error-contenedor">
        <div class="codigo">{{ codigo() }}</div>
        <h1>{{ titulo() }}</h1>
        <p class="mensaje">
          {{
            mensaje() || 'La dirección no existe o fue movida. Revisa el enlace o vuelve al inicio.'
          }}
        </p>
        @if (codigo() === '401') {
          <a
            class="boton boton--primario"
            routerLink="/login"
            [queryParams]="{ destino: destino() }"
            >Iniciar sesión</a
          >
        } @else {
          <a class="boton boton--primario" [routerLink]="inicio()">Volver al inicio</a>
        }
      </div>
    </section>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      min-height: 100vh;
      background: var(--fondo);
    }
    .cabecera {
      display: flex;
      align-items: center;
      height: 64px;
      padding: 0 32px;
      background: var(--superficie);
      border-bottom: 1px solid var(--borde);
    }
    .logo {
      display: flex;
      align-items: center;
      text-decoration: none;
    }
    .logo-img {
      height: 44px;
      width: auto;
      display: block;
    }
    .contenido {
      flex: 1;
      display: grid;
      place-items: center;
      padding: 32px 16px;
    }
    .error-contenedor {
      text-align: center;
      max-width: 500px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
    }
    .codigo {
      font-size: 6rem;
      font-weight: 800;
      color: var(--texto);
      line-height: 1;
    }
    h1 {
      font-size: 2rem;
      margin: 0;
      color: var(--texto);
    }
    .mensaje {
      color: var(--texto-suave);
      margin: 0;
      max-width: 400px;
    }
    .boton {
      margin-top: 8px;
    }
    @media (max-width: 640px) {
      .cabecera {
        padding: 0 16px;
      }
      .logo-img {
        height: 38px;
      }
      .codigo {
        font-size: 4rem;
      }
      h1 {
        font-size: 1.5rem;
      }
    }
  `,
})
export class PaginaSistema {
  readonly codigo = input('404');
  readonly titulo = input('No encontramos esta página');
  readonly mensaje = input('');
  readonly destino = input<string>();

  private readonly sesion = inject(Sesion);
  protected readonly inicio = computed(() => {
    const usuario = this.sesion.usuario();
    return usuario ? RUTA_INICIAL[usuario.rol] : '/';
  });
}
