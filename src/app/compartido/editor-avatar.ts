import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, inject, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FotoNoValida, TIPOS_FOTO } from '../core/avatar';
import { AvatarActual, RECORTAR_FOTO } from '../core/avatar-actual';
import { AvatarUsuarioComponent } from './avatar-usuario';

/**
 * Foto de perfil con "Cambiar foto" y "Quitar foto" (AUD-232, HU-13 CA5). La imagen elegida
 * (PNG, JPG o WebP) se recorta en el navegador a un círculo de 256 px con fondo transparente,
 * se muestra como vista previa y solo se sube al confirmar. Mientras llega la foto real se ve
 * el ícono del color propio del usuario.
 */
@Component({
  selector: 'aud-editor-avatar',
  imports: [AvatarUsuarioComponent, TranslocoPipe],
  template: `
    <div class="editor">
      @if (vistaPrevia(); as src) {
        <img
          class="previa"
          [src]="src"
          width="72"
          height="72"
          [alt]="'avatar.vistaPrevia' | transloco"
        />
      } @else {
        <aud-avatar
          [usuarioId]="usuarioId()"
          [avatar]="avatarActual.avatar()"
          [nombre]="nombre()"
          [tamano]="72"
        />
      }
      <div class="detalle">
        <strong>{{ nombre() }}</strong>
        <span class="texto-suave">{{ correo() }}</span>
        <div class="acciones">
          @if (vistaPrevia()) {
            <button
              class="boton boton--primario"
              type="button"
              [disabled]="ocupado()"
              (click)="guardar()"
            >
              {{ (ocupado() ? 'avatar.guardando' : 'avatar.guardar') | transloco }}
            </button>
            <button
              class="boton boton--texto"
              type="button"
              [disabled]="ocupado()"
              (click)="cancelar()"
            >
              {{ 'avatar.cancelar' | transloco }}
            </button>
          } @else {
            <label class="boton" [class.deshabilitado]="ocupado()">
              {{ 'avatar.cambiar' | transloco }}
              <input
                class="oculto"
                type="file"
                name="foto"
                [accept]="tipos"
                [disabled]="ocupado()"
                (change)="elegir($event)"
              />
            </label>
            @if (avatarActual.avatar()?.tipo === 'FOTO') {
              <button
                class="boton boton--texto"
                type="button"
                [disabled]="ocupado()"
                (click)="quitar()"
              >
                {{ 'avatar.quitar' | transloco }}
              </button>
            }
          }
        </div>
        <span class="texto-suave ayuda">{{ 'avatar.ayuda' | transloco }}</span>
        @if (error()) {
          <span class="aviso aviso--error" role="alert">{{ error()! | transloco }}</span>
        }
        @if (aviso()) {
          <span class="aviso aviso--exito" role="status">{{ aviso()! | transloco }}</span>
        }
      </div>
    </div>
  `,
  styles: `
    .editor {
      display: flex;
      align-items: flex-start;
      gap: 16px;
      margin-bottom: 16px;
    }
    .previa {
      flex: none;
      border-radius: 50%;
    }
    .detalle {
      display: grid;
      gap: 4px;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 6px;
    }
    .ayuda {
      font-size: 0.8rem;
    }
    .oculto {
      position: absolute;
      width: 1px;
      height: 1px;
      opacity: 0;
      pointer-events: none;
    }
    label.boton {
      position: relative;
      cursor: pointer;
    }
    label.boton:focus-within {
      outline: 2px solid var(--primario);
      outline-offset: 2px;
    }
    .deshabilitado {
      opacity: 0.6;
      pointer-events: none;
    }
  `,
})
export class EditorAvatar implements OnDestroy {
  protected readonly avatarActual = inject(AvatarActual);
  private readonly recortar = inject(RECORTAR_FOTO);

  readonly usuarioId = input<string | undefined>();
  readonly nombre = input('');
  readonly correo = input('');

  protected readonly tipos = TIPOS_FOTO.join(',');
  protected readonly vistaPrevia = signal<string | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  private recortada: Blob | null = null;

  protected async elegir(evento: Event): Promise<void> {
    const campo = evento.target as HTMLInputElement;
    const archivo = campo.files?.[0];
    campo.value = '';
    if (!archivo) {
      return;
    }
    this.error.set(null);
    this.aviso.set(null);
    this.ocupado.set(true);
    try {
      this.recortada = await this.recortar(archivo);
      this.ponerVistaPrevia(URL.createObjectURL(this.recortada));
    } catch (e) {
      this.error.set(`avatar.err.${e instanceof FotoNoValida ? e.motivo : 'ilegible'}`);
    } finally {
      this.ocupado.set(false);
    }
  }

  protected guardar(): void {
    if (!this.recortada) {
      return;
    }
    this.ocupado.set(true);
    this.avatarActual.subir(this.recortada).subscribe({
      next: () => {
        this.limpiar();
        this.aviso.set('avatar.guardada');
      },
      error: (e: HttpErrorResponse) => {
        this.ocupado.set(false);
        this.error.set(errorDeServidor(e));
      },
    });
  }

  protected cancelar(): void {
    this.limpiar();
    this.error.set(null);
  }

  protected quitar(): void {
    this.error.set(null);
    this.aviso.set(null);
    this.ocupado.set(true);
    this.avatarActual.quitar().subscribe({
      next: () => {
        this.ocupado.set(false);
        this.aviso.set('avatar.quitada');
      },
      error: (e: HttpErrorResponse) => {
        this.ocupado.set(false);
        this.error.set(errorDeServidor(e));
      },
    });
  }

  ngOnDestroy(): void {
    this.ponerVistaPrevia(null);
  }

  private limpiar(): void {
    this.recortada = null;
    this.ocupado.set(false);
    this.ponerVistaPrevia(null);
  }

  private ponerVistaPrevia(src: string | null): void {
    const anterior = this.vistaPrevia();
    if (anterior) {
      URL.revokeObjectURL(anterior);
    }
    this.vistaPrevia.set(src);
  }
}

function errorDeServidor(e: HttpErrorResponse): string {
  switch (e.status) {
    case 413:
      return 'avatar.err.grande';
    case 415:
    case 422:
      return 'avatar.err.formato';
    case 429:
      return 'avatar.err.limite';
    default:
      return 'avatar.err.servidor';
  }
}
