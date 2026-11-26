import { TranslocoPipe } from '@jsverse/transloco';
import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Navegación entre las pantallas del perfil del inversionista (UI-INV-22, 23, 25 y 17). */
@Component({
  selector: 'aud-pestanas-perfil',
  imports: [TranslocoPipe, RouterLink, RouterLinkActive],
  template: `
    <nav class="pestanas" [attr.aria-label]="'pestanasPerfil.aria' | transloco">
      <a
        routerLink="/app/perfil"
        routerLinkActive="activa"
        [routerLinkActiveOptions]="{ exact: true }"
        >{{ 'pestanasPerfil.datos' | transloco }}</a
      >
      <a routerLink="/app/perfil/preferencias" routerLinkActive="activa">{{
        'pestanasPerfil.preferencias' | transloco
      }}</a>
      <a routerLink="/app/perfil/inversion" routerLinkActive="activa">{{
        'pestanasPerfil.inversion' | transloco
      }}</a>
      <a routerLink="/app/perfil/seguridad" routerLinkActive="activa">{{
        'pestanasPerfil.seguridad' | transloco
      }}</a>
      <a routerLink="/app/perfil/suscripcion" routerLinkActive="activa">{{
        'pestanasPerfil.suscripcion' | transloco
      }}</a>
    </nav>
  `,
  styles: `
    .pestanas {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 12px 0 20px;
    }
    a {
      padding: 6px 14px;
      border: 1px solid var(--border-default);
      border-radius: 999px;
      color: var(--texto-suave);
      text-decoration: none;
    }
    a.activa {
      border-color: var(--border-active);
      color: var(--texto);
      box-shadow: 0 0 0 3px var(--glow-green);
    }
  `,
})
export class PestanasPerfil {}
