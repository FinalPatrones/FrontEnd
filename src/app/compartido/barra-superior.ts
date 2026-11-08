import { Component, computed, inject, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, catchError, filter, switchMap, timer } from 'rxjs';
import { toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Autenticacion } from '../core/autenticacion';
import { Mercados } from '../core/mercados';
import { NotificacionesApi } from '../core/notificaciones';
import { Reloj, horaEn } from '../core/reloj';
import { RUTA_INICIAL, Sesion } from '../core/sesion';
import { BotonTema } from './boton-tema';
import { SelectorIdioma } from './selector-idioma';

/**
 * CMP-01: barra superior de las divisiones con sesión: estado de los mercados con
 * el reloj en ET y Bogotá, idioma, avisos, usuario y cerrar sesión. En celular muestra el
 * botón del menú (☰) que abre el menú lateral.
 */
@Component({
  selector: 'aud-barra-superior',
  imports: [BotonTema, RouterLink, SelectorIdioma, TranslocoPipe],
  template: `
    <button
      class="boton boton--texto menu"
      type="button"
      (click)="abrirMenu.emit()"
      [attr.aria-label]="'barra.abrirMenu' | transloco"
    >
      ☰
    </button>
    <div class="mercados">
      @for (m of mercados.lista(); track m.codigo) {
        <span class="pastilla" [class.pastilla--positivo]="m.estado === 'abierto'">
          <span aria-hidden="true">●</span> {{ m.codigo }} ·
          {{ (m.estado === 'abierto' ? 'comun.abierto' : 'comun.cerrado') | transloco }}
        </span>
      }
      <span class="texto-suave hora"
        >{{ horaEt() }} ET · {{ horaBogota() }} {{ 'barra.bogota' | transloco }}</span
      >
    </div>
    <aud-boton-tema />
    @if (sesion.usuario(); as u) {
      <div class="usuario">
        <!-- TODO(CMP-02): toasts en tiempo real desde /ws (ms13). -->
        <aud-selector-idioma />
        @if (esInversionista()) {
          <a
            class="boton"
            routerLink="/app/notificaciones"
            [attr.aria-label]="'barra.avisosSinLeer' | transloco: { n: notificaciones.noLeidas() }"
          >
            {{ 'barra.avisos' | transloco }}
            <span class="contador">{{ notificaciones.noLeidas() }}</span>
          </a>
        }
        <a
          class="perfil"
          [routerLink]="rutaPerfil()"
          [attr.aria-label]="'barra.miCuenta' | transloco"
        >
          <span class="avatar" aria-hidden="true">{{ iniciales() }}</span>
          <span class="nombre">{{ u.nombre }}</span>
        </a>
        <button class="boton boton--texto" type="button" (click)="salir()">
          {{ 'barra.salir' | transloco }}
        </button>
      </div>
    }
  `,
  styles: `
    :host {
      position: sticky;
      top: 0;
      z-index: 15;
      display: flex;
      align-items: center;
      gap: 12px;
      height: var(--barra-alto);
      padding: 0 20px;
      background: rgb(16 37 31 / 70%);
      border-bottom: 1px solid var(--border-default);
      -webkit-backdrop-filter: blur(14px) saturate(140%);
      backdrop-filter: blur(14px) saturate(140%);
    }
    .mercados {
      display: flex;
      align-items: center;
      gap: 8px;
      flex: 1;
      min-width: 0;
      overflow: hidden;
    }
    .hora {
      font-size: 0.8rem;
      white-space: nowrap;
    }
    .perfil {
      display: flex;
      align-items: center;
      gap: 10px;
      color: inherit;
      text-decoration: none;
    }
    .usuario {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .contador {
      padding: 0 6px;
      border-radius: 999px;
      background: linear-gradient(135deg, var(--primario), var(--secundario));
      color: var(--primario-texto);
      font-size: 0.7rem;
    }
    .avatar {
      display: grid;
      place-items: center;
      width: 30px;
      height: 30px;
      border-radius: 50%;
      background: linear-gradient(135deg, var(--primario), var(--secundario));
      box-shadow: 0 0 18px var(--glow-green);
      color: var(--primario-texto);
      font-size: 0.75rem;
      font-weight: 700;
    }
    .menu {
      display: none;
      font-size: 1.2rem;
    }
    @media (max-width: 768px) {
      :host {
        padding: 0 12px;
      }
      .menu {
        display: inline-flex;
      }
      .hora,
      .nombre,
      .mercados .pastilla {
        display: none;
      }
    }
  `,
})
export class BarraSuperior {
  protected readonly sesion = inject(Sesion);
  protected readonly mercados = inject(Mercados);
  protected readonly notificaciones = inject(NotificacionesApi);
  private readonly reloj = inject(Reloj);
  private readonly router = inject(Router);
  private readonly autenticacion = inject(Autenticacion);

  readonly abrirMenu = output<void>();

  protected readonly esInversionista = computed(
    () => this.sesion.usuario()?.rol === 'inversionista',
  );

  constructor() {
    // Conteo de avisos sin leer de ms08 cada minuto (el tiempo real llegará por ms13).
    toObservable(this.esInversionista)
      .pipe(
        filter(Boolean),
        switchMap(() => timer(0, 60_000)),
        switchMap(() => this.notificaciones.contar().pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  protected readonly horaEt = computed(() => horaEn(this.reloj.ahora(), 'America/New_York'));
  protected readonly horaBogota = computed(() => horaEn(this.reloj.ahora(), 'America/Bogota'));
  protected readonly rutaPerfil = computed(() => {
    const rol = this.sesion.usuario()?.rol ?? 'inversionista';
    return RUTA_INICIAL[rol].split('/').slice(0, 2).join('/') + '/perfil';
  });
  protected readonly iniciales = computed(() =>
    (this.sesion.usuario()?.nombre ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join(''),
  );

  protected salir(): void {
    this.autenticacion
      .cerrarSesion()
      .subscribe(() => this.router.navigate(['/login'], { queryParams: { aviso: 'salida' } }));
  }
}
