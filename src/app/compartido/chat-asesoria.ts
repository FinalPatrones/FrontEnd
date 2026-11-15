import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AsesoriaApi, Mensaje, errorAsesoria } from '../core/asesoria';
import { AvatarUsuario } from '../core/avatar';
import { AvatarActual } from '../core/avatar-actual';
import { AvatarUsuarioComponent } from './avatar-usuario';
import { Fecha } from './formato';

/** Cada cuánto se piden los mensajes nuevos mientras el chat está abierto. */
export const INTERVALO_CHAT_MS = 5000;

/**
 * Chat entre el inversionista y su comisionista (ms12). Sin `cliente` es el chat del
 * inversionista; con `cliente`, el del comisionista con ese cliente. Pide lo nuevo cada
 * 5 s (`?desde=`); al leer, ms12 marca como leídos los mensajes de la otra persona.
 */
@Component({
  selector: 'aud-chat-asesoria',
  imports: [AvatarUsuarioComponent, Fecha, TranslocoPipe],
  template: `
    <section class="chat tarjeta" [attr.aria-label]="'asesoria.chat' | transloco">
      <div #lista class="mensajes" role="log" aria-live="polite">
        @for (m of mensajes(); track m.id) {
          <div class="mensaje" [class.propio]="m.autorId === yo()">
            <aud-avatar
              [usuarioId]="m.autorId"
              [avatar]="m.autorId === yo() ? miAvatar() : otro()"
              [tamano]="28"
            />
            <div class="burbuja">
              <p>{{ m.texto }}</p>
              <time [attr.datetime]="m.creadoEn">{{ m.creadoEn | fecha: 'short' }}</time>
            </div>
          </div>
        } @empty {
          <p class="texto-suave vacio">{{ 'asesoria.chatVacio' | transloco }}</p>
        }
      </div>
      @if (error()) {
        <p class="aviso aviso--error" role="alert">{{ error() }}</p>
      }
      <form novalidate (submit)="$event.preventDefault(); enviar()">
        <textarea
          #entrada
          id="chat-texto"
          rows="2"
          maxlength="2000"
          [value]="texto()"
          (input)="texto.set(entrada.value)"
          (keydown.enter)="alEnter($event)"
          [attr.aria-label]="'asesoria.escribir' | transloco"
          [placeholder]="'asesoria.escribir' | transloco"
        ></textarea>
        <button class="boton boton--primario" type="submit" [disabled]="!puedeEnviar()">
          {{ 'asesoria.enviar' | transloco }}
        </button>
      </form>
    </section>
  `,
  styles: `
    .chat {
      display: grid;
      gap: 10px;
    }
    .mensajes {
      display: grid;
      gap: 10px;
      max-height: 380px;
      min-height: 180px;
      overflow-y: auto;
      padding-right: 4px;
    }
    .mensaje {
      display: flex;
      gap: 8px;
      align-items: flex-end;
    }
    .mensaje.propio {
      flex-direction: row-reverse;
    }
    .burbuja {
      max-width: 78%;
      padding: 8px 12px;
      border-radius: 14px 14px 14px 4px;
      background: var(--superficie-suave);
      border: 1px solid var(--borde);
    }
    .propio .burbuja {
      border-radius: 14px 14px 4px 14px;
      background: var(--positivo-fondo);
    }
    .burbuja p {
      margin: 0;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    time {
      display: block;
      margin-top: 4px;
      color: var(--texto-suave);
      font-size: 0.7rem;
    }
    .vacio {
      align-self: center;
      text-align: center;
    }
    form {
      display: flex;
      gap: 8px;
      align-items: flex-end;
    }
    textarea {
      flex: 1;
      min-height: 44px;
      padding: 8px 12px;
      border: 1px solid var(--border-default);
      border-radius: 10px;
      background: var(--control-fondo, transparent);
      color: var(--texto);
      font: inherit;
      resize: vertical;
    }
    textarea:focus-visible {
      outline: none;
      border-color: var(--border-active);
      box-shadow: 0 0 0 3px var(--glow-green);
    }
  `,
})
export class ChatAsesoria {
  /** Id del cliente (vista del comisionista); null para el chat del inversionista. */
  readonly cliente = input<string | null>(null);
  /** Id del usuario actual (sus mensajes van a la derecha). */
  readonly yo = input.required<string | undefined>();
  /** Avatar de la otra persona (comisionista o cliente), con su foto si la tiene. */
  readonly otro = input<AvatarUsuario | null | undefined>(null);

  private readonly api = inject(AsesoriaApi);
  protected readonly miAvatar = inject(AvatarActual).avatar;
  private readonly lista = viewChild<ElementRef<HTMLElement>>('lista');

  protected readonly mensajes = signal<Mensaje[]>([]);
  protected readonly texto = signal('');
  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly puedeEnviar = computed(
    () => !this.enviando() && this.texto().trim().length > 0,
  );

  constructor() {
    effect(() => {
      const cliente = this.cliente();
      untracked(() => {
        this.mensajes.set([]);
        this.cargar(cliente);
      });
    });
    const temporizador = setInterval(() => this.cargar(this.cliente(), true), INTERVALO_CHAT_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(temporizador));
  }

  private cargar(cliente: string | null, soloNuevos = false): void {
    const ultimo = this.mensajes().at(-1)?.id;
    this.api.mensajes(cliente, soloNuevos ? ultimo : undefined).subscribe({
      next: (r) => {
        if (r.mensajes.length === 0) {
          return;
        }
        const ids = new Set(this.mensajes().map((m) => m.id));
        this.mensajes.update((m) => [...m, ...r.mensajes.filter((n) => !ids.has(n.id))]);
        this.bajar();
      },
      error: () => undefined,
    });
  }

  protected alEnter(evento: Event): void {
    if (!(evento as KeyboardEvent).shiftKey) {
      evento.preventDefault();
      this.enviar();
    }
  }

  protected enviar(): void {
    const texto = this.texto().trim();
    if (!texto || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.error.set(null);
    this.api.enviar(this.cliente(), texto).subscribe({
      next: (m) => {
        this.enviando.set(false);
        this.texto.set('');
        this.mensajes.update((lista) => [...lista, m]);
        this.bajar();
      },
      error: (e: unknown) => {
        this.enviando.set(false);
        this.error.set(errorAsesoria(e).mensaje);
      },
    });
  }

  private bajar(): void {
    setTimeout(() => {
      const el = this.lista()?.nativeElement;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    });
  }
}
