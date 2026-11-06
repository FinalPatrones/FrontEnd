import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { BotonTema } from '../compartido/boton-tema';
import { Fondo } from '../compartido/fondo';
import { SelectorIdioma } from '../compartido/selector-idioma';

@Component({
  selector: 'aud-layout-publico',
  imports: [BotonTema, RouterLink, RouterOutlet, Fondo, SelectorIdioma, TranslocoPipe],
  template: `
    <aud-fondo />
    <header>
      <a class="logo" routerLink="/">
        <img
          class="logo-img"
          src="assets/identidad/acciones-ud-logo-medianoche-esmeralda.png"
          [alt]="'comun.logo' | transloco"
        />
      </a>
      <nav class="secciones" [attr.aria-label]="'publico.navPrincipal' | transloco">
        <a routerLink="/" fragment="mercados">{{ 'publico.mercados' | transloco }}</a>
        <a routerLink="/" fragment="planes">{{ 'publico.premium' | transloco }}</a>
        <a routerLink="/" fragment="como-funciona">{{ 'publico.comoFunciona' | transloco }}</a>
      </nav>
      <aud-boton-tema />
      <aud-selector-idioma />
      <a class="boton boton--texto" routerLink="/login">{{ 'comun.iniciarSesion' | transloco }}</a>
      <a class="boton boton--primario" routerLink="/registro">{{
        'comun.crearCuenta' | transloco
      }}</a>
    </header>
    <main><router-outlet /></main>
  `,
  styles: `
    :host {
      display: block;
      min-height: 100vh;
      isolation: isolate;
    }
    header {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      align-items: center;
      gap: 12px;
      height: 64px;
      padding: 0 32px;
      background: rgb(16 37 31 / 55%);
      border-bottom: 1px solid var(--border-default);
      -webkit-backdrop-filter: blur(14px) saturate(140%);
      backdrop-filter: blur(14px) saturate(140%);
    }
    .logo {
      display: flex;
      align-items: center;
    }
    .logo-img {
      height: 48px;
      width: auto;
      display: block;
    }
    .secciones {
      display: flex;
      gap: 20px;
      flex: 1;
      margin-left: 24px;
    }
    .secciones a {
      color: var(--texto-suave);
      text-decoration: none;
      transition: color 160ms ease;
    }
    .secciones a:hover {
      color: var(--texto);
    }
    main {
      position: relative;
      z-index: 1;
      max-width: 1200px;
      margin: 0 auto;
      padding: 32px;
    }
    @media (max-width: 768px) {
      header {
        padding: 0 12px;
      }
      .secciones {
        display: none;
      }
      .logo-img {
        height: 40px;
      }
      main {
        padding: 16px;
      }
    }
  `,
})
export class LayoutPublico {}
