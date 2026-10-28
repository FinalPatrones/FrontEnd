import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

/** Zona pública (sin sesión): barra con el logo, secciones y accesos a login y registro. */
@Component({
  selector: 'aud-layout-publico',
  imports: [RouterLink, RouterOutlet],
  template: `
    <header>
      <a class="logo" routerLink="/"><span class="marca">UD</span> Acciones UD</a>
      <nav class="secciones">
        <a routerLink="/" fragment="mercados">Mercados</a>
        <a routerLink="/" fragment="planes">Premium</a>
        <a routerLink="/" fragment="como-funciona">Cómo funciona</a>
      </nav>
      <a class="boton boton--texto" routerLink="/login">Iniciar sesión</a>
      <a class="boton boton--primario" routerLink="/registro">Crear cuenta</a>
    </header>
    <main><router-outlet /></main>
  `,
  styles: `
    header {
      display: flex;
      align-items: center;
      gap: 12px;
      height: 64px;
      padding: 0 32px;
      background: var(--superficie);
      border-bottom: 1px solid var(--borde);
    }
    .logo {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 700;
      text-decoration: none;
    }
    .marca {
      display: grid;
      place-items: center;
      width: 28px;
      height: 28px;
      border-radius: 6px;
      background: var(--primario);
      color: var(--primario-texto);
      font-size: 0.7rem;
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
    }
    main {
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
      .logo {
        flex: 1;
      }
      main {
        padding: 16px;
      }
    }
  `,
})
export class LayoutPublico {}
