import { Component, computed, effect, inject, input, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, catchError, filter, switchMap } from 'rxjs';
import { toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Autenticacion } from '../core/autenticacion';
import { AvatarActual } from '../core/avatar-actual';
import { Mercados } from '../core/mercados';
import { NotificacionesApi } from '../core/notificaciones';
import { Reloj, horaEn } from '../core/reloj';
import { rolesDe } from '../core/modelos';
import { RUTA_INICIAL, Sesion } from '../core/sesion';
import { AvatarUsuarioComponent } from './avatar-usuario';
import { BotonTema } from './boton-tema';
import { PanelAvisos } from './panel-avisos';
import { SelectorIdioma } from './selector-idioma';

/**
 * CMP-01: barra superior de las divisiones con sesión: estado de los mercados con
 * el reloj en ET y Bogotá, idioma, avisos, usuario y cerrar sesión. En celular muestra el
 * botón del menú (☰) que abre el menú lateral; en escritorio, cuando el menú está
 * contraído, el mismo botón lo despliega.
 */
@Component({
  selector: 'aud-barra-superior',
  imports: [
    AvatarUsuarioComponent,
    BotonTema,
    PanelAvisos,
    RouterLink,
    SelectorIdioma,
    TranslocoPipe,
  ],
  template: `
    <button
      class="boton boton--texto menu"
      [class.menu--escritorio]="menuPlegado()"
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
        <aud-selector-idioma />
        @if (esInversionista()) {
          <aud-panel-avisos />
        }
        <a
          class="perfil"
          [routerLink]="rutaPerfil()"
          [attr.aria-label]="'barra.miCuenta' | transloco"
        >
          <aud-avatar
            class="avatar"
            aria-hidden="true"
            [usuarioId]="u.id"
            [avatar]="avatarActual.avatar()"
            [tamano]="30"
          />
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
      box-shadow: 0 0 14px var(--glow-green);
    }
    .menu {
      display: none;
      font-size: 1.2rem;
    }
    .menu--escritorio {
      display: inline-flex;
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
  protected readonly avatarActual = inject(AvatarActual);

  readonly abrirMenu = output<void>();
  /** El menú lateral está contraído: ☰ se muestra también en escritorio. */
  readonly menuPlegado = input(false);

  protected readonly esInversionista = computed(() => {
    const u = this.sesion.usuario();
    return !!u && rolesDe(u).includes('inversionista');
  });

  constructor() {
    // Avatar compartido con el perfil (AUD-232): se lee una vez por usuario.
    effect(() => this.avatarActual.cargar(this.sesion.usuario()?.id));
    // Una sola consulta del conteo al entrar; lo nuevo llega por el socket de ms13.
    toObservable(this.esInversionista)
      .pipe(
        filter(Boolean),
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
  protected salir(): void {
    this.autenticacion
      .cerrarSesion()
      .subscribe(() => this.router.navigate(['/login'], { queryParams: { aviso: 'salida' } }));
  }
}
