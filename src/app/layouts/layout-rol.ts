import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { filter } from 'rxjs';
import { ChatFlotante } from '../compartido/chat-flotante';
import { ToastsAvisos } from '../compartido/toasts-avisos';
import { BarraSuperior } from '../compartido/barra-superior';
import { Fondo } from '../compartido/fondo';
import { MENUS } from '../core/menus';
import { Rol, rolesDe } from '../core/modelos';
import { Sesion } from '../core/sesion';
import { gruposNavegacion } from './navegacion-visual';

/** Preferencia del menú plegado en este navegador (comodidad por usuario, no estado). */
const CLAVE_PLEGADO = 'aud.menu.plegado';

function leerPlegado(): boolean {
  try {
    return localStorage.getItem(CLAVE_PLEGADO) === '1';
  } catch {
    return false;
  }
}

@Component({
  selector: 'aud-layout-rol',
  imports: [
    BarraSuperior,
    ChatFlotante,
    Fondo,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    ToastsAvisos,
    TranslocoPipe,
  ],
  template: `
    <aud-fondo />
    <aside [class.abierto]="menuAbierto()" [class.plegado]="plegado()">
      <div class="cabeza">
        <a class="logo" [routerLink]="menu().opciones[0].ruta">
          <img
            class="logo-img"
            src="assets/identidad/acciones-ud-logo-medianoche-esmeralda.png"
            [alt]="'comun.logo' | transloco"
          />
        </a>
        <button
          type="button"
          class="plegar"
          (click)="plegar()"
          [attr.aria-label]="'rol.plegarMenu' | transloco"
          [title]="'rol.plegarMenu' | transloco"
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M12.5 5l-5 5 5 5" fill="none" stroke="currentColor" stroke-width="1.8" />
          </svg>
        </button>
      </div>
      @if (premium()) {
        <div class="distintivo-premium">
          <span aria-hidden="true">✦</span>{{ 'rol.premium' | transloco }}
        </div>
      }
      @for (s of secciones(); track s.rol) {
        <section class="seccion">
          @if (secciones().length > 1) {
            <button
              type="button"
              class="seccion-titulo"
              [class.seccion-titulo--actual]="s.rol === rol()"
              [attr.aria-expanded]="s.abierta"
              (click)="alternarSeccion(s.rol)"
            >
              <span>{{ 'roles.' + s.rol | transloco }}</span>
              <svg viewBox="0 0 20 20" aria-hidden="true" [class.girada]="s.abierta">
                <path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.8" />
              </svg>
            </button>
          } @else {
            <div class="rol texto-suave">{{ 'roles.' + s.rol | transloco }}</div>
          }
          @if (s.abierta) {
            <nav>
              @for (g of s.grupos; track g.id) {
                <div class="categoria">{{ 'rol.categorias.' + g.id | transloco }}</div>
                @for (o of g.opciones; track o.ruta) {
                  <a [routerLink]="o.ruta" routerLinkActive="activo" ariaCurrentWhenActive="page">
                    <svg class="icono-menu" viewBox="0 0 24 24" aria-hidden="true">
                      <path [attr.d]="o.icono" />
                    </svg>
                    <span>{{ o.texto | transloco }}</span>
                  </a>
                }
              }
            </nav>
          }
        </section>
      }
    </aside>
    @if (menuAbierto()) {
      <div class="velo" (click)="menuAbierto.set(false)" aria-hidden="true"></div>
    }
    <div class="contenido">
      <aud-barra-superior [menuPlegado]="plegado()" (abrirMenu)="abrirMenu()" />
      @if (restringida()) {
        <div class="aviso aviso--error restringida" role="status">
          {{ 'rol.restringida' | transloco }}
          <a routerLink="/cuenta-restringida">{{ 'rol.masInformacion' | transloco }}</a>
        </div>
      }
      <main><router-outlet /></main>
      <aud-toasts-avisos />
      @if (rol() === 'inversionista' || rol() === 'comisionista') {
        <aud-chat-flotante [modo]="rol() === 'inversionista' ? 'inversionista' : 'comisionista'" />
      }
    </div>
  `,
  styleUrl: './layout-rol.scss',
})
export class LayoutRol {
  readonly rol = input.required<Rol>();

  private readonly sesion = inject(Sesion);
  protected readonly menu = computed(() => MENUS[this.rol()]);
  protected readonly premium = computed(
    () =>
      rolesDe(this.sesion.usuario() ?? { rol: this.rol() }).includes('inversionista') &&
      !!this.sesion.usuario()?.premium,
  );
  /** UI-SIS-05: estado OPERACIONES_RESTRINGIDAS del token (ms09 → ms01). */
  protected readonly restringida = computed(
    () => this.sesion.usuario()?.estado === 'OPERACIONES_RESTRINGIDAS',
  );
  protected readonly menuAbierto = signal(false);
  /** Menú lateral contraído en escritorio; se vuelve a abrir con ☰ de la barra superior. */
  protected readonly plegado = signal(leerPlegado());
  /** Secciones de otros roles que el usuario abrió o cerró a mano. */
  private readonly alternadas = signal<Partial<Record<Rol, boolean>>>({});

  /**
   * Una sección del menú por cada rol del usuario: la de la división actual primero y
   * abierta; las demás, cerradas hasta que se abran.
   */
  protected readonly secciones = computed(() => {
    const actual = this.rol();
    const roles = rolesDe(this.sesion.usuario() ?? { rol: actual });
    const orden = [actual, ...roles.filter((r) => r !== actual)];
    const alternadas = this.alternadas();
    return orden.map((r) => ({
      rol: r,
      grupos: gruposNavegacion(MENUS[r].opciones),
      abierta: alternadas[r] ?? r === actual,
    }));
  });

  constructor() {
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.menuAbierto.set(false));
  }

  protected alternarSeccion(rol: Rol): void {
    const abierta = this.secciones().find((s) => s.rol === rol)?.abierta ?? false;
    this.alternadas.update((a) => ({ ...a, [rol]: !abierta }));
  }

  protected plegar(): void {
    if (window.matchMedia?.('(max-width: 768px)').matches) {
      this.menuAbierto.set(false);
      return;
    }
    this.guardarPlegado(true);
  }

  /** ☰: en celular abre el menú superpuesto; en escritorio despliega el menú plegado. */
  protected abrirMenu(): void {
    if (window.matchMedia?.('(max-width: 768px)').matches) {
      this.menuAbierto.set(true);
      return;
    }
    this.guardarPlegado(!this.plegado());
  }

  private guardarPlegado(valor: boolean): void {
    this.plegado.set(valor);
    try {
      localStorage.setItem(CLAVE_PLEGADO, valor ? '1' : '0');
    } catch {
      // Sin almacenamiento: la preferencia dura lo que dure la pestaña.
    }
  }
}
