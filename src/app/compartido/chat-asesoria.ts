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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import { filter } from 'rxjs';
import { AsesoriaApi, Mensaje, errorAsesoria } from '../core/asesoria';
import { TiempoReal } from '../core/tiempo-real';
import { AvatarUsuario } from '../core/avatar';
import { AvatarActual } from '../core/avatar-actual';
import { AvatarUsuarioComponent } from './avatar-usuario';
import { Fecha } from './formato';

/**
 * Respaldo: cada cuánto se piden los mensajes nuevos (`?desde=`). Lo normal es que lleguen
 * antes por el socket; la consulta cubre un socket caído o un ms12 que todavía no publica
 * `chat.mensaje` (pendiente en el backlog global).
 */
export const INTERVALO_CHAT_MS = 15_000;

/**
 * Chat entre el inversionista y su comisionista (ms12). Sin `cliente` es el chat del
 * inversionista; con `cliente`, el del comisionista con ese cliente. Al abrirse trae la
 * conversación; lo nuevo llega en vivo por `/ws` (ms12 publica `chat.mensaje` en
 * usuario.{id} y ms13 lo reenvía). Como respaldo consulta `?desde=` cada 15 s y al
 * reconectar el socket. Al leer, ms12 marca como leídos los mensajes de la otra persona.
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

  private readonly tiempoReal = inject(TiempoReal);

  constructor() {
    effect(() => {
      const cliente = this.cliente();
      untracked(() => {
        this.mensajes.set([]);
        this.cargar(cliente);
      });
    });
    // En vivo: solo los mensajes de esta conversación.
    this.tiempoReal
      .de('chat.mensaje')
      .pipe(
        filter((m) => {
          const cliente = this.cliente();
          return cliente ? m.inversionistaId === cliente : m.inversionistaId === this.yo();
        }),
        takeUntilDestroyed(),
      )
      .subscribe((m) => {
        this.agregar([m]);
        // Abierta en pantalla: se marca como leída en ms12 al traer lo nuevo.
        if (m.autorId !== this.yo()) {
          this.marcarLeidos();
        }
      });
    // Al reconectar se trae lo que haya llegado mientras el socket estuvo caído.
    effect(() => {
      if (this.tiempoReal.conectado()) {
        untracked(() => this.cargar(this.cliente(), true));
      }
    });
    const temporizador = setInterval(() => this.cargar(this.cliente(), true), INTERVALO_CHAT_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(temporizador));
  }

  private agregar(nuevos: Mensaje[]): void {
    const ids = new Set(this.mensajes().map((m) => m.id));
    const faltan = nuevos.filter((n) => !ids.has(n.id));
    if (faltan.length === 0) {
      return;
    }
    this.mensajes.update((m) => [...m, ...faltan].sort((a, b) => a.id - b.id));
    this.bajar();
  }

  /** ms12 marca como leídos los mensajes ajenos al consultar la conversación. */
  private marcarLeidos(): void {
    this.api.mensajes(this.cliente(), this.mensajes().at(-1)?.id).subscribe({
      error: () => undefined,
    });
  }

  private cargar(cliente: string | null, soloNuevos = false): void {
    const ultimo = this.mensajes().at(-1)?.id;
    this.api.mensajes(cliente, soloNuevos ? ultimo : undefined).subscribe({
      next: (r) => this.agregar(r.mensajes),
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
        this.agregar([m]);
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
