import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Revelar } from '../../compartido/efectos';
import { Fecha } from '../../compartido/formato';
import {
  Notificacion,
  NotificacionesApi,
  PaginaNotificaciones,
  destinoAviso,
} from '../../core/notificaciones';

const TAMANO = 20;

/** Ícono por tipo de aviso (decorativo). */
const ICONOS: Record<string, string> = {
  ORDEN_EJECUTADA: '✓',
  ORDEN_RECHAZADA: '✕',
  ORDEN_CANCELADA: '⊘',
  ORDEN_ESTADO: '↻',
  SALDO_ACTUALIZADO: '$',
  MERCADO_APERTURA: '◷',
  MERCADO_CIERRE: '◷',
  HORARIO_MERCADO: '◷',
  ALERTA_PRECIO: '!',
  BIENVENIDA: '★',
  RESTRICCION: '⚠',
  RESTRICCION_LEVANTADA: '✓',
};

/**
 * UI-INV-20 · Centro de notificaciones (S5-10b): lo que ms08 le avisó al usuario,
 * con el estado de entrega por canal, filtro de no leídas y paginación. Las fechas
 * van en la zona del navegador del usuario.
 */
@Component({
  selector: 'aud-notificaciones',
  imports: [Fecha, Revelar, RouterLink, TranslocoPipe],
  template: `
    <div class="encabezado" audRevelar>
      <div>
        <span class="etiqueta">UI-INV-20</span>
        <h1>{{ 'notificaciones.titulo' | transloco }}</h1>
        <p class="texto-suave">
          {{ 'notificaciones.subtitulo' | transloco }}
          <a routerLink="/app/perfil/preferencias">{{
            'notificaciones.preferencias' | transloco
          }}</a>
        </p>
      </div>
      <div class="acciones">
        <label class="filtro">
          <input
            type="checkbox"
            [checked]="soloNoLeidas()"
            (change)="filtrar($any($event.target).checked)"
          />
          {{ 'notificaciones.soloNoLeidas' | transloco }}
        </label>
        <button class="boton" type="button" [disabled]="noLeidas() === 0" (click)="marcarTodas()">
          {{ 'notificaciones.marcarTodas' | transloco }}
        </button>
      </div>
    </div>

    @if (error()) {
      <div class="aviso aviso--error" role="alert">{{ 'notificaciones.error' | transloco }}</div>
    } @else if (!pagina()) {
      <p class="texto-suave" role="status">{{ 'notificaciones.cargando' | transloco }}</p>
    } @else if (pagina()!.items.length === 0) {
      <section class="tarjeta vacio" audRevelar>
        <p>
          {{
            (soloNoLeidas() ? 'notificaciones.vacioNoLeidas' : 'notificaciones.vacio') | transloco
          }}
        </p>
      </section>
    } @else {
      <p class="texto-suave resumen">
        {{ 'notificaciones.resumen' | transloco: { total: pagina()!.total, noLeidas: noLeidas() } }}
      </p>
      <ul class="lista">
        @for (n of pagina()!.items; track n.id) {
          <li
            class="tarjeta aviso-item"
            [class.no-leida]="!n.leida"
            role="link"
            tabindex="0"
            [attr.aria-label]="n.titulo"
            (click)="abrir(n)"
            (keydown.enter)="abrir(n)"
          >
            <span class="icono" aria-hidden="true">{{ icono(n) }}</span>
            <div class="cuerpo">
              <div class="fila">
                <strong>{{ n.titulo }}</strong>
                <time class="texto-suave" [attr.datetime]="n.creadaEn">{{
                  n.creadaEn | fecha: 'medium'
                }}</time>
              </div>
              <p>{{ texto(n) }}</p>
              <div class="fila pie">
                <span class="canales">
                  @if (n.entregas.length === 0) {
                    <span class="pastilla">{{ 'notificaciones.soloAqui' | transloco }}</span>
                  }
                  @for (e of n.entregas; track e.canal) {
                    <span
                      class="pastilla"
                      [class.pastilla--positivo]="e.estado === 'enviado' || e.estado === 'simulado'"
                      [class.pastilla--negativo]="e.estado === 'fallido'"
                      [attr.title]="
                        e.detalle
                          ? ('notificaciones.detalle.' + e.detalle.split(':')[0] | transloco)
                          : null
                      "
                    >
                      {{ 'notificaciones.canal.' + e.canal | transloco }} ·
                      {{ 'notificaciones.estado.' + e.estado | transloco }}
                    </span>
                  }
                </span>
                <span class="botones">
                  <span class="ir texto-suave">{{ 'notificaciones.ver' | transloco }} →</span>
                  @if (!n.leida) {
                    <button
                      class="boton boton--texto"
                      type="button"
                      (click)="$event.stopPropagation(); marcar(n)"
                    >
                      {{ 'notificaciones.marcarLeida' | transloco }}
                    </button>
                  }
                </span>
              </div>
            </div>
          </li>
        }
      </ul>
      @if (paginas() > 1) {
        <nav class="paginacion" [attr.aria-label]="'notificaciones.paginacion' | transloco">
          <button
            class="boton"
            type="button"
            [disabled]="numero() === 1"
            (click)="ir(numero() - 1)"
          >
            ‹
          </button>
          <span>{{ numero() }} / {{ paginas() }}</span>
          <button
            class="boton"
            type="button"
            [disabled]="numero() === paginas()"
            (click)="ir(numero() + 1)"
          >
            ›
          </button>
        </nav>
      }
    }
  `,
  styles: `
    .encabezado {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
      flex-wrap: wrap;
      margin-bottom: 16px;
    }
    .encabezado h1 {
      margin: 4px 0;
    }
    .encabezado p {
      margin: 0;
    }
    .acciones {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }
    .filtro {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 0.9rem;
    }
    .resumen {
      margin: 0 0 10px;
      font-size: 0.85rem;
    }
    .lista {
      display: grid;
      gap: 10px;
      padding: 0;
      margin: 0;
      list-style: none;
    }
    .aviso-item {
      display: flex;
      gap: 14px;
      padding: 14px 16px;
    }
    .aviso-item {
      cursor: pointer;
      transition: border-color 160ms ease;
    }
    .aviso-item:hover,
    .aviso-item:focus-visible {
      border-color: var(--border-active);
    }
    .ir {
      align-self: center;
      font-size: 0.85rem;
    }
    .aviso-item.no-leida {
      border-left: 3px solid var(--positivo);
    }
    .icono {
      display: grid;
      place-items: center;
      flex: 0 0 32px;
      height: 32px;
      border-radius: 50%;
      background: var(--positivo-fondo);
      color: var(--positivo);
      font-weight: 800;
    }
    .cuerpo {
      flex: 1;
      min-width: 0;
    }
    .cuerpo p {
      margin: 6px 0;
      line-height: 1.5;
      overflow-wrap: anywhere;
    }
    .fila {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .fila time {
      font-size: 0.8rem;
    }
    .canales,
    .botones {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .pastilla--negativo {
      color: var(--negativo);
    }
    .paginacion {
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 12px;
      margin-top: 16px;
    }
    .vacio p {
      margin: 0;
    }
  `,
})
export class Notificaciones {
  private readonly api = inject(NotificacionesApi);
  private readonly router = inject(Router);

