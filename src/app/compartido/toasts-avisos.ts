import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Notificacion, NotificacionesApi, destinoAviso } from '../core/notificaciones';

/** Cuánto se ve cada toast. */
export const DURACION_TOAST_MS = 6000;
const MAXIMO = 3;

/**
 * Toast de los avisos que llegan en vivo por el socket de ms13 (CMP-02). Un clic
 * lleva a donde corresponde (la acción, fondos, mercados o el perfil) y marca el
 * aviso como leído.
 */
@Component({
  selector: 'aud-toasts-avisos',
  imports: [TranslocoPipe],
  template: `
    <div class="pila" aria-live="polite" role="status">
      @for (t of toasts(); track t.id) {
        <div class="toast" (click)="abrir(t)" (keydown.enter)="abrir(t)" tabindex="0" role="link">
          <span class="icono" aria-hidden="true">●</span>
          <div class="cuerpo">
            <strong>{{ t.titulo }}</strong>
            <p>{{ texto(t) }}</p>
          </div>
          <button
            class="cerrar"
            type="button"
            [attr.aria-label]="'avisos.cerrar' | transloco"
            (click)="$event.stopPropagation(); quitar(t.id)"
          >
            ✕
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    /* Arriba a la derecha: la esquina inferior es del botón flotante del chat. */
    .pila {
      position: fixed;
      right: 16px;
      top: calc(var(--barra-alto) + 12px);
      z-index: 50;
      display: grid;
      gap: 10px;
      width: min(360px, calc(100vw - 32px));
    }
    .toast {
      display: flex;
      gap: 10px;
      align-items: flex-start;
      padding: 12px 14px;
      border: 1px solid var(--border-active);
      border-radius: 12px;
      background: rgb(16 37 31 / 94%);
      box-shadow:
        0 10px 30px rgb(0 0 0 / 35%),
        0 0 0 3px var(--glow-green);
      color: var(--texto);
      cursor: pointer;
      animation: entra 180ms ease-out;
    }
    .icono {
      color: var(--positivo);
      font-size: 0.7rem;
      margin-top: 4px;
    }
    .cuerpo {
      flex: 1;
      min-width: 0;
    }
    .cuerpo p {
      margin: 4px 0 0;
      font-size: 0.85rem;
      color: var(--texto-suave);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .cerrar {
      border: 0;
      background: transparent;
      color: var(--texto-suave);
      cursor: pointer;
    }
    @keyframes entra {
      from {
        transform: translateY(8px);
        opacity: 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .toast {
        animation: none;
      }
    }
  `,
})
export class ToastsAvisos {
  private readonly api = inject(NotificacionesApi);
  private readonly router = inject(Router);
  private readonly temporizadores = new Map<string, ReturnType<typeof setTimeout>>();
  protected readonly toasts = signal<Notificacion[]>([]);

  constructor() {
    this.api.nuevas.pipe(takeUntilDestroyed()).subscribe((n) => this.mostrar(n));
    inject(DestroyRef).onDestroy(() => this.temporizadores.forEach((t) => clearTimeout(t)));
  }

  protected texto(n: Notificacion): string {
    return n.texto.replace(/^Acciones UD:\s*/, '');
  }

  protected abrir(n: Notificacion): void {
    this.quitar(n.id);
    if (!n.leida) {
      this.api.marcarLeida(n.id).subscribe({ error: () => undefined });
    }
    void this.router.navigateByUrl(destinoAviso(n));
  }

  protected quitar(id: string): void {
    clearTimeout(this.temporizadores.get(id));
    this.temporizadores.delete(id);
    this.toasts.update((t) => t.filter((x) => x.id !== id));
  }

  private mostrar(n: Notificacion): void {
    this.toasts.update((t) => [...t.filter((x) => x.id !== n.id), n].slice(-MAXIMO));
    this.temporizadores.set(
      n.id,
      setTimeout(() => this.quitar(n.id), DURACION_TOAST_MS),
    );
  }
}
