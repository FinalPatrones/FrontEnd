import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Asociacion, AsesoriaApi } from '../core/asesoria';
import { Rol, rolesDe } from '../core/modelos';
import { Sesion } from '../core/sesion';
import { TiempoReal } from '../core/tiempo-real';
import { AvatarUsuarioComponent } from './avatar-usuario';
import { ChatAsesoria } from './chat-asesoria';

/** Nombre visible del comisionista o del cliente de una asociación. */
function nombreDe(a: Asociacion, modo: 'inversionista' | 'comisionista'): string {
  if (modo === 'comisionista') {
    return a.clienteNombre?.trim() || '—';
  }
  const c = a.comisionista;
  return [c?.nombre, c?.apellido].filter(Boolean).join(' ') || '—';
}

/**
 * Botón flotante de la esquina inferior derecha (escenario 6).
 *
 * - Inversionista: abre el chat con su comisionista sin salir de la pantalla.
 * - Comisionista: lista sus clientes con los mensajes pendientes primero; al elegir uno se
 *   abre su conversación, con acceso a la ficha del cliente.
 *
 * Sin comisionista, el panel del inversionista invita a elegir uno. El contador sube con cada `chat.mensaje` de ms13 que no sea propio y baja al abrir la
 * conversación. Encima va el acceso directo a la otra interfaz si el usuario tiene ambos
 * roles (inversionista ↔ comisionista).
 */
