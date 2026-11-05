import { TranslocoPipe } from '@jsverse/transloco';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Revelar } from '../../compartido/efectos';
import { Fondo } from '../../compartido/fondo';
import { RUTA_INICIAL, Sesion } from '../../core/sesion';

@Component({
  selector: 'aud-pagina-sistema',
  imports: [TranslocoPipe, Fondo, Revelar, RouterLink],
  template: `
    <aud-fondo />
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
      <div class="tarjeta error-contenedor" audRevelar>
        <div class="codigo">{{ codigo() }}</div>
        <h1>{{ titulo() | transloco }}</h1>
        <p class="mensaje">
          {{ mensaje() || 'sistema.mensajePorDefecto' | transloco }}
        </p>
        @if (codigo() === '401') {
          <a
            class="boton boton--primario"
            routerLink="/login"
            [queryParams]="{ destino: destino() }"
            >{{ 'sistema.iniciarSesion' | transloco }}</a
          >
        } @else {
          <a class="boton boton--primario" [routerLink]="inicio()">{{
            'sistema.volverInicio' | transloco
          }}</a>
        }
      </div>
    </section>
  `,
  styles: `
    :host {
      position: relative;
      isolation: isolate;
      display: flex;
      flex-direction: column;
      min-height: 100vh;
    }
    .cabecera {
      position: sticky;
      top: 0;
      z-index: 10;
      display: flex;
      align-items: center;
      height: 64px;
      padding: 0 32px;
      background: rgb(16 37 31 / 70%);
      border-bottom: 1px solid var(--border-default);
      -webkit-backdrop-filter: blur(14px) saturate(140%);
      backdrop-filter: blur(14px) saturate(140%);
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
      position: relative;
      z-index: 1;
      flex: 1;
      display: grid;
      place-items: center;
      padding: 32px 16px;
    }
    .error-contenedor {
      text-align: center;
      max-width: 560px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
      padding: 40px;
    }
    .codigo {
      font-size: 6rem;
      font-weight: 800;
      line-height: 1;
      background: linear-gradient(135deg, #ffffff, var(--color-mint) 55%, var(--secundario));
      -webkit-background-clip: text;
      background-clip: text;
      -webkit-text-fill-color: transparent;
      filter: drop-shadow(0 6px 24px var(--glow-green));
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
  readonly titulo = input('sistema.noEncontrada.titulo');
  readonly mensaje = input('');
  readonly destino = input<string>();

  private readonly sesion = inject(Sesion);
  protected readonly inicio = computed(() => {
    const usuario = this.sesion.usuario();
    return usuario ? RUTA_INICIAL[usuario.rol] : '/';
  });
}
