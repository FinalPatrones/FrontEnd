import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { BarraSuperior } from '../compartido/barra-superior';
import { MENUS } from '../core/menus';
import { Rol } from '../core/modelos';
import { Sesion } from '../core/sesion';

/**
 * Layout de cada rol: menú lateral + barra superior (CMP-01). En celular (≤ 768 px)
 * el menú lateral se oculta tras el botón ☰ y aparece la barra inferior (RNF-08).
 * El rol llega por el `data` de la ruta.
 */
@Component({
  selector: 'aud-layout-rol',
  imports: [BarraSuperior, RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <aside [class.abierto]="menuAbierto()">
      <a class="logo" [routerLink]="menu().opciones[0].ruta"
        ><span class="marca">UD</span> Acciones UD</a
      >
      <div class="rol texto-suave">
        {{ menu().nombre }}
        @if (premium()) {
          · Premium
        }
      </div>
      <nav>
        @for (o of menu().opciones; track o.ruta) {
          <a [routerLink]="o.ruta" routerLinkActive="activo">{{ o.texto }}</a>
        }
      </nav>
    </aside>
    @if (menuAbierto()) {
      <div class="velo" (click)="menuAbierto.set(false)" aria-hidden="true"></div>
    }
    <div class="contenido">
      <aud-barra-superior (abrirMenu)="menuAbierto.set(true)" />
      <main><router-outlet /></main>
    </div>
    <nav class="inferior" aria-label="Navegación principal">
      @for (o of movil(); track o.ruta) {
        <a [routerLink]="o.ruta" routerLinkActive="activo">{{ o.texto }}</a>
      }
    </nav>
  `,
  styleUrl: './layout-rol.scss',
})
export class LayoutRol {
  readonly rol = input.required<Rol>();

  private readonly sesion = inject(Sesion);
  protected readonly menu = computed(() => MENUS[this.rol()]);
  protected readonly movil = computed(() =>
    this.menu().movil.map((ruta) => this.menu().opciones.find((o) => o.ruta === ruta)!),
  );
  protected readonly premium = computed(
    () => this.rol() === 'inversionista' && !!this.sesion.usuario()?.premium,
  );
  protected readonly menuAbierto = signal(false);

  constructor() {
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.menuAbierto.set(false));
  }
}