@Component({
  selector: 'aud-chat-flotante',
  imports: [AvatarUsuarioComponent, ChatAsesoria, RouterLink, TranslocoPipe],
  template: `
    <div class="pila">
      @if (atajo(); as a) {
        <a
          class="boton-redondo boton-redondo--secundario"
          [routerLink]="a.ruta"
          [attr.aria-label]="a.texto | transloco"
          [title]="a.texto | transloco"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M8 7h11l-3-3M16 17H5l3 3"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </a>
      }
      @if (disponible()) {
        <button
          type="button"
          class="boton-redondo"
          [attr.aria-expanded]="abierto()"
          [attr.aria-label]="'chatFlotante.abrir' | transloco"
          [title]="'chatFlotante.abrir' | transloco"
          (click)="alternar()"
        >
          @if (abierto()) {
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" />
            </svg>
          } @else {
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M4 5h16v11H9l-5 4z"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linejoin="round"
              />
              <path d="M8 9.5h8M8 12.5h5" stroke="currentColor" stroke-width="1.8" />
            </svg>
          }
          @if (totalNoLeidos() > 0 && !abierto()) {
            <span class="contador" aria-hidden="true">{{ totalNoLeidos() }}</span>
          }
        </button>
      }
    </div>

    @if (abierto()) {
      <section class="panel" role="dialog" [attr.aria-label]="'chatFlotante.titulo' | transloco">
        @if (modo() === 'inversionista') {
          @if (asociaciones()[0]; as a) {
            <header>
              <aud-avatar
                [usuarioId]="a.comisionistaId"
                [avatar]="a.comisionista?.avatar"
                [nombre]="nombre(a)"
                [tamano]="32"
              />
              <div class="quien">
                <strong>{{ nombre(a) }}</strong>
                <span class="texto-suave">{{ 'chatFlotante.suComisionista' | transloco }}</span>
              </div>
              <a class="boton boton--texto" routerLink="/app/comisionista">{{
                'chatFlotante.verDetalle' | transloco
              }}</a>
            </header>
            <aud-chat-asesoria [yo]="yo()" [otro]="a.comisionista?.avatar" />
          } @else {
            <div class="vacio">
              <p>{{ 'chatFlotante.sinComisionista' | transloco }}</p>
              <a class="boton boton--primario" routerLink="/app/comisionista">{{
                'chatFlotante.elegirComisionista' | transloco
              }}</a>
            </div>
          }
        } @else {
          @if (elegido(); as a) {
            <header>
              <button
                type="button"
                class="boton boton--texto volver"
                (click)="elegido.set(null)"
                [attr.aria-label]="'chatFlotante.volver' | transloco"
              >
                ‹
              </button>
              <aud-avatar
                [usuarioId]="a.inversionistaId"
                [avatar]="a.clienteAvatar"
                [nombre]="nombre(a)"
                [tamano]="32"
              />
              <div class="quien">
                <strong>{{ nombre(a) }}</strong>
                <span class="texto-suave">{{ 'chatFlotante.cliente' | transloco }}</span>
              </div>
              <a
                class="boton boton--texto"
                [routerLink]="['/asesor/clientes', a.inversionistaId]"
                >{{ 'chatFlotante.verFicha' | transloco }}</a
              >
            </header>
            <aud-chat-asesoria [yo]="yo()" [cliente]="a.inversionistaId" [otro]="a.clienteAvatar" />
          } @else {
            <header>
              <div class="quien">
                <strong>{{ 'chatFlotante.conversaciones' | transloco }}</strong>
                <span class="texto-suave">{{
                  'chatFlotante.pendientes' | transloco: { n: totalNoLeidos() }
                }}</span>
              </div>
            </header>
            <ul class="clientes">
              @for (a of ordenadas(); track a.id) {
                <li>
                  <button type="button" class="cliente" (click)="abrirCliente(a)">
                    <aud-avatar
                      [usuarioId]="a.inversionistaId"
                      [avatar]="a.clienteAvatar"
                      [nombre]="nombre(a)"
                      [tamano]="34"
                    />
                    <span class="quien">
                      <strong>{{ nombre(a) }}</strong>
                      <span class="texto-suave">
                        @if ((a.mensajesNoLeidos ?? 0) > 0) {
                          {{ 'chatFlotante.mensajesNuevos' | transloco: { n: a.mensajesNoLeidos } }}
                        } @else {
                          {{ 'chatFlotante.alDia' | transloco }}
                        }
                      </span>
                    </span>
                    @if ((a.mensajesNoLeidos ?? 0) > 0) {
                      <span class="contador contador--fila">{{ a.mensajesNoLeidos }}</span>
                    }
                  </button>
                </li>
              } @empty {
                <li class="texto-suave vacio">{{ 'chatFlotante.sinClientes' | transloco }}</li>
              }
            </ul>
          }
        }
      </section>
    }
  `,
  styles: `
    .pila {
      position: fixed;
      right: 20px;
      bottom: 20px;
      z-index: 40;
      display: grid;
      justify-items: center;
      gap: 10px;
    }
    .boton-redondo {
      position: relative;
      display: inline-grid;
      place-items: center;
      width: 56px;
      height: 56px;
      border: 0;
      border-radius: 50%;
      background: linear-gradient(135deg, var(--primario), var(--secundario));
      color: var(--primario-texto);
      box-shadow:
        0 12px 28px rgb(0 0 0 / 35%),
        0 0 0 4px var(--glow-green);
      cursor: pointer;
      transition: transform 160ms ease;
    }
    .boton-redondo:hover {
      transform: translateY(-2px);
    }
    .boton-redondo svg {
      width: 26px;
      height: 26px;
    }
    .boton-redondo--secundario {
      width: 42px;
      height: 42px;
      background: rgb(16 37 31 / 92%);
      border: 1px solid var(--border-active);
      color: var(--texto);
      box-shadow: 0 8px 20px rgb(0 0 0 / 30%);
    }
    .boton-redondo--secundario svg {
      width: 20px;
      height: 20px;
    }
    .contador {
      position: absolute;
      top: -4px;
      right: -4px;
      min-width: 22px;
      height: 22px;
      padding: 0 6px;
      border-radius: 999px;
      background: var(--negativo);
      color: #fff;
      font-size: 0.75rem;
      font-weight: 700;
      line-height: 22px;
      text-align: center;
    }
    .contador--fila {
      position: static;
    }
    .panel {
      position: fixed;
      right: 20px;
      bottom: 90px;
      z-index: 40;
      display: grid;
      gap: 10px;
      width: min(400px, calc(100vw - 32px));
      max-height: min(620px, calc(100vh - 140px));
      overflow-y: auto;
      padding: 14px;
      border: 1px solid var(--border-active);
      border-radius: 16px;
      background: var(--emergente-fondo, #0f221c);
      box-shadow: 0 24px 60px rgb(0 0 0 / 45%);
    }
    header {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .quien {
      display: grid;
      flex: 1;
      min-width: 0;
      text-align: left;
    }
    .quien strong {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .quien .texto-suave {
      font-size: 0.8rem;
    }
    .volver {
      font-size: 1.4rem;
      padding: 0 6px;
    }
    .clientes {
      display: grid;
      gap: 4px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .cliente {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      padding: 8px 10px;
      border: 1px solid transparent;
      border-radius: 10px;
      background: transparent;
      color: var(--texto);
      font: inherit;
      cursor: pointer;
    }
    .cliente:hover {
      border-color: var(--border-active);
      background: var(--superficie-suave);
    }
    .vacio {
      display: grid;
      justify-items: center;
      gap: 10px;
      padding: 12px;
      text-align: center;
    }
    @media (max-width: 768px) {
      .pila {
        right: 14px;
        bottom: 72px;
      }
      .panel {
        right: 16px;
        bottom: 140px;
      }
    }
  `,
})
export class ChatFlotante {
  /** División en la que se muestra. */
  readonly modo = input.required<'inversionista' | 'comisionista'>();

