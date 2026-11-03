import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { BarraSuperior } from '../compartido/barra-superior';
import { Fondo } from '../compartido/fondo';
import { MENUS } from '../core/menus';
import { Rol } from '../core/modelos';
import { Sesion } from '../core/sesion';

@Component({
  selector: 'aud-layout-rol',
  imports: [BarraSuperior, Fondo, RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <aud-fondo />
    <aside [class.abierto]="menuAbierto()">
      <a class="logo" [routerLink]="menu().opciones[0].ruta">
        <img
          class="logo-img"
          src="assets/identidad/acciones-ud-logo-medianoche-esmeralda.png"
          alt="Logo Acciones UD"
        />
      </a>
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
      @if (restringida()) {
        <div class="aviso aviso--error restringida" role="status">
          Tu cuenta tiene operaciones restringidas: puedes consultar, pero no operar.
          <a routerLink="/cuenta-restringida">Más información</a>
        </div>
      }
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
  /** UI-SIS-05: estado OPERACIONES_RESTRINGIDAS del token (ms09 → ms01). */
  protected readonly restringida = computed(
    () => this.sesion.usuario()?.estado === 'OPERACIONES_RESTRINGIDAS',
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