  protected readonly pagina = signal<PaginaNotificaciones | null>(null);
  protected readonly error = signal(false);
  protected readonly soloNoLeidas = signal(false);
  protected readonly numero = signal(1);
  protected readonly noLeidas = this.api.noLeidas;
  protected readonly paginas = computed(() =>
    Math.max(1, Math.ceil((this.pagina()?.total ?? 0) / TAMANO)),
  );

  constructor() {
    this.cargar();
  }

  protected icono(n: Notificacion): string {
    return ICONOS[n.codigo] ?? 'i';
  }

  /** El texto de ms08 empieza con "Acciones UD: " para SMS; aquí sobra. */
  protected texto(n: Notificacion): string {
    return n.texto.replace(/^Acciones UD:\s*/, '');
  }

  protected filtrar(solo: boolean): void {
    this.soloNoLeidas.set(solo);
    this.numero.set(1);
    this.cargar();
  }

  protected ir(numero: number): void {
    this.numero.set(numero);
    this.cargar();
  }

  protected marcar(n: Notificacion): void {
    this.api.marcarLeida(n.id).subscribe(() => this.actualizar(n.id));
  }

  protected marcarTodas(): void {
    this.api.marcarTodas().subscribe(() => this.cargar());
  }

  protected abrir(n: Notificacion): void {
    if (!n.leida) {
      this.api.marcarLeida(n.id).subscribe(() => this.actualizar(n.id));
    }
    void this.router.navigateByUrl(destinoAviso(n));
  }

  private actualizar(id: string): void {
    this.pagina.update((p) =>
      p ? { ...p, items: p.items.map((n) => (n.id === id ? { ...n, leida: true } : n)) } : p,
    );
  }

  private cargar(): void {
    this.error.set(false);
    this.api.listar(this.numero(), TAMANO, this.soloNoLeidas()).subscribe({
      next: (p) => this.pagina.set(p),
      error: () => this.error.set(true),
    });
  }
}
