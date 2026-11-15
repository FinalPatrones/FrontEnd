import { HttpClient } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { AvatarUsuario, colorAvatar } from '../core/avatar';

/**
 * Avatar circular del usuario (AUD-232). Pinta de inmediato el ícono blanco sobre su
 * color propio (derivado del UUID, igual que ms01) y, si ms01 dice que hay foto, la pide
 * con HttpClient (el interceptor pone el JWT; un `<img src>` directo no lo enviaría).
 * La foto ya llega recortada en círculo con fondo transparente. Si falla, se queda el ícono.
 */
@Component({
  selector: 'aud-avatar',
  template: `
    @if (foto(); as src) {
      <img [src]="src" [width]="tamano()" [height]="tamano()" [alt]="alt()" />
    } @else {
      <svg
        viewBox="0 0 256 256"
        [attr.width]="tamano()"
        [attr.height]="tamano()"
        role="img"
        [attr.aria-label]="alt()"
      >
        <circle cx="128" cy="128" r="128" [attr.fill]="color()" />
        <circle cx="128" cy="100" r="48" fill="#FFFFFF" />
        <path d="M40 232c0-48.6 39.4-88 88-88s88 39.4 88 88z" fill="#FFFFFF" />
      </svg>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      border-radius: 50%;
      overflow: hidden;
    }
    img,
    svg {
      display: block;
    }
  `,
})
export class AvatarUsuarioComponent {
  private readonly http = inject(HttpClient);

  /** Id de ms01 (UUID); sin él se usa el primer color de la paleta. */
  readonly usuarioId = input<string | undefined>();
  /** Objeto `avatar` de ms01, si ya lo envía. */
  readonly avatar = input<AvatarUsuario | null | undefined>();
  readonly nombre = input('');
  readonly tamano = input(30);

  protected readonly color = computed(() => this.avatar()?.color ?? colorAvatar(this.usuarioId()));
  protected readonly alt = computed(() => this.nombre());
  protected readonly foto = signal<string | null>(null);

  constructor() {
    effect((onCleanup) => {
      const avatar = this.avatar();
      this.foto.set(null);
      if (avatar?.tipo !== 'FOTO' || !avatar.url) {
        return;
      }
      let objeto: string | null = null;
      const sub = this.http.get(avatar.url, { responseType: 'blob' }).subscribe({
        next: (blob) => {
          objeto = URL.createObjectURL(blob);
          this.foto.set(objeto);
        },
        error: () => this.foto.set(null),
      });
      onCleanup(() => {
        sub.unsubscribe();
        if (objeto) {
          URL.revokeObjectURL(objeto);
        }
      });
    });
  }
}