  private readonly api = inject(AsesoriaApi);
  private readonly sesion = inject(Sesion);

  protected readonly asociaciones = signal<Asociacion[]>([]);
  protected readonly abierto = signal(false);
  protected readonly elegido = signal<Asociacion | null>(null);
  protected readonly yo = computed(() => this.sesion.usuario()?.id);

  /** Siempre visible: sin comisionista, el panel invita a elegir uno. */
  protected readonly disponible = computed(() => !!this.modo());
  protected readonly totalNoLeidos = computed(() =>
    this.asociaciones().reduce((t, a) => t + (a.mensajesNoLeidos ?? 0), 0),
  );
  protected readonly ordenadas = computed(() =>
    [...this.asociaciones()].sort(
      (a, b) =>
        (b.mensajesNoLeidos ?? 0) - (a.mensajesNoLeidos ?? 0) ||
        this.nombre(a).localeCompare(this.nombre(b)),
    ),
  );

  /** Acceso a la otra interfaz cuando el usuario tiene los dos roles. */
  protected readonly atajo = computed(() => {
    const u = this.sesion.usuario();
    const roles: Rol[] = u ? rolesDe(u) : [];
    if (this.modo() === 'inversionista' && roles.includes('comisionista')) {
      return { ruta: '/asesor/clientes', texto: 'chatFlotante.irComisionista' };
    }
    if (this.modo() === 'comisionista' && roles.includes('inversionista')) {
      return { ruta: '/app/inicio', texto: 'chatFlotante.irInversionista' };
    }
    return null;
  });

  constructor() {
    effect(() => {
      const modo = this.modo();
      untracked(() => this.cargar(modo));
    });
    inject(TiempoReal)
      .de('chat.mensaje')
      .pipe(takeUntilDestroyed())
      .subscribe((m) => {
        if (m.autorId === this.yo()) {
          return;
        }
        const abierta = this.conversacionAbierta(m.inversionistaId);
        const conocida = this.asociaciones().some((a) => a.inversionistaId === m.inversionistaId);
        if (!conocida) {
          this.cargar(this.modo());
          return;
        }
        if (!abierta) {
          this.asociaciones.update((lista) =>
            lista.map((a) =>
              a.inversionistaId === m.inversionistaId
                ? { ...a, mensajesNoLeidos: (a.mensajesNoLeidos ?? 0) + 1 }
                : a,
            ),
          );
        }
      });
  }

  protected nombre(a: Asociacion): string {
    return nombreDe(a, this.modo());
  }

  protected alternar(): void {
    const abrir = !this.abierto();
    this.abierto.set(abrir);
    if (abrir && this.modo() === 'inversionista') {
      this.limpiar(this.asociaciones()[0]?.inversionistaId);
    }
    if (!abrir) {
      this.elegido.set(null);
    }
  }

  protected abrirCliente(a: Asociacion): void {
    this.elegido.set(a);
    this.limpiar(a.inversionistaId);
  }

  private conversacionAbierta(inversionistaId: string): boolean {
    if (!this.abierto()) {
      return false;
    }
    return this.modo() === 'inversionista' || this.elegido()?.inversionistaId === inversionistaId;
  }

  private limpiar(inversionistaId: string | undefined): void {
    this.asociaciones.update((lista) =>
      lista.map((a) => (a.inversionistaId === inversionistaId ? { ...a, mensajesNoLeidos: 0 } : a)),
    );
  }

  private cargar(modo: 'inversionista' | 'comisionista'): void {
    if (modo === 'inversionista') {
      this.api.miAsociacion().subscribe({
        next: (a) => this.asociaciones.set(a.estado === 'VIGENTE' ? [a] : []),
        error: () => this.asociaciones.set([]),
      });
      return;
    }
    this.api.clientes().subscribe({
      next: (r) => this.asociaciones.set(r.clientes),
      error: () => this.asociaciones.set([]),
    });
  }
}
