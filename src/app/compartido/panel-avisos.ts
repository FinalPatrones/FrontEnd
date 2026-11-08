import { Component, ElementRef, HostListener, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Notificacion, NotificacionesApi, destinoAviso } from '../core/notificaciones';
import { Fecha } from './formato';

/**
 * Botón "Avisos" de la barra superior con un panel pequeño de los últimos avisos.
 * Al abrirlo se marcan todos como leídos; cada aviso lleva a donde corresponde y
 * "Ver todas" abre el centro de notificaciones (UI-INV-20).
 */
@Component({
  selector: 'aud-panel-avisos',
  imports: [Fecha, RouterLink, TranslocoPipe],
  template: `
    <button
      class="boton"
      type="button"
      [attr.aria-expanded]="abierto()"
      aria-haspopup="true"
      [attr.aria-label]="'barra.avisosSinLeer' | transloco: { n: api.noLeidas() }"
      (click)="alternar()"
    >
      {{ 'barra.avisos' | transloco }}
      @if (api.noLeidas() > 0) {
        <span class="contador">{{ api.noLeidas() }}</span>
      }
    </button>
    @if (abierto()) {
      <div class="panel" role="dialog" [attr.aria-label]="'avisos.titulo' | transloco">
        <div class="cabecera">
          <strong>{{ 'avisos.titulo' | transloco }}</strong>
        </div>
        @if (cargando()) {
          <p class="texto-suave vacio">{{ 'notificaciones.cargando' | transloco }}</p>
        } @else if (api.recientes().length === 0) {
          <p class="texto-suave vacio">{{ 'notificaciones.vacio' | transloco }}</p>
        } @else {
          <ul>
            @for (n of api.recientes(); track n.id) {
              <li>
                <button
                  class="aviso"
                  type="button"
                  [class.nueva]="nuevas().has(n.id)"
                  (click)="abrir(n)"
                >
                  <strong>{{ n.titulo }}</strong>
                  <span class="texto-suave">{{ n.creadaEn | fecha: 'short' }}</span>
                </button>
              </li>
            }
          </ul>
        }
        <a class="todas" routerLink="/app/notificaciones" (click)="abierto.set(false)">{{
          'avisos.verTodas' | transloco
        }}</a>
      </div>
    }
  `,
  styles: `
    :host {
      position: relative;
    }
    .contador {
      margin-left: 4px;
      padding: 0 6px;
      border-radius: 999px;
      background: linear-gradient(135deg, var(--primario), var(--secundario));
      color: var(--primario-texto);
      font-size: 0.7rem;
    }
    .panel {
      position: absolute;
      top: calc(100% + 8px);
      right: 0;
      z-index: 30;
      width: min(320px, calc(100vw - 24px));
      padding: 8px;
      border: 1px solid var(--border-default);
      border-radius: 12px;
      background: rgb(16 37 31 / 97%);
      box-shadow: 0 12px 30px rgb(0 0 0 / 35%);
    }
    .cabecera {
      padding: 6px 8px 8px;
      border-bottom: 1px solid var(--border-default);
    }
    ul {
      max-height: 320px;
      margin: 0;
      padding: 4px 0;
      overflow-y: auto;
      list-style: none;
    }
    .aviso {
      display: grid;
      gap: 2px;
      width: 100%;
      padding: 8px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--texto);
      text-align: left;
      cursor: pointer;
    }
    .aviso:hover,
    .aviso:focus-visible {
      background: var(--positivo-fondo);
    }
    .aviso.nueva strong::before {
      content: '● ';
      color: var(--positivo);
    }
    .aviso span {
      font-size: 0.75rem;
    }
    .vacio {
      margin: 10px 8px;
      font-size: 0.85rem;
    }
    .todas {
      display: block;
      padding: 8px;
      border-top: 1px solid var(--border-default);
      text-align: center;
      font-size: 0.85rem;
    }
  `,
})
export class PanelAvisos {
  protected readonly api = inject(NotificacionesApi);
  private readonly router = inject(Router);
  private readonly elemento = inject(ElementRef<HTMLElement>);
  protected readonly abierto = signal(false);
  protected readonly cargando = signal(false);
  /** Las que estaban sin leer al abrir (se resaltan aunque ya se marcaron). */
  protected readonly nuevas = signal(new Set<string>());

  protected alternar(): void {
    if (this.abierto()) {
      this.abierto.set(false);
      return;
    }
    this.abierto.set(true);
    this.cargando.set(this.api.recientes().length === 0);
    this.api.cargarRecientes().subscribe({
      next: (p) => {
        this.cargando.set(false);
        this.nuevas.set(new Set(p.items.filter((n) => !n.leida).map((n) => n.id)));
        if (p.noLeidas > 0) {
          this.api.marcarTodas().subscribe({ error: () => undefined });
        }
      },
      error: () => this.cargando.set(false),
    });
  }

  protected abrir(n: Notificacion): void {
    this.abierto.set(false);
    void this.router.navigateByUrl(destinoAviso(n));
  }

  @HostListener('document:click', ['$event'])
  protected fuera(evento: Event): void {
    if (this.abierto() && !this.elemento.nativeElement.contains(evento.target as Node)) {
      this.abierto.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  protected escape(): void {
    this.abierto.set(false);
  }
}
