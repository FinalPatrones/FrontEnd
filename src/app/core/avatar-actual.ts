import { HttpClient } from '@angular/common/http';
import { Injectable, InjectionToken, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { AvatarUsuario, recortarEnCirculo } from './avatar';
import { Cuenta } from './cuenta';

/** Cómo se prepara la foto antes de subirla (en las pruebas se reemplaza: jsdom no tiene canvas). */
export const RECORTAR_FOTO = new InjectionToken<(archivo: Blob) => Promise<Blob>>('RECORTAR_FOTO', {
  providedIn: 'root',
  factory: () => recortarEnCirculo,
});

/**
 * Avatar del usuario con sesión, compartido por la barra superior y el perfil (AUD-232): al
 * cambiar o quitar la foto en el perfil, la barra se actualiza sin recargar.
 */
@Injectable({ providedIn: 'root' })
export class AvatarActual {
  private readonly http = inject(HttpClient);
  private readonly cuenta = inject(Cuenta);
  private readonly valor = signal<AvatarUsuario | null>(null);
  private cargadoPara: string | null = null;

  /** null mientras no se sepa o si ms01 no lo envía: se pinta el color calculado del id. */
  readonly avatar = this.valor.asReadonly();

  /** Lee `avatar` de `/usuarios/me` una vez por usuario. */
  cargar(usuarioId: string | undefined): void {
    if (!usuarioId) {
      this.cargadoPara = null;
      this.valor.set(null);
      return;
    }
    if (this.cargadoPara === usuarioId) {
      return;
    }
    this.cargadoPara = usuarioId;
    this.cuenta
      .yo()
      .pipe(
        map((yo) => yo.avatar ?? null),
        catchError(() => of(null)),
      )
      .subscribe((avatar) => this.valor.set(avatar));
  }

  /** Cuando otra pantalla ya trajo `/usuarios/me`. */
  fijar(avatar: AvatarUsuario | null | undefined): void {
    if (avatar) {
      this.valor.set(avatar);
    }
  }

  /** PUT /api/usuarios/me/avatar con el PNG ya recortado. */
  subir(png: Blob): Observable<AvatarUsuario> {
    const formulario = new FormData();
    formulario.append('archivo', png, 'avatar.png');
    return this.http
      .put<AvatarUsuario>('/api/usuarios/me/avatar', formulario)
      .pipe(tap((avatar) => this.valor.set(avatar)));
  }

  /** DELETE /api/usuarios/me/avatar: vuelve al ícono de color. */
  quitar(): Observable<AvatarUsuario> {
    return this.http
      .delete<AvatarUsuario>('/api/usuarios/me/avatar')
      .pipe(tap((avatar) => this.valor.set(avatar)));
  }
}
